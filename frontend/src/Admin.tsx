import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import {
  acceptInvite, createInvite, createItem, createShop, getAudit, getCatalog, getMe, getStaff, inviteLink, listShops,
  resizePhoto, setStaffRole, updateItem, updateShop, updateShopAdmin, uploadPhoto,
  type AuditEntry, type Invite, type Item, type Me, type Membership, type Role, type ShopStatus, type ShopSummary, type StaffMember,
} from './api';
import { CategoryPlaceholder } from './components/CategoryPlaceholder';
import { AdminNavIcon } from './components/Icons';
import { StatusBadge, type BadgeTone } from './components/StatusBadge';
import { age, until } from './format';
import { demoIdentity, demoMode, marketRequest, setDemoIdentity, signedIn, signOut, startSignIn, type DemoIdentity } from './marketplace-api';
import { listingHref, messageOf, More, Notice, usePage } from './marketplace-ui';
import { Rupees } from './Rupees';
import { Shop } from './Shop';

type Section = 'counter' | 'catalog' | 'staff' | 'activity' | 'moderation' | 'shops';
const sectionNames: Record<Section, string> = {
  counter: 'Counter', catalog: 'Catalog', staff: 'Staff', activity: 'Activity', moderation: 'Moderation', shops: 'Shops',
};
const shopKey = 'astrashop.admin-shop';
const shortId = (id: string) => id.slice(-6);

// #admin/<section>, #admin/join/<token>, or the old #shop address of the counter.
function readRoute(): { join: string } | { section?: Section } {
  if (window.location.hash === '#shop') return { section: 'counter' };
  const [, first = '', second = ''] = window.location.hash.split('/');
  if (first === 'join' && second) return { join: second };
  return { section: first in sectionNames ? (first as Section) : undefined };
}

function useSession() {
  const [session, setSession] = useState(0);
  useEffect(() => {
    const bump = () => setSession((n) => n + 1);
    window.addEventListener('marketplace-session-change', bump);
    return () => window.removeEventListener('marketplace-session-change', bump);
  }, []);
  return [session, () => setSession((n) => n + 1)] as const;
}

// Loads something for the console and reloads it on demand, ignoring answers to superseded requests.
function useLoad<T>(load: (() => Promise<T>) | null, deps: unknown[]) {
  const [state, setState] = useState<{ data?: T; error: string; busy: boolean }>({ error: '', busy: false });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!load) return setState({ error: '', busy: false });
    let current = true;
    setState((old) => ({ ...old, busy: true, error: '' }));
    load().then((data) => { if (current) setState({ data, error: '', busy: false }); })
      .catch((error) => { if (current) setState((old) => ({ ...old, error: messageOf(error), busy: false })); });
    return () => { current = false; };
  }, [...deps, version]);
  return {
    ...state, reload: useCallback(() => setVersion((n) => n + 1), []),
    update: useCallback((change: (data?: T) => T) => setState((old) => ({ ...old, data: change(old.data) })), []),
  };
}

function JoinAccountControl() {
  const [busy, setBusy] = useState(false);
  if (demoMode) return (
    <label className="inline-select-label">
      <span>Local demo account</span>
      <select className="field-control" value={demoIdentity()} onChange={(event) => setDemoIdentity(event.target.value as DemoIdentity)}>
        <option value="">Signed out</option>
        <option value="owner">Shop owner</option><option value="staff">Shop staff</option>
        <option value="moderator">Moderator</option><option value="admin">Platform admin</option>
        <option value="asha">Asha</option><option value="ravi">Ravi</option><option value="neha">Neha</option>
      </select>
    </label>
  );
  return (
    <button type="button" className="btn btn-primary" disabled={busy} onClick={() => {
      setBusy(true);
      void (signedIn() ? signOut() : startSignIn()).catch(() => setBusy(false));
    }}>{busy ? 'Please wait…' : signedIn() ? 'Sign out' : 'Campus sign-in'}</button>
  );
}

function InviteLink({ invite }: { invite: Invite }) {
  const [copied, setCopied] = useState(false);
  const link = inviteLink(invite.token);
  return (
    <div className="invite-link">
      <input className="field-control mono-input" readOnly value={link} aria-label={`${invite.role} invite link`} onFocus={(event) => event.target.select()} />
      <button type="button" className="btn btn-outline btn-sm" onClick={() => void navigator.clipboard?.writeText(link).then(() => setCopied(true))}>
        {copied ? 'Copied' : 'Copy link'}
      </button>
      <p className="hint">Works once, for one person, until <time dateTime={invite.expiresAt}>{until(invite.expiresAt)}</time>. Send it however you like.</p>
    </div>
  );
}

// Uploads as soon as a photo is chosen; the browser shrinks it first, so even a phone camera photo is small.
function PhotoField({ item, shopId, onSaved }: { item: Item; shopId: string; onSaved: (saved: Item) => void }) {
  const [state, setState] = useState({ busy: false, error: '' });
  const save = async (data: () => Promise<string | null>) => {
    setState({ busy: true, error: '' });
    try {
      onSaved(await uploadPhoto(shopId, item.id, await data()));
      setState({ busy: false, error: '' });
    } catch (cause) {
      setState({ busy: false, error: messageOf(cause) });
    }
  };
  return (
    <div className="photo-field">
      {item.photoUrl
        ? <img src={item.photoUrl} alt={`Current photo of ${item.name}`} />
        : <p className="hint">No photo yet. Students see a category placeholder instead.</p>}
      <label className="btn btn-outline btn-sm file-upload-btn">{state.busy ? 'Uploading…' : item.photoUrl ? 'Replace photo' : 'Add a photo'}
        <input type="file" accept="image/*" className="visually-hidden" disabled={state.busy}
          onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void save(() => resizePhoto(file)); }} />
      </label>
      {item.photoUrl && (
        <button type="button" className="btn-link danger-link" disabled={state.busy} onClick={() => void save(async () => null)}>Remove photo</button>
      )}
      <Notice error={state.error} />
    </div>
  );
}

function ItemForm({ item, onDone, onPhoto, shopId }: { item?: Item; shopId: string; onDone: (saved?: Item) => void; onPhoto?: (saved: Item) => void }) {
  const [fields, setFields] = useState({
    name: item?.name ?? '', course: item?.course ?? '', price: String(item?.price ?? ''), stock: '0',
    pickupWindow: item?.pickupWindow ?? '', active: item?.active !== false,
  });
  const [newId] = useState(() => window.crypto?.randomUUID?.() ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (name: keyof typeof fields) => (event: { target: { value: string; checked?: boolean; type?: string } }) =>
    setFields((old) => ({ ...old, [name]: event.target.type === 'checkbox' ? event.target.checked : event.target.value }));
  async function save(event: FormEvent) {
    event.preventDefault();
    const price = Number(fields.price);
    const stock = Number(fields.stock);
    if (!item && !newId) {
      setError('Open Astrashop over HTTPS to add items.');
      return;
    }
    if (!Number.isSafeInteger(price) || price < 0 || (!item && (!Number.isSafeInteger(stock) || stock < 0))) {
      setError('Price and stock are whole numbers, zero or more.');
      return;
    }
    setBusy(true);
    setError('');
    const input = { name: fields.name, course: fields.course, price, pickupWindow: fields.pickupWindow };
    try {
      onDone(item
        ? await updateItem(shopId, item.id, { ...input, active: fields.active, expectedVersion: item.version ?? 0 })
        : await createItem(shopId, { ...input, id: newId, stock }));
    } catch (cause) {
      setError(messageOf(cause));
      setBusy(false);
    }
  }
  return (
    <form className="stack-form admin-form" onSubmit={(event) => void save(event)}>
      {item && onPhoto && <PhotoField item={item} shopId={shopId} onSaved={onPhoto} />}
      <label>Name<input className="field-control" required minLength={2} maxLength={80} value={fields.name} onChange={set('name')} /></label>
      <label>Course <small>optional</small><input className="field-control" maxLength={40} value={fields.course} onChange={set('course')} /></label>
      <label>Price in rupees<input className="field-control" required inputMode="numeric" value={fields.price} onChange={set('price')} /></label>
      {!item ? (
        <label>Units on the shelf<input className="field-control" required inputMode="numeric" value={fields.stock} onChange={set('stock')} /></label>
      ) : (
        <p className="hint">To recount shelf stock ({item.stock} currently), use <a href="#admin/counter">Counter → Shelf count</a>.</p>
      )}
      <label>Pickup hours <small>optional, defaults to the shop’s</small><input className="field-control" maxLength={80} value={fields.pickupWindow} onChange={set('pickupWindow')} /></label>
      {item && (
        <label className="checkbox-row">
          <input type="checkbox" checked={fields.active} onChange={set('active')} />
          <span>On sale (students can see and reserve it)</span>
        </label>
      )}
      <Notice error={error} />
      <div className="form-actions">
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : item ? 'Save changes' : 'Add item'}</button>
        <button type="button" className="btn btn-outline" disabled={busy} onClick={() => onDone()}>Cancel</button>
      </div>
    </form>
  );
}

function CatalogSection({ shop }: { shop: Membership }) {
  const items = useLoad(() => getCatalog(shop.shopId), [shop.shopId]);
  const [editing, setEditing] = useState<string>();
  const [savedNote, setSavedNote] = useState('');
  const put = (saved: Item) => items.update((list = []) => [...list.filter(({ id }) => id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name)));
  const done = (saved?: Item) => {
    setEditing(undefined);
    if (saved) {
      put(saved);
      setSavedNote(`Saved ${saved.name}.`);
    }
  };
  return (
    <div className="workspace-section">
      <header className="workspace-header">
        <div>
          <p className="section-kicker">{shop.name}</p>
          <h1 className="workspace-title">Catalog</h1>
          <p className="hint">What students can find and reserve. Take an item off sale instead of deleting it, so past pickups keep their name.</p>
        </div>
        {editing !== 'new' && <button type="button" className="btn btn-primary" onClick={() => { setSavedNote(''); setEditing('new'); }}>Add an item</button>}
      </header>

      {savedNote && <p className="notice success" role="status">{savedNote}</p>}
      <Notice error={items.error} />

      {editing === 'new' && (
        <section className="panel" aria-label="New catalog item">
          <div className="panel-head"><h2>New item</h2></div>
          <ItemForm shopId={shop.shopId} onDone={done} />
        </section>
      )}

      <section className="panel" aria-labelledby="catalog-list-heading">
        <div className="panel-head">
          <h2 id="catalog-list-heading">All items ({items.data?.length ?? 0})</h2>
        </div>
        {items.busy && !items.data && <p role="status" className="hint">Loading the catalog…</p>}
        {items.data?.length === 0 && <p className="empty-panel">Nothing in the catalog yet. Add the first item.</p>}
        <ul className="admin-list">
          {items.data?.map((item) => (
            <li key={item.id}>
              {editing === item.id ? (
                <ItemForm item={item} shopId={shop.shopId} onDone={done} onPhoto={put} />
              ) : (
                <div className="admin-row">
                  {item.photoUrl ? (
                    <img className="admin-thumb" src={item.photoUrl} alt="" />
                  ) : (
                    <CategoryPlaceholder name={item.name} course={item.course} size="thumb" />
                  )}
                  <div className="admin-row-main">
                    <p className="admin-name">
                      <span>{item.name}</span>
                      {item.active === false ? <StatusBadge tone="unavailable">Off sale</StatusBadge> : <StatusBadge tone="active">On sale</StatusBadge>}
                    </p>
                    <p className="hint">{[item.course, `${item.stock} on shelf`, item.pickupWindow].filter(Boolean).join(' · ')}</p>
                  </div>
                  <p className="price"><Rupees value={item.price} /></p>
                  <button type="button" className="btn btn-outline btn-sm" disabled={!!editing} onClick={() => { setSavedNote(''); setEditing(item.id); }}>Edit</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function ShopSettings({ shop, onSaved }: { shop: Membership; onSaved: () => void }) {
  const [name, setName] = useState(shop.name);
  const [pickupWindow, setPickupWindow] = useState(shop.pickupWindow);
  const [state, setState] = useState({ busy: false, error: '', saved: false });
  return (
    <form className="stack-form admin-form" onSubmit={(event) => {
      event.preventDefault();
      setState({ busy: true, error: '', saved: false });
      void updateShop(shop.shopId, { name, pickupWindow }).then(() => { setState({ busy: false, error: '', saved: true }); onSaved(); })
        .catch((cause) => setState({ busy: false, error: messageOf(cause), saved: false }));
    }}>
      <label>Shop name<input className="field-control" required minLength={2} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label>Opening hours <small>shown on new items, e.g. Mon–Sat, 10 am–6 pm</small>
        <input className="field-control" maxLength={80} value={pickupWindow} onChange={(event) => setPickupWindow(event.target.value)} /></label>
      <Notice error={state.error} />
      {state.saved && <p className="notice success" role="status">Shop details saved.</p>}
      <button className="btn btn-primary" disabled={state.busy}>{state.busy ? 'Saving…' : 'Save shop details'}</button>
    </form>
  );
}

function StaffSection({ shop, me, onShopChanged }: { shop: Membership; me: Me; onShopChanged: () => void }) {
  const staff = useLoad(() => getStaff(shop.shopId), [shop.shopId]);
  const [role, setRole] = useState<Role>('staff');
  const [invite, setInvite] = useState<Invite>();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const act = async (key: string, action: () => Promise<unknown>) => {
    setBusy(key);
    setError('');
    setStatus('');
    try { await action(); } catch (cause) { setError(messageOf(cause)); } finally { setBusy(''); }
  };
  const change = (member: StaffMember, next: Role | null) => act(member.userId, async () => {
    await setStaffRole(shop.shopId, member.userId, next);
    setConfirmRemove(null);
    setStatus(next ? `Updated ${member.name || 'member'} to ${next}.` : `Removed ${member.name || 'member'} from ${shop.name}.`);
    staff.reload();
  });
  return (
    <div className="workspace-section">
      <header className="workspace-header">
        <div>
          <p className="section-kicker">{shop.name}</p>
          <h1 className="workspace-title">Staff & Shop Details</h1>
          <p className="hint">Owners manage the catalog, staff and activity. Staff run the counter.</p>
        </div>
      </header>

      <Notice error={staff.error || error} />
      {status && <p className="notice success" role="status">{status}</p>}

      <div className="admin-two-col">
        <section className="panel" aria-labelledby="staff-heading">
          <div className="panel-head"><h2 id="staff-heading">Team members</h2></div>
          <ul className="admin-list">
            {staff.data?.map((member) => (
              <li key={member.userId} className="admin-row">
                <div className="admin-row-main">
                  <p className="admin-name">
                    <span>{member.name || 'No name given'}</span>
                    {member.userId === me.id && <StatusBadge tone="active">You</StatusBadge>}
                  </p>
                  <p className="hint">Account …{shortId(member.userId)}{member.addedAt && <>, added <time dateTime={member.addedAt}>{age(member.addedAt)}</time></>}</p>
                </div>
                {member.userId === me.id ? (
                  <StatusBadge tone="neutral">{member.role}</StatusBadge>
                ) : confirmRemove === member.userId ? (
                  <div className="form-actions">
                    <button type="button" className="btn btn-danger btn-sm" disabled={!!busy} onClick={() => void change(member, null)}>
                      {busy === member.userId ? 'Removing…' : 'Confirm remove'}
                    </button>
                    <button type="button" className="btn btn-outline btn-sm" disabled={!!busy} onClick={() => setConfirmRemove(null)}>
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="form-actions">
                    <select className="field-control compact-select" aria-label={`Role for ${member.name || shortId(member.userId)}`} value={member.role} disabled={!!busy}
                      onChange={(event) => void change(member, event.target.value as Role)}>
                      <option value="staff">staff</option><option value="owner">owner</option>
                    </select>
                    <button type="button" className="btn-link danger-link" disabled={!!busy} onClick={() => setConfirmRemove(member.userId)}>Remove</button>
                  </div>
                )}
              </li>
            ))}
          </ul>

          <div className="invite-box">
            <h3>Invite someone</h3>
            <p className="hint">They open the link, sign in, and join. You never need their account id.</p>
            <div className="form-actions">
              <select className="field-control compact-select" aria-label="Role for the invite" value={role} onChange={(event) => setRole(event.target.value as Role)}>
                <option value="staff">as staff</option><option value="owner">as an owner</option>
              </select>
              <button type="button" className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => void act('invite', async () => setInvite(await createInvite(shop.shopId, role)))}>
                {busy === 'invite' ? 'Creating…' : 'Create invite link'}
              </button>
            </div>
            {invite && <InviteLink invite={invite} />}
          </div>
        </section>

        <section className="panel" aria-labelledby="settings-heading">
          <div className="panel-head"><h2 id="settings-heading">Shop details</h2></div>
          <ShopSettings shop={shop} onSaved={onShopChanged} />
        </section>
      </div>
    </div>
  );
}

const describe = (entry: AuditEntry, itemName: (id: string) => string, who: (id: string) => string): ReactNode => {
  const d = entry.detail as Record<string, any>;
  switch (entry.action) {
    case 'set-aside': return 'set a pickup aside';
    case 'collected': return 'handed over a pickup';
    case 'released': return 'released a hold';
    case 'returned': return 'put an expired unit back on the shelf';
    case 'recount': return <>recounted {itemName(entry.target)}: {d.before} → {d.after}</>;
    case 'item-created': return <>added {d.name}</>;
    case 'item-updated': return <>edited {d.after?.name}{d.before?.active !== d.after?.active ? (d.after?.active ? ', back on sale' : ', took it off sale') : ''}</>;
    case 'staff': return d.role ? <>gave {who(entry.target)} {d.role} access</> : <>removed {who(entry.target)}</>;
    case 'invite': return <>created an invite link for {entry.target}</>;
    case 'joined': return <>joined as {d.role}</>;
    case 'shop-created': return 'opened the shop';
    case 'shop-updated': return <>renamed the shop to {d.name}</>;
    case 'shop-status': return d.status ? <>set the shop to {d.status}</> : <>set the plan to {d.plan}</>;
    default: return entry.action;
  }
};

function ActivitySection({ shop, me }: { shop: Membership; me: Me }) {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [state, setState] = useState({ busy: true, error: '' });
  const staff = useLoad(() => getStaff(shop.shopId), [shop.shopId]);
  const items = useLoad(() => getCatalog(shop.shopId), [shop.shopId]);
  const load = useCallback(async (cursor?: string) => {
    setState({ busy: true, error: '' });
    try {
      const page = await getAudit(shop.shopId, cursor);
      setEntries((old) => cursor ? [...old, ...page.entries] : page.entries);
      setNext(page.next);
      setState({ busy: false, error: '' });
    } catch (cause) {
      setState({ busy: false, error: messageOf(cause) });
    }
  }, [shop.shopId]);
  useEffect(() => { void load(); }, [load]);
  const who = (id: string) => id === me.id ? 'You' : id === 'shop-key' ? 'Counter key'
    : staff.data?.find((member) => member.userId === id)?.name || `Account …${shortId(id)}`;
  const itemName = (id: string) => items.data?.find((item) => item.id === id)?.name ?? 'an item';
  return (
    <div className="workspace-section">
      <header className="workspace-header">
        <div>
          <p className="section-kicker">{shop.name}</p>
          <h1 className="workspace-title">Activity</h1>
          <p className="hint">Everything staff did at this shop, newest first. Kept for a year.</p>
        </div>
      </header>
      <section className="panel" aria-labelledby="activity-list-heading">
        <h2 id="activity-list-heading" className="visually-hidden">Audit log</h2>
        <Notice error={state.error} />
        {!state.busy && entries.length === 0 && !state.error && <p className="empty-panel">Nothing yet.</p>}
        <ul className="admin-list activity-list">
          {entries.map((entry) => (
            <li key={entry.id} className="activity-row">
              <time dateTime={entry.at}>{age(entry.at)}</time>
              <div><strong>{who(entry.actor)}</strong> {describe(entry, itemName, who)}</div>
            </li>
          ))}
        </ul>
        <div className="form-actions">
          <More busy={state.busy} available={!!next} load={() => load(next!)} />
        </div>
      </section>
    </div>
  );
}

type Report = { id: string; listingId: string; title: string; listingVersion: number; reason: string; when: string };

function ModerationSection() {
  const reports = usePage<Report>('/reports', true);
  const [outcome, setOutcome] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  async function remove(report: Report) {
    setBusy(report.id);
    try {
      await marketRequest(`/listings/${encodeURIComponent(report.listingId)}/moderate`, { method: 'PUT', body: { version: report.listingVersion }, private: true });
      setConfirming(null);
      setOutcome((old) => ({ ...old, [report.id]: 'Listing removed.' }));
    } catch (cause) {
      const message = messageOf(cause);
      setConfirming(null);
      setOutcome((old) => ({ ...old, [report.id]: message.includes('changed') ? 'The seller edited this listing after the report. Open it and check before removing.' : message }));
    } finally {
      setBusy('');
    }
  }
  return (
    <div className="workspace-section">
      <header className="workspace-header">
        <div>
          <p className="section-kicker">Platform trust & safety</p>
          <h1 className="workspace-title">Moderation</h1>
          <p className="hint">Reported listings, newest first. Removing hides the listing from everyone and can’t be undone here.</p>
        </div>
      </header>
      <section className="panel" aria-labelledby="moderation-heading">
        <div className="panel-head"><h2 id="moderation-heading">Reported queue</h2></div>
        <Notice error={reports.error} />
        {reports.data?.entries.length === 0 && <p className="empty-panel">No reports. Nothing to review.</p>}
        <ul className="admin-list">
          {reports.data?.entries.map((report) => (
            <li key={report.id} className="admin-row">
              <div className="admin-row-main">
                <p className="admin-name"><a href={listingHref(report.listingId)}>{report.title}</a></p>
                <p className="report-reason">“{report.reason}”</p>
                <p className="hint">
                  Reported <time dateTime={report.when}>{age(report.when)}</time>
                  {outcome[report.id] && <> · <StatusBadge tone={outcome[report.id] === 'Listing removed.' ? 'unavailable' : 'error'}>{outcome[report.id]}</StatusBadge></>}
                </p>
              </div>
              {confirming === report.id ? (
                <div className="form-actions">
                  <button type="button" className="btn btn-danger btn-sm" disabled={!!busy} onClick={() => void remove(report)}>
                    {busy === report.id ? 'Removing…' : 'Confirm remove'}
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" disabled={!!busy} onClick={() => setConfirming(null)}>Cancel</button>
                </div>
              ) : (
                <button type="button" className="btn btn-outline btn-sm" disabled={!!busy || !!outcome[report.id]} onClick={() => setConfirming(report.id)}>
                  Remove listing
                </button>
              )}
            </li>
          ))}
        </ul>
        <More busy={reports.busy} available={!!reports.data?.next} load={reports.more} />
      </section>
    </div>
  );
}

const monthName = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });

const shopTone = (status: ShopStatus): BadgeTone =>
  status === 'active' ? 'active' : status === 'trial' ? 'pending' : 'suspended';

function PlanField({ shop, disabled, save }: { shop: ShopSummary; disabled: boolean; save: (plan: string) => Promise<void> }) {
  const [plan, setPlan] = useState(shop.plan);
  const [saved, setSaved] = useState(false);
  useEffect(() => { setPlan(shop.plan); }, [shop.plan]);
  const dirty = plan.trim() !== shop.plan;
  const commit = async () => {
    if (!dirty) return;
    await save(plan.trim());
    setSaved(true);
  };
  return (
    <form className="plan-editor" onSubmit={(event) => { event.preventDefault(); void commit(); }}>
      <input
        className="field-control plan-field"
        aria-label={`Plan of ${shop.name}`}
        placeholder="Plan"
        maxLength={40}
        value={plan}
        disabled={disabled}
        onChange={(event) => { setPlan(event.target.value); setSaved(false); }}
      />
      {dirty && <button className="btn btn-outline btn-sm" disabled={disabled}>Save</button>}
      {!dirty && saved && <span className="saved-pill">Saved</span>}
    </form>
  );
}

function ShopsSection() {
  const shops = useLoad(listShops, []);
  const [form, setForm] = useState({ id: '', name: '', pickupWindow: '' });
  const [invites, setInvites] = useState<Record<string, Invite>>({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const act = async (key: string, action: () => Promise<unknown>) => {
    setBusy(key);
    setError('');
    setStatusNote('');
    try { await action(); } catch (cause) { setError(messageOf(cause)); } finally { setBusy(''); }
  };
  return (
    <div className="workspace-section">
      <header className="workspace-header">
        <div>
          <p className="section-kicker">Platform administration</p>
          <h1 className="workspace-title">Shops</h1>
          <p className="hint">
            Open a shop, send its owner an invite link, and set its plan. Razorpay billing keeps status synced with subscriptions; admin suspensions stay until lifted.
          </p>
        </div>
      </header>

      <Notice error={shops.error || error} />
      {statusNote && <p className="notice success" role="status">{statusNote}</p>}

      <div className="admin-two-col shops-grid">
        <section className="panel" aria-labelledby="shops-heading">
          <div className="panel-head"><h2 id="shops-heading">All shops ({shops.data?.length ?? 0})</h2></div>
          {shops.busy && !shops.data && <p role="status" className="hint">Loading shops…</p>}
          <ul className="admin-list">
            {shops.data?.map((shop: ShopSummary) => (
              <li key={shop.id}>
                <div className="admin-row">
                  <div className="admin-row-main">
                    <p className="admin-name">
                      <span>{shop.name}</span>
                      <StatusBadge tone={shopTone(shop.status)}>{shop.status}</StatusBadge>
                      {shop.statusSource === 'billing' && <StatusBadge tone="neutral">billing</StatusBadge>}
                    </p>
                    <p className="hint">{shop.id}{shop.pickupWindow && ` · ${shop.pickupWindow}`}</p>
                    <p className="hint">Pickups: {shop.usage.length ? shop.usage.map(({ month, collected }) => `${monthName(month)} ${collected}`).join(' · ') : 'none yet'}</p>
                  </div>
                  <PlanField shop={shop} disabled={!!busy} save={(plan) => act(shop.id, async () => {
                    await updateShopAdmin(shop.id, { plan });
                    setStatusNote(`Updated plan for ${shop.name}.`);
                    shops.reload();
                  })} />
                  <select className="field-control compact-select" aria-label={`Status of ${shop.name}`} value={shop.status} disabled={!!busy}
                    onChange={(event) => void act(shop.id, async () => {
                      const next = event.target.value as ShopStatus;
                      await updateShopAdmin(shop.id, { status: next });
                      setStatusNote(`Set ${shop.name} to ${next}.`);
                      shops.reload();
                    })}>
                    <option value="trial">trial</option><option value="active">active</option><option value="suspended">suspended</option>
                  </select>
                  <button type="button" className="btn btn-outline btn-sm" disabled={!!busy}
                    onClick={() => void act(`invite-${shop.id}`, async () => { const invite = await createInvite(shop.id, 'owner'); setInvites((old) => ({ ...old, [shop.id]: invite })); })}>
                    Owner invite link
                  </button>
                </div>
                {invites[shop.id] && <InviteLink invite={invites[shop.id]} />}
              </li>
            ))}
          </ul>
        </section>

        <section className="panel" aria-labelledby="open-shop-heading">
          <div className="panel-head"><h2 id="open-shop-heading">Open a shop</h2></div>
          <form className="stack-form admin-form" onSubmit={(event) => {
            event.preventDefault();
            void act('create', async () => {
              await createShop(form);
              setStatusNote(`Opened ${form.name}.`);
              setForm({ id: '', name: '', pickupWindow: '' });
              shops.reload();
            });
          }}>
            <label>Shop id <small>3-40 lowercase letters, digits and dashes; never changes</small>
              <input className="field-control" required pattern="[a-z0-9][a-z0-9\-]{1,38}[a-z0-9]" value={form.id} onChange={(event) => setForm({ ...form, id: event.target.value })} /></label>
            <label>Name<input className="field-control" required minLength={2} maxLength={80} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
            <label>Opening hours <small>optional</small><input className="field-control" maxLength={80} value={form.pickupWindow} onChange={(event) => setForm({ ...form, pickupWindow: event.target.value })} /></label>
            <button className="btn btn-primary" disabled={!!busy}>{busy === 'create' ? 'Opening…' : 'Open shop'}</button>
          </form>
        </section>
      </div>
    </div>
  );
}

function JoinShop({ token, onJoined }: { token: string; onJoined: () => void }) {
  const [name, setName] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string; joined?: { name: string; role: Role } }>({ busy: false, error: '' });
  return (
    <div className="shell main-content">
      <section className="panel join-panel" aria-labelledby="join-heading">
        <div className="panel-head">
          <p className="section-kicker">Invitation</p>
          <h1 id="join-heading">Join a shop on Astrashop</h1>
          <p className="hint">Someone at the shop sent you this link.</p>
        </div>
        {state.joined ? (
          <div className="stack-form">
            <p className="notice success" role="status">You’re now {state.joined.role === 'owner' ? 'an owner' : 'staff'} at {state.joined.name}.</p>
            <a className="btn btn-primary" href="#admin">Open the shop admin</a>
          </div>
        ) : !signedIn() ? (
          <div className="stack-form">
            <p className="hint">Sign in first. Use the account you’ll work with at the counter.</p>
            <JoinAccountControl />
          </div>
        ) : (
          <form className="stack-form" onSubmit={(event) => {
            event.preventDefault();
            setState({ busy: true, error: '' });
            void acceptInvite(token, name).then((joined) => { setState({ busy: false, error: '', joined }); onJoined(); })
              .catch((cause) => setState({ busy: false, error: messageOf(cause) }));
          }}>
            <label>Your name <small>as the shop owner will see it</small>
              <input className="field-control" maxLength={60} value={name} onChange={(event) => setName(event.target.value)} /></label>
            <Notice error={state.error} />
            <button className="btn btn-primary" disabled={state.busy}>{state.busy ? 'Joining…' : 'Join the shop'}</button>
          </form>
        )}
      </section>
    </div>
  );
}

export default function Admin() {
  const [route, setRoute] = useState(readRoute);
  const [session, refreshMe] = useSession();
  const me = useLoad<Me | undefined>(signedIn() ? getMe : null, [session]);
  const [chosen, setChosen] = useState(() => { try { return sessionStorage.getItem(shopKey) ?? ''; } catch { return ''; } });
  useEffect(() => {
    const sync = () => setRoute(readRoute());
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  if ('join' in route) return <JoinShop token={route.join} onJoined={refreshMe} />;

  const shops = me.data?.shops ?? [];
  const shop = shops.find(({ shopId }) => shopId === chosen) ?? shops[0];
  const available: Section[] = [
    ...(shops.length > 0 || !signedIn() || (!me.data?.platformAdmin && !me.data?.moderator) ? ['counter'] as const : []),
    ...(shop?.role === 'owner' ? ['catalog', 'staff', 'activity'] as const : []),
    ...(me.data?.moderator ? ['moderation'] as const : []),
    ...(me.data?.platformAdmin ? ['shops'] as const : []),
  ];
  const safeAvailable: Section[] = available.length ? available : ['counter'];
  const defaultSection: Section = shops.length === 0
    ? (me.data?.platformAdmin ? 'shops' : me.data?.moderator ? 'moderation' : 'counter')
    : 'counter';
  const requested = route.section ?? defaultSection;
  const section: Section = safeAvailable.includes(requested) ? requested : safeAvailable[0];

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar" aria-label="Workspace navigation">
        <div className="sidebar-brand">
          <p className="sidebar-kicker">
            {me.data?.platformAdmin && !shop ? 'Platform Console' : 'Shop Workspace'}
          </p>
          <p className="sidebar-shop-name">
            {shop ? shop.name : me.data?.platformAdmin ? 'Astrashop Platform' : me.data?.moderator ? 'Marketplace Safety' : 'Campus Counter'}
          </p>
          {shop && (
            <div className="sidebar-role-row">
              <StatusBadge tone={shop.status === 'suspended' ? 'suspended' : 'active'}>{shop.role}</StatusBadge>
              {shop.status === 'suspended' && <StatusBadge tone="suspended">Suspended</StatusBadge>}
            </div>
          )}
        </div>

        {shops.length > 1 && (
          <label className="sidebar-shop-picker">
            <span>Active shop</span>
            <select className="field-control" value={shop?.shopId ?? ''} onChange={(event) => {
              setChosen(event.target.value);
              try { sessionStorage.setItem(shopKey, event.target.value); } catch { /* this visit only */ }
            }}>
              {shops.map((entry) => <option key={entry.shopId} value={entry.shopId}>{entry.name}</option>)}
            </select>
          </label>
        )}

        <nav className="sidebar-nav" aria-label="Workspace sections">
          {safeAvailable.map((name) => (
            <a key={name} href={`#admin/${name}`} aria-current={name === section ? 'page' : undefined}>
              <AdminNavIcon section={name} />
              <span>{sectionNames[name]}</span>
            </a>
          ))}
        </nav>

        <div className="sidebar-footer">
          <p className="sidebar-note">
            {shop?.status === 'suspended'
              ? 'This shop is suspended: no new reservations; catalog and staff are locked.'
              : 'Use the top-right Account menu to switch demo roles or sign out.'}
          </p>
        </div>
      </aside>

      <div className="admin-workspace">
        <Notice error={me.error} />
        {section === 'counter' && <Shop shop={shop && { shopId: shop.shopId, name: shop.name }} />}
        {section === 'catalog' && shop && <CatalogSection key={shop.shopId} shop={shop} />}
        {section === 'staff' && shop && me.data && <StaffSection key={shop.shopId} shop={shop} me={me.data} onShopChanged={refreshMe} />}
        {section === 'activity' && shop && me.data && <ActivitySection key={shop.shopId} shop={shop} me={me.data} />}
        {section === 'moderation' && <ModerationSection />}
        {section === 'shops' && <ShopsSection />}
      </div>
    </div>
  );
}
