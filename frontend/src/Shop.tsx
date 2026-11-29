import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ApiError, confirmStock, getCatalog, getItems, getMe, getShopReservations, getShopStats, holdAction,
  type Counter, type HoldAction, type Item, type Me, type Reservation, type ShopStats,
} from './api';
import { StatusBadge } from './components/StatusBadge';
import { age, duration, groupCode, until } from './format';
import { demoIdentity, demoMode, setDemoIdentity, signedIn, startSignIn, type DemoIdentity } from './marketplace-api';
import type { Catalog } from './main';

const storageKey = 'astrashop.counter';

function readCounter(): Counter | undefined {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null');
    if (typeof saved?.key === 'string' && saved.key) return { key: saved.key };
    if (typeof saved?.shopId === 'string' && typeof saved.name === 'string') return { shopId: saved.shopId, name: saved.name };
  } catch {
    // Start locked.
  }
  return undefined;
}

function storeCounter(counter?: Counter) {
  try {
    if (counter) sessionStorage.setItem(storageKey, JSON.stringify(counter));
    else sessionStorage.removeItem(storageKey);
  } catch {
    // The current tab can still use it for this visit.
  }
}

// The counter's own catalog: an account sees every item of its shop, including any taken off sale
// (they still need counting); the pilot key sees the pilot shop's public catalog.
function useCounterItems(counter?: Counter): Catalog {
  const source = !counter ? '' : 'key' in counter ? '#key' : counter.shopId; // '#' never appears in a shop id
  const [state, setState] = useState({ source: '', items: [] as Item[], loading: false, error: '' });
  const latest = useRef(0);
  const refresh = useCallback(async () => {
    if (!source) return;
    const request = ++latest.current;
    setState((current) => ({ ...current, loading: true }));
    try {
      const items = await (source === '#key' ? getItems() : getCatalog(source));
      if (request === latest.current) setState({ source, items, loading: false, error: '' });
    } catch (error) {
      if (request === latest.current) setState((current) => ({ ...current, loading: false, error: (error as Error).message }));
    }
  }, [source]);
  useEffect(() => { void refresh(); }, [refresh]);
  return { ...state, items: state.source === source ? state.items : [], refresh };
}

// Staff open their shop's counter with their own account; the shops come from GET /me.
function CounterSignIn({ open, busy, accountManaged }: { open: (counter: Counter) => void; busy: boolean; accountManaged: boolean }) {
  const [session, setSession] = useState(0);
  const [me, setMe] = useState<Me>();
  const [error, setError] = useState('');
  useEffect(() => {
    const sync = () => setSession((n) => n + 1);
    window.addEventListener('marketplace-session-change', sync);
    return () => window.removeEventListener('marketplace-session-change', sync);
  }, []);
  useEffect(() => {
    setMe(undefined);
    setError('');
    if (!signedIn()) return;
    let current = true;
    getMe().then((value) => { if (current) setMe(value); }).catch((cause: Error) => { if (current) setError(cause.message); });
    return () => { current = false; };
  }, [session]);
  return (
    <section className="panel counter-sign-in" aria-labelledby="staff-heading">
      <div className="panel-head">
        <p className="section-kicker">Account access</p>
        <h2 id="staff-heading">Staff sign-in</h2>
      </div>
      {accountManaged ? (
        <p className="hint">Use the account menu above to sign in as shop staff.</p>
      ) : demoMode ? (
        <label className="stack-label">Local demo account
          <select className="field-control" value={demoIdentity()} onChange={(event) => setDemoIdentity(event.target.value as DemoIdentity)}>
            <option value="">Choose an account</option>
            <option value="owner">Shop owner</option><option value="staff">Shop staff</option><option value="asha">Asha, a student</option>
          </select>
        </label>
      ) : !signedIn() && (
        <button type="button" className="btn btn-primary" onClick={() => void startSignIn().catch((cause: Error) => setError(cause.message))}>
          Campus sign-in
        </button>
      )}
      {error && <p className="notice error" role="alert">{error}</p>}
      {me && (me.shops.length ? (
        <div className="counter-shops">
          {me.shops.map((shop) => (
            <button type="button" className="btn btn-primary" key={shop.shopId} disabled={busy}
              onClick={() => open({ shopId: shop.shopId, name: shop.name })}>Open {shop.name}</button>
          ))}
        </div>
      ) : <p className="hint">This account isn’t on any shop’s staff. Ask the shop owner to add it.</p>)}
    </section>
  );
}

// `shop` is the shop chosen in the admin console; the counter opens it directly.
export function Shop({ shop, accountManaged = false }: { shop?: { shopId: string; name: string }; accountManaged?: boolean }) {
  const [counter, setCounter] = useState(readCounter);
  const catalog = useCounterItems(counter);
  const [entry, setEntry] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [held, setHeld] = useState<Reservation[]>([]);
  const [stats, setStats] = useState<ShopStats>();
  const [statsError, setStatsError] = useState(false);
  const [codeQuery, setCodeQuery] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(Boolean(counter));
  const [saving, setSaving] = useState<string>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const inFlight = useRef(false);
  const latestStats = useRef(0);
  const codeInput = useRef<HTMLInputElement>(null);
  const closedIds = useRef(new Set<string>());
  const draftBase = useRef<Record<string, Pick<Item, 'stock' | 'version'>>>({});

  function signOut() {
    latestStats.current += 1;
    storeCounter();
    setCounter(undefined);
    setEntry('');
    setUnlocked(false);
    setHeld([]);
    setStats(undefined);
    setStatsError(false);
    setCodeQuery('');
    setDrafts({});
    draftBase.current = {};
    setNotice('');
    setError('');
  }

  function report(error: unknown, used = counter) {
    if (error instanceof ApiError && error.code === 'SESSION_CHANGED') return;
    const account = used && 'shopId' in used;
    if (error instanceof ApiError && error.status === 401) {
      signOut();
      setError(account ? 'This account can no longer open that counter. Sign in again or ask the shop owner.' : 'Shop key not accepted. Enter the key again.');
    } else {
      setError((error as Error).message);
    }
  }

  async function fetchHolds(candidate: Counter) {
    const holds = await getShopReservations(candidate).catch((error) => {
      throw error instanceof ApiError && error.status === 404 ? new ApiError(401, error.message) : error;
    });
    setHeld(holds.filter(({ id }) => !closedIds.current.has(id)));
  }

  async function fetchStats(candidate: Counter) {
    const request = ++latestStats.current;
    try {
      const numbers = await getShopStats(candidate);
      if (request !== latestStats.current) return;
      setStats(numbers);
      setStatsError(false);
    } catch {
      if (request === latestStats.current) setStatsError(true);
    }
  }

  async function loadHolds(candidate: Counter) {
    if (inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    setError('');
    try {
      await fetchHolds(candidate);
      storeCounter(candidate);
      setCounter(candidate);
      setEntry('');
      setUnlocked(true);
      void fetchStats(candidate);
    } catch (error) {
      report(error, candidate);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }

  useEffect(() => {
    const chosen = shop ?? counter;
    if (chosen) void loadHolds(chosen);
  }, [shop?.shopId]);

  async function write(id: string, action: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(id);
    setError('');
    setNotice('');
    try {
      await action();
    } catch (error) {
      report(error);
    } finally {
      inFlight.current = false;
      setSaving(undefined);
    }
  }

  async function finishHold(reservation: Reservation, action: HoldAction) {
    await write(reservation.id, async () => {
      try {
        await holdAction(reservation.id, action, counter!);
        if (action !== 'set-aside') {
          closedIds.current.add(reservation.id);
          setHeld((current) => current.filter(({ id }) => id !== reservation.id));
        }
        setNotice({
          'set-aside': `Set aside for code ${groupCode(reservation.code)}. The student's pass now says so.`,
          collect: 'Reservation marked collected.',
          release: 'Hold released. Put the unit back on the shelf if it was set aside.',
          returned: 'Marked back on the shelf.',
        }[action]);
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 409)) throw error;
        void fetchStats(counter!);
        await Promise.all([fetchHolds(counter!), catalog.refresh()]);
        throw error;
      }
      void fetchStats(counter!);
      await Promise.all([fetchHolds(counter!), catalog.refresh()]);
    });
  }

  async function saveStock(event: FormEvent<HTMLFormElement>, item: Item) {
    event.preventDefault();
    const value = drafts[item.id] ?? String(item.stock);
    const stock = Number(value);
    if (!value.trim() || !Number.isSafeInteger(stock) || stock < 0) {
      setNotice('');
      setError('Enter a whole number of units, zero or more.');
      return;
    }
    const clearDraft = () => {
      delete draftBase.current[item.id];
      setDrafts(({ [item.id]: _confirmed, ...remaining }) => remaining);
    };
    await write(item.id, async () => {
      try {
        await confirmStock(item.id, stock, draftBase.current[item.id] ?? item, counter!);
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          clearDraft();
          await Promise.all([catalog.refresh(), fetchHolds(counter!)]);
        }
        throw error;
      }
      await catalog.refresh();
      clearDraft();
      setNotice(`Stock confirmed for ${item.name}.`);
    });
  }

  const active = held.filter(({ status }) => status === 'HELD')
    .sort((a, b) => Number(!!a.setAsideAt) - Number(!!b.setAsideAt));
  const expired = held.filter(({ status }) => status === 'EXPIRED');
  const itemName = (r: Reservation) => catalog.items.find(({ id }) => id === r.itemId)?.name ?? r.itemId;
  const digits = codeQuery;
  const shown = digits ? active.filter((r) => r.code.startsWith(digits)) : active;
  const expiredMatches = digits.length === 6 ? expired.filter((r) => r.code === digits) : [];

  return (
    <div className="workspace-section">
      <header className="workspace-header">
        <div>
          <p className="section-kicker">{unlocked && counter && 'name' in counter ? counter.name : 'Operations'}</p>
          <h1 className="workspace-title">Counter</h1>
          <p className="hint">Set reserved units aside, hand them over against the code, and keep the shelf count honest.</p>
        </div>
        {unlocked && (
          <div className="form-actions">
            <button type="button" className="btn btn-outline btn-sm" disabled={loading || !!saving} onClick={() => void loadHolds(counter!)}>
              {loading ? 'Checking…' : 'Refresh'}
            </button>
            <button type="button" className="btn btn-outline btn-sm" disabled={loading || !!saving} onClick={signOut}>Lock counter</button>
          </div>
        )}
      </header>

      {error && <p className="notice error" role="alert">{error}</p>}
      {notice && <p className="notice success" role="status">{notice}</p>}

      {!unlocked ? (
        <div className="counter-auth-grid">
          <CounterSignIn accountManaged={accountManaged} busy={loading} open={(candidate) => void loadHolds(candidate)} />
          <form className="panel stack-form" onSubmit={(event) => {
            event.preventDefault();
            void loadHolds({ key: entry });
          }}>
            <div className="panel-head">
              <p className="section-kicker">Legacy pilot access</p>
              <h2>Counter key</h2>
              <p className="hint">Only for the pilot shop, until its staff sign in with accounts.</p>
            </div>
            <label htmlFor="shop-key">Shared counter key
              <input id="shop-key" className="field-control" type="password" value={entry} required autoComplete="off"
                onChange={(event) => setEntry(event.target.value)} />
            </label>
            <button className="btn btn-outline" disabled={loading || !entry.trim()}>{loading ? 'Checking key…' : 'Open with key'}</button>
          </form>
        </div>
      ) : (
        <>
          <div className="shop-grid">
            <section className="panel" aria-labelledby="holds-heading">
              <div className="panel-head panel-head-split">
                <div>
                  <h2 id="holds-heading">Pickups <span className="tally">{active.length}</span></h2>
                  <p className="hint">Set each one aside as it comes in. When the student arrives, check their code and hand it over.</p>
                </div>
              </div>

              <div className="code-check">
                <label htmlFor="code-check">Check a pickup code</label>
                <div className="code-entry">
                  <input id="code-check" className="field-control code-input" ref={codeInput} inputMode="numeric" autoComplete="off" placeholder="123 456"
                    value={groupCode(codeQuery)} onChange={(event) => setCodeQuery(event.target.value.replace(/\D/g, '').slice(0, 6))} />
                  {codeQuery && (
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => {
                      setCodeQuery('');
                      codeInput.current?.focus();
                    }}>Clear</button>
                  )}
                </div>
                {digits.length === 6 && shown.length === 1 && expiredMatches.length === 0 && (
                  <p className="notice success" role="status">
                    Matches {itemName(shown[0])}. {shown[0].setAsideAt ? 'Set aside.' : 'Still waiting to be set aside.'}
                  </p>
                )}
                {digits.length === 6 && shown.length > 0 && shown.length + expiredMatches.length > 1 && (
                  <p className="notice notice-info" role="status">This code matches more than one pass. Check the item and pickup deadline on the student’s pass.</p>
                )}
                {digits.length === 6 && shown.length === 0 && (
                  <p className="notice error" role="status">
                    {expiredMatches.length > 0
                      ? <>Code {groupCode(digits)} expired. Check the shelf reminder below.</>
                      : <>No active hold has code {groupCode(digits)}. Ask the student to refresh their pass.</>}
                  </p>
                )}
              </div>

              {expired.length > 0 && (
                <div className="putback">
                  <div className="putback-head">
                    <StatusBadge tone="expired">Expired pickups ({expired.length})</StatusBadge>
                    <p className="hint">Return any units that were set aside, then confirm they’re on the shelf before recounting.</p>
                  </div>
                  <ul>
                    {expired.map((reservation) => (
                      <li key={reservation.id}>
                        <span className="putback-code">{groupCode(reservation.code)}</span>
                        <span className="putback-item">
                          {itemName(reservation)}
                          {reservation.endedAt && <small>Expired <time dateTime={reservation.endedAt}>{age(reservation.endedAt)}</time></small>}
                        </span>
                        <button type="button" className="btn btn-outline btn-sm" disabled={loading || !!saving}
                          onClick={() => void finishHold(reservation, 'returned')}>Back on shelf</button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {active.length === 0 && <p className="empty-panel">No one is waiting. New reservations show up here with their code.</p>}
              <ul className="pickup-list">
                {shown.map((reservation) => (
                  <li className={`pickup${reservation.setAsideAt ? ' is-set-aside' : ''}`} key={reservation.id}>
                    <p className="pickup-code"><span className="visually-hidden">Pickup code </span>{groupCode(reservation.code)}</p>
                    <div className="pickup-info">
                      <h3>{itemName(reservation)}</h3>
                      <div className="pickup-meta">
                        <StatusBadge tone={reservation.setAsideAt ? 'active' : 'pending'}>
                          {reservation.setAsideAt ? 'Set aside' : 'Waiting'}
                        </StatusBadge>
                        <span className="hint">
                          {reservation.setAsideAt
                            ? <time dateTime={reservation.setAsideAt}>{age(reservation.setAsideAt)}</time>
                            : <>Reserved <time dateTime={reservation.createdAt}>{age(reservation.createdAt)}</time></>}
                          {reservation.expiresAt && <> · Holds until <time dateTime={reservation.expiresAt}>{until(reservation.expiresAt)}</time></>}
                        </span>
                      </div>
                    </div>
                    <div className="pickup-actions">
                      {!reservation.setAsideAt && (
                        <button type="button" className="btn btn-primary btn-sm" disabled={loading || !!saving} onClick={() => void finishHold(reservation, 'set-aside')}>Set aside</button>
                      )}
                      <button type="button" className={reservation.setAsideAt ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
                        disabled={loading || !!saving} onClick={() => void finishHold(reservation, 'collect')}>Collected</button>
                      <button type="button" className="btn-link danger-link" disabled={loading || !!saving} onClick={() => void finishHold(reservation, 'release')}>Release</button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="panel" aria-labelledby="stock-heading">
              <div className="panel-head">
                <h2 id="stock-heading">Shelf count</h2>
                <p className="hint">Count only units available to sell. Leave out every active reservation, even if its unit is still on the shelf.</p>
              </div>
              {catalog.error && <p className="notice error" role="alert">{catalog.error}</p>}
              {!catalog.loading && catalog.items.length === 0 && !catalog.error && <p className="empty-panel">No items to count yet.</p>}
              {catalog.loading && catalog.items.length === 0 && <p role="status" className="hint">Loading stock…</p>}
              {catalog.items.length > 0 && (
                <div className="ledger-table" role="table" aria-label="Shelf count ledger">
                  <div className="ledger-head" role="row">
                    <span role="columnheader">Item</span>
                    <span role="columnheader">Stock</span>
                    <span role="columnheader" className="visually-hidden">Confirm</span>
                  </div>
                  {catalog.items.map((item) => {
                    const dirty = item.id in drafts && drafts[item.id] !== String(item.stock);
                    return (
                      <form className={`ledger-row${dirty ? ' is-dirty' : ''}`} key={item.id} onSubmit={(event) => void saveStock(event, item)}>
                        <div className="ledger-item-cell">
                          <label className="ledger-item" htmlFor={`stock-${item.id}`}>
                            {item.name}<span className="visually-hidden">, units on the shelf</span>
                          </label>
                          <p className="ledger-meta">
                            Counted <time dateTime={item.confirmedAt}>{age(item.confirmedAt)}</time>
                            {item.active === false && <> · Off sale</>}
                          </p>
                        </div>
                        <input id={`stock-${item.id}`} className="field-control ledger-input" type="number" inputMode="numeric" min="0" step="1" required disabled={!!saving}
                          value={drafts[item.id] ?? item.stock} onChange={(event) => {
                            const value = event.target.value;
                            draftBase.current[item.id] ??= { stock: item.stock, version: item.version };
                            setDrafts((current) => ({ ...current, [item.id]: value }));
                          }} />
                        <button className={dirty ? 'btn btn-accent btn-sm' : 'btn btn-outline btn-sm'} disabled={loading || !!saving}>
                          {saving === item.id ? 'Saving…' : 'Confirm'}
                        </button>
                      </form>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          <section className="panel" aria-labelledby="stats-heading">
            <div className="panel-head">
              <h2 id="stats-heading">Pilot numbers</h2>
              <p className="hint">
                Reservation activity{stats?.since && <> since <time dateTime={stats.since}>{new Date(stats.since).toLocaleDateString('en-IN')}</time></>}.
                Both timers start when the student reserves.
              </p>
            </div>
            {statsError && <p className="notice error" role="alert">Could not refresh pilot numbers. Use Refresh to try again.</p>}
            {!stats && !statsError && <p role="status" className="hint">Loading pilot numbers…</p>}
            {stats && (
              <dl className="stat-grid">
                <div><dt>Reservations</dt><dd>{stats.reservations}</dd></div>
                <div><dt>Waiting to be set aside</dt><dd>{stats.waitingToSetAside}</dd></div>
                <div><dt>Set aside</dt><dd>{stats.setAside}<small> of {stats.reservations}</small></dd></div>
                <div><dt>Median time to set aside</dt><dd>{duration(stats.medianMinutesToSetAside)}</dd></div>
                <div><dt>Collected</dt><dd>{stats.collected}<small> of {stats.reservations}</small></dd></div>
                <div><dt>Median time to collect</dt><dd>{duration(stats.medianMinutesToCollect)}</dd></div>
                <div><dt>No-shows (expired)</dt><dd>{stats.expired}</dd></div>
                <div><dt>Released by the shop</dt><dd>{stats.released}</dd></div>
              </dl>
            )}
          </section>
        </>
      )}
    </div>
  );
}
