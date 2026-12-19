import { AnimatePresence, motion } from 'motion/react';
import { shortcut } from '../../lib/platform';
import { BackIcon, ForwardIcon, SearchIcon, SidebarIcon } from '../../components/Icons';
import { ease } from '../../components/motion';

export interface Crumb {
  label: string;
  onClick?: () => void;
}

/** Window-wide bar: history arrows, where you are, and search for the whole vault at the end. Doubles as the window drag area. */
export function TopBar({ crumbs, canGoBack, canGoForward, onBack, onForward, onSearch, onShowPanel }: {
  crumbs: Crumb[];
  canGoBack: boolean;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
  onSearch: () => void;
  /** Set while the area's side panel is collapsed: opens it. */
  onShowPanel?: () => void;
}) {
  return (
    <header className="topbar drag">
      <div className="topbar-left">
        <div className="history no-drag">
          {onShowPanel && <button className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" aria-label="Show side panel" aria-expanded="false" title={`Show side panel (${shortcut('mod+\\')})`} onClick={onShowPanel}><SidebarIcon size={16} /></button>}
          <button className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" aria-label="Back" title={`Back (${shortcut('alt+←')})`} disabled={!canGoBack} onClick={onBack}><BackIcon size={16} /></button>
          <button className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" aria-label="Forward" title={`Forward (${shortcut('alt+→')})`} disabled={!canGoForward} onClick={onForward}><ForwardIcon size={16} /></button>
        </div>
        <nav className="crumbs no-drag" aria-label="Breadcrumb">
          <AnimatePresence mode="popLayout" initial={false}>
            {crumbs.map((c, i) => (
              <motion.span key={i + c.label} className="crumb" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={ease}>
                {i > 0 && <span className="crumb-sep">/</span>}
                {c.onClick && i < crumbs.length - 1 ? <button onClick={c.onClick}>{c.label}</button> : <span className={i === crumbs.length - 1 ? 'current' : ''}>{c.label}</span>}
              </motion.span>
            ))}
          </AnimatePresence>
        </nav>
      </div>
      <button className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm no-drag" aria-label="Search everything" aria-haspopup="dialog" title={`Search pages and cards (${shortcut('mod+K')})`} onClick={onSearch}><SearchIcon size={16} /></button>
    </header>
  );
}
