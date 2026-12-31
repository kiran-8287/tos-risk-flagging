import { Link, useNavigate } from 'react-router-dom';
import { FiArrowRight } from 'react-icons/fi';
import ReviewPage from './ReviewPage';
import Bertie from '../components/Bertie';

export default function Results({ result, onClear }) {
  const navigate = useNavigate();
  return result ? (
    <ReviewPage
      key={result.id || result.filename || 'result'}
      documentData={result}
      illustrative={false}
      onNewAnalysis={() => navigate('/analyze')}
      onClear={onClear}
    />
  ) : (
    <main>
      <section className="sky-sub-hero">
        <div className="sky-sub-inner">
          <h1>No analysis open yet.</h1>
          <p>
            Results stay in this browser tab’s session storage. Upload a policy or open the
            interactive sample to explore the reader.
          </p>
        </div>
      </section>

      <div className="framed-page-shell">
        <div className="framed-stage">
          <div className="sky-peeker-cluster">
            <span className="hand-callout">Desk is spotless!</span>
            <Bertie mood="sleepy" size={100} />
          </div>

          <section className="sky-framed-card framed-sheet-pad">
            <p className="sheet-lead" style={{ marginBottom: 22 }}>
              Start by uploading a PDF, DOCX, or TXT file—or jump into our pre-loaded privacy
              policy excerpt to test the margin annotations and filter controls.
            </p>
            <div className="sky-hero-actions">
              <Link className="hero-cta-dark" to="/analyze">
                Analyze a policy <FiArrowRight aria-hidden="true" />
              </Link>
              <Link className="hero-link-under" to="/example">
                Explore the sample
              </Link>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
