export function BrandMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="brand-mark">
      <rect width="24" height="24" rx="5" fill="#145C58" />
      <path d="M7 17.5 12 6.5l5 11" fill="none" stroke="#F5EEDC" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8.8 14h6.4" fill="none" stroke="#F5EEDC" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="17.5" cy="6.5" r="2" fill="#EF8750" />
    </svg>
  );
}

export function SearchIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="ui-icon">
      <circle cx="8.5" cy="8.5" r="5.5" />
      <path d="m12.8 12.8 4.2 4.2" />
    </svg>
  );
}

export function ArrowLeftIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="ui-icon">
      <path d="M15.5 10h-11m0 0 4.2-4.2M4.5 10l4.2 4.2" />
    </svg>
  );
}

export function ArrowRightIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="ui-icon">
      <path d="M4.5 10h11m0 0-4.2-4.2M15.5 10l-4.2 4.2" />
    </svg>
  );
}

export function PassIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="ui-icon">
      <path d="M3.5 6.5a1.5 1.5 0 0 1 1.5-1.5h10a1.5 1.5 0 0 1 1.5 1.5v2a1.5 1.5 0 0 0 0 3v2a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5v-2a1.5 1.5 0 0 0 0-3v-2Z" />
      <path d="M8 5.5v9" strokeDasharray="1.5 2" />
    </svg>
  );
}

export function AdminNavIcon({ section }: { section: 'counter' | 'catalog' | 'staff' | 'activity' | 'moderation' | 'shops' }) {
  switch (section) {
    case 'counter':
      return (
        <svg viewBox="0 0 20 20" aria-hidden="true" className="ui-icon">
          <rect x="3" y="4" width="14" height="12" rx="2" />
          <path d="M3 8.5h14M7.5 12h2.5" />
        </svg>
      );
    case 'catalog':
      return (
        <svg viewBox="0 0 20 20" aria-hidden="true" className="ui-icon">
          <rect x="3" y="3.5" width="6" height="6" rx="1" />
          <rect x="11" y="3.5" width="6" height="6" rx="1" />
          <rect x="3" y="11" width="6" height="6" rx="1" />
          <rect x="11" y="11" width="6" height="6" rx="1" />
        </svg>
      );
    case 'staff':
      return (
        <svg viewBox="0 0 20 20" aria-hidden="true" className="ui-icon">
          <circle cx="8" cy="7" r="2.8" />
          <path d="M3.5 16c.5-2.6 2.3-4 4.5-4s4 1.4 4.5 4M14 9.5a2.2 2.2 0 1 0 0-4.4M14.5 12c1.4.4 2.4 1.5 2.8 3.5" />
        </svg>
      );
    case 'activity':
      return (
        <svg viewBox="0 0 20 20" aria-hidden="true" className="ui-icon">
          <path d="M3.5 10h3l2-5 3 10 2-5h3" />
        </svg>
      );
    case 'moderation':
      return (
        <svg viewBox="0 0 20 20" aria-hidden="true" className="ui-icon">
          <path d="M10 3 4.5 5.3v4.4c0 3.4 2.3 6.2 5.5 7.3 3.2-1.1 5.5-3.9 5.5-7.3V5.3L10 3Z" />
          <path d="M10 7.5v3.5m0 2.5v.2" />
        </svg>
      );
    case 'shops':
      return (
        <svg viewBox="0 0 20 20" aria-hidden="true" className="ui-icon">
          <path d="M3.5 8.5 5 4h10l1.5 4.5a2 2 0 0 1-4 0 2 2 0 0 1-5 0 2 2 0 0 1-4 0Z" />
          <path d="M4.5 10.5V16.5h11v-6" />
        </svg>
      );
  }
}
