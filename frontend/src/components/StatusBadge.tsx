import type { ReactNode } from 'react';

export type BadgeTone =
  | 'available'
  | 'active'
  | 'pending'
  | 'limited'
  | 'expired'
  | 'unavailable'
  | 'suspended'
  | 'error'
  | 'neutral';

export function StatusBadge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
  return <span className={`status-badge tone-${tone}`}>{children}</span>;
}
