import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { getItems, getShopItems, getShops, type Item, type ShopInfo } from './api';
import { BrandPreloader } from './components/BrandPreloader';
import { GlobalHeader, type Screen } from './components/GlobalHeader';
import { BrandMark } from './components/Icons';
import { Student } from './Student';
import { Marketplace } from './Marketplace';
import { finishSignIn, isLoginCallback, marketplaceAccount, marketplaceEnabled } from './marketplace-api';
import '@fontsource-variable/manrope';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans/700.css';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import './styles.css';

export type Catalog = {
  items: Item[];
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
};
// The shops a student can reserve from, and the one they're looking at.
export type Shops = { list: ShopInfo[]; current?: ShopInfo; choose: (shopId: string) => void };
const shopKey = 'astrashop.shop';

function currentScreen(): Screen {
  if (window.location.hash === '#image-credits') return 'credits';
  if (marketplaceEnabled && /^#marketplace(\/|$)/.test(window.location.hash)) return 'marketplace';
  return /^#(admin(\/|$)|shop$)/.test(window.location.hash) ? 'admin' : 'student';
}

// Shop staff tools load only when someone opens them, so students never download them.
const Admin = lazy(() => import('./Admin'));
const ImageCredits = lazy(() => import('./ImageCredits'));

function App() {
  const [screen, setScreen] = useState(currentScreen);
  const [account, setAccount] = useState(marketplaceAccount);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [signInError, setSignInError] = useState('');
  const [authReady, setAuthReady] = useState(() => !isLoginCallback());
  const [shellPainted, setShellPainted] = useState(false);
  const [readyTimeout, setReadyTimeout] = useState(false);
  const [startupReady, setStartupReady] = useState(false);
  const initialScreen = useRef(screen);
  const latestRequest = useRef(0);
  // undefined until loaded; an empty list (an older API, or no shop rows yet) falls back to the pilot catalog.
  const [shopList, setShopList] = useState<ShopInfo[]>();
  const [shopId, setShopId] = useState(() => { try { return localStorage.getItem(shopKey) ?? ''; } catch { return ''; } });
  const currentShop = shopList?.find(({ id }) => id === shopId) ?? shopList?.[0];
  useEffect(() => { getShops().then(setShopList, () => setShopList([])); }, []);
  useEffect(() => {
    const sync = () => setAccount(marketplaceAccount());
    window.addEventListener('marketplace-session-change', sync);
    return () => window.removeEventListener('marketplace-session-change', sync);
  }, []);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShellPainted(true));
    const failsafe = window.setTimeout(() => setReadyTimeout(true), 4000);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(failsafe);
    };
  }, []);
  const choose = useCallback((id: string) => {
    setShopId(id);
    try { localStorage.setItem(shopKey, id); } catch { /* this visit only */ }
  }, []);

  // Campus sign-in returns here from any screen; finishing it puts back the screen it started on.
  useEffect(() => {
    if (!isLoginCallback()) return;
    void finishSignIn()
      .catch((cause: Error) => setSignInError(cause.message))
      .finally(() => {
        setScreen(currentScreen());
        setAuthReady(true);
      });
  }, []);

  useEffect(() => {
    const syncScreen = () => {
      setScreen(currentScreen());
      if (window.location.hash !== '#shop-heading') window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', syncScreen);
    return () => window.removeEventListener('hashchange', syncScreen);
  }, []);

  const refresh = useCallback(async () => {
    if (!shopList) return;
    const id = ++latestRequest.current;
    setLoading(true);
    try {
      const updated = await (currentShop ? getShopItems(currentShop.id) : getItems());
      if (id !== latestRequest.current) return;
      setItems(updated);
      setError('');
    } catch (error) {
      if (id === latestRequest.current) setError((error as Error).message);
    } finally {
      if (id === latestRequest.current) setLoading(false);
    }
  }, [shopList, currentShop?.id]);

  useEffect(() => { void refresh(); }, [refresh]);

  useLayoutEffect(() => {
    if (screen === 'student' && window.location.hash === '#shop-heading') {
      document.getElementById('shop-heading')?.scrollIntoView({ block: 'start' });
    }
  }, [screen]);

  const initialLoadReady = initialScreen.current !== 'student' || (shopList !== undefined && !loading);
  useEffect(() => {
    if (!startupReady && (readyTimeout || (authReady && shellPainted && initialLoadReady))) {
      setStartupReady(true);
    }
  }, [startupReady, readyTimeout, authReady, shellPainted, initialLoadReady]);

  const catalog = { items, loading, error, refresh };
  const shops: Shops = { list: shopList ?? [], current: currentShop, choose };
  return (
    <>
      <BrandPreloader ready={startupReady} />
      <a className="skip-link" href="#main" onClick={(event) => {
        event.preventDefault();
        document.getElementById('main')?.focus();
      }}>Skip to content</a>
      <GlobalHeader screen={screen} />
      <main id="main" tabIndex={-1} className={screen === 'admin' ? 'main-admin' : 'shell main-content'}>
        {signInError && <p className="notice error shell" role="alert">{signInError}</p>}
        <div hidden={screen !== 'student'}><Student catalog={catalog} shops={shops} active={screen === 'student'} /></div>
        {screen === 'admin' && <Suspense fallback={<div className="shell main-content"><p role="status" className="hint">Loading workspace…</p></div>}><Admin key={account} /></Suspense>}
        {screen === 'marketplace' && <Marketplace />}
        {screen === 'credits' && <Suspense fallback={<div className="shell main-content"><p role="status" className="hint">Loading image credits…</p></div>}><ImageCredits /></Suspense>}
      </main>
      {screen !== 'admin' && (
        <footer className="site-footer">
          <div className="shell footer-inner">
            <a className="footer-brand" href="#"><BrandMark /><span>astrashop</span></a>
            <p className="hint">Campus supplies and student exchange.</p>
            <nav className="footer-links" aria-label="Footer">
              <a href="#admin">For shops</a>
              <a href="#image-credits">Image credits</a>
            </nav>
          </div>
        </footer>
      )}
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
