import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowRight } from 'react-icons/fi';
import { COMPARISON_ROWS, PRODUCTION_MODEL } from '../lib/comparisonData.ts';
import Bertie from '../components/Bertie';

const protocols = [
  {
    key: 'Primary',
    label: 'Unseen services',
    description:
      'Services are held out between training and validation to test how well the model generalizes to apps it has never seen.',
  },
  {
    key: 'Clause',
    label: 'Duplicate-aware split',
    description:
      'Normalized duplicate clauses stay grouped in the same partition so repeated boilerplate cannot inflate scores.',
  },
];

const SCALE_MIN = 0.6;
const SCALE_MAX = 0.88;
const TICKS = [0.6, 0.65, 0.7, 0.75, 0.8, 0.85];

function toPercent(value) {
  const num = Number(value);
  return Math.max(0, Math.min(100, ((num - SCALE_MIN) / (SCALE_MAX - SCALE_MIN)) * 100));
}

export default function Research() {
  const [protocol, setProtocol] = useState('Primary');
  const [expandedModel, setExpandedModel] = useState('Linear SVM');
  const rows = useMemo(() => COMPARISON_ROWS.filter((row) => row.protocol === protocol), [protocol]);

  return (
    <main>
      <section className="sky-sub-hero">
        <div className="sky-sub-inner">
          <h1>Model benchmarks.</h1>
          <p>
            Before shipping the live hybrid engine, we tested eight classical classifiers on the
            same fixed data splits. Linear SVM led on validation macro F1 and now anchors the
            lexical branch alongside MiniLM embeddings and targeted phrase rules.
          </p>
        </div>
      </section>

      <div className="framed-page-shell">
        <div className="framed-stage">
          <div className="sky-peeker-cluster">
            <span className="hand-callout">Check the F1!</span>
            <Bertie mood="neutral" size={100} />
          </div>

          <section className="sky-framed-card framed-sheet-pad">
            <div className="notice" style={{ marginTop: 0, marginBottom: 24 }}>
              <strong>Live engine:</strong> <code>{PRODUCTION_MODEL.version}</code> — combines the
              frozen <strong>{PRODUCTION_MODEL.baselineName}</strong> word model,{' '}
              <strong>{PRODUCTION_MODEL.semanticEncoder}</strong>, and 12 auditable rule checks.
              The comparison below measures the <strong>lexical baseline stage only</strong>.
            </div>

            <div className="protocol-tabs" role="tablist" aria-label="Evaluation protocol">
              {protocols.map((item) => (
                <button
                  key={item.key}
                  role="tab"
                  aria-selected={protocol === item.key}
                  onClick={() => setProtocol(item.key)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <p className="sheet-lead">
              {protocols.find((item) => item.key === protocol)?.description} Macro F1 weights Safe,
              Neutral, and Risky equally; Risky recall shows how many adverse clauses each model
              caught.
            </p>

            {/* Ranked Dot / Slope Plot */}
            <section className="dotplot-section" aria-label="Ranked model dot plot">
              <div className="dotplot-head">
                <h2>Validation Macro F1 vs. Risky Recall</h2>
                <div className="dotplot-legend">
                  <span><i className="dot-f1" /> Macro F1</span>
                  <span><i className="dot-recall" /> Risky recall</span>
                </div>
              </div>

              <div className="dotplot-axis" aria-hidden="true">
                <span />
                <div className="dotplot-ticks">
                  {TICKS.map((tick) => (
                    <span key={tick} style={{ left: `${toPercent(tick)}%` }}>
                      {tick.toFixed(2)}
                    </span>
                  ))}
                </div>
                <span />
              </div>

              <div className="dotplot-rows">
                {rows.map((row) => {
                  const f1Pct = toPercent(row.valMacroF1);
                  const recallPct = toPercent(row.riskyRecall);
                  const minPct = Math.min(f1Pct, recallPct);
                  const widthPct = Math.max(0.5, Math.abs(f1Pct - recallPct));
                  const isProd = row.status === 'Production model';
                  const isOpen = expandedModel === row.model;

                  return (
                    <div
                      key={row.model}
                      className={`dotplot-item ${isProd ? 'is-prod' : ''} ${isOpen ? 'is-open' : ''}`}
                    >
                      <button
                        type="button"
                        className="dotplot-trigger"
                        aria-expanded={isOpen}
                        onClick={() => setExpandedModel(isOpen ? '' : row.model)}
                      >
                        <div className="dotplot-name">
                          <strong>{row.model}</strong>
                          {isProd && <span className="deployed-tag">Baseline</span>}
                          <small>{row.representation}</small>
                        </div>

                        <div className="dotplot-track" aria-hidden="true">
                          {TICKS.map((tick) => (
                            <i
                              key={tick}
                              className="dotplot-gridline"
                              style={{ left: `${toPercent(tick)}%` }}
                            />
                          ))}
                          <span
                            className="dotplot-span"
                            style={{ left: `${minPct}%`, width: `${widthPct}%` }}
                          />
                          <span
                            className="dotplot-pt dot-f1"
                            style={{ left: `${f1Pct}%` }}
                            title={`Val Macro F1: ${row.valMacroF1}`}
                          />
                          <span
                            className="dotplot-pt dot-recall"
                            style={{ left: `${recallPct}%` }}
                            title={`Risky recall: ${row.riskyRecall}`}
                          />
                        </div>

                        <div className="dotplot-nums">
                          <span className="num-f1">{row.valMacroF1}</span>
                          <span className="num-recall">{row.riskyRecall}</span>
                        </div>
                      </button>

                      {isOpen && (
                        <div className="dotplot-detail">
                          <div>
                            <span>Risky precision</span>
                            <strong>{row.riskyPrecision}</strong>
                          </div>
                          <div>
                            <span>Accuracy</span>
                            <strong>{row.accuracy}</strong>
                          </div>
                          <div>
                            <span>Balanced accuracy</span>
                            <strong>{row.balancedAccuracy}</strong>
                          </div>
                          <div>
                            <span>Tuning CV Macro F1</span>
                            <strong>{row.cvMacroF1} ± {row.cvMacroF1Std}</strong>
                          </div>
                          <div className="dotplot-config">
                            <span>Config</span>
                            <code>{row.config}</code>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="locked-test">
              <h2>Held-out test summary (baseline only)</h2>
              <p className="sheet-lead">
                Final metrics for the frozen <code>{PRODUCTION_MODEL.baselineVersion}</code>{' '}
                baseline before hybrid semantic scoring and phrase rules were layered on top:
              </p>
              <div className="locked-cards">
                <div className="locked-card">
                  <strong>Unseen services</strong>
                  <span>2,585 test clauses</span>
                  <dl>
                    <div><dt>Macro F1</dt><dd>0.8358</dd></div>
                    <div><dt>Risky precision</dt><dd>0.8229</dd></div>
                    <div><dt>Risky recall</dt><dd>0.8287</dd></div>
                  </dl>
                </div>
                <div className="locked-card">
                  <strong>Duplicate-aware split</strong>
                  <span>2,602 test clauses</span>
                  <dl>
                    <div><dt>Macro F1</dt><dd>0.8144</dd></div>
                    <div><dt>Risky precision</dt><dd>0.7922</dd></div>
                    <div><dt>Risky recall</dt><dd>0.8117</dd></div>
                  </dl>
                </div>
              </div>
              <p className="sheet-lead" style={{ marginTop: 16 }}>
                These numbers reflect English clause-level excerpts from the benchmark dataset, not
                full legal comprehension. Real-world policies vary in phrasing, structure, and
                nested exceptions—treat predictions as screening guidance, not a legal verdict.
              </p>
            </section>

            <div className="sky-hero-actions" style={{ marginTop: 28 }}>
              <Link className="hero-cta-dark" to="/analyze">
                Analyze a policy <FiArrowRight aria-hidden="true" />
              </Link>
              <Link className="hero-link-under" to="/about">
                How TermsGuard works
              </Link>
            </div>
          </section>
        </div>
      </div>

      <footer className="site-footer">
        <span>TermsGuard is an educational screening tool, not legal advice.</span>
        <span>Baseline scores apply to {PRODUCTION_MODEL.baselineVersion} only.</span>
      </footer>
    </main>
  );
}
