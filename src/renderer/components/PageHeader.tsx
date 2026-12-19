import type { ReactNode } from 'react';

/** Top of a screen: the page title, one line about it, and the main actions on the right. */
export function PageHeader({ title, text, actions }: { title: ReactNode; text?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="sp-pagehead">
      <div className="pagehead-text">
        <h1 className="sp-pagetitle">{title}</h1>
        {text && <p className="sp-muted">{text}</p>}
      </div>
      {actions && <div className="pagehead-actions">{actions}</div>}
    </header>
  );
}
