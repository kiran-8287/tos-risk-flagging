import { useEffect, useRef, useState } from 'react';

const QUIPS = [
  'I read 40 pages of legalese before breakfast.',
  'Never trust a sentence with three “thereof”s.',
  'Cookies are way better in a jar.',
  'My glasses are prescription-strength skepticism.',
  'Arbitration sounds fancy. Usually isn’t.',
  'Click carefully. I only have two wings.',
];

const MOOD_DEFAULT_LINE = {
  curious: 'Hover a sentence. I’ll squint at it for you.',
  risky: 'Whoa. Read that one twice.',
  safe: 'Surprisingly fair! Mark your calendar.',
  neutral: 'Standard corporate fog. Mostly harmless.',
  working: 'Pecking through every clause right now…',
  sleepy: 'Nothing matched. Even the fine print napped.',
};

/**
 * Bertie — TermsGuard's animated Legal Pigeon.
 * Plump cobalt-blue pigeon with oversized round glasses, crooked marigold tie,
 * flapping wings, smooth cursor-tracking eyes, expressive moods, and a playful click hop.
 */
export default function Bertie({
  mood = 'curious',
  size = 112,
  trackCursor = true,
  speech,
  showSpeech = false,
  interactive = true,
  className = '',
}) {
  const wrapRef = useRef(null);
  const quipTimerRef = useRef(null);
  const [pupil, setPupil] = useState({ x: 0, y: 0 });
  const [crossEyed, setCrossEyed] = useState(false);
  const [hop, setHop] = useState(false);
  const [quipIndex, setQuipIndex] = useState(-1);
  const [showingQuip, setShowingQuip] = useState(false);

  useEffect(() => () => {
    if (quipTimerRef.current) window.clearTimeout(quipTimerRef.current);
  }, []);

  useEffect(() => {
    if (!trackCursor) {
      setPupil({ x: 0, y: 0 });
      setCrossEyed(false);
      return undefined;
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return undefined;

    function onMove(event) {
      const el = wrapRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.38;
      const dx = event.clientX - cx;
      const dy = event.clientY - cy;
      const distRaw = Math.hypot(dx, dy);

      if (distRaw < size * 0.32) {
        setCrossEyed(true);
        setPupil({ x: 0, y: 0 });
        return;
      }

      setCrossEyed(false);
      const angle = Math.atan2(dy, dx);
      const clamped = Math.min(3.2, distRaw / 75);
      setPupil({
        x: Math.cos(angle) * clamped,
        y: Math.sin(angle) * clamped,
      });
    }

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [trackCursor, size]);

  function handlePoke() {
    if (!interactive) return;
    setHop(true);
    setQuipIndex((prev) => (prev + 1) % QUIPS.length);
    setShowingQuip(true);
    window.setTimeout(() => setHop(false), 520);
    if (quipTimerRef.current) window.clearTimeout(quipTimerRef.current);
    quipTimerRef.current = window.setTimeout(() => setShowingQuip(false), 4200);
  }

  const isRisky = mood === 'risky';
  const isSafe = mood === 'safe';
  const isNeutral = mood === 'neutral';
  const isWorking = mood === 'working';
  const isSleepy = mood === 'sleepy';

  const displayedSpeech =
    showingQuip && quipIndex >= 0
      ? QUIPS[quipIndex]
      : speech ?? MOOD_DEFAULT_LINE[mood];

  const leftPupilX = crossEyed ? 43.2 : 39.5 + pupil.x;
  const rightPupilX = crossEyed ? 56.8 : 60.5 + pupil.x;
  const pupilY = (isRisky ? 41.5 : 41) + pupil.y;
  const pupilR = isRisky ? 2.6 : isNeutral ? 3.5 : 4;

  const badgeColor = isRisky ? '#E03E52' : isSafe ? '#18A075' : '#F5B72F';

  return (
    <div
      ref={wrapRef}
      className={`bertie-wrap bertie-mood-${mood} ${hop ? 'is-hopping' : ''} ${className}`}
    >
      {showSpeech && displayedSpeech && (
        <div
          className={`bertie-bubble bertie-bubble-${mood}`}
          role="status"
          aria-live="polite"
        >
          {displayedSpeech}
        </div>
      )}

      <button
        type="button"
        className={`bertie-btn ${interactive ? 'is-clickable' : ''}`}
        onClick={handlePoke}
        disabled={!interactive}
        aria-label={interactive ? 'Bertie the policy pigeon. Click for a quick quip.' : undefined}
        aria-hidden={!interactive}
        tabIndex={interactive ? 0 : -1}
      >
        <svg
          className="bertie-svg"
          width={size}
          height={size}
          viewBox="0 0 100 104"
          fill="none"
          aria-hidden="true"
        >
          {/* Soft floor shadow */}
          <ellipse
            className="bertie-shadow"
            cx="50"
            cy="95"
            rx="24"
            ry="4.5"
            fill="#14233C"
            opacity="0.14"
          />

          <g className="bertie-character">
            {/* Stubby marigold pigeon feet */}
            <g className="bertie-feet" stroke="#D98A14" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M41 82 V92 M36 93 H45" />
              <path d="M59 82 V92 M55 93 H64" />
            </g>

            {/* Little fluttering tail feathers */}
            <g className="bertie-tail">
              <path
                d="M27 68 L13 62 L18 72 L13 76 L29 75 Z"
                fill="#1D44B8"
                stroke="#14233C"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
            </g>

            {/* Plump cobalt pigeon body */}
            <path
              d="M25 56 C25 32 34 19 50 19 C66 19 75 32 75 56 C75 76 64 86 50 86 C36 86 25 76 25 56 Z"
              fill="#2555D9"
              stroke="#14233C"
              strokeWidth="2.6"
            />

            {/* Soft sky-white chest plumage */}
            <path
              d="M34 62 C34 52 41 48 50 48 C59 48 66 52 66 62 C66 75 59 83 50 83 C41 83 34 75 34 62 Z"
              fill="#EEF3FD"
            />

            {/* Cheeks / collar tuft feathers */}
            <path
              d="M42 19 C43 11 49 9 52 15 C55 10 60 12 58 20"
              fill="#2555D9"
              stroke="#14233C"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Crooked little marigold necktie (makes him professional!) */}
            <g className="bertie-tie">
              <polygon
                points="46,56 54,56 52,61 48,61"
                fill="#F5B72F"
                stroke="#14233C"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <polygon
                points="48,61 52,61 56,77 50,82 44,77"
                fill="#F5B72F"
                stroke="#14233C"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <line x1="47.5" y1="67" x2="53.5" y2="69" stroke="#14233C" strokeWidth="1.4" opacity="0.45" />
            </g>

            {/* Left expressive wing */}
            <g className="bertie-wing-left">
              <path
                d="M27 52 C17 50 13 60 19 69 C23 74 28 71 31 64"
                fill="#1D44B8"
                stroke="#14233C"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>

            {/* Right expressive wing */}
            <g className="bertie-wing-right">
              <path
                d="M73 52 C83 50 87 60 81 69 C77 74 72 71 69 64"
                fill="#1D44B8"
                stroke="#14233C"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>

            {/* Cute rosy blush dots */}
            <ellipse cx="32" cy="49" rx="3.4" ry="2" fill="#F29CB0" opacity="0.65" />
            <ellipse cx="68" cy="49" rx="3.4" ry="2" fill="#F29CB0" opacity="0.65" />

            {/* Oversized round Harbor Navy spectacles */}
            <g className="bertie-glasses">
              {/* Lens glass fill */}
              <circle cx="39.5" cy="41" r="11" fill="#FFFFFF" stroke="#14233C" strokeWidth="2.8" />
              <circle cx="60.5" cy="41" r="11" fill="#FFFFFF" stroke="#14233C" strokeWidth="2.8" />
              {/* Bridge */}
              <path d="M50.5 40 Q50 37 49.5 40" stroke="#14233C" strokeWidth="3" fill="none" />
              <line x1="28.5" y1="39" x2="25" y2="37" stroke="#14233C" strokeWidth="2.6" strokeLinecap="round" />
              <line x1="71.5" y1="39" x2="75" y2="37" stroke="#14233C" strokeWidth="2.6" strokeLinecap="round" />

              {/* Animated eyes inside glasses */}
              <g className={isSleepy ? '' : 'bertie-blink'}>
                {isSleepy ? (
                  <>
                    <path d="M34 42 Q39.5 46 45 42" stroke="#14233C" strokeWidth="2.6" strokeLinecap="round" fill="none" />
                    <path d="M55 42 Q60.5 46 66 42" stroke="#14233C" strokeWidth="2.6" strokeLinecap="round" fill="none" />
                  </>
                ) : isSafe ? (
                  <>
                    <path d="M34 43 Q39.5 36.5 45 43" stroke="#0B6E4F" strokeWidth="2.9" strokeLinecap="round" fill="none" />
                    <path d="M55 43 Q60.5 36.5 66 43" stroke="#0B6E4F" strokeWidth="2.9" strokeLinecap="round" fill="none" />
                  </>
                ) : (
                  <>
                    <circle cx={leftPupilX} cy={pupilY} r={pupilR} fill="#14233C" />
                    <circle cx={rightPupilX} cy={pupilY} r={pupilR} fill="#14233C" />
                    <circle cx={leftPupilX - 1.2} cy={pupilY - 1.4} r="1.3" fill="#FFFFFF" />
                    <circle cx={rightPupilX - 1.2} cy={pupilY - 1.4} r="1.3" fill="#FFFFFF" />
                  </>
                )}
              </g>

              {/* Eyebrows expressing mood */}
              {isRisky && (
                <g stroke="#C92A3E" strokeWidth="2.8" strokeLinecap="round">
                  <line x1="33" y1="26" x2="45" y2="29.5" />
                  <line x1="67" y1="26" x2="55" y2="29.5" />
                </g>
              )}
              {isNeutral && (
                <g stroke="#14233C" strokeWidth="2.4" strokeLinecap="round">
                  <line x1="33" y1="28.5" x2="44" y2="28.5" />
                  <line x1="56" y1="26" x2="66" y2="28" />
                </g>
              )}

              {/* Subtle diagonal lens shine */}
              <path d="M34 34 L38 30" stroke="#9DB7F7" strokeWidth="1.8" strokeLinecap="round" opacity="0.65" />
              <path d="M55 34 L59 30" stroke="#9DB7F7" strokeWidth="1.8" strokeLinecap="round" opacity="0.65" />
            </g>

            {/* Little marigold beak */}
            <g className="bertie-beak">
              <polygon
                points="45,49 55,49 50,57"
                fill="#F5B72F"
                stroke="#14233C"
                strokeWidth="2"
                strokeLinejoin="round"
              />
            </g>

            {/* Panic sweat drop / exclamation spark on Risky! */}
            {isRisky && (
              <g className="bertie-alert-pop">
                <circle cx="80" cy="22" r="9.5" fill={badgeColor} stroke="#14233C" strokeWidth="2" />
                <text
                  x="80"
                  y="26.5"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="13"
                  fontWeight="800"
                  fontFamily="Bricolage Grotesque, sans-serif"
                >
                  !
                </text>
              </g>
            )}

            {/* Happy sparkle check on Safe */}
            {isSafe && (
              <g className="bertie-alert-pop">
                <circle cx="80" cy="22" r="9.5" fill={badgeColor} stroke="#14233C" strokeWidth="2" />
                <path
                  d="M75.5 22 L78.8 25.2 L85 18.8"
                  stroke="#FFFFFF"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              </g>
            )}

            {/* Sleepy Zzz */}
            {isSleepy && (
              <text
                x="76"
                y="24"
                fill="#4D5E78"
                fontSize="13"
                fontWeight="700"
                className="bertie-zzz"
                fontFamily="Bricolage Grotesque, sans-serif"
              >
                zZ
              </text>
            )}
          </g>
        </svg>
      </button>
    </div>
  );
}
