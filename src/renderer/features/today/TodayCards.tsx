import { useState, type ReactNode } from 'react';
import { formatDay, plural, timeAgo } from '../../lib/format';
import { Avatar } from '../../components/Avatar';
import { BoardIcon, WhiteboardIcon, CollectionIcon, OpenIcon, PageIcon } from '../../components/Icons';
import { useWorkspace } from '../../app/workspace';
import { dayOfWeek, isWeekend } from '../time-off/calendar';
import { groupByWorkspace, workspaceOf } from '../workspaces/scope';
import { WorkspaceMark } from '../workspaces/WorkspaceMark';
import type { PlanDay } from './today-plan';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PER_DAY = 3;
const SHORTCUTS = 6;
const PER_BAND = 10;

type Tone = 'sand' | 'plum';
interface Shortcut { kind: 'boards' | 'collections'; ref: string; name: string; hint: string; count?: number; icon: ReactNode; tone: Tone }

/**
 * One click to any board or docs collection. With workspaces, one line for each, whatever the side
 * panels are filtered to; without them, boards and docs side by side.
 */
export function Shortcuts() {
  const { data, go, enabled, collections, openCountByBoard, scope } = useWorkspace();
  const boards: Shortcut[] = (enabled('boards') ? data?.boards ?? [] : []).map((b) => (b.type === 'whiteboard'
    ? { kind: 'boards', ref: b.id, name: b.name, hint: 'Whiteboard', icon: <WhiteboardIcon size={18} />, tone: 'sand' }
    : { kind: 'boards', ref: b.id, name: b.name, hint: `${plural(openCountByBoard.get(b.id) ?? 0, 'card')} open`, count: openCountByBoard.get(b.id) ?? 0, icon: <BoardIcon size={18} />, tone: 'sand' }
  ));
  const docs: Shortcut[] = (enabled('docs') ? collections.filter(([name]) => name) : []).map(([name, pages]) => (
    { kind: 'collections', ref: name, name, hint: plural(pages, 'page'), count: pages, icon: <CollectionIcon size={18} />, tone: 'plum' }
  ));
  if (!boards.length && !docs.length) return null;

  const open = (s: Shortcut) => {
    // with the panels on one workspace, follow the shortcut to its own
    if (scope.selected) scope.select(workspaceOf(scope.groups, s.kind, s.ref));
    go(s.kind === 'boards' ? { kind: 'board', boardId: s.ref } : { kind: 'docs', collection: s.ref, path: null });
  };
  const parts = groupByWorkspace(scope.groups, [...boards, ...docs]);
  if (!parts.some((p) => p.group)) {
    return (
      <nav className="shortcuts" aria-label="Shortcuts">
        <ShortcutGroup title="Boards" links={boards} onOpen={open} />
        <ShortcutGroup title="Docs" links={docs} onOpen={open} />
      </nav>
    );
  }
  return (
    <nav className="shortcut-bands" aria-label="Shortcuts">
      {parts.map(({ group, items }) => <WorkspaceBand key={group?.id ?? ''} name={group?.name} links={items} onOpen={open} />)}
    </nav>
  );
}

/** Everything of one workspace (no name: what is in none) on one line: boards, then docs after a rule. */
function WorkspaceBand({ name, links, onOpen }: { name?: string; links: Shortcut[]; onOpen: (s: Shortcut) => void }) {
  const [all, setAll] = useState(false);
  const shown = all ? links : links.slice(0, PER_BAND);
  const types = [
    { title: 'Boards', chips: shown.filter((l) => l.kind === 'boards') },
    { title: 'Docs', chips: shown.filter((l) => l.kind === 'collections') }
  ].filter((t) => t.chips.length > 0);
  return (
    <section className="shortcut-band">
      <h2 className="shortcut-workspace" title={name}><WorkspaceMark name={name} small /><span className="ellipsis">{name ?? 'No workspace'}</span></h2>
      <div className="shortcut-chips">
        {types.map(({ title, chips }) => (
          <ul key={title} aria-label={title}>
            {chips.map((l) => (
              <li key={l.ref}>
                <button className={'sp-chip shortcut-chip is-' + l.tone} title={`${l.name} · ${l.hint}`} aria-label={`${l.name}, ${l.hint}`} onClick={() => onOpen(l)}>
                  <span className={'action-icon is-' + l.tone}>{l.icon}</span>
                  <span className="ellipsis">{l.name}</span>
                  {l.count !== undefined && <span className="sp-count">{l.count}</span>}
                </button>
              </li>
            ))}
          </ul>
        ))}
        {!all && links.length > PER_BAND && <button className="sp-btn sp-btn--ghost sp-btn--sm" onClick={() => setAll(true)}>Show {links.length - PER_BAND} more</button>}
      </div>
    </section>
  );
}

function ShortcutGroup({ title, links, onOpen }: { title: string; links: Shortcut[]; onOpen: (s: Shortcut) => void }) {
  const [all, setAll] = useState(false);
  if (!links.length) return null;
  return (
    <section className="shortcut-group">
      <h2 className="sp-label">{title}</h2>
      <ul>
        {(all ? links : links.slice(0, SHORTCUTS)).map((l) => (
          <li key={l.ref}>
            <button className="sp-card action-tile shortcut-tile" title={l.name} onClick={() => onOpen(l)}>
              <span className={'action-icon is-' + l.tone}>{l.icon}</span>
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
