import { Link, useNavigate } from 'react-router-dom';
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
    <section className="panel">
      <div className="panel-header">
        <div>
          <h1>No analysis open yet.</h1>
          <p>
            Results stay in this browser tab. Analyze a policy document or open the sample to see
            how the review workspace works.
          </p>
        </div>
        <Bertie mood="sleepy" size={96} showSpeech speech="Desk is spotless. Too spotless." />
      </div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <Link className="button primary" to="/analyze">
          Analyze a policy
        </Link>
        <Link className="button" to="/example">
          Try the sample
        </Link>
      </div>
    </section>
  );
}
