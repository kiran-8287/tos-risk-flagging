import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { FiFileText, FiScissors, FiCpu, FiFlag } from 'react-icons/fi';
import { PRODUCTION_MODEL } from '../lib/comparisonData';
import Bertie from '../components/Bertie';

const stages = [
  {
    icon: <FiFileText aria-hidden="true" />,
    title: 'Extract text cleanly',
    body: 'Reads selectable text from PDF, DOCX, and TXT files. For image-only PDF pages, local RapidOCR attempts up to ten pages per upload.',
  },
  {
    icon: <FiScissors aria-hidden="true" />,
    title: 'Keep exact offsets',
    body: 'Splits the policy into individual clauses with character offsets so every prediction highlights the exact sentence in its original context.',
  },
  {
    icon: <FiCpu aria-hidden="true" />,
    title: 'Run two local models',
    body: `Pairs the ${PRODUCTION_MODEL.baselineName} word model (full clause TF-IDF) with ${PRODUCTION_MODEL.semanticEncoder} sentence embeddings (first 256 tokens).`,
  },
  {
    icon: <FiFlag aria-hidden="true" />,
    title: 'Check rules & flag doubts',
    body: 'Scans 12 high-stakes topics (renewals, refunds, data sales, arbitration, model training, and more) and queues close calls or exceptions for review.',
  },
];

const RULE_TOPICS = [
  'Data sales',
  'Account access',
  'Auto-renewal',
  'Refunds',
  'Dispute resolution',
  'Liability',
  'Indemnity',
  'Content rights',
  'Term changes',
  'Retention',
  'Fee changes',
  'Model training',
];

export default function About() {
  const { hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [hash]);

  return (
    <main className="panel">
      <div className="panel-header">
        <div>
          <h1>How TermsGuard reads a policy.</h1>
          <p>
            TermsGuard is an educational screening tool built to help you slow down on the lines
            that actually matter—never a substitute for reading the full agreement or legal advice.
          </p>
        </div>
        <Bertie
          mood="curious"
          size={98}
          showSpeech
          speech="Four steps. Zero black boxes."
        />
      </div>

      <section className="about-stages" aria-label="Pipeline stages">
        {stages.map((s) => (
          <article key={s.title} className="about-stage">
            <h3>
              {s.icon} {s.title}
            </h3>
            <p>{s.body}</p>
          </article>
        ))}
      </section>

      <h2>What the labels mean</h2>
      <div className="about-label-list">
        <div className="about-label-row">
          <span className="pill pill-safe">Safe</span>
          <span>
            Resembles protective wording such as export rights, self-serve deletion, or explicit
            promises not to sell data. Not a legal guarantee.
          </span>
        </div>
        <div className="about-label-row">
          <span className="pill pill-neutral">Neutral</span>
          <span>
            Routine administrative or descriptive language. Still worth skimming when it defines
            terms used later in the document.
          </span>
        </div>
        <div className="about-label-row">
          <span className="pill pill-risky">Risky</span>
          <span>
            Resembles adverse terms like ad sharing, unilateral changes, non-refundable fees, or
            binding arbitration. Read the surrounding exceptions carefully.
          </span>
        </div>
      </div>

      <h2>When “Needs review” appears</h2>
      <p>
        TermsGuard flags a clause for manual review whenever the two models disagree, their top
        scores are very close, the wording runs over 700 characters, or a follow-up sentence
        introduces a qualifier such as <em>except</em>, <em>unless</em>, <em>however</em>, or{' '}
        <em>subject to</em>. You can also record your own override label and export the result as
        CSV or JSON.
      </p>

      <h2>Targeted topics checked</h2>
      <p>
        In addition to ML predictions, narrow auditable checks look for specific phrasing around:
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {RULE_TOPICS.map((topic) => (
          <span
            key={topic}
            style={{
              padding: '4px 11px',
              borderRadius: 999,
              background: 'var(--tint)',
              color: 'var(--ink)',
              fontSize: 13,
              fontWeight: 500,
            }}
          >
            {topic}
          </span>
        ))}
      </div>

      <h2>Current model &amp; limits</h2>
      <p>
        Running <code>{PRODUCTION_MODEL.version}</code> locally with zero third-party LLM calls.
        See <Link to="/research">Research</Link> for the lexical baseline benchmarks. Limits per
        request: 10 MB upload, 2,000,000 pasted characters, 200 PDF pages, and 5,000 clauses.
      </p>
      <p>
        Models can miss harmful phrasing, misread sarcasm or nested exceptions, and OCR can make
        mistakes on low-resolution scans. Always verify important wording directly in the source
        document.
      </p>

      <h2 id="privacy">Privacy</h2>
      <p>
        Uploaded documents are sent to the configured FastAPI backend, held temporarily only for
        analysis, and deleted immediately afterward. No server-side history is saved. Results stay
        solely in this browser tab’s session storage until you clear them or close the tab.
      </p>

      <div className="notice">
        <strong>Educational screening, not legal advice.</strong> A document with zero Risky flags
        can still contain unfair terms.
      </div>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 28 }}>
        <Link className="button primary" to="/analyze">
          Analyze a policy
        </Link>
        <Link className="button" to="/example">
          Try the sample
        </Link>
      </div>
    </main>
  );
}
