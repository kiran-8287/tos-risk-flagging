import { useEffect, useState } from 'react';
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
      <svg width="38" height="38" viewBox="0 0 48 48" fill="none">
        <defs>
          <clipPath id="tg-brand-clip">
            <rect x="2.5" y="2.5" width="43" height="43" rx="12" />
          </clipPath>
        </defs>
        <rect x="2.5" y="2.5" width="43" height="43" rx="12" fill="#FFFFFF" />
        <g clipPath="url(#tg-brand-clip)">
          {/* Signature crest tuft */}
          <path
            d="M19.5 12 C20 6 24.5 5.5 25.8 10 C27.8 6.2 31.5 7.5 30 12.2"
            fill="#2555D9"
            stroke="#14233C"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Plump cobalt pigeon silhouette */}
          <path
            d="M9.5 47 C9.5 26 14 12 24 12 C34 12 38.5 26 38.5 47 Z"
            fill="#2555D9"
            stroke="#14233C"
            strokeWidth="2.2"
          />
          {/* Sky-white chest plumage */}
          <path
            d="M15.5 47 C15.5 36.5 19.2 33 24 33 C28.8 33 32.5 36.5 32.5 47 Z"
            fill="#EEF3FD"
          />
          {/* Marigold tie peeking at chest */}
          <polygon
            points="21.5,37.5 26.5,37.5 25.4,41.2 22.6,41.2"
            fill="#F5B72F"
            stroke="#14233C"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <polygon
            points="22.6,41.2 25.4,41.2 27.2,47.5 20.8,47.5"
            fill="#F5B72F"
            stroke="#14233C"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* Subtle blush */}
          <ellipse cx="14.2" cy="29.2" rx="2.1" ry="1.2" fill="#F29CB0" opacity="0.7" />
          <ellipse cx="33.8" cy="29.2" rx="2.1" ry="1.2" fill="#F29CB0" opacity="0.7" />
          {/* Oversized round Harbor Navy spectacles */}
          <circle cx="18.2" cy="23.8" r="6.3" fill="#FFFFFF" stroke="#14233C" strokeWidth="2.3" />
          <circle cx="29.8" cy="23.8" r="6.3" fill="#FFFFFF" stroke="#14233C" strokeWidth="2.3" />
          <path d="M24.5 23.2 Q24 21.5 23.5 23.2" stroke="#14233C" strokeWidth="2.3" fill="none" />
          <line x1="11.9" y1="22.6" x2="9.6" y2="21.2" stroke="#14233C" strokeWidth="2" strokeLinecap="round" />
          <line x1="36.1" y1="22.6" x2="38.4" y2="21.2" stroke="#14233C" strokeWidth="2" strokeLinecap="round" />
          {/* Pupils (wink subtly on hover) */}
          <g className="brand-eyes">
            <circle cx="18.6" cy="23.8" r="2.45" fill="#14233C" />
            <circle cx="30.2" cy="23.8" r="2.45" fill="#14233C" />
            <circle cx="17.8" cy="22.9" r="0.85" fill="#FFFFFF" />
            <circle cx="29.4" cy="22.9" r="0.85" fill="#FFFFFF" />
          </g>
          {/* Lens shine */}
          <path d="M14.8 19.8 L17 17.6" stroke="#9DB7F7" strokeWidth="1.4" strokeLinecap="round" opacity="0.75" />
          <path d="M26.4 19.8 L28.6 17.6" stroke="#9DB7F7" strokeWidth="1.4" strokeLinecap="round" opacity="0.75" />
          {/* Marigold beak */}
          <polygon
            points="21.2,28.8 26.8,28.8 24,33.8"
            fill="#F5B72F"
            stroke="#14233C"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </g>
        <rect x="2.5" y="2.5" width="43" height="43" rx="12" stroke="#14233C" strokeWidth="2.2" />
      </svg>
    </span>
  );
}

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

function Site({ result, setResult }) {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <>
      <ScrollToTop />
      <header className="nav nav-sky">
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
            <main>
              <section className="sky-sub-hero">
                <div className="sky-sub-inner">
                  <h1>This page flew the coop.</h1>
                  <p>There is nothing at this address. Head back home or drop in a policy to screen.</p>
                  <div className="sky-hero-actions" style={{ marginTop: 24 }}>
                    <Link className="hero-cta-dark" to="/">
                      Back to home
                    </Link>
                    <Link className="hero-link-under" to="/analyze">
                      Analyze a policy
                    </Link>
                  </div>
                </div>
              </section>
            </main>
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
