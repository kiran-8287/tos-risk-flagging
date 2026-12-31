import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FiArrowDown,
  FiArrowUp,
  FiDownload,
  FiSearch,
  FiTrash2,
  FiX,
} from "react-icons/fi";
import Bertie from "../components/Bertie";
import "./ReviewPage.css";

// Illustrative sample shown on /example
const SAMPLE_DOCUMENT = {
  filename: "example-policy.txt",
  title: "Privacy policy",
  sections: [
    {
      heading: "1. About this policy",
      clauses: [
        {
          id: "c1",
          label: "Neutral",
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
          text: "We collect the account details you provide, including your name and email address.",
        },
        {
          id: "c3",
          label: "Neutral",
          text: "We collect device and usage information to operate the service and understand how it is used.",
        },
      ],
    },
    {
      heading: "3. Sharing information",
      clauses: [
        {
          id: "c4",
          label: "Risky",
          text: "We may share your information with advertising partners.",
        },
        {
          id: "c5",
          label: "Neutral",
          text: "We also use service providers to support hosting, analytics, and customer support.",
        },
      ],
    },
    {
      heading: "4. Your choices",
      clauses: [
        {
          id: "c6",
          label: "Safe",
          text: "You can request deletion of your account and associated personal information.",
        },
        {
          id: "c8",
          label: "Safe",
          text: "You may opt out of marketing emails through the unsubscribe link in each message.",
        },
      ],
    },
    {
      heading: "5. Changes to this policy",
      clauses: [
        {
          id: "c7",
          label: "Risky",
          text: "We may change these terms at any time without notifying you individually.",
        },
      ],
    },
    {
      heading: "6. Dispute resolution",
      clauses: [
        {
          id: "c9",
          label: "Risky",
          text: "Disputes must be resolved through binding arbitration rather than a court trial.",
        },
      ],
    },
    {
      heading: "7. Contact us",
      clauses: [
        {
          id: "c10",
          label: "Neutral",
          text: "Contact our support team if you have questions about this policy.",
        },
      ],
    },
  ],
};

const LABELS = ["All", "Risky", "Neutral", "Safe"];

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
  const [showHighlights, setShowHighlights] = useState(true);
  const [fontSize, setFontSize] = useState(18);
  const [exportOpen, setExportOpen] = useState(false);
  const [noteTop, setNoteTop] = useState(0);

  const spreadRef = useRef(null);
  const exportRef = useRef(null);
  const searchInputRef = useRef(null);
  const activeSpanRef = useRef(null);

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

  const matchingIds = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return new Set(
      clauses
        .filter((clause) => {
          const matchesLabel =
            filter === "All" ||
            clause.label === filter ||
            (filter === "Review" && clause.needsReview);
          const matchesText =
            !normalizedQuery ||
            `${clause.text} ${clause.section ?? ""} ${clause.category ?? ""}`
              .toLowerCase()
              .includes(normalizedQuery);
          return matchesLabel && matchesText;
        })
        .map((clause) => clause.id),
    );
  }, [clauses, filter, query]);

  const orderedMatches = useMemo(
    () => clauses.filter((clause) => matchingIds.has(clause.id)),
    [clauses, matchingIds],
  );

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

  // Align Bertie's gliding margin note vertically beside the active clause
  const alignMarginNote = useCallback(() => {
    const spreadEl = spreadRef.current;
    const spanEl = selectedId ? document.getElementById(`source-${selectedId}`) : null;
    if (!spreadEl || !spanEl) return;
    const spreadRect = spreadEl.getBoundingClientRect();
    const spanRect = spanEl.getBoundingClientRect();
    const rawTop = spanRect.top - spreadRect.top - 20;
    const noteHeight = 270;
    const maxTop = Math.max(0, spreadEl.scrollHeight - noteHeight);
    setNoteTop(Math.max(0, Math.min(rawTop, maxTop)));
  }, [selectedId]);

  useEffect(() => {
    alignMarginNote();
    const onResize = () => alignMarginNote();
    window.addEventListener("resize", onResize);
    const raf = requestAnimationFrame(alignMarginNote);
    document.fonts?.ready?.then(alignMarginNote).catch(() => {});
    return () => {
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(raf);
    };
  }, [alignMarginNote, fontSize, filter, showHighlights, query]);

  function selectClause(id, shouldScroll = false) {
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
  }

  function stepMatch(direction) {
    const list = orderedMatches.length ? orderedMatches : clauses;
    if (!list.length) return;
    const currentIdx = list.findIndex((item) => item.id === selectedId);
    const nextIdx =
      currentIdx < 0 ? 0 : (currentIdx + direction + list.length) % list.length;
    selectClause(list[nextIdx].id, true);
  }

  function toggleFilter(next) {
    setFilter((current) => {
      const target = current === next && next !== "All" ? "All" : next;
      // Jump to the first matching clause when activating a filter
      if (target !== "All") {
        const first = clauses.find(
          (c) => c.label === target || (target === "Review" && c.needsReview),
        );
        if (first) selectClause(first.id, true);
      }
      return target;
    });
  }

  // Close export popover when clicking outside
  useEffect(() => {
    if (!exportOpen) return undefined;
    function onOutside(event) {
      if (!exportRef.current?.contains(event.target)) setExportOpen(false);
    }
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [exportOpen]);

  // Focus search input when toggled open
  useEffect(() => {
    if (searchOpen) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [searchOpen]);

  // Keyboard shortcuts for effortless reading
  useEffect(() => {
    function onKeyDown(event) {
      const tag = event.target?.tagName;
      if (event.key === "Escape") {
        setExportOpen(false);
        if (searchOpen && !query) setSearchOpen(false);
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
  });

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

  const filterTabs = illustrative ? LABELS : [...LABELS, "Review"];
  const totalCount = Math.max(1, clauses.length);
  const activeMood = !orderedMatches.length
    ? "sleepy"
    : selectedClause
      ? selectedClause.label.toLowerCase()
      : "curious";

  return (
    <main className="mg-page">
      {/* Calm editorial document bar — no boxed KPI row, no sidebar */}
      <div className="mg-header-wrap">
        <div className="mg-header">
          <div className="mg-title-block">
            <div className="mg-fileline">
              <span>{documentData.filename ?? "Untitled policy"}</span>
              {illustrative && <span className="mg-sample-badge">Illustrative sample</span>}
            </div>
            <h1>{documentData.title ?? "Document review"}</h1>
          </div>

          <div className="mg-header-actions">
            <button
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

        {/* Inline proportional filter strip — filters highlight right in place! */}
        <div className="mg-filter-bar">
          <div className="mg-filter-tabs" role="tablist" aria-label="Highlight filter">
            {filterTabs.map((label) => {
              const count =
                label === "All"
                  ? clauses.length
                  : label === "Review"
                    ? reviewCount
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

          {/* Slim horizontal story ribbon showing the entire policy at a glance */}
          <div className="mg-story-ribbon" aria-label="Clause map across the document">
            {clauses.map((clause, idx) => (
              <button
                key={`rib-${clause.id}`}
                type="button"
                className={`mg-rib mg-rib-${clause.label.toLowerCase()} ${
                  selectedId === clause.id ? "is-current" : ""
                } ${isFiltering && !matchingIds.has(clause.id) ? "is-dim" : ""}`}
                style={{ width: `${100 / totalCount}%` }}
                title={`Line ${idx + 1}: ${clause.label}`}
                aria-label={`Jump to clause ${idx + 1}, ${clause.label}`}
                onClick={() => selectClause(clause.id, true)}
              />
            ))}
          </div>
        </div>

        {/* Expandable inline find strip */}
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

      {/* Empty filter notice */}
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

      {/* THE OPEN ANNOTATED MANUSCRIPT + LIVE GLIDING MARGIN */}
      <div
        className={`mg-spread ${showHighlights ? "has-ink" : "clean-ink"}`}
        ref={spreadRef}
      >
        {/* Physical crisp paper sheet */}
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
                    ref={isSelected ? activeSpanRef : null}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    aria-label={`Clause ${clause.id}, predicted ${clause.label}: ${clause.text}`}
                    className={`mg-span mg-tone-${clause.label.toLowerCase()} ${
                      isSelected ? "is-selected" : ""
                    } ${isDimmed ? "is-dim" : ""}`}
                    onClick={() => selectClause(clause.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        selectClause(clause.id);
                      }
                    }}
                  >
                    {documentData.extractedText.slice(segment.start, segment.end)}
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
                  const noteText =
                    clause.explanation || BERTIE_NOTES[clause.label].line;

                  return (
                    <div
                      className={`mg-clause-block mg-block-${clause.label.toLowerCase()} ${
                        isSelected ? "is-selected" : ""
                      } ${isDimmed ? "is-dim" : ""}`}
                      key={clause.id}
                    >
                      <span className="mg-margin-num" aria-hidden="true">
                        {String(num).padStart(2, "0")}
                      </span>
                      <button
                        type="button"
                        id={`source-${clause.id}`}
                        className={`mg-span mg-tone-${clause.label.toLowerCase()} ${
                          isSelected ? "is-selected" : ""
                        }`}
                        style={{ fontSize: `${fontSize}px` }}
                        aria-pressed={isSelected}
                        onClick={() => selectClause(clause.id)}
                      >
                        {clause.text}
                      </button>

                      {/* Mobile-only inline Tufte note unfolding right underneath */}
                      {isSelected && (
                        <div className={`mg-inline-note mg-note-${clause.label.toLowerCase()}`}>
                          <Bertie mood={activeMood} size={46} trackCursor={false} />
                          <div>
                            <div className="mg-note-head">
                              <strong>
                                {corrections[clause.id] || clause.label}
                              </strong>
                              <span>
                                {clause.category || BERTIE_NOTES[clause.label].short}
                              </span>
                            </div>
                            <p>{noteText}</p>
                            {!illustrative && (
                              <label className="mg-override">
                                <span>Your call</span>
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
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            ))
          )}

          {/* Subtle manuscript colophon footer */}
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

        {/* Living Right Margin — Bertie physically glides next to the active sentence! */}
        <aside className="mg-margin" aria-label="Annotation margin">
          {selectedClause && (
            <div
              className={`mg-sidenote mg-note-${selectedClause.label.toLowerCase()}`}
              style={{ transform: `translateY(${noteTop}px)` }}
            >
              <span className="mg-connector" aria-hidden="true" />
              <div className="mg-sidenote-bird">
                <Bertie mood={activeMood} size={74} trackCursor />
                <div className="mg-sidenote-title">
                  <span className={`mg-verdict mg-verdict-${selectedClause.label.toLowerCase()}`}>
                    {selectedClause.label}
                  </span>
                  <span className="mg-verdict-meta">
                    Line {String(selectedIndex + 1).padStart(2, "0")}
                    {selectedClause.pageStart ? ` · p. ${selectedClause.pageStart}` : ""}
                  </span>
                </div>
              </div>

              <p className="mg-sidenote-body">
                {selectedClause.explanation
                  ? `${selectedClause.category ? `${selectedClause.category} — ` : ""}${selectedClause.explanation}`
                  : BERTIE_NOTES[selectedClause.label].line}
              </p>

              {selectedClause.needsReview && (
                <span className="mg-review-pill">Model unsure — double check wording</span>
              )}

              {selectedClause.section && (
                <div className="mg-sidenote-section">{selectedClause.section}</div>
              )}

              {!illustrative && (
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
              )}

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

      {/* Mobile-only active clause card for raw uploaded documents */}
      {!illustrative && documentData.extractedText && selectedClause && (
        <div className={`mg-mobile-raw-note mg-note-${selectedClause.label.toLowerCase()}`}>
          <Bertie mood={activeMood} size={46} trackCursor={false} />
          <div className="mg-mobile-raw-copy">
            <strong>
              Line {String(selectedIndex + 1).padStart(2, "0")} · {selectedClause.label}
            </strong>
            <p>
              {selectedClause.explanation
                ? `${selectedClause.category ? `${selectedClause.category} — ` : ""}${selectedClause.explanation}`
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

      {/* Sleek floating reading dock — Family / Readwise tactile polish */}
      <nav className="mg-dock" aria-label="Reading controls">
        <button
          type="button"
          className="mg-dock-btn"
          onClick={() => stepMatch(-1)}
          aria-label="Previous matching clause"
        >
          <FiArrowUp aria-hidden="true" />
        </button>
        <span className="mg-dock-counter" aria-live="polite">
          {matchPosition >= 0 ? matchPosition + 1 : "—"} / {orderedMatches.length || clauses.length}
        </span>
        <button
          type="button"
          className="mg-dock-btn"
          onClick={() => stepMatch(1)}
          aria-label="Next matching clause"
        >
          <FiArrowDown aria-hidden="true" />
        </button>

        <span className="mg-dock-sep" aria-hidden="true" />

        <button
          type="button"
          className={`mg-dock-toggle ${showHighlights ? "is-on" : ""}`}
          aria-pressed={showHighlights}
          onClick={() => setShowHighlights((prev) => !prev)}
        >
          {showHighlights ? "Ink on" : "Ink off"}
        </button>

        <span className="mg-dock-sep" aria-hidden="true" />

        <div className="mg-dock-size" role="group" aria-label="Font size">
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
      </nav>
    </main>
  );
}
