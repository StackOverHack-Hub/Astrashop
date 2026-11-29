export function BrandMark() {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className="mark">
      <rect x="1" y="1" width="38" height="38" rx="8" fill="var(--blue)" />
      <path d="M11 15h18l-1 16H12l-1-16Zm5 0v-3a4 4 0 0 1 8 0v3" fill="none" stroke="var(--sheet)" strokeWidth="2" strokeLinejoin="round" />
      <path d="m17 25 3-6 3 6m-5-2h4" fill="none" stroke="var(--sheet)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ArrowIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5" /></svg>;
}

export function SearchIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" /></svg>;
}

export function TicketArt() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className="category-symbol">
      <path d="M15 8h34v48l-6-4-6 4-5-4-5 4-6-4-6 4V8Z" />
      <path d="m24 26 6 6 11-12M24 42h16" />
    </svg>
  );
}

type ArtType = 'notebook' | 'drawing' | 'lab' | 'electronics' | 'service' | 'favor';

function artType(name: string): ArtType {
  if (/record|notebook|book/i.test(name)) return 'notebook';
  if (/drafter|drawing|sheet|ruler|compass|curve/i.test(name)) return 'drawing';
  if (/coat|goggle|chemistry|physics/i.test(name)) return 'lab';
  if (/wire|electronic|breadboard|resistor|calculator/i.test(name)) return 'electronics';
  return 'notebook';
}

// A neutral category marker is distinct from an uploaded product photograph.
export function ItemIllustration({ name, type }: { name: string; type?: ArtType }) {
  const kind = type ?? artType(name);
  return (
    <div className={`item-illustration art-${kind}`} aria-hidden="true">
      <svg viewBox="0 0 64 64" className="category-symbol">
        {kind === 'notebook' && <><rect x="15" y="9" width="36" height="47" rx="3" /><path d="M22 9v47M29 22h14M29 29h14M29 36h10M11 18h7M11 28h7M11 38h7M11 48h7" /></>}
        {kind === 'drawing' && <><path d="m12 52 40-40v40H12Zm14-7h19V26L26 45Z" /><path d="m16 45 3 3m4-10 3 3m4-10 3 3m4-10 3 3m4-10 3 3" /></>}
        {kind === 'lab' && <><path d="m24 11-12 5-8 20 9 4 7-14-3 29h30l-3-29 7 14 9-4-8-20-12-5-8 9-8-9Z" /><path d="m24 11 8 19 8-19M32 30v25M37 35h7v9h-7" /></>}
        {kind === 'electronics' && <><rect x="15" y="7" width="34" height="50" rx="4" /><rect x="21" y="14" width="22" height="11" rx="1" /><path d="M23 34h2m7 0h2m7 0h2M23 42h2m7 0h2m7 0h2M23 50h2m7 0h2m7-8v8" /></>}
        {kind === 'service' && <><rect x="9" y="21" width="46" height="32" rx="4" /><path d="M23 21v-6a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v6M9 32a70 70 0 0 0 46 0M27 33v7h10v-7" /></>}
        {kind === 'favor' && <><path d="M12 10h40a5 5 0 0 1 5 5v28a5 5 0 0 1-5 5H31L18 58V48h-6a5 5 0 0 1-5-5V15a5 5 0 0 1 5-5Z" /><path d="M32 38s-12-7-12-14a6 6 0 0 1 12-1 6 6 0 0 1 12 1c0 7-12 14-12 14Z" /></>}
      </svg>
    </div>
  );
}
