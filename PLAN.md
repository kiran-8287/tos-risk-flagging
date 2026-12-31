# TermsGuard — Production Engineering & Classification Accuracy Plan

This plan covers everything required to take **TermsGuard** from a working prototype to a reliable, accurate, end-to-end production Terms of Service & Privacy Policy screening application—ordered by real impact on **clause classification accuracy**, **document parsing fidelity**, **UX completeness**, and **production reliability**.

---

## Phase 1: Wire Existing Unused Logic & Quick Accuracy Wins

Several high-value capabilities are already implemented in the repository but disconnected or unused.

### 1.1 Wire `policy_signals.py` into `predictor.py` and `review.py`
- **Problem:** `backend/app/services/policy_signals.py` implements `is_caption()`, `PROTECTIONS` (Appeal, User control, Ownership, Notice, Remedies, Reimbursement), `RISKS` (Warranty exclusions, Liability, Account access, Account responsibility, Organisation access, Content use, Pricing, Dispute restrictions, Transfer/assignment, Changes & acceptance), `INFORMATION`, and `interpret(text, previous)`—but **nothing in `backend/app/` imports or calls it**. Meanwhile, `backend/app/services/review.py` uses a smaller `RULES` list and lacks heading/caption filtering.
- **Exact Steps:**
  1. In `backend/app/services/predictor.py`, skip or short-circuit clauses where `policy_signals.is_caption(clause.text)` is `True` (either filter them out before scoring or label them `Neutral` with `category="Heading / Caption"` and `needsReview=False`, keeping source offsets intact).
  2. In `backend/app/services/review.py` (`assess(text, lexical, semantic, previous_text="")`), pass the preceding clause's text so `policy_signals.interpret(text, previous_text)` can detect multi-clause enforcement grounds and trailing list items.
  3. Unify `review.RULES` and `policy_signals.PROTECTIONS`/`RISKS`/`INFORMATION` so there is a **single auditable rule registry** without contradicting overrides:
     - Keep `policy_signals.interpret()` as the primary deterministic interpretation pass when explicit high-confidence patterns match (`Warranty exclusions`, `Dispute restrictions`, `Appeal`, `Ownership`, `Remedies`, `INFORMATION`).
     - Keep `review.assess()`'s conditional/negation/margin disagreement logic (`margin < 0.18 or lexical.argmax() != semantic.argmax()`) so ambiguous cases still set `needsReview = True`.
- **Verification:** Run sample clauses containing headings (`"3. Sharing information"`), warranty disclaimers (`"PROVIDED AS-IS"`), assignment clauses (`"you may not assign"`), and appeals (`"you may file an appeal"`) through `/api/v1/documents/analyze-text` and verify category + label accuracy.

### 1.2 Activate `_repeated_margin_lines()` & Soft-Hyphen Cleanup in `PdfParser`
- **Problem:** `PdfParser` in `backend/app/services/document_parser.py` defines `_repeated_margin_lines(pages)` (line 32) but **never calls it**. Running PDF headers and footers (e.g., `"Acme Privacy Policy | Confidential"`, `"Page 4 of 22"`) remain in `extractedText` and get classified as policy clauses. Line-wrapped hyphenated words (`"arbitra-\ntion"`) also stay split across lines, breaking TF-IDF and WordPiece tokens.
- **Exact Steps:**
  1. Collect raw per-page strings `(page_number, page_text, used_ocr)` first before joining into `text_parts`.
  2. Call `repeated = _repeated_margin_lines(...)` across extracted pages; strip matching top/bottom lines from each page **before** computing `page_ranges` and joining `text_parts` (so source character offsets stay 100% synchronized with `extractedText` returned to the frontend).
  3. Add a `ParsedDocument(text, page_ranges, warnings)` dataclass and implement `parse_with_details()` on `PdfParser`, `DocxParser`, and `TxtParser` (note: `backend/app/api/routes/analysis.py` already checks `hasattr(parser, "parse_with_details")`!).
  4. When OCR runs, emit a clean extraction warning (e.g., `"Local OCR was used on pages 2, 3; verify scanned wording."`), and if a scanned PDF exceeds 10 image pages, allow either capping cleanly with a warning or rejecting clearly based on config.
  5. Join hyphenated word breaks at PDF line endings (`re.sub(r"([A-Za-z])-\n([a-z])", r"\1\2", page_text)`) when safe, and normalize Unicode soft hyphens (`\u00ad`).
- **Verification:** Upload a multi-page PDF with repeating headers/footers and verify headers no longer appear as clauses and all `startOffset`/`endOffset` slices match `extractedText` character-for-character.

### 1.3 Surface `overallAssessment` & Warnings Banner in `ReviewPage`
- **Problem:** `RiskAggregator` (`backend/app/services/risk_aggregator.py`) computes `overallAssessment`, percentages, and `warnings`, and `frontend/src/lib/api.js` preserves them, yet `ReviewPage.jsx` never renders `overallAssessment` or surfaces non-fatal `warnings` prominently.
- **Exact Steps:**
  1. Display `documentData.overallAssessment` as a concise one-line summary beneath the title in `.mg-header` on `/results`.
  2. If `documentData.warnings` contains non-metadata extraction warnings (e.g., OCR notice or non-English warning), render a dismissible amber notice strip above the manuscript sheet so reviewers notice it immediately without opening `Model details`.

---

## Phase 2: Document Parsing & Clause Segmentation Fidelity

A clause classifier is only as accurate as the text spans handed to it. Real Terms of Service fail most often at segmentation boundaries.

### 2.1 Abbreviation-Aware & Section-Safe Splitting (`clause_segmenter.py`)
- **Problem:** `ClauseSegmenter._sentence_end` splits on *any* `[.!?]` followed by whitespace and `[A-Z0-9]`. This breaks sentences mid-clause on `"U.S."`, `"U.K."`, `"E.U."`, `"Inc."`, `"Ltd."`, `"Corp."`, `"e.g."`, `"i.e."`, `"etc."`, `"No."`, `"Art."`, `"Sec."`, `"v."`, and `"Section 4.2."`. Broken fragments lose their verb or negation and get mislabeled.
- **Exact Steps:**
  1. Replace the raw regex lookbehind with a two-pass splitter or negative-lookbehind/protected-token boundary detector that ignores common legal/business abbreviations (`Inc.`, `Corp.`, `Ltd.`, `LLC.`, `U.S.`, `E.U.`, `e.g.`, `i.e.`, `et al.`, `Art.`, `Sec.`, `No.`, `v.`, `vs.`, `Dr.`, `Mr.`, `Ms.`) and decimal section references (`Section 4.2`, `1.1(a)`).
  2. Keep exact character offsets (`start_offset`, `end_offset`) strictly against the **unmodified** `extractedText` string.
  3. Add unit tests specifically for abbreviation edge cases (e.g., `"Under Art. 6 of the GDPR, Inc. partners may..."` stays one clause).

### 2.2 Lead-In Context Inheritance for Bulleted & Lettered Lists
- **Problem:** Policies frequently structure key clauses as a lead-in stem followed by bullets:
  > *"We may share your personal information with third parties:"*
  > - *"for targeted advertising and cross-context measurement;"*
  > - *"when required by subpoena or law enforcement."*
  When `ClauseSegmenter` strips the bullet marker and passes `"for targeted advertising..."` alone to `Predictor`, the model lacks `"We may share your personal information"` and often predicts `Neutral`.
- **Exact Steps:**
  1. Extend `Clause` dataclass in `clause_segmenter.py` with an optional `context_prefix: Optional[str] = None` field.
  2. Track when a sentence/paragraph ends with `:` (colon) and is followed by indented, bulleted (`-`, `*`, `•`, `▪`), or lettered/numbered sub-items (`(a)`, `(i)`, `1.`). Attach the colon stem as `context_prefix` for each sub-clause in that list until a blank line or new non-list paragraph resets it.
  3. In `Predictor.predict()`, score `f"{clause.context_prefix} {clause.text}"` for both TF-IDF and MiniLM, while returning `clause.text`, `startOffset`, and `endOffset` unchanged so frontend highlighting stays exact.
  4. When `context_prefix` is used, note it in the explanation if helpful (or preserve clean category hints).

### 2.3 DOCX Table & List Extraction (`DocxParser`)
- **Problem:** `DocxParser.parse()` currently only reads `[p.text for p in doc.paragraphs if p.text.strip()]`. Policies exported to `.docx` routinely place cookie tables, data categories, retention periods, and sub-processor disclosures inside `doc.tables`, which are silently lost.
- **Exact Steps:**
  1. Iterate document body elements in **true document order** (paragraphs and tables interleaved via `doc.element.body`) so table clauses appear in their real section context rather than appended out of order.
  2. Format table rows cleanly (`"Cell 1 — Cell 2 — Cell 3"` or newline-separated sentences) and skip empty cells/duplicate merged cells.
  3. Enforce `max_chars` incrementally during extraction.

### 2.4 Live Webpage / URL Policy Fetching (Optional High-Value UX Feature)
- **Problem:** Most real users want to check a policy from a link (`https://example.com/privacy`) instead of saving a webpage as PDF or manually copying 15 pages of text.
- **Exact Steps:**
  1. Add `POST /api/v1/documents/analyze-url` accepting `{ url: HttpUrl }`.
  2. **Strict SSRF protection (mandatory):** Resolve DNS before connecting; reject private, loopback, link-local, multicast, and reserved IPs (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `::1`, `fc00::/7`); allow only `http`/`https` ports `80`/`443`; disable blind redirects or re-validate every redirect target; cap response size (e.g., 5 MB) and timeout (10s).
  3. Extract readable text cleanly (strip `<nav>`, `<header>`, `<footer>`, `<script>`, `<style>`, cookie-banner boilerplate; prefer `<main>` or `<article>`), then pass to `_run_analysis()`.
  4. Add a third **"Paste URL"** tab to `frontend/src/pages/AnalyzePage.jsx` with clear error messages for blocked/JS-rendered pages (suggesting copy-paste fallback when a site blocks bots or requires JS rendering).

---

## Phase 3: ML Classification & Scoring Precision

Current pipeline runs `LinearSVC` TF-IDF (`linear-svc-primary-v2`) + quantized `all-MiniLM-L6-v2` (`semantic-v1`) combined via a fixed heuristic margin (`margin < 0.18`).

### 3.1 Sliding-Window Pooling for Long Clauses (`semantic.py`)
- **Problem:** `wordpieces()` in `backend/app/ml/semantic.py` hard-truncates at `255` WordPiece tokens (~180 words). Long legal paragraphs regularly put critical exceptions (`"...unless you submit a written opt-out within 30 days"`) at the very end—so MiniLM never sees them.
- **Exact Steps:**
  1. In `embed(texts)` (`semantic.py`), when a clause's token list exceeds `254` tokens (excluding `[CLS]`/`[SEP]`), split into overlapping windows of `254` tokens with a stride of `192` tokens.
  2. Batch all windows across `encoder.onnx`, L2-normalize each window embedding, average the window vectors per clause, and L2-normalize the final clause vector.
  3. Keep batching sorted by sequence length for CPU speed; verify output shape remains `(len(texts), 384)`.

### 3.2 Trailing Qualifier & Consent Detection (`review.py`)
- **Problem:** `review.py` checks negation only in the 32 characters immediately preceding a keyword match (`before = value[:match.start()]`). Phrases like *"We may share your data with third parties **only with your explicit opt-in consent**"* or *"Fees are non-refundable **except where required by applicable law**"* get pushed to `Risky` without nuance, or miss trailing opt-in conditions.
- **Exact Steps:**
  1. Inspect a window *both* before and after the match (`after = value[match.end():match.end() + 90]`) for opt-in / user-consent / statutory-exception qualifiers (`with your (?:explicit |prior )?consent`, `only if you opt in`, `unless prohibited by law`).
  2. When a trailing exception softens an adverse term, keep the risk topic visible, set `needsReview = True`, and tailor the explanation (`"Adverse rule with an exception or consent condition — check how it applies."`).
  3. Fix the existing bug where `review.py` forces `needsReview = True` unconditionally on every rule match in the `else` branch (line 74)—high-confidence unambiguous risk matches (e.g., `"binding arbitration"` with no exception) shouldn't crowd the `Needs review` queue, so `Review` stays genuinely focused on **uncertain or qualified** clauses.

### 3.3 Calibrated Fusion Classifier (Replacing Fixed `0.18` Margin Heuristic)
- **Problem:** `LinearSVC` outputs uncalibrated decision margins, and `semantic-v1` only intervenes when `margin < 0.18` and `semantic[1] > 0`. Neither model outputs true probabilities, and lexical false positives on unseen phrasing aren't corrected by semantic context when `margin >= 0.18`.
- **Exact Steps (offline training + runtime deployment):**
  1. Train a lightweight 6-feature meta-classifier (e.g., `LogisticRegression(class_weight="balanced")` or `CalibratedClassifierCV`) taking `[lex_neutral, lex_risky, lex_safe, sem_neutral, sem_risky, sem_safe]` on out-of-fold validation splits of your benchmark dataset + annotated full-document review clauses.
  2. Package the fitted fusion weights + calibration parameters into `models/releases/hybrid-v2/` with SHA-256 verification in `model_loader.py`.
  3. Expose an optional calibrated `confidence` score (`0.0–1.0`, or `"High" / "Moderate" / "Low"`) in `ClauseResponse` and show `"Low confidence"` automatically when `max(probs) < 0.60` or `p_top1 - p_top2 < 0.15`.

### 3.4 English Language Guardrail (`analysis.py`)
- **Problem:** Both `linear-svc-primary-v2` and `semantic-v1` (English WordPiece) are English-only, yet uploading a French, German, or Spanish policy produces silent predictions rather than a clear warning.
- **Exact Steps:**
  1. Add a lightweight, zero-dependency language heuristic in `backend/app/utils/text.py` (checking proportion of Latin letters + common English function words like `the`, `and`, `of`, `to`, `you`, `we`, `your`, `our`, `or`, `in` across extracted text).
  2. If non-English text is detected, append a clear warning to `warnings` in `AnalysisResponse` (`"This document appears to be non-English; TermsGuard models are trained on English policies only."`) so the frontend displays it prominently.

### 3.5 Next-Level Model Upgrade Path (Full-Policy Fine-Tuned Encoder)
- **Context:** Classical TF-IDF + frozen MiniLM (`all-MiniLM-L6-v2` with a linear head) is fast (~100 ms/doc on CPU) and easy to audit, but struggles with subtle multi-clause legal drafting, domain-specific vocabulary (`"indemnify"`, `"severability"`, `"equitable relief"`), and full-policy boilerplate vs. ToS;DR short sentences.
- **Upgrade Path (when training data/compute is available):**
  1. Fine-tune a compact transformer (`microsoft/deberta-v3-xsmall`, `BAAI/bge-small-en-v1.5`, or `nlpaueb/legal-bert-small-uncased`) end-to-end on combined ToS;DR + curated full-document clause annotations (including surrounding section/preceding-sentence context).
  2. Export to INT8 quantized ONNX (`encoder.onnx`) so it drops directly into `backend/app/ml/` with **zero PyTorch runtime dependency** and keeps Docker images slim.
  3. Benchmark against `linear-svc-primary-v2` on held-out real full documents (measuring Risky F1, Risky recall, and false-positive rate on headings/neutral boilerplate) before promoting.

---

## Phase 4: Frontend Polish, Calibration & User Feedback Loop

### 4.1 Surface Document-Level Insights & Keyboard Accessibility
- **Exact Steps:**
  1. Show `overallAssessment` cleanly in `ReviewPage.jsx` header and render actionable extraction `warnings` (OCR notice, non-English warning) at the top of the sheet.
  2. Add a **Confidence / Why flagged** line inside Bertie's margin card once Phase 3.3 exposes calibrated confidence or rule triggers.
  3. Add a **`Copy clause`** action inside Bertie's margin card (helpful when users want to paste a risky clause into an email or legal inquiry).
  4. Verify focus restoration when closing `Find` (`Esc`), `Risk index`, and `Export` menus.

### 4.2 Turn User Overrides (`Your label`) into a Reusable Evaluation Set
- **Problem:** Reviewers can already correct predictions via `Your label` in `ReviewPage.jsx` and download CSV/JSON, which is great—but there's no quick way to isolate *only* the clauses they disagreed with for auditing model errors.
- **Exact Steps:**
  1. Add a **"Reviewed / Changed (N)"** filter option (or badge indicator) once the user overrides at least one clause, and add an **"Export corrections only (JSONL)"** option in the Export menu matching `{ text, section, predictedLabel, reviewerLabel, category }` for future model evaluation/retraining.

---

## Phase 5: Verification, Testing & Production Hardening

### 5.1 Rebuild a Lean Runtime Smoke & Regression Test Suite
- **Problem:** `backend/app/tests/` was removed during repo cleanup. Any change to `clause_segmenter.py`, `document_parser.py`, `review.py`, or `analysis.py` currently has no automated safety net.
- **Exact Steps:**
  1. Create a lightweight, fast runtime test suite (`backend/tests/`) using `pytest` + FastAPI `TestClient` (already listed in `backend/requirements.txt`) covering:
     - `/api/v1/health` and `/api/v1/live` readiness checks.
     - `/api/v1/documents/analyze-text` schema validation, `overallAssessment`, and `startOffset`/`endOffset` exact round-trip slicing (`extractedText[start:end] == clause.text`).
     - Abbreviation & bullet-list segmentation edge cases (`U.S.`, `Inc.`, `e.g.`, colon-list inheritance).
     - `PdfParser`, `DocxParser` (paragraphs + tables), and `TxtParser` (UTF-8 + CP1252 + size limits + encrypted/corrupt rejection).
     - `policy_signals` + `review.assess` regression fixtures (negations, trailing exceptions, warranty exclusions, data sales, arbitration, headings).
  2. Add a frontend build & smoke check (`npm run build` + route render check across `/`, `/example`, `/analyze`, `/research`, `/about`, `/results`).

### 5.2 Deployment & Security Hygiene
- **Exact Steps:**
  1. **Nginx API proxy (`frontend/nginx.conf`):** Optional `/api/` reverse-proxy block to `http://backend:8000` plus `client_max_body_size 12m;` so Docker deployments can serve frontend + API on one origin without CORS issues.
  2. **Environment configuration:** Document `CORS_ORIGINS_STR`, `MODEL_DIR`, `MAX_CONCURRENT_ANALYSES`, and `ANALYSIS_TIMEOUT_SECONDS` for production hosting (e.g., matching deployed domain instead of `localhost:3000`).
  3. **Rate limiting / abuse protection:** Add lightweight IP/concurrency rate limiting on `/api/v1/documents/analyze*` and `/analyze-url` if exposed publicly so CPU-bound OCR/ONNX requests cannot be flooded.
  4. **Real-policy QA benchmark:** Test end-to-end across 5–10 real public policies (e.g., note-taking, social, cloud, AI, e-commerce apps in PDF, DOCX, and pasted text) across desktop (`1440×900`), tablet (`768×1024`), and mobile (`390×844`) viewports with Chrome DevTools QA.

---

## Execution Order Summary

| Priority | Phase | Goal | Key Files |
| :--- | :--- | :--- | :--- |
| **P0** | Phase 1 | Wire `policy_signals.py`, enable `_repeated_margin_lines()`, show `overallAssessment` & warnings | `predictor.py`, `review.py`, `policy_signals.py`, `document_parser.py`, `ReviewPage.jsx` |
| **P1** | Phase 2 | Fix abbreviation splitting, bullet lead-in inheritance, DOCX tables, soft hyphens | `clause_segmenter.py`, `document_parser.py`, `predictor.py` |
| **P1** | Phase 3 | Sliding-window 256+ token MiniLM pooling, trailing exceptions, English guard, calibrated fusion | `semantic.py`, `review.py`, `analysis.py`, `model_loader.py` |
| **P2** | Phase 2.4 & 4 | SSRF-safe URL policy fetcher, copy-clause button, corrections-only export | `analysis.py`, `AnalyzePage.jsx`, `ReviewPage.jsx` |
| **P2** | Phase 5 | Restore fast `pytest` regression suite, Nginx proxy config, rate limiting, real-policy QA | `backend/tests/`, `frontend/nginx.conf`, `backend/app/main.py` |
