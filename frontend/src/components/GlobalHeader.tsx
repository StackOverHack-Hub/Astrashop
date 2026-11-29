import { useEffect, useState } from 'react';
import {
  demoIdentity, demoMode, marketplaceEnabled, setDemoIdentity, signedIn, signOut, startSignIn,
  type DemoIdentity,
} from '../marketplace-api';
import { BrandMark } from './Icons';

export type Screen = 'student' | 'marketplace' | 'admin' | 'credits';

const demoLabels: Record<Exclude<DemoIdentity, ''>, string> = {
  asha: 'Asha (Student)',
  ravi: 'Ravi (Student)',
  neha: 'Neha (Student)',
  owner: 'Shop owner',
  staff: 'Shop staff',
  moderator: 'Moderator',
  admin: 'Platform admin',
};

export function GlobalHeader({ screen }: { screen: Screen }) {
  const [isSignedIn, setIsSignedIn] = useState(signedIn);
  const [demo, setDemo] = useState(demoIdentity);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const sync = () => {
      setIsSignedIn(signedIn());
      setDemo(demoIdentity());
      setBusy(false);
    };
    window.addEventListener('marketplace-session-change', sync);
    return () => window.removeEventListener('marketplace-session-change', sync);
  }, []);

  return (
    <header className="site-header">
      <div className="shell header-grid">
        <nav aria-label="Primary shopping" className="header-nav header-nav-left">
          <a href="#" aria-current={screen === 'student' ? 'page' : undefined}>Shop</a>
          {marketplaceEnabled && (
            <a href="#marketplace" aria-current={screen === 'marketplace' ? 'page' : undefined}>Marketplace</a>
          )}
        </nav>

        <a className="brand-wordmark" href="#" aria-label="Astrashop home">
          <BrandMark />
          <span>astrashop</span>
        </a>

        <div className="header-nav header-nav-right">
          <a href="#admin" aria-current={screen === 'admin' ? 'page' : undefined}>For Shops</a>
          {demoMode ? (
            <label className="header-account-select">
              <span className="visually-hidden">Account</span>
              <select
                aria-label="Account"
                className="account-select"
                value={demo}
                onChange={(event) => setDemoIdentity(event.target.value as DemoIdentity)}
              >
                <option value="">Account: Guest</option>
                {(Object.entries(demoLabels) as [Exclude<DemoIdentity, ''>, string][]).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
            </label>
          ) : marketplaceEnabled ? (
            isSignedIn ? (
              <div className="header-account-actions">
                <span className="account-pill">Account active</span>
                <button
                  type="button"
                  className="btn-link"
                  disabled={busy}
                  onClick={() => {
                    setBusy(true);
                    void signOut().finally(() => setBusy(false));
                  }}
                >
                  {busy ? 'Signing out…' : 'Sign out'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  void startSignIn().catch(() => setBusy(false));
                }}
              >
                {busy ? 'Redirecting…' : 'Account'}
              </button>
            )
          ) : null}
        </div>
      </div>
    </header>
  );
}
