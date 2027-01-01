# TermsGuard

[Try the live demo](https://tos-risk-flagging.vercel.app/)

[Watch the launch video](marketing/launch-video.mp4)

Clause-level screening for Terms of Service and Privacy Policies, with every prediction kept inside its original wording.

TermsGuard extracts text from English-language PDF, DOCX, and TXT policies, splits the document into offset-tracked clauses, and classifies each clause as **Safe**, **Neutral**, or **Risky** using a local hybrid machine-learning engine. It is an educational screening tool—not legal advice—and missing a Risky flag never guarantees a document is harmless.

![TermsGuard home page showing interactive clause markup and Bertie](screenshots/home.png)

---

## Walkthrough

### 1. Upload or paste a policy (`/analyze`)

Bring a PDF, DOCX, or TXT file (up to 10 MB / 200 PDF pages), or paste raw policy text directly (up to 2,000,000 characters). For scanned or image-only PDF pages, local RapidOCR attempts up to 10 pages per upload. The upload desk checks `/api/v1/health` automatically so you know the local inference engine is ready before submitting.

![Document intake page with live engine status and upload form](screenshots/analyze.png)

### 2. Read & inspect clauses in context (`/example` & `/results`)

Instead of hiding text behind summary scores, TermsGuard presents the full policy as a readable document sheet with a live **margin companion (Bertie)**:

- **In-place ink markup:** Risky wording is marked with a wavy crimson underline, Safe rights with a clean emerald underline, and uncertain clauses (`Needs review`) with an amber dotted underline and `?` marker.
- **Gliding margin card:** Select any sentence (or step through with `J` / `K`) to see Bertie's reaction, topic category, explanation, and a `Your label` override selector.
- **Fast navigation on long policies:** Use the collapsible **Risk index** (grouped by topic), proportional **story ribbon**, inline **Find** bar (`/`), label filters, and **CSV / JSON / PDF export**.

![Interactive review workbench showing highlighted policy text and margin notes](screenshots/review-sample.png)

### 3. Inspect model benchmarks & pipeline (`/research` & `/about`)

- **How it works (`/about`):** Breaks down the four-stage local pipeline (text extraction + OCR, offset segmentation, dual TF-IDF + MiniLM scoring, and 12 auditable topic rules) alongside privacy details and limits.
- **Research (`/research`):** Compares the eight classical classifiers evaluated on fixed unseen-service and duplicate-aware validation splits via a ranked dot plot of Validation Macro F1 vs. Risky Recall.

| Model benchmarks (`/research`) | How it works (`/about`) |
| --- | --- |
| ![Model benchmarks ranked dot plot](screenshots/research.png) | ![How TermsGuard works and label definitions](screenshots/how-it-works.png) |

---

## How the screening engine works

Every clause is scored locally with zero third-party LLM calls:

1. **Lexical branch (`linear-svc-primary-v2`):** Word unigram and bigram TF-IDF vectorizer + class-weighted `LinearSVC`.
2. **Semantic branch (`semantic-v1`):** Quantized ONNX `all-MiniLM-L6-v2` encoder (first 256 tokens) paired with a balanced linear classifier.
3. **Auditable rules & review queue:** Targeted checks scan 12 high-stakes topics (data sales, account access, auto-renewal, refunds, dispute resolution, liability, indemnity, content rights, term changes, retention, fee changes, and model training). Disagreements between branches, narrow margins, long clauses (`> 700` chars), and follow-up qualifiers (*except*, *unless*, *however*, *subject to*) are automatically flagged as **Needs review**.

---

## Project structure

```text
.
├── backend/                  FastAPI application, parser, OCR, and hybrid predictor
│   ├── app/
│   │   ├── api/routes/       /api/v1/health, /api/v1/live, /api/v1/documents/*
│   │   ├── core/             Pydantic settings & upload limits
│   │   ├── ml/               Checksum-verified joblib + ONNX model loaders
│   │   ├── models/           Request/response schemas
│   │   ├── services/         PDF/DOCX/TXT extraction, RapidOCR, segmenter, rules
│   │   └── utils/            Text normalization helpers
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/                 React 19 + Vite 7 web application
│   ├── public/               Bertie SVG favicon
│   ├── src/
│   │   ├── components/       Animated Bertie mascot
│   │   ├── lib/              API client + benchmark comparison data
│   │   └── pages/            Home, Analyze, Results, ReviewPage, Research, About
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
├── models/releases/
│   ├── linear-svc-primary-v2/   Frozen TF-IDF + LinearSVC baseline artifacts
│   └── semantic-v1/             ONNX MiniLM encoder, tokenizer, and classifier weights
├── screenshots/              UI screenshots referenced in this README
└── docker-compose.yml        Full-stack container setup
```

---

## How to run the servers

### Option 1: Local development (PowerShell)

**Prerequisites:** Python 3.11+ (using the existing `.venv` or a fresh virtual environment) and Node.js 22+.

#### 1. Start the Backend (FastAPI on port `8000`)

From the repository root:

```powershell
# Activate the existing virtual environment (or create one with: py -3.12 -m venv .venv)
.\.venv\env\Scripts\Activate.ps1

# Install dependencies if setting up a fresh environment
# python -m pip install -r backend/requirements.txt

cd backend
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Verify the API and model readiness at:
- Health check: `http://127.0.0.1:8000/api/v1/health`
- Interactive API docs: `http://127.0.0.1:8000/docs`

#### 2. Start the Frontend (Vite on port `3000`)

In a second terminal from the repository root:

```powershell
cd frontend
npm ci          # first run only
npm run dev
```

Open `http://127.0.0.1:3000` in your browser. By default the frontend calls `http://localhost:8000`; set `VITE_API_URL` in `frontend/.env.local` if the backend runs on another host or port.

---

### Option 2: Docker Compose

Run both services together with production builds:

```powershell
docker compose up --build
```

- Frontend: `http://localhost:3000`
- Backend: `http://localhost:8000` (`http://localhost:8000/api/v1/health`)

---

## Quick smoke test

1. Open `http://127.0.0.1:3000/analyze` and confirm the green **Engine ready** indicator appears.
2. Switch to **Paste text** and submit a short sample:
   > You can export your notes from Settings at any time. We may change these terms at any time without notice. We use session cookies to keep you signed in.
3. Verify the review sheet highlights clauses in place, Bertie updates in the margin as you click sentences, and **Export** downloads CSV or JSON cleanly.

---

## Privacy & limitations

- Uploaded documents are held in temporary server storage only while analysis runs and deleted immediately afterward.
- No server-side analysis history is persisted; results stay in the browser tab's `sessionStorage` until cleared or closed.
- Predictions reflect patterns learned from English case-derived policy clauses and may miss exceptions or context across sections. Always read the complete agreement before making legal decisions.
