import { useEffect, useState } from 'react';

const INTRO_DURATION_MS = 2500;

export function BrandPreloader({ ready }: { ready: boolean }) {
  const [introDone, setIntroDone] = useState(() =>
    typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (introDone) return;
    const timer = window.setTimeout(() => setIntroDone(true), INTRO_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [introDone]);

  const exiting = ready && introDone;

  useEffect(() => {
    if (!exiting || dismissed) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setDismissed(true);
      return;
    }
    const fallback = window.setTimeout(() => setDismissed(true), 520);
    return () => window.clearTimeout(fallback);
  }, [exiting, dismissed]);

  if (dismissed) return null;

  return (
    <div
      className={exiting ? 'preloader is-exiting' : 'preloader'}
      role="status"
      aria-live="polite"
      aria-label="Loading Astrashop"
      aria-hidden={exiting || undefined}
      onTransitionEnd={(event) => {
        if (exiting && event.target === event.currentTarget) setDismissed(true);
      }}
    >
      <div className="preloader-stage">
        <svg viewBox="0 0 24 24" aria-hidden="true" className="preloader-mark">
          <rect className="preloader-tile" width="24" height="24" rx="5" fill="#145C58" />
          <path
            className="preloader-chevron"
            d="M7 17.5 12 6.5l5 11"
            fill="none"
            stroke="#F5EEDC"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            className="preloader-bar"
            d="M8.8 14h6.4"
            fill="none"
            stroke="#F5EEDC"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle className="preloader-dot" cx="17.5" cy="6.5" r="2" fill="#EF8750" />
        </svg>

        <p className="preloader-wordmark">
          ASTRASHOP<span className="preloader-period">.</span>
        </p>
        <p className="preloader-tagline">Your campus. Your marketplace.</p>

        <div className="preloader-track" aria-hidden="true">
          <span className="preloader-beam" />
        </div>
      </div>
    </div>
  );
}
