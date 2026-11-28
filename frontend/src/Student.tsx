import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ApiError, getMyReservations, getReservation, reserveItem, type Item, type Reservation } from './api';
import { age, availability, groupCode, until } from './format';
import { Rupees } from './Rupees';
import {
  demoMode, marketplaceAccount, marketplaceEnabled, marketRequest, setDemoIdentity, signedIn, startSignIn,
  type DemoIdentity, type Listing, type Page,
} from './marketplace-api';
import { ListingCard } from './marketplace-ui';
import { ArrowIcon, SearchIcon, TicketArt } from './BrandArt';
import { ProductImage } from './ProductImage';
import { PageHeader } from './PageHeader';
import type { Catalog, Shops } from './main';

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
    return match ? { shopId: decodeURIComponent(match[1]), itemId: decodeURIComponent(match[2]) } : { invalid: true };
  } catch {
    return { invalid: true };
  }
}
const itemHref = (item: Item, shopId: string) => `#item/${encodeURIComponent(item.shopId ?? (shopId || '-'))}/${encodeURIComponent(item.id)}`;
function Photo({ item, large = false }: { item: Item; large?: boolean }) {
  return <ProductImage name={item.name} photoUrl={item.photoUrl} className={large ? 'item-photo' : 'entry-photo'} large={large} decorative={!large} />;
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
      <div className="from-students-head">
        <h2 id="from-students-heading">From students</h2>
        <a href="#marketplace">More in the marketplace</a>
      </div>
      <div className="market-grid">{listings.map((listing) => <ListingCard key={listing.id} listing={listing} />)}</div>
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
    <div className="notice sign-in-prompt" role="status" ref={prompt}>
      <p>Sign in with your campus account to reserve. You can hold up to three items at a time at each shop.</p>
      {demoMode ? (
        <label>Local demo student
          <select className="field-control" defaultValue="" onChange={(event) => setDemoIdentity(event.target.value as DemoIdentity)}>
            <option value="" disabled>Choose an account</option>
            <option value="asha">Asha</option><option value="ravi">Ravi</option><option value="neha">Neha</option>
          </select>
        </label>
      ) : (
        <button type="button" className="reserve" onClick={() => void startSignIn().catch((cause: Error) => setError(cause.message))}>
          Campus sign-in
        </button>
      )}
      {error && <p className="error">{error}</p>}
    </div>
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
      void refreshReservations(); // passes made on another device appear as soon as the student signs in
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
  useEffect(() => {
    if (itemRoute?.shopId && shops.current?.id !== itemRoute.shopId && shops.list.some(({ id }) => id === itemRoute.shopId)) shops.choose(itemRoute.shopId);
  }, [itemRoute?.shopId, shops.list.length]);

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
    setNotice(''); // a "held" banner from earlier may no longer be true
    // The account knows every hold, including ones made on another phone or before this browser was cleared.
    const fresh = new Set<string>();
    if (account) {
      try {
        const passes = await getMyReservations(scope.controller.signal);
        if (!isCurrent(scope)) return;
        for (const pass of [...passes].reverse()) { // oldest first, so the newest ends up on top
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
    // Coming back to the tab is when a student checks whether the shop has set it aside.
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
      // Only a definite rejection drops the attempt; a throttled one keeps its id for "Retry reservation".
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
        setReserveError('Reservation confirmation is pending. Retry it from My reservations.');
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
  // Items carry their own pickup hours; a shop with no items yet shows its own.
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
      <button type="button" className="reserve" disabled={!!reserving} onClick={(event) => void reserve(item, event.currentTarget)}>
        {reserving === item.id ? 'Reserving…' : pending ? 'Retry' : held ? 'Reserve another' : label ?? 'Reserve'}
      </button>
    );
  };
  const detail = itemRoute && catalog.items.find(({ id }) => id === itemRoute.itemId);

  return (
    <>
      {itemRoute ? <a className="back-link" href="#">← All items{shops.current ? ` at ${shops.current.name}` : ''}</a> : (
        <div className="storefront-intro">
          <PageHeader className="store-hero" titleId="store-title" eyebrow="Campus shopping" title="Your campus essentials, in one place."
            description="Find class supplies from campus shops, or discover items, services, and help from fellow students.">
            <div className="store-context">
              <p className="context-label">Shopping at</p>
              <strong>{shops.current?.name ?? 'Campus stationery shop'}</strong>
              <dl>
                <div><dt>Pickup hours</dt><dd>{sharedWindow || 'See individual items'}</dd></div>
                <div><dt>Payment</dt><dd>At the shop when you collect</dd></div>
              </dl>
              <div className="hero-actions">
                <a className="hero-primary" href="#shop-heading">Browse supplies <ArrowIcon /></a>
                {marketplaceEnabled && <a className="hero-secondary" href="#marketplace">Student marketplace</a>}
              </div>
            </div>
          </PageHeader>
          <div className="find">
            <div className="store-search">
              <SearchIcon />
              <label className="visually-hidden" htmlFor="item-search">What do you need for class?</label>
              <input id="item-search" className="search-control" type="search" placeholder="Lab record book, drafter, graph paper" autoComplete="off"
                value={query} onChange={(event) => setQuery(event.target.value)} />
              <span className="search-caption">Search campus supplies</span>
            </div>
            <div className="courses text-tabs" role="group" aria-label="Filter by course">
              <button type="button" aria-pressed={!course} onClick={() => setCourse(undefined)}>All essentials</button>
              {courses.map((name) => (
                <button type="button" key={name} aria-pressed={course === name} onClick={() => setCourse(name)}>
                  {name}
                </button>
              ))}
              <span className="count" aria-live="polite">{visibleItems.length} {visibleItems.length === 1 ? 'item' : 'items'}</span>
            </div>
          </div>
        </div>
      )}

      {/* The new pass is the visible confirmation; announce it without shifting the page. */}
      <p className="visually-hidden" role="status">{notice}</p>
      {reserveError && <p className="notice error" role="alert">{reserveError}</p>}
      {needSignIn && active && <SignInPrompt key={signInRequest} />}

      <div className={filtering || itemRoute ? 'student-layout is-filtering' : 'student-layout'}>
        {itemRoute ? (
          <article className="item-page">
            {itemRoute.invalid ? (
              <div className="empty"><h1 className="page-title">Invalid item link</h1><p>This item link could not be read.</p><a href="#">See what’s on the shelf</a></div>
            ) : catalog.error ? (
              <div className="empty">
                <h1 className="page-title">Could not load this item</h1>
                <p className="notice error" role="alert">{catalog.error}</p>
                <button type="button" className="text-button" disabled={catalog.loading} onClick={() => void catalog.refresh()}>
                  {catalog.loading ? 'Retrying…' : 'Retry item'}
                </button>
              </div>
            ) : !detail ? (
              catalog.loading ? <p role="status" className="hint">Loading the item…</p> : (
                <div className="empty"><p>This item isn’t in the shop’s catalog any more.</p><a href="#">See what’s on the shelf</a></div>
              )
            ) : (() => {
              const stock = availability(detail.stock);
              const { held } = holdFor(detail);
              return (
                <div className="item-layout">
                  <Photo item={detail} large />
                  <div className="item-details">
                    {detail.course && <p className="entry-course">{detail.course}</p>}
                    <h1 className="page-title item-title">{detail.name}</h1>
                    <p className="price item-price"><Rupees value={detail.price} /></p>
                    <p className={`availability ${stock.level}`}><span className="dot" aria-hidden="true" />{stock.text}</p>
                    <dl className="item-facts">
                      {shops.current && <div><dt>Pick up at</dt><dd>{shops.current.name}</dd></div>}
                      {detail.pickupWindow && <div><dt>Open</dt><dd>{detail.pickupWindow}</dd></div>}
                      <div><dt>Shelf counted</dt><dd><time dateTime={detail.confirmedAt}>{age(detail.confirmedAt)}</time></dd></div>
                    </dl>
                    {held && <p className="notice success">Held for you. Show code <strong>{groupCode(held.code)}</strong> at the counter.</p>}
                    {detail.sample && <p className="pass-sample">Sample stock, not a real shop item</p>}
                    <div className="item-reserve">
                      <p className="price"><Rupees value={detail.price} /></p>
                      {reserveButton(detail, 'Reserve for pickup') || <p className="hint">Sold out. Check back after the next delivery.</p>}
                    </div>
                    <p className="hint">You pay at the counter when you collect. The shop holds it until the time on your pass.</p>
                  </div>
                </div>
              );
            })()}
          </article>
        ) : (
          <div className="catalog-column">
            <section className="sheet sheet-ruled" aria-labelledby="shop-heading">
              <div className="sheet-head">
                <div className="sheet-title">
                  <h2 id="shop-heading">{shops.current?.name ?? 'Campus stationery shop'}</h2>
                  {sharedWindow && <p className="hours">Open {sharedWindow}</p>}
                </div>
                {shops.list.length > 1 && (
                  <label className="shop-picker">Shop
                    <select value={shopId} onChange={(event) => shops.choose(event.target.value)}>
                      {shops.list.map((shop) => <option key={shop.id} value={shop.id}>{shop.name}</option>)}
                    </select>
                  </label>
                )}
                {sampleStock && <span className="sample-flag">Sample stock</span>}
                <button type="button" className="text-button" disabled={catalog.loading} onClick={() => void catalog.refresh()}>
                  {catalog.loading ? 'Refreshing…' : 'Refresh stock'}
                </button>
              </div>
              {catalog.error && <p className="notice error" role="alert">{catalog.error}</p>}
              {catalog.loading && catalog.items.length === 0 && (
                <ul className="entries" aria-busy="true" aria-label="Loading items">
                  {[0, 1, 2, 3].map((n) => <li className="entry skeleton" key={n}><span className="entry-photo" /><span /><span /><span /></li>)}
                </ul>
              )}
              {!catalog.loading && !catalog.error && visibleItems.length === 0 && (
                <div className="empty">
                  <p>{search || course ? 'Nothing at this shop matches.' : 'The shop hasn’t listed anything yet.'}</p>
                  {(search || course) && (
                    <button type="button" className="text-button" onClick={() => { setQuery(''); setCourse(undefined); }}>Show everything</button>
                  )}
                </div>
              )}
              <ul className="entries">
                {visibleItems.map((item) => {
                  const { held } = holdFor(item);
                  const stock = availability(item.stock);
                  const href = itemHref(item, shopId);
                  return (
                    <li className="entry" key={item.id}>
                      <a className="entry-photo-link" href={href} tabIndex={-1} aria-hidden="true"><Photo item={item} /></a>
                      {item.course && <p className="entry-course">{item.course}</p>}
                      <h2 className="entry-name"><a href={href}>{item.name}</a></h2>
                      <div className="entry-purchase">
                        <p className="entry-price price"><Rupees value={item.price} /></p>
                        {reserveButton(item)}
                      </div>
                      <p className={`availability ${stock.level}`}><span className="dot" aria-hidden="true" />{stock.text}</p>
                      <p className="entry-meta">
                        {held ? <>Held for you, code {groupCode(held.code)}</> : <>Counted <time dateTime={item.confirmedAt}>{age(item.confirmedAt)}</time></>}
                        {!sharedWindow && <>, open {item.pickupWindow}</>}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </section>
            {search && <FromStudents search={search} />}
          </div>
        )}

        <aside className="panel panel-tinted passes" aria-labelledby="passes-heading">
          <div className="passes-head">
            <div>
              <h2 id="passes-heading">Your pickup passes</h2>
              <p className="hint">Refresh to check if your item is set aside. Show your code at the counter.</p>
            </div>
            {attempts.length > 0 && (
              <button type="button" className="text-button" disabled={refreshing} onClick={() => void refreshReservations()}>
                {refreshing ? 'Checking…' : 'Refresh'}
              </button>
            )}
          </div>
          {refreshError && <p className="notice error" role="alert">{refreshError}</p>}
          {attempts.length === 0 && (
            <div className="passes-welcome">
              <TicketArt />
              <p className="passes-empty"><strong>No reservations yet</strong></p>
              <ol className="pickup-steps">
                <li><span>1</span> Choose an item</li>
                <li><span>2</span> Reserve a unit</li>
                <li><span>3</span> Collect with your pickup code</li>
              </ol>
              <p className="hint">Your pickup code will appear here. Pay at the shop when you collect.</p>
            </div>
          )}
          <div className="pass-stack">
            {attempts.map((entry) => {
              const { reservation } = entry;
              const state = reservation?.status === 'HELD' && !reservation.setAsideAt ? 'waiting' : (reservation?.status ?? 'PENDING').toLowerCase();
              return (
                <article className={`pass pass-${state}`} key={entry.id}>
                  <div className="pass-head">
                    <p className="pass-status">
                      {!reservation ? 'Not confirmed yet'
                        : reservation.status !== 'HELD' ? statusLabel[reservation.status]
                          : reservation.setAsideAt ? 'Set aside for you' : 'Reserved, waiting for the shop'}
                    </p>
                    {reservation ? (
                      <p className="pass-code"><span className="visually-hidden">Pickup code </span>{groupCode(reservation.code)}</p>
                    ) : (
                      <button type="button" className="reserve" disabled={!!reserving} onClick={() => void reserve({
                        id: entry.itemId, name: entry.itemName, pickupWindow: entry.pickupWindow, sample: entry.sample,
                      })}>{reserving === entry.itemId ? 'Reserving…' : 'Retry reservation'}</button>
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
                    {entry.sample && <p className="pass-sample">Sample stock, not a real hold</p>}
                  </div>
                </article>
              );
            })}
          </div>
        </aside>
      </div>
    </>
  );
}
