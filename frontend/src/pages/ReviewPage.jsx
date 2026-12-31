import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FiAlertTriangle,
  FiArrowDown,
  FiArrowUp,
  FiCheck,
  FiCopy,
  FiCrosshair,
  FiDownload,
  FiList,
  FiSearch,
  FiTrash2,
  FiX,
} from "react-icons/fi";
import Bertie from "../components/Bertie";
import "./ReviewPage.css";

// Illustrative sample shown on /example — mirrors real hybrid output
const SAMPLE_DOCUMENT = {
  filename: "example-policy.txt",
  title: "Privacy policy",
  overallAssessment:
    "A moderate number of clauses were flagged as risky. Consider reviewing these clauses carefully.",
  sections: [
    {
      heading: "1. About this policy",
      clauses: [
        {
          id: "c1",
          label: "Neutral",
          category: "Information",
          explanation:
            "Describes scope and background without creating a specific right or obligation.",
          needsReview: false,
          text: "This policy describes how Example Service handles information when you use our website.",
        },
      ],
    },
    {
      heading: "2. Information we collect",
      clauses: [
        {
          id: "c2",
          label: "Neutral",
          category: "Model prediction",
          explanation:
            "Both classifiers treat routine account sign-up fields as standard operational language.",
          needsReview: false,
          text: "We collect the account details you provide, including your name and email address.",
        },
        {
          id: "c3",
          label: "Neutral",
          category: "Model prediction",
          explanation:
            "Standard telemetry collection; check the retention section for how long logs are stored.",
          needsReview: false,
          text: "We collect device and usage information to operate the service and understand how it is used.",
        },
      ],
    },
    {
      heading: "3. Sharing information",
      clauses: [
        {
          id: "c4",
          label: "Safe",
          category: "Data sales",
          explanation:
            "The wording explicitly rules out selling data. Read the following qualification.",
          needsReview: true,
          text: "We do not sell your personal information.",
        },
        {
          id: "c5",
          label: "Risky",
          category: "Data sharing",
          explanation:
            "Qualifier introduces third-party ad sharing that narrows the preceding promise.",
          needsReview: true,
          text: "However, we may share your browsing activity and identifiers with advertising partners for targeted promotions.",
        },
        {
          id: "c6",
          label: "Neutral",
          category: "Model prediction",
          explanation:
            "Routine infrastructure and vendor disclosure.",
          needsReview: false,
          text: "We also use service providers to support hosting, analytics, and customer support.",
        },
      ],
    },
    {
      heading: "4. Your choices",
      clauses: [
        {
          id: "c7",
          label: "Safe",
          category: "User control",
          explanation:
            "Gives you a clear choice to delete your account and associated data.",
          needsReview: false,
          text: "You can request deletion of your account and associated personal information.",
        },
        {
          id: "c8",
          label: "Safe",
          category: "User control",
          explanation:
            "Provides a direct opt-out link for marketing communications.",
          needsReview: false,
          text: "You may opt out of marketing emails through the unsubscribe link in each message.",
        },
      ],
    },
    {
      heading: "5. Changes to this policy",
      clauses: [
        {
          id: "c9",
          label: "Risky",
          category: "Changes",
          explanation:
            "Check whether changes can take effect without individual notice or an opt-out window.",
          needsReview: true,
          text: "We may change these terms at any time without notifying you individually.",
        },
      ],
    },
    {
      heading: "6. Dispute resolution",
      clauses: [
        {
          id: "c10",
          label: "Risky",
          category: "Dispute resolution",
          explanation:
            "Check restrictions on court proceedings and collective claims.",
          needsReview: false,
          text: "Disputes must be resolved through binding arbitration rather than a court trial.",
        },
      ],
    },
    {
      heading: "7. Contact us",
      clauses: [
        {
          id: "c11",
          label: "Neutral",
          category: "Contact details",
          explanation:
            "Provides a support contact path for policy questions.",
          needsReview: false,
          text: "Contact our support team if you have questions about this policy.",
        },
      ],
    },
  ],
};

const LABELS = ["All", "Risky", "Neutral", "Safe"];
const MAX_RIBBON_BUCKETS = 28;

const BERTIE_NOTES = {
  Risky: {
    short: "Flagged wording",
    line: "Read this line twice — there may be a catch hiding in plain sight.",
  },
  Neutral: {
    short: "Routine clause",
    line: "Standard operational wording. Worth skimming if later terms reference it.",
  },
  Safe: {
    short: "User control",
    line: "Gives you a clear exit or choice. Refreshingly straightforward.",
  },
};

function flattenClauses(sections) {
  return sections.flatMap((section) =>
    section.clauses.map((clause) => ({
      ...clause,
      section: section.heading,
    })),
  );
}

function segmentSource(text, clauses) {
  if (!text) return [];
  const ordered = [...clauses]
    .filter(
      (clause) =>
        Number.isInteger(clause.startOffset) &&
        Number.isInteger(clause.endOffset) &&
        clause.startOffset >= 0 &&
        clause.endOffset > clause.startOffset &&
        clause.endOffset <= text.length,
    )
    .sort((left, right) => left.startOffset - right.startOffset || left.endOffset - right.endOffset);

  const segments = [];
  let cursor = 0;
  for (const clause of ordered) {
    if (clause.startOffset < cursor) continue;
    if (clause.startOffset > cursor) {
      segments.push({ start: cursor, end: clause.startOffset, clause: null });
    }
    segments.push({ start: clause.startOffset, end: clause.endOffset, clause });
    cursor = clause.endOffset;
  }
  if (cursor < text.length) {
    segments.push({ start: cursor, end: text.length, clause: null });
  }
  return segments;
}

function downloadFile(filename, contents, type) {
  const blob = new Blob([contents], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function ReviewPage({
  documentData = SAMPLE_DOCUMENT,
  illustrative = documentData === SAMPLE_DOCUMENT,
  onNewAnalysis,
  onClear,
}) {
  const clauses = useMemo(
    () =>
      documentData.clauses?.length
        ? documentData.clauses
        : flattenClauses(documentData.sections ?? []),
    [documentData.clauses, documentData.sections],
  );

  const sourceSegments = useMemo(
    () =>
      !illustrative && documentData.extractedText
        ? segmentSource(documentData.extractedText, clauses)
        : [],
    [clauses, documentData.extractedText, illustrative],
  );

  const [selectedId, setSelectedId] = useState(() => {
    const firstRisky = clauses.find((item) => item.label === "Risky");
    return firstRisky?.id ?? clauses[0]?.id ?? null;
  });
  const [corrections, setCorrections] = useState({});
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [indexOpen, setIndexOpen] = useState(false);
  const [showHighlights, setShowHighlights] = useState(true);
  const [fontSize, setFontSize] = useState(18);
  const [exportOpen, setExportOpen] = useState(false);
  const [warningsDismissed, setWarningsDismissed] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [noteTop, setNoteTop] = useState(0);
  const [offscreenDir, setOffscreenDir] = useState(null); // 'above' | 'below' | null

  const spreadRef = useRef(null);
  const marginCardRef = useRef(null);
  const exportRef = useRef(null);
  const exportBtnRef = useRef(null);
  const findBtnRef = useRef(null);
  const indexBtnRef = useRef(null);
  const searchInputRef = useRef(null);
  const copyTimerRef = useRef(null);

  useEffect(() => () => {
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
  }, []);

  const counts = useMemo(
    () =>
      clauses.reduce(
        (result, clause) => {
          result[clause.label] = (result[clause.label] ?? 0) + 1;
          return result;
        },
        { Risky: 0, Neutral: 0, Safe: 0 },
      ),
    [clauses],
  );

  const reviewCount = useMemo(
    () => clauses.filter((clause) => clause.needsReview).length,
    [clauses],
  );

  const reviewedCount = useMemo(
    () => Object.values(corrections).filter(Boolean).length,
    [corrections],
  );

  const matchingIds = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return new Set(
      clauses
        .filter((clause) => {
          const matchesLabel =
            filter === "All" ||
            clause.label === filter ||
            (filter === "Review" && clause.needsReview) ||
            (filter === "Reviewed" && Boolean(corrections[clause.id]));
          const matchesText =
            !normalizedQuery ||
            `${clause.text} ${clause.section ?? ""} ${clause.category ?? ""}`
              .toLowerCase()
              .includes(normalizedQuery);
          return matchesLabel && matchesText;
        })
        .map((clause) => clause.id),
    );
  }, [clauses, filter, query, corrections]);

  const orderedMatches = useMemo(
    () => clauses.filter((clause) => matchingIds.has(clause.id)),
    [clauses, matchingIds],
  );

  const riskIndexGroups = useMemo(() => {
    const groups = new Map();
    clauses.forEach((clause, idx) => {
      if (clause.label !== "Risky" && !clause.needsReview) return;
      const topic =
        clause.category && clause.category !== "Model prediction"
          ? clause.category
          : clause.section || "Flagged wording";
      if (!groups.has(topic)) groups.set(topic, []);
      groups.get(topic).push({ ...clause, lineNum: idx + 1 });
    });
    return Array.from(groups.entries());
  }, [clauses]);

  const riskIndexTotal = useMemo(
    () => riskIndexGroups.reduce((sum, [, items]) => sum + items.length, 0),
    [riskIndexGroups],
  );

  const ribbonBuckets = useMemo(() => {
    if (!clauses.length) return [];
    const bucketCount = Math.min(clauses.length, MAX_RIBBON_BUCKETS);
    const buckets = Array.from({ length: bucketCount }, (_, bIdx) => ({
      key: bIdx,
      clauses: [],
    }));
    clauses.forEach((clause, idx) => {
      const targetIdx = Math.min(
        bucketCount - 1,
        Math.floor((idx * bucketCount) / clauses.length),
      );
      buckets[targetIdx].clauses.push({ ...clause, lineNum: idx + 1 });
    });
    return buckets.map((bucket) => {
      const hasRisky = bucket.clauses.some((c) => c.label === "Risky");
      const hasReview = bucket.clauses.some((c) => c.needsReview);
      const hasSafe = bucket.clauses.some((c) => c.label === "Safe");
      const tone = hasRisky ? "risky" : hasReview ? "review" : hasSafe ? "safe" : "neutral";
      const targetClause =
        bucket.clauses.find((c) => c.label === "Risky") ||
        bucket.clauses.find((c) => c.needsReview) ||
        bucket.clauses[0];
      const containsSelected = bucket.clauses.some((c) => c.id === selectedId);
      const containsMatch = bucket.clauses.some((c) => matchingIds.has(c.id));
      const firstNum = bucket.clauses[0].lineNum;
      const lastNum = bucket.clauses[bucket.clauses.length - 1].lineNum;
      const flaggedCount = bucket.clauses.filter(
        (c) => c.label === "Risky" || c.needsReview,
      ).length;
      const title =
        firstNum === lastNum
          ? `Line ${firstNum}: ${targetClause.label}${targetClause.needsReview ? " (Needs review)" : ""}`
          : `Lines ${firstNum}–${lastNum}: ${flaggedCount ? `${flaggedCount} flagged` : `${bucket.clauses.length} clauses`}`;
      return {
        key: bucket.key,
        tone,
        targetId: targetClause.id,
        containsSelected,
        containsMatch,
        title,
      };
    });
  }, [clauses, selectedId, matchingIds]);

  const selectedClause = useMemo(
    () => clauses.find((item) => item.id === selectedId) ?? null,
    [clauses, selectedId],
  );

  const selectedIndex = useMemo(
    () => clauses.findIndex((item) => item.id === selectedId),
    [clauses, selectedId],
  );

  const matchPosition = useMemo(
    () => orderedMatches.findIndex((item) => item.id === selectedId),
    [orderedMatches, selectedId],
  );

  const isFiltering = filter !== "All" || query.trim().length > 0;

  // Keep Bertie physically anchored beside the selected clause (never pointing
  // at an unrelated paragraph), and separately track if that clause is offscreen.
  const measureAlignment = useCallback(() => {
    const spreadEl = spreadRef.current;
    const spanEl = selectedId ? document.getElementById(`source-${selectedId}`) : null;
    if (!spreadEl || !spanEl) return;

    const spreadRect = spreadEl.getBoundingClientRect();
    const spanRect = spanEl.getBoundingClientRect();
    const noteHeight = marginCardRef.current?.offsetHeight || 260;

    const rawTop = spanRect.top - spreadRect.top - 18;
    const maxSpreadTop = Math.max(0, spreadEl.scrollHeight - noteHeight);
    setNoteTop(Math.max(0, Math.min(rawTop, maxSpreadTop)));

    if (spanRect.bottom < 74) {
      setOffscreenDir("above");
    } else if (spanRect.top > window.innerHeight - 24) {
      setOffscreenDir("below");
    } else {
      setOffscreenDir(null);
    }
  }, [selectedId]);

  useEffect(() => {
    let rafId = 0;
    const schedule = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(measureAlignment);
    };

    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    document.fonts?.ready?.then(schedule).catch(() => {});

    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(rafId);
    };
  }, [measureAlignment, fontSize, filter, showHighlights, query, indexOpen]);

  const selectClause = useCallback((id, shouldScroll = false) => {
    setSelectedId(id);
    if (shouldScroll) {
      requestAnimationFrame(() => {
        document.getElementById(`source-${id}`)?.scrollIntoView({
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "auto"
            : "smooth",
          block: "center",
        });
      });
    }
  }, []);

  const stepMatch = useCallback(
    (direction) => {
      const list = orderedMatches.length ? orderedMatches : clauses;
      if (!list.length) return;
      const currentIdx = list.findIndex((item) => item.id === selectedId);
      const nextIdx =
        currentIdx < 0 ? 0 : (currentIdx + direction + list.length) % list.length;
      selectClause(list[nextIdx].id, true);
    },
    [orderedMatches, clauses, selectedId, selectClause],
  );

  const toggleFilter = useCallback(
    (next) => {
      setFilter((current) => {
        const target = current === next && next !== "All" ? "All" : next;
        if (target !== "All") {
          const first = clauses.find(
            (c) =>
              c.label === target ||
              (target === "Review" && c.needsReview) ||
              (target === "Reviewed" && Boolean(corrections[c.id])),
          );
          if (first) selectClause(first.id, true);
        }
        return target;
      });
    },
    [clauses, selectClause, corrections],
  );

  useEffect(() => {
    if (!exportOpen) return undefined;
    function onOutside(event) {
      if (!exportRef.current?.contains(event.target)) setExportOpen(false);
    }
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [exportOpen]);

  useEffect(() => {
    if (searchOpen) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [searchOpen]);

  useEffect(() => {
    function onKeyDown(event) {
      const tag = event.target?.tagName;
      if (event.key === "Escape") {
        if (exportOpen) {
          setExportOpen(false);
          requestAnimationFrame(() => exportBtnRef.current?.focus());
          return;
        }
        if (indexOpen) {
          setIndexOpen(false);
          requestAnimationFrame(() => indexBtnRef.current?.focus());
          return;
        }
        if (searchOpen && !query) {
          setSearchOpen(false);
          requestAnimationFrame(() => findBtnRef.current?.focus());
          return;
        }
        if (tag === "INPUT") event.target.blur();
        return;
      }
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "j" || event.key === "ArrowDown") {
        event.preventDefault();
        stepMatch(1);
      } else if (key === "k" || event.key === "ArrowUp") {
        event.preventDefault();
        stepMatch(-1);
      } else if (key === "h") {
        setShowHighlights((prev) => !prev);
      } else if (key === "r") {
        toggleFilter("Risky");
      } else if (key === "s") {
        toggleFilter("Safe");
      } else if (key === "a") {
        setFilter("All");
        setQuery("");
      } else if (key === "/") {
        event.preventDefault();
        setSearchOpen(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchOpen, indexOpen, exportOpen, query, stepMatch, toggleFilter]);

  function copyClauseText(clause) {
    if (!clause?.text || !navigator.clipboard?.writeText) return;
    navigator.clipboard.writeText(clause.text).then(() => {
      setCopiedId(clause.id);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedId(null), 1800);
    }).catch(() => {});
  }

  function exportCorrectionsJSONL() {
    const lines = clauses
      .filter((c) => Boolean(corrections[c.id]))
      .map((c) =>
        JSON.stringify({
          filename: documentData.filename,
          text: c.text,
          section: c.section || undefined,
          predictedLabel: c.label,
          reviewerLabel: corrections[c.id],
          category: c.category || undefined,
        }),
      );
    downloadFile(
      "termsguard-corrections.jsonl",
      lines.join("\n"),
      "application/x-ndjson;charset=utf-8",
    );
    setExportOpen(false);
  }

  function exportJSON() {
    downloadFile(
      "termsguard-clauses.json",
      JSON.stringify(
        {
          filename: documentData.filename,
          modelVersion: documentData.modelVersion,
          illustrative,
          notice: illustrative ? "Illustrative sample data; not model predictions." : undefined,
          clauses: clauses.map((c) => ({ ...c, reviewerLabel: corrections[c.id] || undefined })),
        },
        null,
        2,
      ),
      "application/json",
    );
    setExportOpen(false);
  }

  function exportCSV() {
    const quote = (value) => `"${String(value).replaceAll('"', '""')}"`;
    const rows = [
      ["id", "label", "section", "text", "category", "explanation", "needsReview", "reviewerLabel"],
      ...clauses.map(({ id, label, section, text, category, explanation, needsReview }) => [
        id,
        label,
        section,
        text,
        category ?? "",
        explanation ?? "",
        needsReview ?? "",
        corrections[id] || "",
      ]),
    ];
    const csv = [
      illustrative ? '"Illustrative sample data; not model predictions."' : "",
      ...rows.map((row) => row.map(quote).join(",")),
    ]
      .filter(Boolean)
      .join("\n");
    downloadFile("termsguard-clauses.csv", csv, "text/csv;charset=utf-8");
    setExportOpen(false);
  }

  const filterTabs = useMemo(() => {
    const tabs = [...LABELS];
    if (reviewCount > 0 || !illustrative) tabs.push("Review");
    if (reviewedCount > 0) tabs.push("Reviewed");
    return tabs;
  }, [reviewCount, reviewedCount, illustrative]);
  const activeMood = !orderedMatches.length
    ? "sleepy"
    : selectedClause
      ? selectedClause.label.toLowerCase()
      : "curious";

  // Surface document-level extraction/language notices prominently while keeping
  // static model-card caveats tucked under Model details.
  const docWarnings = useMemo(() => {
    const raw = documentData.warnings ?? [];
    return raw.filter(
      (msg) =>
        !/case-derived benchmark|calibrated probabilities|locked-test evaluation|A Risky prediction can be false/i.test(
          msg,
        ),
    );
  }, [documentData.warnings]);

  return (
    <main className="mg-page">
      <div className="mg-header-wrap">
        <div className="mg-header">
          <div className="mg-title-block">
            <div className="mg-fileline">
              <span>{documentData.filename ?? "Untitled policy"}</span>
              {illustrative && <span className="mg-sample-badge">Illustrative sample</span>}
            </div>
            <h1>{documentData.title ?? "Document review"}</h1>
            {documentData.overallAssessment && (
              <p className="mg-assessment">{documentData.overallAssessment}</p>
            )}
          </div>

          <div className="mg-header-actions">
            {riskIndexTotal > 0 && (
              <button
                ref={indexBtnRef}
                type="button"
                className={`mg-ghost-btn ${indexOpen ? "is-on" : ""}`}
                onClick={() => setIndexOpen((prev) => !prev)}
                aria-expanded={indexOpen}
              >
                <FiList aria-hidden="true" />
                <span>Risk index ({riskIndexTotal})</span>
              </button>
            )}

            <button
              ref={findBtnRef}
              type="button"
              className={`mg-ghost-btn ${searchOpen ? "is-on" : ""}`}
              onClick={() => setSearchOpen((prev) => !prev)}
              aria-expanded={searchOpen}
              aria-label="Search wording"
            >
              <FiSearch aria-hidden="true" />
              <span>Find</span>
            </button>

            <div className="mg-export-wrap" ref={exportRef}>
              <button
                ref={exportBtnRef}
                type="button"
                className="mg-ghost-btn"
                onClick={() => setExportOpen((prev) => !prev)}
                aria-expanded={exportOpen}
              >
                <FiDownload aria-hidden="true" />
                <span>Export</span>
              </button>
              {exportOpen && (
                <div className="mg-menu" role="menu">
                  <button role="menuitem" onClick={exportCSV}>Download CSV</button>
                  <button role="menuitem" onClick={exportJSON}>Download JSON</button>
                  {reviewedCount > 0 && (
                    <button role="menuitem" onClick={exportCorrectionsJSONL}>
                      Corrections ({reviewedCount}) JSONL
                    </button>
                  )}
                  <button
                    role="menuitem"
                    onClick={() => {
                      window.print();
                      setExportOpen(false);
                    }}
                  >
                    Print / Save PDF
                  </button>
                </div>
              )}
            </div>

            {onClear && (
              <button
                type="button"
                className="mg-ghost-btn mg-icon-only"
                onClick={onClear}
                aria-label="Clear results"
                title="Clear results"
              >
                <FiTrash2 aria-hidden="true" />
              </button>
            )}

            <button type="button" className="mg-primary-btn" onClick={onNewAnalysis}>
              Analyze another
            </button>
          </div>
        </div>

        {/* Inline Reading & Filter Bar — nothing floats over document text */}
        <div className="mg-filter-bar">
          <div className="mg-filter-tabs" role="tablist" aria-label="Highlight filter">
            {filterTabs.map((label) => {
              const count =
                label === "All"
                  ? clauses.length
                  : label === "Review"
                    ? reviewCount
                    : label === "Reviewed"
                      ? reviewedCount
                      : counts[label];
              return (
                <button
                  key={label}
                  type="button"
                  role="tab"
                  aria-selected={filter === label}
                  className={`mg-ftab mg-ftab-${label.toLowerCase()} ${
                    filter === label ? "is-active" : ""
                  }`}
                  onClick={() => toggleFilter(label)}
                >
                  {label !== "All" && <i aria-hidden="true" />}
                  {label}
                  <span>{count}</span>
                </button>
              );
            })}
          </div>

          <div className="mg-bar-right">
            <div className="mg-story-ribbon" aria-label="Clause map across the document">
              {ribbonBuckets.map((bucket) => (
                <button
                  key={`rib-${bucket.key}`}
                  type="button"
                  className={`mg-rib mg-rib-${bucket.tone} ${
                    bucket.containsSelected ? "is-current" : ""
                  } ${isFiltering && !bucket.containsMatch ? "is-dim" : ""}`}
                  style={{ flex: 1 }}
                  title={bucket.title}
                  aria-label={bucket.title}
                  onClick={() => selectClause(bucket.targetId, true)}
                />
              ))}
            </div>

            {/* Clean inline controls (Ink, Font Size, Step) — zero overlapping dock! */}
            <div className="mg-inline-tools">
              <div className="mg-step-pill">
                <button
                  type="button"
                  onClick={() => stepMatch(-1)}
                  aria-label="Previous matching clause"
                >
                  <FiArrowUp aria-hidden="true" />
                </button>
                <span aria-live="polite">
                  {matchPosition >= 0 ? matchPosition + 1 : "—"} / {orderedMatches.length || clauses.length}
                </span>
                <button
                  type="button"
                  onClick={() => stepMatch(1)}
                  aria-label="Next matching clause"
                >
                  <FiArrowDown aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                className={`mg-ink-toggle ${showHighlights ? "is-on" : ""}`}
                aria-pressed={showHighlights}
                onClick={() => setShowHighlights((prev) => !prev)}
              >
                {showHighlights ? "Ink on" : "Ink off"}
              </button>

              <div className="mg-size-pill" role="group" aria-label="Font size">
                <button
                  type="button"
                  onClick={() => setFontSize((size) => Math.max(15, size - 1))}
                  disabled={fontSize <= 15}
                  aria-label="Smaller text"
                >
                  A−
                </button>
                <button
                  type="button"
                  onClick={() => setFontSize((size) => Math.min(22, size + 1))}
                  disabled={fontSize >= 22}
                  aria-label="Larger text"
                >
                  A+
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Collapsible Risk Index */}
        {indexOpen && riskIndexGroups.length > 0 && (
          <section className="mg-risk-index" aria-label="Risk and review topic index">
            <div className="mg-risk-index-head">
              <strong>Jump to flagged topics ({riskIndexTotal})</strong>
              <button
                type="button"
                className="mg-find-close"
                onClick={() => setIndexOpen(false)}
                aria-label="Close risk index"
              >
                <FiX aria-hidden="true" />
              </button>
            </div>
            <div className="mg-risk-groups">
              {riskIndexGroups.map(([topic, items]) => (
                <div className="mg-risk-group" key={topic}>
                  <span className="mg-risk-topic">{topic}</span>
                  <div className="mg-risk-links">
                    {items.map((item) => (
                      <button
                        key={`idx-${item.id}`}
                        type="button"
                        className={`mg-risk-chip is-${item.label.toLowerCase()} ${
                          item.needsReview ? "is-review" : ""
                        } ${selectedId === item.id ? "is-current" : ""}`}
                        onClick={() => {
                          setFilter("All");
                          selectClause(item.id, true);
                        }}
                      >
                        <span>L{String(item.lineNum).padStart(2, "0")}</span>
                        {item.text.length > 64 ? `${item.text.slice(0, 64)}…` : item.text}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Expandable find strip */}
        {searchOpen && (
          <div className="mg-find-strip">
            <FiSearch aria-hidden="true" />
            <input
              ref={searchInputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Find a word or phrase inside this policy…"
              aria-label="Search policy text"
            />
            <span className="mg-find-count" aria-live="polite">
              {orderedMatches.length} {orderedMatches.length === 1 ? "match" : "matches"}
            </span>
            <button
              type="button"
              className="mg-find-close"
              aria-label="Close search"
              onClick={() => {
                setQuery("");
                setSearchOpen(false);
              }}
            >
              <FiX aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {!warningsDismissed && docWarnings.length > 0 && (
        <div className="mg-warning-strip" role="status">
          <FiAlertTriangle aria-hidden="true" />
          <div className="mg-warning-copy">
            {docWarnings.map((warning, index) => (
              <span key={index}>{warning}</span>
            ))}
          </div>
          <button
            type="button"
            className="mg-find-close"
            onClick={() => setWarningsDismissed(true)}
            aria-label="Dismiss document notices"
          >
            <FiX aria-hidden="true" />
          </button>
        </div>
      )}

      {isFiltering && orderedMatches.length === 0 && (
        <div className="mg-empty-banner" role="status">
          <Bertie mood="sleepy" size={62} trackCursor={false} interactive={false} />
          <div>
            <strong>Nothing matched that search.</strong>
            <p>Clear your filter or try a shorter phrase to light the text back up.</p>
          </div>
          <button
            type="button"
            className="mg-ghost-btn"
            onClick={() => {
              setQuery("");
              setFilter("All");
            }}
          >
            Show all clauses
          </button>
        </div>
      )}

      {/* OPEN ANNOTATED MANUSCRIPT + TRUTHFUL ANCHORED MARGIN */}
      <div
        className={`mg-spread ${showHighlights ? "has-ink" : "clean-ink"}`}
        ref={spreadRef}
      >
        <article className="mg-sheet">
          {!illustrative && documentData.extractedText ? (
            <div
              className="mg-raw-prose"
              style={{ fontSize: `${fontSize}px` }}
              aria-label={`Extracted text from ${documentData.filename ?? "document"}`}
            >
              {sourceSegments.map((segment, index) => {
                if (!segment.clause) {
                  return (
                    <span key={`plain-${segment.start}-${index}`}>
                      {documentData.extractedText.slice(segment.start, segment.end)}
                    </span>
                  );
                }
                const clause = segment.clause;
                const isSelected = selectedId === clause.id;
                const isDimmed = isFiltering && !matchingIds.has(clause.id);
                return (
                  <mark
                    key={`${segment.start}-${clause.id}`}
                    id={`source-${clause.id}`}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    aria-label={`Clause ${clause.id}, predicted ${clause.label}${clause.needsReview ? ", needs review" : ""}: ${clause.text}`}
                    className={`mg-span mg-tone-${clause.label.toLowerCase()} ${
                      clause.needsReview ? "is-review" : ""
                    } ${isSelected ? "is-selected" : ""} ${isDimmed ? "is-dim" : ""}`}
                    onClick={() => selectClause(clause.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        selectClause(clause.id);
                      }
                    }}
                  >
                    {documentData.extractedText.slice(segment.start, segment.end)}
                    {clause.needsReview && (
                      <sup className="mg-review-sup" title="Needs review">?</sup>
                    )}
                  </mark>
                );
              })}
            </div>
          ) : (
            (documentData.sections ?? []).map((section) => (
              <section className="mg-section" key={section.heading}>
                <h2>{section.heading}</h2>
                {section.clauses.map((clause) => {
                  const num = clauses.findIndex((item) => item.id === clause.id) + 1;
                  const isSelected = selectedId === clause.id;
                  const isDimmed = isFiltering && !matchingIds.has(clause.id);
                  const noteText = clause.explanation
                    ? `${clause.category && clause.category !== "Model prediction" ? `${clause.category} — ` : ""}${clause.explanation}`
                    : BERTIE_NOTES[clause.label].line;

                  return (
                    <div
                      className={`mg-clause-block mg-block-${clause.label.toLowerCase()} ${
                        clause.needsReview ? "is-review" : ""
                      } ${isSelected ? "is-selected" : ""} ${isDimmed ? "is-dim" : ""}`}
                      key={clause.id}
                    >
                      <span className="mg-margin-num" aria-hidden="true">
                        {String(num).padStart(2, "0")}
                        {clause.needsReview && <i className="mg-q-badge" title="Needs review">?</i>}
                      </span>
                      <button
                        type="button"
                        id={`source-${clause.id}`}
                        className={`mg-span mg-tone-${clause.label.toLowerCase()} ${
                          clause.needsReview ? "is-review" : ""
                        } ${isSelected ? "is-selected" : ""}`}
                        style={{ fontSize: `${fontSize}px` }}
                        aria-pressed={isSelected}
                        onClick={() => selectClause(clause.id)}
                      >
                        {clause.text}
                      </button>

                      {/* Mobile inline Tufte note */}
                      {isSelected && (
                        <div className={`mg-inline-note mg-note-${clause.label.toLowerCase()}`}>
                          <Bertie mood={activeMood} size={46} trackCursor={false} />
                          <div>
                            <div className="mg-note-head">
                              <strong>{corrections[clause.id] || clause.label}</strong>
                              <span>{clause.category || BERTIE_NOTES[clause.label].short}</span>
                              {clause.needsReview && (
                                <em className="mg-inline-review-tag">Needs review</em>
                              )}
                            </div>
                            <p>{noteText}</p>
                            <label className="mg-override">
                              <span>Your label</span>
                              <select
                                value={corrections[clause.id] || ""}
                                onChange={(event) =>
                                  setCorrections({
                                    ...corrections,
                                    [clause.id]: event.target.value,
                                  })
                                }
                              >
                                <option value="">Unreviewed</option>
                                {["Risky", "Neutral", "Safe"].map((name) => (
                                  <option key={name} value={name}>
                                    {name}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            ))
          )}

          <footer className="mg-colophon">
            <span>
              Educational screening, not legal advice. A missing Risky mark does not prove a
              policy is safe.
            </span>
            <span className="mg-colophon-keys">
              <kbd>J</kbd>/<kbd>K</kbd> step · <kbd>H</kbd> ink · <kbd>/</kbd> find
            </span>
            {!illustrative && (
              <details className="mg-model-details">
                <summary>Model details</summary>
                <div>
                  <span>Model: {documentData.modelVersion ?? "Unknown"}</span>
                  <span>Schema: {documentData.schemaVersion ?? "Unknown"}</span>
                  {documentData.warnings?.map((warning, index) => (
                    <span key={index}>{warning}</span>
                  ))}
                </div>
              </details>
            )}
          </footer>
        </article>

        {/* Living Right Margin — Bertie sits strictly beside the selected sentence */}
        <aside className="mg-margin" aria-label="Annotation margin">
          {selectedClause && offscreenDir && (
            <button
              type="button"
              className="mg-offscreen-beacon"
              onClick={() => selectClause(selectedClause.id, true)}
            >
              <FiCrosshair aria-hidden="true" />
              <span>
                Selected: Line {String(selectedIndex + 1).padStart(2, "0")} ({selectedClause.label})
                {offscreenDir === "above" ? " ↑" : " ↓"}
              </span>
            </button>
          )}

          {selectedClause && (
            <div
              ref={marginCardRef}
              className={`mg-sidenote mg-note-${selectedClause.label.toLowerCase()}`}
              style={{ transform: `translateY(${noteTop}px)` }}
            >
              <span className="mg-connector" aria-hidden="true" />
              <div className="mg-sidenote-bird">
                <Bertie mood={activeMood} size={74} trackCursor />
                <div className="mg-sidenote-title">
                  <span className={`mg-verdict mg-verdict-${selectedClause.label.toLowerCase()}`}>
                    {corrections[selectedClause.id] || selectedClause.label}
                  </span>
                  <span className="mg-verdict-meta">
                    Line {String(selectedIndex + 1).padStart(2, "0")}
                    {selectedClause.pageStart ? ` · p. ${selectedClause.pageStart}` : ""}
                  </span>
                </div>
                <button
                  type="button"
                  className={`mg-copy-btn ${copiedId === selectedClause.id ? "is-copied" : ""}`}
                  onClick={() => copyClauseText(selectedClause)}
                  aria-label="Copy clause wording"
                  title="Copy clause wording"
                >
                  {copiedId === selectedClause.id ? (
                    <FiCheck aria-hidden="true" />
                  ) : (
                    <FiCopy aria-hidden="true" />
                  )}
                </button>
              </div>

              <p className="mg-sidenote-body">
                {selectedClause.explanation
                  ? `${selectedClause.category && selectedClause.category !== "Model prediction" ? `${selectedClause.category} — ` : ""}${selectedClause.explanation}`
                  : BERTIE_NOTES[selectedClause.label].line}
              </p>

              {selectedClause.needsReview && (
                <span className="mg-review-pill">Needs review — read surrounding wording</span>
              )}

              {selectedClause.section && (
                <div className="mg-sidenote-section">{selectedClause.section}</div>
              )}

              <label className="mg-override">
                <span>Your label</span>
                <select
                  value={corrections[selectedClause.id] || ""}
                  onChange={(event) =>
                    setCorrections({
                      ...corrections,
                      [selectedClause.id]: event.target.value,
                    })
                  }
                >
                  <option value="">Unreviewed</option>
                  {["Risky", "Neutral", "Safe"].map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="mg-sidenote-nav">
                <button
                  type="button"
                  onClick={() => stepMatch(-1)}
                  aria-label="Previous clause"
                >
                  <FiArrowUp aria-hidden="true" /> Prev
                </button>
                <span className="mg-sidenote-pos">
                  {matchPosition >= 0 ? matchPosition + 1 : 0} / {orderedMatches.length || clauses.length}
                </span>
                <button
                  type="button"
                  onClick={() => stepMatch(1)}
                  aria-label="Next clause"
                >
                  Next <FiArrowDown aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Mobile active clause card for raw uploaded documents */}
      {!illustrative && documentData.extractedText && selectedClause && (
        <div className={`mg-mobile-raw-note mg-note-${selectedClause.label.toLowerCase()}`}>
          <Bertie mood={activeMood} size={46} trackCursor={false} />
          <div className="mg-mobile-raw-copy">
            <strong>
              Line {String(selectedIndex + 1).padStart(2, "0")} · {corrections[selectedClause.id] || selectedClause.label}
            </strong>
            <p>
              {selectedClause.explanation
                ? `${selectedClause.category && selectedClause.category !== "Model prediction" ? `${selectedClause.category} — ` : ""}${selectedClause.explanation}`
                : BERTIE_NOTES[selectedClause.label].line}
            </p>
            <label className="mg-override">
              <span>Your label</span>
              <select
                value={corrections[selectedClause.id] || ""}
                onChange={(event) =>
                  setCorrections({
                    ...corrections,
                    [selectedClause.id]: event.target.value,
                  })
                }
              >
                <option value="">Unreviewed</option>
                {["Risky", "Neutral", "Safe"].map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      )}
    </main>
  );
}
