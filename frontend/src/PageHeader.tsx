import type { ReactNode } from 'react';

export function PageHeader({ title, eyebrow, description, children, className = '', titleId }: {
  title: string; eyebrow: string; description: ReactNode; children?: ReactNode; className?: string; titleId?: string;
}) {
  return (
    <header className={`page-header page-header-split ${className}`}>
      <div className="page-introduction">
        <p className="brand-eyebrow">{eyebrow}</p>
        <h1 className="page-title" id={titleId}>{title}</h1>
        <p className="hint">{description}</p>
      </div>
      {children}
    </header>
  );
}
