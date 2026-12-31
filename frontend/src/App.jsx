import { useState } from 'react';
import { BrowserRouter, Routes, Route, Link, useLocation, useNavigate } from 'react-router-dom';

import Home from './pages/HomePage';
import Analyze from './pages/AnalyzePage';
import Results from './pages/ResultsPage';
import Research from './pages/ResearchPage';
import About from './pages/AboutPage';
import ReviewPage from './pages/ReviewPage';

const RESULT_KEY = 'termsguard-analysis-result-v1';

function readSavedResult() {
  try {
    const result = JSON.parse(sessionStorage.getItem(RESULT_KEY) || 'null');
    if (result?.extractedText) {
      result.clauses = result.clauses.map((clause) => ({
        ...clause,
        text: result.extractedText.slice(clause.startOffset, clause.endOffset),
      }));
    }
    return result;
  } catch {
    return null;
  }
}

function BrandGlyph() {
  return (
    <span className="brand-glyph" aria-hidden="true">
      <svg width="22" height="22" viewBox="0 0 32 32" fill="none">
        <circle cx="11" cy="15" r="5.2" fill="#FFFFFF" stroke="#14233C" strokeWidth="2.1" />
        <circle cx="21" cy="15" r="5.2" fill="#FFFFFF" stroke="#14233C" strokeWidth="2.1" />
        <circle cx="11.5" cy="15" r="2.1" fill="#14233C" />
        <circle cx="21.5" cy="15" r="2.1" fill="#14233C" />
        <polygon points="13.5,21 18.5,21 16,26" fill="#F5B72F" stroke="#14233C" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

function Site({ result, setResult }) {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <>
      <header className="nav">
        <Link className="brand" to="/" aria-label="TermsGuard home">
          <BrandGlyph />
          <span>TermsGuard</span>
        </Link>
        <nav aria-label="Main navigation">
          <Link className={location.pathname === '/example' ? 'active' : ''} to="/example">
            Sample
          </Link>
          <Link className={location.pathname === '/research' ? 'active' : ''} to="/research">
            Research
          </Link>
          <Link className={location.pathname === '/about' ? 'active' : ''} to="/about">
            How it works
          </Link>
          <Link
            className={location.pathname === '/analyze' ? 'active nav-cta' : 'nav-cta'}
            to="/analyze"
          >
            Analyze
          </Link>
        </nav>
      </header>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/analyze" element={<Analyze onResult={(next) => setResult(next)} />} />
        <Route
          path="/results"
          element={
            <Results
              result={result}
              onClear={() => {
                sessionStorage.removeItem(RESULT_KEY);
                setResult(null);
              }}
            />
          }
        />
        <Route path="/example" element={<ReviewPage onNewAnalysis={() => navigate('/analyze')} />} />
        <Route path="/research" element={<Research />} />
        <Route path="/about" element={<About />} />
        <Route
          path="*"
          element={
            <section className="panel">
              <h1>This page flew the coop.</h1>
              <p>There is nothing at this address. Head back home or open a policy to screen.</p>
              <Link className="button primary" to="/">
                Back to home
              </Link>
            </section>
          }
        />
      </Routes>
    </>
  );
}

export default function App() {
  const [result, setResult] = useState(readSavedResult);

  function saveResult(next) {
    try {
      const compact = {
        ...next,
        clauses: next.clauses.map((clause) => ({ ...clause, text: '' })),
      };
      sessionStorage.setItem(RESULT_KEY, JSON.stringify(compact));
      setResult(next);
    } catch {
      setResult(null);
      throw new Error('Results could not be stored in this browser tab. Try a smaller document.');
    }
  }

  return (
    <BrowserRouter>
      <Site result={result} setResult={saveResult} />
    </BrowserRouter>
  );
}
