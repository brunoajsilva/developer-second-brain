import type { ReactNode } from 'react';

/** What a list shows before it has anything: the state, what will appear here, and one action. */
export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="sp-empty">
      <div className="sp-empty__icon">{icon}</div>
      <h2 className="sp-empty__title">{title}</h2>
      {text && <p className="sp-empty__text">{text}</p>}
      {action}
    </div>
  );
}
