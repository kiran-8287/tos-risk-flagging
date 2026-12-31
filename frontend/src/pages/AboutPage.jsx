import { Link } from 'react-router-dom';
import { FiFileText, FiScissors, FiGrid, FiTarget } from 'react-icons/fi';
import { PRODUCTION_MODEL } from '../lib/comparisonData';
import Bertie from '../components/Bertie';

const stages = [
  {
    icon: <FiFileText aria-hidden="true" />,
    title: 'Extract text',
    body: 'Reads text from PDF, DOCX, and TXT files. Local OCR handles up to ten image pages.',
  },
  {
    icon: <FiScissors aria-hidden="true" />,
    title: 'Split into clauses',
    body: 'Divides the policy into individual clauses with character offsets so wording stays linked.',
  },
  {
    icon: <FiGrid aria-hidden="true" />,
    title: 'Measure phrases',
    body: 'Turns sentences into unigram and bigram TF-IDF features alongside sentence embeddings.',
  },
  {
    icon: <FiTarget aria-hidden="true" />,
    title: 'Flag for review',
    body: `Pairs the ${PRODUCTION_MODEL.name} baseline with MiniLM and targeted rules to highlight tricky clauses.`,
  },
];

export default function About() {
  return (
    <main className="panel">
      <div className="panel-header">
        <div>
          <h1>How TermsGuard reads your policy.</h1>
          <p>
            This is an educational screening tool built to help humans slow down in the right
            places—not replace reading the actual agreement or asking a lawyer.
          </p>
        </div>
        <Bertie
          mood="curious"
          size={98}
          showSpeech
          speech="Four steps. Zero magic tricks."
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
            Resembles protective examples in training data, like export or deletion controls. Never
            a legal guarantee.
          </span>
        </div>
        <div className="about-label-row">
          <span className="pill pill-neutral">Neutral</span>
          <span>
            Resembles routine or administrative clauses. Worth skimming if definitions affect later
            sections.
          </span>
        </div>
        <div className="about-label-row">
          <span className="pill pill-risky">Risky</span>
          <span>
            Resembles adverse clauses in training data. Read the full clause and surrounding
            exceptions carefully.
          </span>
        </div>
      </div>

      <h2>Current model</h2>
      <p>
        Uses <strong>{PRODUCTION_MODEL.name}</strong> (<code>{PRODUCTION_MODEL.version}</code>,{' '}
        {PRODUCTION_MODEL.representation.toLowerCase()}) alongside semantic embeddings and wording
        rules. Check <Link to="/research">Research</Link> for validation and locked test scores.
      </p>

      <h2>Limitations</h2>
      <p>
        Models miss things, misread context, and struggle with nested exceptions. OCR can introduce
        typos on scanned PDFs. Limits: 10 MB uploads, 2,000,000 pasted characters, 200 PDF pages,
        and 5,000 clauses.
      </p>

      <h2 id="privacy">Privacy</h2>
      <p>
        Uploaded content is sent to the configured backend, held temporarily during analysis, and
        removed afterward. No server-side history is stored. Results live in this browser tab’s
        session storage until you clear them or close the tab.
      </p>

      <div className="notice">
        <strong>Educational screening, not legal advice.</strong> Always read the complete policy
        before agreeing to something important.
      </div>
    </main>
  );
}
