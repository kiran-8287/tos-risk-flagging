import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiArrowRight, FiFileText, FiRefreshCw, FiUploadCloud, FiX } from 'react-icons/fi';
import { request, normalize } from '../lib/api';
import Bertie from '../components/Bertie';

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_TEXT = 2_000_000;
const MIN_TEXT = 8;

export default function Analyze({ onResult }) {
  const [mode, setMode] = useState('file');
  const [file, setFile] = useState(null);
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [progressStage, setProgressStage] = useState('');
  const [dragging, setDragging] = useState(false);
  const [apiState, setApiState] = useState({ status: 'checking', model: '' });

  const fileInput = useRef(null);
  const timersRef = useRef([]);
  const navigate = useNavigate();

  function clearProgressTimers() {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }

  async function checkHealth(signal) {
    setApiState((prev) => (prev.status === 'ready' ? prev : { status: 'checking', model: '' }));
    try {
      const data = await request('/api/v1/health', { signal });
      if (data?.status === 'ok') {
        setApiState({ status: 'ready', model: data.modelVersion || '' });
      } else {
        setApiState({ status: 'offline', model: '' });
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setApiState({ status: 'offline', model: '' });
      }
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    checkHealth(controller.signal);
    return () => {
      controller.abort();
      clearProgressTimers();
    };
  }, []);

  function choose(nextFile) {
    if (!nextFile) return;
    const extension = nextFile.name.split('.').pop()?.toLowerCase();
    if (!['pdf', 'docx', 'txt'].includes(extension)) {
      setError('Choose a PDF, DOCX, or TXT file.');
      return;
    }
    if (nextFile.size > MAX_BYTES) {
      setError('That file is over the 10 MB limit. Try a smaller export.');
      return;
    }
    setFile(nextFile);
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (mode === 'file' && !file) {
      setError('Choose a document first.');
      return;
    }
    if (mode === 'text' && text.trim().length < MIN_TEXT) {
      setError(`Enter at least ${MIN_TEXT} characters.`);
      return;
    }
    if (mode === 'url') {
      const trimmedUrl = url.trim();
      if (!/^https?:\/\/.+\..+/i.test(trimmedUrl)) {
        setError('Enter a valid http:// or https:// policy URL.');
        return;
      }
    }

    setBusy(true);
    clearProgressTimers();
    if (mode === 'file') {
      setProgressStage('Uploading file…');
      timersRef.current.push(
        window.setTimeout(() => setProgressStage('Running OCR and extracting clauses…'), 850),
        window.setTimeout(() => setProgressStage('Scoring clauses locally…'), 4200),
      );
    } else if (mode === 'url') {
      setProgressStage('Fetching policy page…');
      timersRef.current.push(
        window.setTimeout(() => setProgressStage('Extracting text and scoring clauses…'), 1200),
      );
    } else {
      setProgressStage('Segmenting clauses…');
      timersRef.current.push(
        window.setTimeout(() => setProgressStage('Scoring clauses locally…'), 700),
      );
    }

    try {
      let data;
      if (mode === 'file') {
        const body = new FormData();
        body.append('file', file);
        data = await request('/api/v1/documents/analyze', { method: 'POST', body });
      } else if (mode === 'url') {
        data = await request('/api/v1/documents/analyze-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: url.trim() }),
        });
      } else {
        data = await request('/api/v1/documents/analyze-text', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: text.trim() }),
        });
      }
      setApiState((prev) => (prev.status === 'ready' ? prev : { status: 'ready', model: '' }));
      onResult(normalize(data));
      navigate('/results');
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Analysis failed. Your input is still here; please retry.',
      );
    } finally {
      clearProgressTimers();
      setProgressStage('');
      setBusy(false);
    }
  }

  const hasInput =
    (mode === 'file' && Boolean(file)) ||
    (mode === 'text' && text.trim().length >= MIN_TEXT) ||
    (mode === 'url' && /^https?:\/\/.+/i.test(url.trim()));

  const mood = busy
    ? 'working'
    : error
      ? 'risky'
      : hasInput
        ? 'safe'
        : 'curious';

  const handNote = busy
    ? 'Pecking lines…'
    : error
      ? 'Hit a snag!'
      : apiState.status === 'offline'
        ? 'Server asleep!'
        : hasInput
          ? 'Ready to scan!'
          : 'Drop one here!';

  return (
    <main>
      <section className="sky-hero-band sky-analyze-band">
        <div className="sky-hero-inner">
          <div className="sky-hero-copy">
            <h1>Feed me the fine print.</h1>
            <p className="sky-hero-lead">
              Upload a Terms of Service or Privacy Policy, or paste raw text directly. Every
              predicted label stays anchored to its original wording.
            </p>

            <ul className="sky-specs">
              <li>
                <span>Formats</span>
                <span>PDF, DOCX, TXT</span>
              </li>
              <li>
                <span>Scanned pages</span>
                <span>Local OCR up to 10 pages</span>
              </li>
              <li>
                <span>Limits</span>
                <span>10 MB · 200 pages · 5,000 clauses</span>
              </li>
              <li>
                <span>Storage</span>
                <span>Only in this browser tab</span>
              </li>
            </ul>
          </div>

          <div className="sky-specimen-stage">
            <div className="sky-peeker-cluster">
              <span className="hand-callout" aria-live="polite">
                {handNote}
              </span>
              <Bertie mood={mood} size={100} />
            </div>

            <section className="sky-framed-card upload-card-body" aria-label="Add a document">
              {apiState.status === 'offline' && (
                <div className="api-status is-offline" role="status">
                  <span>
                    Analysis server offline. Start the backend on port 8000 before uploading.
                  </span>
                  <button
                    type="button"
                    className="api-retry"
                    onClick={() => checkHealth()}
                    aria-label="Retry server connection"
                  >
                    <FiRefreshCw aria-hidden="true" /> Retry
                  </button>
                </div>
              )}
              {apiState.status === 'ready' && (
                <div className="api-status is-ready" aria-live="polite">
                  <i aria-hidden="true" />
                  <span>Engine ready{apiState.model ? ` (${apiState.model})` : ''}</span>
                </div>
              )}

              <div className="input-tabs" role="tablist" aria-label="Document input method">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'file'}
                  className={mode === 'file' ? 'active' : ''}
                  disabled={busy}
                  onClick={() => {
                    setMode('file');
                    setError('');
                  }}
                >
                  Upload file
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'text'}
                  className={mode === 'text' ? 'active' : ''}
                  disabled={busy}
                  onClick={() => {
                    setMode('text');
                    setError('');
                  }}
                >
                  Paste text
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'url'}
                  className={mode === 'url' ? 'active' : ''}
                  disabled={busy}
                  onClick={() => {
                    setMode('url');
                    setError('');
                  }}
                >
                  Paste URL
                </button>
              </div>

              <form onSubmit={submit}>
                {mode === 'file' ? (
                  <>
                    <input
                      ref={fileInput}
                      className="visually-hidden"
                      type="file"
                      accept=".pdf,.docx,.txt"
                      disabled={busy}
                      onChange={(event) => {
                        choose(event.target.files?.[0]);
                        event.currentTarget.value = '';
                      }}
                    />
                    <div
                      className={`drop ${dragging ? 'dragging' : ''} ${file ? 'has-file' : ''}`}
                      onDragOver={(event) => {
                        event.preventDefault();
                        setDragging(true);
                      }}
                      onDragLeave={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
                      }}
                      onDrop={(event) => {
                        event.preventDefault();
                        setDragging(false);
                        if (!busy) choose(event.dataTransfer.files?.[0]);
                      }}
                    >
                      {file ? (
                        <>
                          <FiFileText size={30} aria-hidden="true" />
                          <strong>{file.name}</strong>
                          <span className="file-size">
                            {file.name.split('.').pop()?.toUpperCase()} file (
                            {(file.size / 1024 / 1024).toFixed(2)} MB)
                          </span>
                          <div className="file-actions">
                            <button
                              type="button"
                              className="button"
                              disabled={busy}
                              onClick={() => fileInput.current?.click()}
                            >
                              Replace
                            </button>
                            <button
                              type="button"
                              className="button"
                              disabled={busy}
                              aria-label="Remove file"
                              onClick={() => {
                                setFile(null);
                                setError('');
                              }}
                            >
                              <FiX aria-hidden="true" /> Remove
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          <FiUploadCloud size={32} aria-hidden="true" />
                          <strong>Drop your policy here</strong>
                          <p>or pick a PDF, DOCX, or TXT file</p>
                          <button
                            type="button"
                            className="button"
                            onClick={() => fileInput.current?.click()}
                            disabled={busy}
                          >
                            Choose file
                          </button>
                          <span className="file-size">Up to 10 MB</span>
                        </>
                      )}
                    </div>
                  </>
                ) : mode === 'text' ? (
                  <div className="paste-input">
                    <label htmlFor="policy">Policy text</label>
                    <textarea
                      id="policy"
                      value={text}
                      maxLength={MAX_TEXT}
                      disabled={busy}
                      onChange={(event) => setText(event.target.value)}
                      placeholder="Paste the Terms of Service or Privacy Policy text you want Bertie to read…"
                    />
                    <div className="text-counter">
                      <span>
                        {text.length.toLocaleString()} of {MAX_TEXT.toLocaleString()} characters
                      </span>
                      <span>Minimum {MIN_TEXT}</span>
                    </div>
                  </div>
                ) : (
                  <div className="paste-input url-input-wrap">
                    <label htmlFor="policy-url">Policy webpage URL</label>
                    <input
                      id="policy-url"
                      type="url"
                      value={url}
                      disabled={busy}
                      onChange={(event) => setUrl(event.target.value)}
                      placeholder="https://example.com/privacy"
                    />
                    <p className="url-hint">
                      Fetches public HTML or plain-text policy pages cleanly. If a site blocks
                      automated access or relies on JavaScript, paste the text instead.
                    </p>
                  </div>
                )}

                {error && (
                  <p role="alert" className="error">
                    {error}
                  </p>
                )}

                <p className="privacy-copy">
                  Files are sent to the configured backend and deleted from temporary storage
                  afterward. <Link to="/about#privacy">Privacy details</Link>
                </p>

                <button
                  className="hero-cta-dark analyze-submit"
                  disabled={busy || !hasInput}
                >
                  {busy ? progressStage || 'Analyzing…' : 'Analyze document'}{' '}
                  {!busy && <FiArrowRight aria-hidden="true" />}
                </button>

                {busy && (
                  <p className="loading-note" aria-live="polite">
                    Your input stays right here while analysis runs.
                  </p>
                )}
              </form>
            </section>
          </div>
        </div>
      </section>

      <footer className="site-footer">
        <span>TermsGuard is an educational screening tool, not legal advice.</span>
        <span>Need an example first? <Link to="/example">Explore the sample</Link></span>
      </footer>
    </main>
  );
}
