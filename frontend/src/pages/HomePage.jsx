import { useState } from 'react';
import { Link } from 'react-router-dom';
import Bertie from '../components/Bertie';

const SAMPLE_LINES = [
  {
    id: 'l1',
    label: 'Neutral',
    text: 'We use your account email and session logs to keep the app running and answer support messages.',
    note: 'Normal upkeep. Worth checking how long they keep those logs.',
    bertieLine: 'Mostly harmless housekeeping.',
  },
  {
    id: 'l2',
    label: 'Risky',
    text: 'We may share your activity and approximate location with advertising partners for targeted ads.',
    note: 'Ad-partner sharing. Look for an opt-out before making an account.',
    bertieLine: 'Whoa! Ad partners got invited.',
  },
  {
    id: 'l3',
    label: 'Safe',
    text: 'You can export your notes in plain text or delete your account directly from Settings anytime.',
    note: 'Easy exit, no waiting on a support ticket.',
    bertieLine: 'Clean exit. My favorite kind.',
  },
  {
    id: 'l4',
    label: 'Risky',
    text: 'We may change these terms at any time without notifying you individually.',
    note: 'Silent edits. Save a copy if the agreement actually matters.',
    bertieLine: 'Sneaky silent rewrites!',
  },
];

const SPOT_EXAMPLES = {
  Risky: {
    pill: 'Risky',
    tabLabel: 'Sneaky stuff',
    quote: '“Disputes must be resolved through binding arbitration rather than a court trial.”',
    translation:
      'You are likely giving up your day in court—and sometimes joining a group claim—before anything even goes wrong.',
    birdNote: 'Big red flag. Read the fine print around opt-out windows.',
    mood: 'risky',
  },
  Neutral: {
    pill: 'Neutral',
    tabLabel: 'Routine stuff',
    quote: '“We use hosting providers to store encrypted backups and serve pages reliably.”',
    translation:
      'Everyday plumbing almost every web app needs. Still worth glancing at which regions store your data.',
    birdNote: 'Standard paperwork. Nobody lost sleep over backups.',
    mood: 'neutral',
  },
  Safe: {
    pill: 'Safe',
    tabLabel: 'Good stuff',
    quote: '“You may opt out of marketing emails through the unsubscribe link in every message.”',
    translation:
      'Clear, one-click control in your inbox. A sign the policy respects your time and attention.',
    birdNote: 'Refreshingly decent. Take a bow, normal humans.',
    mood: 'safe',
  },
};

export default function Home() {
  const [activeId, setActiveId] = useState('l2');
  const [markupOn, setMarkupOn] = useState(true);
  const [spotTab, setSpotTab] = useState('Risky');

  const active = SAMPLE_LINES.find((line) => line.id === activeId) ?? SAMPLE_LINES[0];
  const bertieMood = markupOn ? active.label.toLowerCase() : 'curious';
  const spot = SPOT_EXAMPLES[spotTab];

  return (
    <>
      <main className="home-page">
        <section className="home-hero">
          <div>
            <h1>Read the traps before you click agree.</h1>
            <p className="home-lead">
              TermsGuard breaks Terms of Service and Privacy Policies into individual sentences,
              flags what looks Safe, Neutral, or Risky, and keeps every label right inside its
              original text.
            </p>
            <div className="home-actions">
              <Link className="button primary" to="/analyze">
                Analyze a policy
              </Link>
              <Link className="button" to="/example">
                Try the sample
              </Link>
            </div>
            <p className="home-meta">PDF, DOCX, or TXT up to 10 MB. English-language screening.</p>
          </div>

          <div className="hero-stage">
            <div className="bertie-perch">
              <Bertie
                mood={bertieMood}
                size={104}
                showSpeech
                speech={markupOn ? active.bertieLine : 'Markup is off. Click me if you’re bored.'}
              />
            </div>

            <aside
              className={`specimen-card ${markupOn ? 'markup-active' : ''}`}
              aria-label="Interactive policy preview"
            >
              <div className="specimen-top">
                <span className="specimen-name">Example policy excerpt</span>
                <div className="segmented" role="group" aria-label="Toggle highlights">
                  <button
                    type="button"
                    className={markupOn ? 'is-on' : ''}
                    aria-pressed={markupOn}
                    onClick={() => setMarkupOn(true)}
                  >
                    Markup
                  </button>
                  <button
                    type="button"
                    className={!markupOn ? 'is-on' : ''}
                    aria-pressed={!markupOn}
                    onClick={() => setMarkupOn(false)}
                  >
                    Clean
                  </button>
                </div>
              </div>

              <div className="specimen-lines">
                {SAMPLE_LINES.map((line) => {
                  const isActive = line.id === activeId;
                  return (
                    <button
                      key={line.id}
                      type="button"
                      className={`specimen-line specimen-line-${line.label.toLowerCase()} ${
                        isActive ? 'is-active' : ''
                      }`}
                      onMouseEnter={() => setActiveId(line.id)}
                      onClick={() => setActiveId(line.id)}
                      aria-pressed={isActive}
                    >
                      <span className="line-span">{line.text}</span>
                    </button>
                  );
                })}
              </div>

              <div className="specimen-explain">
                <p>{active.note}</p>
                <span className={`pill pill-${active.label.toLowerCase()}`}>{active.label}</span>
              </div>
            </aside>
          </div>
        </section>

        <section className="spot-section" aria-label="What TermsGuard looks for">
          <div className="spot-header">
            <h2>What Bertie pecks at</h2>
            <div className="spot-tabs" role="tablist" aria-label="Clause examples">
              {Object.entries(SPOT_EXAMPLES).map(([key, item]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={spotTab === key}
                  className={`spot-tab is-${key.toLowerCase()} ${spotTab === key ? 'is-on' : ''}`}
                  onClick={() => setSpotTab(key)}
                >
                  {item.tabLabel}
                </button>
              ))}
            </div>
          </div>

          <div className="spot-stage">
            <div>
              <span className={`pill pill-${spot.pill.toLowerCase()}`}>{spot.pill}</span>
              <p className="spot-quote">{spot.quote}</p>
              <p className="spot-translation">{spot.translation}</p>
            </div>
            <div className="spot-bird-box">
              <Bertie mood={spot.mood} size={108} showSpeech speech={spot.birdNote} />
            </div>
          </div>
        </section>

        <section className="home-bottom">
          <div>
            <h2>No black-box scorecards</h2>
            <p>
              A single letter grade hides the one sentence you actually cared about. TermsGuard
              links every predicted label back to its exact wording in the document, and flags
              uncertain passages for a human glance.
            </p>
          </div>
          <div>
            <h2>Honest benchmarks, right here</h2>
            <p>
              The backend combines a frozen LinearSVC word model with MiniLM sentence embeddings
              and targeted wording rules. Browse validation metrics and known misses in{' '}
              <Link to="/research">Research</Link>.
            </p>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <span>TermsGuard is an educational screening tool, not legal advice.</span>
        <span>Click Bertie anytime for a fresh opinion.</span>
      </footer>
    </>
  );
}
