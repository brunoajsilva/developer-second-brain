import type { ReactNode } from 'react';
import { WarningIcon } from './Icons';

/** Inline message: what happened and what to do about it. */
export function Alert({ tone, children, inset, onDismiss }: { tone: 'critical' | 'warning'; children: ReactNode; inset?: boolean; onDismiss?: () => void }) {
  return (
    <div className={`sp-alert sp-alert--${tone}${inset ? ' alert-inset' : ''}`} role={tone === 'critical' ? 'alert' : undefined} onClick={onDismiss}>
      <WarningIcon size={16} className="alert-icon" /><div>{children}</div>
    </div>
  );
}
