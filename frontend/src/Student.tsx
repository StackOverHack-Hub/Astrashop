import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ApiError, getMyReservations, getReservation, reserveItem, type Item, type Reservation } from './api';
import { ArrowLeftIcon, PassIcon, SearchIcon } from './components/Icons';
import { StatusBadge, type BadgeTone } from './components/StatusBadge';
import { age, availability, groupCode, until } from './format';
import {
  demoMode, marketplaceAccount, marketplaceEnabled, marketRequest, setDemoIdentity, signedIn, startSignIn,
  type DemoIdentity, type Listing, type Page,
} from './marketplace-api';
import { ListingCard } from './marketplace-ui';
import { ProductImage } from './ProductImage';
import type { Catalog, Shops } from './main';
import { Rupees } from './Rupees';

type Attempt = {
  id: string;
  itemId: string;
  itemName: string;
  pickupWindow: string;
  sample?: boolean;
  reservation?: Reservation;
};

// Old arrays did not record which account owned their responses. Discard those
// caches; the account endpoint restores its passes without trusting old codes.
const storageKey = (account: string) => account === 'guest' ? 'astrashop.reservations' : `astrashop.reservations.${account}`;
type SessionScope = { account: string; controller: AbortController };
const newScope = (): SessionScope => ({ account: marketplaceAccount(), controller: new AbortController() });
const statusLabel = { HELD: 'Ready at the counter', COLLECTED: 'Collected', RELEASED: 'Released by the shop', EXPIRED: 'Expired' };

function restoreAttempts(): Attempt[] {
  try {
    const account = marketplaceAccount();
    const stored = JSON.parse(localStorage.getItem(storageKey(account)) ?? 'null');
    if (stored?.version !== 2 || stored.account !== account) {
      localStorage.removeItem(storageKey(account));
      return [];
    }
    const records = stored.attempts;
    return Array.isArray(records) ? records.filter((record) => (
      typeof record?.id === 'string' && typeof record.itemId === 'string' && typeof record.itemName === 'string' &&
      typeof record.pickupWindow === 'string' && (!record.reservation || (
        typeof record.reservation.code === 'string' && Object.hasOwn(statusLabel, record.reservation.status)
      ))
    )) : [];
  } catch {
    return [];
  }
}

// #item/<shop>/<item> opens one item's page; it is a plain link, so it can be shared.
function readItemRoute() {
  const hash = window.location.hash;
  if (!/^#item(?:\/|$)/.test(hash)) return undefined;
  const match = hash.match(/^#item\/([^/]+)\/([^/]+)$/);
  try {
    return match ? { shopId: decodeURIComponent(match[1]), itemId: decodeURIComponent(match[2]) } : { invalid: true as const };
  } catch {
    return { invalid: true as const };
  }
}
const itemHref = (item: Item, shopId: string) => `#item/${encodeURIComponent(item.shopId ?? (shopId || '-'))}/${encodeURIComponent(item.id)}`;

const stockTone = (level: 'in' | 'low' | 'out'): BadgeTone =>
  level === 'in' ? 'available' : level === 'low' ? 'limited' : 'unavailable';

function Photo({ item, size = 'card' }: { item: Item; size?: 'card' | 'detail' }) {
  const large = size === 'detail';
  return (
    <ProductImage
      name={item.name}
      photoUrl={item.photoUrl}
      className={large ? 'item-detail-photo' : 'product-photo'}
      large={large}
      decorative={!large}
    />
  );
}

// Marketplace offers that match the search, so a student sees second-hand options next to the shop's.
function FromStudents({ search }: { search: string }) {
  const [listings, setListings] = useState<Listing[]>([]);
  useEffect(() => {
    setListings([]);
    if (!marketplaceEnabled || search.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      marketRequest<Page<Listing>>(`/listings?q=${encodeURIComponent(search)}`, { signal: controller.signal })
        .then((page) => setListings(page.entries.slice(0, 3)), () => setListings([]));
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [search]);
  if (!listings.length) return null;
  return (
    <section className="from-students" aria-labelledby="from-students-heading">
      <div className="section-head">
        <div>
          <p className="section-kicker">Campus Marketplace</p>
          <h2 id="from-students-heading">From students</h2>
        </div>
        <a className="btn-link" href="#marketplace">Browse all student offers</a>
      </div>
      <div className="market-grid">{listings.map((listing) => <ListingCard key={listing.id} listing={listing} headingLevel={3} />)}</div>
    </section>
  );
}

// Shown when a signed-out student taps Reserve: holds belong to an account so one person can't hold a whole shelf.
function SignInPrompt() {
  const [error, setError] = useState('');
  const prompt = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const control = prompt.current?.querySelector<HTMLSelectElement | HTMLButtonElement>('select, button');
    control?.focus({ preventScroll: true });
    prompt.current?.scrollIntoView({ block: 'center' });
  }, []);
  return (
    <div className="notice notice-info sign-in-prompt" role="status" ref={prompt}>
      <p>Sign in with your campus account to reserve. You can hold up to three items at a time at each shop.</p>
      {demoMode ? (
        <label className="inline-select-label">
          <span>Local demo student</span>
          <select className="field-control" defaultValue="" onChange={(event) => setDemoIdentity(event.target.value as DemoIdentity)}>
            <option value="" disabled>Choose an account</option>
            <option value="asha">Asha</option><option value="ravi">Ravi</option><option value="neha">Neha</option>
          </select>
        </label>
      ) : (
        <button type="button" className="btn btn-primary" onClick={() => void startSignIn().catch((cause: Error) => setError(cause.message))}>
          Campus sign-in
        </button>
      )}
      {error && <p className="notice error">{error}</p>}
    </div>
  );
}

function PassCard({
  entry,
  reserving,
  onRetry,
}: {
  entry: Attempt;
  reserving?: string;
  onRetry: (entry: Attempt, origin?: HTMLButtonElement) => void;
}) {
  const { reservation } = entry;
  const state = reservation?.status === 'HELD' && !reservation.setAsideAt ? 'waiting' : (reservation?.status ?? 'PENDING').toLowerCase();
  const badgeTone: BadgeTone = !reservation ? 'pending'
    : reservation.status === 'HELD' ? (reservation.setAsideAt ? 'active' : 'pending')
      : reservation.status === 'EXPIRED' ? 'expired'
        : reservation.status === 'RELEASED' ? 'unavailable' : 'neutral';

  return (
    <article className={`pass pass-${state}`}>
      <div className="pass-head">
        <div className="pass-status-row">
          <StatusBadge tone={badgeTone}>
            {!reservation ? 'Pending confirmation'
              : reservation.status !== 'HELD' ? statusLabel[reservation.status]
                : reservation.setAsideAt ? 'Set aside for you' : 'Waiting for shop'}
          </StatusBadge>
          {entry.sample && <StatusBadge tone="limited">Sample</StatusBadge>}
        </div>
        {reservation ? (
          <p className="pass-code"><span className="visually-hidden">Pickup code </span>{groupCode(reservation.code)}</p>
        ) : (
          <button type="button" className="btn btn-primary btn-sm" disabled={!!reserving} onClick={(event) => onRetry(entry, event.currentTarget)}>
            {reserving === entry.itemId ? 'Reserving…' : 'Retry reservation'}
          </button>
        )}
      </div>
      <div className="pass-body">
        <h3>{entry.itemName}</h3>
        {reservation?.status === 'HELD' && (
          <dl className="pass-fields">
            {reservation.expiresAt && (
              <div><dt>Collect by</dt><dd><time dateTime={reservation.expiresAt}>{until(reservation.expiresAt)}</time></dd></div>
            )}
            {reservation.setAsideAt && (
              <div><dt>Set aside</dt><dd><time dateTime={reservation.setAsideAt}>{until(reservation.setAsideAt)}</time></dd></div>
            )}
            <div><dt>Hours</dt><dd>{entry.pickupWindow}</dd></div>
          </dl>
        )}
      </div>
    </article>
  );
}

export function Student({ catalog, shops, active }: { catalog: Catalog; shops: Shops; active: boolean }) {
  const [query, setQuery] = useState('');
  const [course, setCourse] = useState<string>();
  const [attempts, setAttempts] = useState(restoreAttempts);
  const saved = useRef(attempts);
  const session = useRef<SessionScope>(newScope());
  const submitting = useRef<SessionScope | undefined>(undefined);
  const checking = useRef<SessionScope | undefined>(undefined);
  const [reserving, setReserving] = useState<string>();
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState('');
  const [reserveError, setReserveError] = useState('');
  const [refreshError, setRefreshError] = useState('');
  const [needSignIn, setNeedSignIn] = useState(false);
  const [signInRequest, setSignInRequest] = useState(0);
  const signInOrigin = useRef<HTMLButtonElement | null>(null);
  const [itemRoute, setItemRoute] = useState(readItemRoute);

  useEffect(() => {
    if (session.current.controller.signal.aborted) session.current = newScope();
    const sync = () => {
      if (session.current.account !== marketplaceAccount()) {
        const interrupted = marketplaceAccount() === 'guest' && submitting.current === session.current;
        session.current.controller.abort();
        session.current = newScope();
        submitting.current = undefined;
        checking.current = undefined;
        saved.current = restoreAttempts();
        setAttempts(saved.current);
        setReserving(undefined);
        setRefreshing(false);
        setNotice('');
        setReserveError('');
        setRefreshError('');
        setNeedSignIn(interrupted);
        if (interrupted) setSignInRequest((request) => request + 1);
      }
      if (!signedIn()) return;
      setNeedSignIn(false);
      const origin = signInOrigin.current;
      signInOrigin.current = null;
      if (origin) requestAnimationFrame(() => {
        if (!origin.isConnected) return;
        origin.focus({ preventScroll: true });
        origin.scrollIntoView({ block: 'center' });
      });
      void refreshReservations();
    };
    const route = () => setItemRoute(readItemRoute());
    window.addEventListener('marketplace-session-change', sync);
    window.addEventListener('hashchange', route);
    return () => {
      session.current.controller.abort();
      window.removeEventListener('marketplace-session-change', sync);
      window.removeEventListener('hashchange', route);
    };
  }, []);

  // A shared item link can point at a shop other than the one this student last looked at.
  const routeShopId = itemRoute && 'shopId' in itemRoute ? itemRoute.shopId : '';
  useEffect(() => {
    if (routeShopId && shops.current?.id !== routeShopId && shops.list.some(({ id }) => id === routeShopId)) {
      shops.choose(routeShopId);
    }
  }, [routeShopId, shops.list.length]);

  function isCurrent(scope: SessionScope) {
    return session.current === scope && scope.account === marketplaceAccount() && !scope.controller.signal.aborted;
  }

  function save(next: Attempt[], scope = session.current) {
    if (!isCurrent(scope)) return;
    saved.current = next;
    setAttempts(next);
    try {
      localStorage.setItem(storageKey(scope.account), JSON.stringify({ version: 2, account: scope.account, attempts: next }));
    } catch {
      // The current tab can still show and retry reservations when storage is unavailable.
    }
  }

  function update(attempt: Attempt, scope = session.current) {
    if (!isCurrent(scope)) return;
    const current = saved.current.find(({ id }) => attempt.id === id);
    if (!current) {
      save([attempt, ...saved.current], scope);
      return;
    }
    if (current.reservation && current.reservation.status !== 'HELD' && attempt.reservation?.status === 'HELD') return;
    save(saved.current.map((entry) => entry.id === attempt.id ? attempt : entry), scope);
  }

  async function refreshReservations() {
    const scope = session.current;
    const account = signedIn();
    if (!isCurrent(scope) || checking.current === scope || (!account && saved.current.length === 0)) return;
    checking.current = scope;
    setRefreshing(true);
    setRefreshError('');
    setNotice('');
    const fresh = new Set<string>();
    if (account) {
      try {
        const passes = await getMyReservations(scope.controller.signal);
        if (!isCurrent(scope)) return;
        for (const pass of [...passes].reverse()) {
          const entry = saved.current.find(({ id }) => id === pass.id);
          update({ ...(entry ?? { id: pass.id, itemId: pass.itemId, itemName: pass.itemName, pickupWindow: pass.pickupWindow, sample: pass.sample }), reservation: pass }, scope);
          fresh.add(pass.id);
        }
      } catch {
        if (!isCurrent(scope)) return;
        setRefreshError('Some statuses could not be refreshed. Showing the last known status.');
      }
    }
    const snapshot = saved.current.filter(({ id }) => !fresh.has(id));
    const results = await Promise.allSettled(snapshot.map(({ id }) => getReservation(id, scope.controller.signal)));
    if (!isCurrent(scope)) return;
    results.forEach((result, index) => {
      const entry = saved.current.find(({ id }) => id === snapshot[index].id);
      if (!entry) return;
      if (result.status === 'fulfilled') {
        update({ ...entry, reservation: result.value }, scope);
      } else if (entry.reservation || !(result.reason instanceof ApiError && result.reason.status === 404)) {
        setRefreshError('Some statuses could not be refreshed. Showing the last known status.');
      }
    });
    checking.current = undefined;
    setRefreshing(false);
  }

  useEffect(() => {
    if (!active) return;
    void refreshReservations();
    const onFocus = () => void refreshReservations();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [active]);

  async function reserve(item: Pick<Item, 'id' | 'name' | 'pickupWindow' | 'sample'>, origin?: HTMLButtonElement) {
    const scope = session.current;
    if (!isCurrent(scope) || submitting.current === scope) return;
    setReserveError('');
    setNotice('');
    if (!signedIn()) {
      signInOrigin.current = origin ?? null;
      setNeedSignIn(true);
      setSignInRequest((request) => request + 1);
      return;
    }
    let attempt = saved.current.find((entry) => entry.itemId === item.id && !entry.reservation);
    if (!attempt) {
      if (!window.crypto?.randomUUID) {
        setReserveError('Open Astrashop over HTTPS to reserve an item.');
        return;
      }
      attempt = {
        id: window.crypto.randomUUID(), itemId: item.id, itemName: item.name,
        pickupWindow: item.pickupWindow, sample: item.sample,
      };
    }
    submitting.current = scope;
    setReserving(item.id);
    update(attempt, scope);

    try {
      const reservation = await reserveItem(attempt.id, attempt.itemId, scope.controller.signal);
      if (!isCurrent(scope)) return;
      update({ ...attempt, reservation }, scope);
      setNotice(reservation.status === 'HELD'
        ? `${item.name} is held. Pickup code ${groupCode(reservation.code)}.`
        : `${item.name} reservation is ${statusLabel[reservation.status].toLowerCase()}.`);
      void catalog.refresh();
    } catch (error) {
      if (!isCurrent(scope)) return;
      if (error instanceof ApiError && error.status < 500 && error.status !== 429) {
        const id = attempt.id;
        save(saved.current.filter((entry) => entry.id !== id || entry.reservation), scope);
        if (error.status === 401) {
          signInOrigin.current = origin ?? null;
          setNeedSignIn(true);
          setSignInRequest((request) => request + 1);
        }
        const soldOut = error.status === 409 && error.code !== 'HOLD_LIMIT';
        setReserveError(soldOut ? 'Just sold out' : error.message);
        if (soldOut) void catalog.refresh();
      } else {
        setReserveError('Reservation confirmation is pending. Retry it from your pickup passes.');
      }
    } finally {
      if (isCurrent(scope)) {
        submitting.current = undefined;
        setReserving(undefined);
      }
    }
  }

  const search = query.trim().toLowerCase();
  const filtering = Boolean(search || course);
  const courses = [...new Set(catalog.items.map((item) => item.course).filter((c): c is string => !!c))].sort();
  const visibleItems = catalog.items.filter((item) => (!course || item.course === course)
    && `${item.name} ${item.course ?? ''}`.toLowerCase().includes(search));
  const windows = new Set(catalog.items.map((item) => item.pickupWindow));
  const sharedWindow = windows.size === 1 ? [...windows][0] : windows.size === 0 ? shops.current?.pickupWindow || undefined : undefined;
  const sampleStock = catalog.items.some((item) => item.sample);

  const shopId = shops.current?.id ?? '';
  const holdFor = (item: Item) => ({
    pending: attempts.some((entry) => entry.itemId === item.id && !entry.reservation),
    held: attempts.find((entry) => entry.itemId === item.id && entry.reservation?.status === 'HELD')?.reservation,
  });
  const reserveButton = (item: Item, label?: string) => {
    const { pending, held } = holdFor(item);
    return (item.stock > 0 || pending) && (
      <button type="button" className="btn btn-primary" disabled={!!reserving} onClick={(event) => void reserve(item, event.currentTarget)}>
        {reserving === item.id ? 'Reserving…' : pending ? 'Retry' : held ? 'Reserve another' : label ?? 'Reserve'}
      </button>
    );
  };

  const detail = itemRoute && 'itemId' in itemRoute ? catalog.items.find(({ id }) => id === itemRoute.itemId) : undefined;
  const spotlightItem = !filtering && !itemRoute
    ? (catalog.items.find((item) => item.photoUrl && item.stock > 0) ?? catalog.items.find((item) => item.stock > 0) ?? catalog.items[0])
    : undefined;
  const showLeadFeature = !filtering && visibleItems.length >= 5;

  const activePasses = attempts.filter((entry) => !entry.reservation || entry.reservation.status === 'HELD');
  const pastPasses = attempts.filter((entry) => entry.reservation && entry.reservation.status !== 'HELD');
  const retryPass = (entry: Attempt, origin?: HTMLButtonElement) => void reserve({
    id: entry.itemId, name: entry.itemName, pickupWindow: entry.pickupWindow, sample: entry.sample,
  }, origin);

  return (
    <div className="storefront">
      {itemRoute ? (
        <div className="detail-shell">
          <a className="back-link" href="#">
            <ArrowLeftIcon />
            <span>All items{shops.current ? ` at ${shops.current.name}` : ''}</span>
          </a>
        </div>
      ) : (
        <section className="store-hero" aria-label="Discover campus supplies">
          <div className="store-hero-copy">
            <div className="shop-meta-bar">
              <span className="section-kicker">{shops.current?.name ?? 'Campus stationery shop'}</span>
              {sharedWindow && <span className="shop-hours">Open {sharedWindow}</span>}
              {sampleStock && <StatusBadge tone="limited">Sample stock</StatusBadge>}
            </div>
            <h1 className="hero-title">
              Course supplies, <em className="serif-accent">reserved before class.</em>
            </h1>
            <p className="hero-subtitle">
              Check real-time shelf stock, hold what you need with a 6-digit pickup code, and pay in person at the counter.
            </p>
            <div className="store-search-row">
              <div className="search-field">
                <SearchIcon />
                <label htmlFor="item-search" className="visually-hidden">Search shop catalog</label>
                <input
                  id="item-search"
                  className="field-control search-input"
                  type="search"
                  placeholder="Search lab records, drafters, calculators…"
                  autoComplete="off"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                {query && (
                  <button type="button" className="btn-link search-clear" onClick={() => setQuery('')}>Clear</button>
                )}
              </div>
              {shops.list.length > 1 && (
                <label className="shop-picker">
                  <span>Shop</span>
                  <select className="field-control" value={shopId} onChange={(event) => shops.choose(event.target.value)}>
                    {shops.list.map((shop) => <option key={shop.id} value={shop.id}>{shop.name}</option>)}
                  </select>
                </label>
              )}
            </div>
          </div>

          {spotlightItem && (
            <aside className="hero-spotlight" aria-label="Featured supply">
              <a className="spotlight-media" href={itemHref(spotlightItem, shopId)} aria-label={`View ${spotlightItem.name}`}>
                <Photo item={spotlightItem} />
              </a>
              <div className="spotlight-body">
                <div className="spotlight-top">
                  <span className="section-kicker">Featured pick</span>
                  <StatusBadge tone={stockTone(availability(spotlightItem.stock).level)}>
                    {availability(spotlightItem.stock).text}
                  </StatusBadge>
                </div>
                <h2><a href={itemHref(spotlightItem, shopId)}>{spotlightItem.name}</a></h2>
                <div className="spotlight-foot">
                  <p className="price price-featured"><Rupees value={spotlightItem.price} /></p>
                  <div className="spotlight-actions">
                    {reserveButton(spotlightItem)}
                    <a className="btn btn-outline" href={itemHref(spotlightItem, shopId)}>Details</a>
                  </div>
                </div>
              </div>
            </aside>
          )}
        </section>
      )}

      <p className="visually-hidden" role="status">{notice}</p>
      {reserveError && <p className="notice error" role="alert">{reserveError}</p>}
      {needSignIn && active && <SignInPrompt key={signInRequest} />}

      {/* Pickup passes stay accessible without burying the storefront */}
      <section className={`passes-band${activePasses.length ? ' has-active' : ''}`} aria-labelledby="passes-heading">
        <div className="passes-band-head">
          <div className="passes-title-group">
            <PassIcon />
            <div>
              <h2 id="passes-heading">
                Your pickup passes
                {activePasses.length > 0 && <span className="tally">{activePasses.length}</span>}
              </h2>
              <p className="hint">
                {activePasses.length > 0
                  ? 'Show your 6-digit code at the counter. Refresh to check if your unit is set aside.'
                  : 'Nothing reserved yet. Tap Reserve on any item and your counter pass appears here.'}
              </p>
            </div>
          </div>
          <div className="passes-controls">
            {attempts.length > 0 && (
              <button type="button" className="btn btn-outline btn-sm" disabled={refreshing} onClick={() => void refreshReservations()}>
                {refreshing ? 'Checking…' : 'Refresh passes'}
              </button>
            )}
          </div>
        </div>
        {refreshError && <p className="notice error" role="alert">{refreshError}</p>}
        {activePasses.length > 0 && (
          <div className="pass-grid">
            {activePasses.map((entry) => (
              <PassCard key={entry.id} entry={entry} reserving={reserving} onRetry={retryPass} />
            ))}
          </div>
        )}
        {pastPasses.length > 0 && (
          <details className="passes-history">
            <summary>Past reservations ({pastPasses.length})</summary>
            <div className="pass-grid">
              {pastPasses.map((entry) => (
                <PassCard key={entry.id} entry={entry} reserving={reserving} onRetry={retryPass} />
              ))}
            </div>
          </details>
        )}
      </section>

      {itemRoute ? (
        <article className="item-detail-page">
          {'invalid' in itemRoute ? (
            <div className="empty-panel">
              <h1 className="section-title">Invalid item link</h1>
              <p>This item link could not be read.</p>
              <a className="btn btn-outline" href="#">See what’s on the shelf</a>
            </div>
          ) : catalog.error ? (
            <div className="empty-panel">
              <h1 className="section-title">Could not load this item</h1>
              <p className="notice error" role="alert">{catalog.error}</p>
              <button type="button" className="btn btn-outline" disabled={catalog.loading} onClick={() => void catalog.refresh()}>
                {catalog.loading ? 'Retrying…' : 'Retry item'}
              </button>
            </div>
          ) : !detail ? (
            catalog.loading ? <p role="status" className="hint">Loading item details…</p> : (
              <div className="empty-panel">
                <p>This item isn’t in the shop’s catalog any more.</p>
                <a className="btn btn-outline" href="#">See what’s on the shelf</a>
              </div>
            )
          ) : (() => {
            const stock = availability(detail.stock);
            const { held } = holdFor(detail);
            return (
              <div className="item-detail-grid">
                <div className="item-detail-media">
                  <Photo item={detail} size="detail" />
                </div>
                <div className="item-detail-info">
                  {detail.course && <p className="section-kicker">{detail.course}</p>}
                  <h1 className="detail-title item-title">{detail.name}</h1>
                  <div className="detail-price-row">
                    <p className="price price-detail"><Rupees value={detail.price} /></p>
                    <StatusBadge tone={stockTone(stock.level)}>{stock.text}</StatusBadge>
                  </div>
                  <dl className="facts-table">
                    {shops.current && <div><dt>Pick up at</dt><dd>{shops.current.name}</dd></div>}
                    {detail.pickupWindow && <div><dt>Open</dt><dd>{detail.pickupWindow}</dd></div>}
                    <div><dt>Shelf counted</dt><dd><time dateTime={detail.confirmedAt}>{age(detail.confirmedAt)}</time></dd></div>
                  </dl>
                  {held && (
                    <p className="notice success">
                      Held for you. Show code <strong>{groupCode(held.code)}</strong> at the counter.
                    </p>
                  )}
                  {detail.sample && <p className="hint">Sample stock, not a real shop item.</p>}
                  <div className="item-reserve">
                    <p className="price"><Rupees value={detail.price} /></p>
                    {reserveButton(detail, 'Reserve for pickup') || (
                      <p className="hint">Sold out. Check back after the next delivery.</p>
                    )}
                  </div>
                  <p className="hint">You pay at the counter when you collect. The shop holds it until the time on your pass.</p>
                </div>
              </div>
            );
          })()}
        </article>
      ) : (
        <section className="catalog-section" aria-labelledby="catalog-heading">
          <div className="catalog-toolbar">
            <div>
              <h2 id="catalog-heading" className="section-title">
                {course ? course : search ? `Matches for “${query.trim()}”` : 'Shop catalog'}
              </h2>
            </div>
            <div className="course-filter-bar">
              <div className="filter-tabs" role="group" aria-label="Filter by course">
                <button type="button" aria-pressed={!course} onClick={() => setCourse(undefined)}>All</button>
                {courses.map((name) => (
                  <button type="button" key={name} aria-pressed={course === name} onClick={() => setCourse(name)}>
                    {name}
                  </button>
                ))}
              </div>
              <span className="count" aria-live="polite">
                {visibleItems.length} {visibleItems.length === 1 ? 'item' : 'items'}
              </span>
              <button type="button" className="btn-link" disabled={catalog.loading} onClick={() => void catalog.refresh()}>
                {catalog.loading ? 'Refreshing…' : 'Refresh stock'}
              </button>
            </div>
          </div>

          {catalog.error && <p className="notice error" role="alert">{catalog.error}</p>}
          {catalog.loading && catalog.items.length === 0 && (
            <ul className="product-grid" aria-busy="true" aria-label="Loading items">
              {[0, 1, 2, 3].map((n) => (
                <li className="product-card skeleton-card" key={n}>
                  <span className="skeleton-media" />
                  <div className="skeleton-body"><span /><span /><span /></div>
                </li>
              ))}
            </ul>
          )}

          {!catalog.loading && !catalog.error && visibleItems.length === 0 && (
            <div className="empty-panel">
              <p>{search || course ? 'Nothing at this shop matches your search.' : 'The shop hasn’t listed anything yet.'}</p>
              {(search || course) && (
                <button type="button" className="btn btn-outline" onClick={() => { setQuery(''); setCourse(undefined); }}>
                  Show everything
                </button>
              )}
            </div>
          )}

          <ul className="product-grid">
            {visibleItems.map((item, index) => {
              const { held } = holdFor(item);
              const stock = availability(item.stock);
              const href = itemHref(item, shopId);
              const featured = showLeadFeature && index === 0;
              return (
                <li className={`product-card${featured ? ' is-featured' : ''}`} key={item.id}>
                  <a className="product-media-link" href={href} tabIndex={-1} aria-hidden="true">
                    <Photo item={item} />
                  </a>
                  <div className="product-body">
                    <div className="product-meta-top">
                      <span className="product-category">{item.course || 'Campus supply'}</span>
                      <StatusBadge tone={stockTone(stock.level)}>{stock.text}</StatusBadge>
                    </div>
                    <h3 className="product-title"><a href={href}>{item.name}</a></h3>
                    <p className="product-submeta">
                      {held ? <>Held for you · code <strong>{groupCode(held.code)}</strong></> : <>Counted <time dateTime={item.confirmedAt}>{age(item.confirmedAt)}</time></>}
                      {!sharedWindow && <> · {item.pickupWindow}</>}
                    </p>
                    <div className="product-footer">
                      <p className={`price${featured ? ' price-featured' : ''}`}><Rupees value={item.price} /></p>
                      {reserveButton(item)}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {search && <FromStudents search={search} />}
        </section>
      )}
    </div>
  );
}
