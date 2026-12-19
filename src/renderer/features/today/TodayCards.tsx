import { useState, type ReactNode } from 'react';
import { formatDay, plural, timeAgo } from '../../lib/format';
import { Avatar } from '../../components/Avatar';
import { BoardIcon, CollectionIcon, OpenIcon, PageIcon } from '../../components/Icons';
import { useWorkspace } from '../../app/workspace';
import { dayOfWeek, isWeekend } from '../time-off/calendar';
import type { PlanDay } from './today-plan';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PER_DAY = 3;
const SHORTCUTS = 6;

/** One click to any board or docs collection, in the same order as their side panels. */
export function Shortcuts() {
  const { data, go, enabled, collections, openCountByBoard } = useWorkspace();
  const boards = enabled('boards') ? data?.boards ?? [] : [];
  const named = enabled('docs') ? collections.filter(([name]) => name) : [];
  if (!boards.length && !named.length) return null;
  return (
    <nav className="shortcuts" aria-label="Shortcuts">
      <ShortcutGroup title="Boards" tone="sand" links={boards.map((b) => {
        const open = openCountByBoard.get(b.id) ?? 0;
        return { key: b.id, name: b.name, hint: `${plural(open, 'card')} open`, icon: <BoardIcon size={18} />, run: () => go({ kind: 'board', boardId: b.id }) };
      })} />
      <ShortcutGroup title="Docs" tone="plum" links={named.map(([name, pages]) => ({ key: name, name, hint: plural(pages, 'page'), icon: <CollectionIcon size={18} />, run: () => go({ kind: 'docs', collection: name, path: null }) }))} />
    </nav>
  );
}

function ShortcutGroup({ title, tone, links }: { title: string; tone: 'sand' | 'plum'; links: { key: string; name: string; hint: string; icon: ReactNode; run: () => void }[] }) {
  const [all, setAll] = useState(false);
  if (!links.length) return null;
  return (
    <section className="shortcut-group">
      <h2 className="sp-label">{title}</h2>
      <ul>
        {(all ? links : links.slice(0, SHORTCUTS)).map((l) => (
          <li key={l.key}>
            <button className="sp-card action-tile shortcut-tile" title={l.name} onClick={l.run}>
              <span className={'action-icon is-' + tone}>{l.icon}</span>
              <span className="shortcut-text"><span className="shortcut-name ellipsis">{l.name}</span><span className="sp-muted small ellipsis">{l.hint}</span></span>
              <OpenIcon size={14} className="faint" />
            </button>
          </li>
        ))}
      </ul>
      {!all && links.length > SHORTCUTS && <button className="sp-btn sp-btn--ghost sp-btn--sm" onClick={() => setAll(true)}>Show {links.length - SHORTCUTS} more</button>}
    </section>
  );
}

/** The next 7 days side by side: what is due, who is away, and holidays. */
export function WeekAhead({ plan, mine, showOut }: { plan: PlanDay[]; mine: boolean; showOut: boolean }) {
  const { openCard, go } = useWorkspace();
  return (
    <section className="sp-card week-ahead">
      <header className="sp-card__head">
        <div><h2 className="sp-card__title">Next 7 days</h2><p className="sp-card__sub">{[mine ? 'Your due dates' : 'Due dates', showOut && 'who is away'].filter(Boolean).join(' and ')}</p></div>
        {showOut && <button className="sp-btn sp-btn--ghost sp-btn--sm" onClick={() => go({ kind: 'time-off' })}>Open calendar</button>}
      </header>
      <ol className="week-days">
        {plan.map(({ date, holiday, cards, out }, i) => (
          <li key={date} className={'week-day' + (i === 0 ? ' is-today' : '') + (isWeekend(date) || holiday ? ' is-off' : '')}>
            <h3><span>{i === 0 ? 'Today' : DAYS[dayOfWeek(date)].slice(0, 3)}</span><time dateTime={date}>{formatDay(date)}</time></h3>
            {holiday && <p className="week-holiday">{holiday.name}</p>}
            {cards.slice(0, PER_DAY).map((c) => <button key={c.board + c.id} className="week-card" title={c.title} onClick={() => openCard(c.board, c.id)}><span>{c.title || 'Untitled card'}</span></button>)}
            {cards.length > PER_DAY && <p className="sp-muted small">{cards.length - PER_DAY} more</p>}
            {showOut && out.length > 0 && <p className="week-out"><span className="sp-avatars">{out.slice(0, 3).map((p) => <Avatar key={p} name={p} size="sm" />)}</span>{out.length > 3 ? `+${out.length - 3} ` : ''}out</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Pages edited last, by anyone, to pick up where the team left off. */
export function RecentPages() {
  const { data, openDoc, collectionOf } = useWorkspace();
  const recent = [...(data?.docs ?? [])].sort((a, b) => b.modified - a.modified).slice(0, 5);
  return (
    <section className="sp-card">
      <header className="sp-card__head"><h2 className="sp-card__title">Recently edited pages</h2></header>
      {!recent.length && <p className="group-empty">No pages yet.</p>}
      <ul>
        {recent.map((d) => (
          <li key={d.path}>
            <button className="card-row" onClick={() => openDoc(d.path)}>
              <PageIcon size={16} className="faint" />
              <span className="card-row-title">{d.title}</span>
              <span className="card-row-board">{collectionOf(d.path)}</span>
              <span className="due">{timeAgo(d.modified)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
