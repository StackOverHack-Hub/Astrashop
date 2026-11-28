import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { getItems, getShopItems, getShops, type Item, type ShopInfo } from './api';
import { Student } from './Student';
import { Marketplace } from './Marketplace';
import { BrandMark } from './BrandArt';
import { finishSignIn, isLoginCallback, marketplaceAccount, marketplaceEnabled } from './marketplace-api';
import '@fontsource-variable/bricolage-grotesque/opsz.css';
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

function currentScreen() {
  if (window.location.hash === '#image-credits') return 'credits';
  if (marketplaceEnabled && /^#marketplace(\/|$)/.test(window.location.hash)) return 'marketplace';
  return /^#(admin(\/|$)|shop$)/.test(window.location.hash) ? 'admin' : 'student';
}

// Shop staff tools load only when someone opens them, so students never download them.
const Admin = lazy(() => import('./Admin'));
const ImageCredits = lazy(() => import('./ImageCredits'));

function App() {
  const header = useRef<HTMLDivElement>(null);
  const [screen, setScreen] = useState(currentScreen);
  const [account, setAccount] = useState(marketplaceAccount);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [signInError, setSignInError] = useState('');
  const latestRequest = useRef(0);
  // undefined until loaded; an empty list (an older API, or no shop rows yet) falls back to the pilot catalog.
  const [shopList, setShopList] = useState<ShopInfo[]>();
  const [shopId, setShopId] = useState(() => { try { return localStorage.getItem(shopKey) ?? ''; } catch { return ''; } });
  const currentShop = shopList?.find(({ id }) => id === shopId) ?? shopList?.[0];
  // The header can wrap when the viewport or text size changes. Keep sticky
  // panels and scroll targets below its actual height.
  useLayoutEffect(() => {
    const element = header.current;
    if (!element) return;
    const measure = () => document.documentElement.style.setProperty('--site-header-height', `${element.getBoundingClientRect().height}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => { observer.disconnect(); document.documentElement.style.removeProperty('--site-header-height'); };
  }, []);
  useEffect(() => { getShops().then(setShopList, () => setShopList([])); }, []);
  useEffect(() => {
    const sync = () => setAccount(marketplaceAccount());
    window.addEventListener('marketplace-session-change', sync);
    return () => window.removeEventListener('marketplace-session-change', sync);
  }, []);
  const choose = useCallback((id: string) => {
    setShopId(id);
    try { localStorage.setItem(shopKey, id); } catch { /* this visit only */ }
  }, []);

  // Campus sign-in returns here from any screen; finishing it puts back the screen it started on.
  useEffect(() => {
    if (!isLoginCallback()) return;
    void finishSignIn().catch((cause: Error) => setSignInError(cause.message)).finally(() => setScreen(currentScreen()));
  }, []);

  useEffect(() => {
    const syncScreen = () => {
      setScreen(currentScreen());
      // The catalog link is an in-page anchor; other routes begin below the shared header.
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

  const catalog = { items, loading, error, refresh };
  const shops: Shops = { list: shopList ?? [], current: currentShop, choose };
  return (
    <>
      {/* Moves focus instead of changing the hash, which picks the screen. */}
      <a className="skip-link" href="#main" onClick={(event) => {
        event.preventDefault();
        document.getElementById('main')?.focus();
      }}>Skip to content</a>
      <div className="site-header" ref={header}><header className="masthead shell">
        <a className="wordmark" href="#" aria-label="Astrashop, find supplies">
          <BrandMark />
          astrashop
        </a>
        <nav aria-label="Main navigation" className="navigation">
          <a href="#" aria-current={screen === 'student' ? 'page' : undefined}>Find supplies</a>
          {marketplaceEnabled && <a href="#marketplace" aria-current={screen === 'marketplace' ? 'page' : undefined}>Marketplace</a>}
          <a href="#admin" aria-current={screen === 'admin' ? 'page' : undefined}>For shops</a>
        </nav>
      </header></div>
      <main id="main" tabIndex={-1} className="shell content">
        {signInError && <p className="notice error" role="alert">{signInError}</p>}
        <div hidden={screen !== 'student'}><Student catalog={catalog} shops={shops} active={screen === 'student'} /></div>
        {screen === 'admin' && <Suspense fallback={<p role="status" className="hint">Loading the shop admin…</p>}><Admin key={account} /></Suspense>}
        {screen === 'marketplace' && <Marketplace />}
        {screen === 'credits' && <Suspense fallback={<p role="status" className="hint">Loading image credits…</p>}><ImageCredits /></Suspense>}
      </main>
      <footer className="site-footer shell">
        <a className="wordmark" href="#"><BrandMark />astrashop</a>
        <p>Campus supplies and student exchange.</p>
        <a className="footer-link" href="#admin">For shops</a>
        <a className="footer-link" href="#image-credits">Image credits</a>
      </footer>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
