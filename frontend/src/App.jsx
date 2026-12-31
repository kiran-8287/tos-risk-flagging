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
      <svg width="40" height="40" viewBox="0 0 100 100" fill="none">
        <defs>
          <clipPath id="tg-brand-clip">
            <circle cx="50" cy="50" r="44" />
          </clipPath>
          <linearGradient id="tg-brand-bg" x1="50" y1="6" x2="50" y2="94" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E6F1FE" />
          </linearGradient>
          <linearGradient id="tg-brand-coat" x1="50" y1="22" x2="50" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2D62EB" />
            <stop offset="100%" stopColor="#1E48BA" />
          </linearGradient>
        </defs>

        <circle cx="50" cy="50" r="44" fill="url(#tg-brand-bg)" />

        <g clipPath="url(#tg-brand-clip)">
          <path
            d="M17 98 C17 60 27 25 50 25 C73 25 83 60 83 98 Z"
            fill="url(#tg-brand-coat)"
            stroke="#14233C"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <path
            d="M40 26 C41 14 49 12 52 20 C56 13 63 16 60 26.5"
            fill="#2555D9"
            stroke="#14233C"
            strokeWidth="3.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M31 98 C31 75 39 67 50 67 C61 67 69 75 69 98 Z"
            fill="#F5F8FF"
          />
          <polygon
            points="44,75 56,75 53.5,82 46.5,82"
            fill="#F5B72F"
            stroke="#14233C"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <polygon
            points="46.5,82 53.5,82 57.5,98 42.5,98"
            fill="#F5B72F"
            stroke="#14233C"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <ellipse cx="29" cy="59" rx="4.2" ry="2.4" fill="#F29CB0" opacity="0.72" />
          <ellipse cx="71" cy="59" rx="4.2" ry="2.4" fill="#F29CB0" opacity="0.72" />
          <circle cx="38" cy="49" r="13.2" fill="#FFFFFF" stroke="#14233C" strokeWidth="4" />
          <circle cx="62" cy="49" r="13.2" fill="#FFFFFF" stroke="#14233C" strokeWidth="4" />
          <path d="M51 47.5 Q50 44.5 49 47.5" stroke="#14233C" strokeWidth="3.8" strokeLinecap="round" fill="none" />
          <line x1="25" y1="46.5" x2="20" y2="43.5" stroke="#14233C" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="75" y1="46.5" x2="80" y2="43.5" stroke="#14233C" strokeWidth="3.5" strokeLinecap="round" />
          <g className="brand-eyes">
            <circle cx="39" cy="49" r="5" fill="#14233C" />
            <circle cx="63" cy="49" r="5" fill="#14233C" />
            <circle cx="37.2" cy="47.2" r="1.8" fill="#FFFFFF" />
            <circle cx="61.2" cy="47.2" r="1.8" fill="#FFFFFF" />
          </g>
          <path d="M31.5 41 L36 36.5" stroke="#9DB7F7" strokeWidth="2.4" strokeLinecap="round" opacity="0.8" />
          <path d="M55.5 41 L60 36.5" stroke="#9DB7F7" strokeWidth="2.4" strokeLinecap="round" opacity="0.8" />
          <polygon
            points="43.5,58.5 56.5,58.5 50,69"
            fill="#F5B72F"
            stroke="#14233C"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
        </g>

        <circle cx="50" cy="50" r="44" stroke="#14233C" strokeWidth="4.2" />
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
