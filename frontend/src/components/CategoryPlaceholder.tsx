type CategoryKind = 'drawing' | 'lab' | 'electronics' | 'maths' | 'stationery';

function inferCategory(name: string, course?: string): { kind: CategoryKind; label: string } {
  const text = `${course ?? ''} ${name}`.toLowerCase();
  if (/draw|draft|curve|sheet/.test(text)) return { kind: 'drawing', label: course || 'Drawing tools' };
  if (/breadboard|jumper|wire|electron|circuit/.test(text)) return { kind: 'electronics', label: course || 'Electronics' };
  if (/calc|math|graph/.test(text)) return { kind: 'maths', label: course || 'Maths & plotting' };
  if (/lab|coat|goggle|chem|physics|record|journal/.test(text)) return { kind: 'lab', label: course || 'Lab gear' };
  return { kind: 'stationery', label: course || 'Campus supply' };
}

function CategoryGlyph({ kind }: { kind: CategoryKind }) {
  switch (kind) {
    case 'drawing':
      return (
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <path d="M9 37 37 9v28H9Zm11-6h11V20L20 31Z" />
          <path d="M13 13l18 18" />
        </svg>
      );
    case 'electronics':
      return (
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <rect x="10" y="13" width="28" height="22" rx="2.5" />
          <path d="M16 13V8m8 5V8m8 5V8M16 40v-5m8 5v-5m8 5v-5M16 24h16" />
        </svg>
      );
    case 'maths':
      return (
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <rect x="13" y="8" width="22" height="32" rx="2.5" />
          <rect x="17.5" y="12.5" width="13" height="6" rx="1" />
          <path d="M18 24h3m4 0h5M18 29h3m4 0h5M18 34h3m4 0h5" />
        </svg>
      );
    case 'lab':
      return (
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <path d="M19 9h10M21 9v10l-9 16a2.5 2.5 0 0 0 2.2 3.8h19.6A2.5 2.5 0 0 0 36 35l-9-16V9" />
          <path d="M16 29h16" />
        </svg>
      );
    case 'stationery':
      return (
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <rect x="12" y="9" width="24" height="30" rx="2" />
          <path d="M18 9v30M23 17h8M23 23h8M23 29h5" />
        </svg>
      );
  }
}

export function CategoryPlaceholder({ name, course, size = 'card' }: { name: string; course?: string; size?: 'card' | 'detail' | 'thumb' }) {
  const { kind, label } = inferCategory(name, course);
  return (
    <div className={`photo-placeholder placeholder-${size} cat-${kind}`} aria-hidden="true">
      <CategoryGlyph kind={kind} />
      {size !== 'thumb' && <span className="placeholder-label">{label}</span>}
    </div>
  );
}
