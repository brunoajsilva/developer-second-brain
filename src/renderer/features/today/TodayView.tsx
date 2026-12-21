import { useState } from 'react';
import { daysUntil, firstName, isBlockedColumn, plural } from '../../lib/format';
import { Avatar } from '../../components/Avatar';
import { BlockedIcon, DoneIcon, FlagIcon, InProgressIcon, TodoIcon } from '../../components/Icons';
import { DueBadge } from '../../components/DueBadge';
import { boardName, columnOf, isDoneCard } from '../../app/useVaultData';
import { useWorkspace } from '../../app/workspace';
import { outOn, todayIso } from '../time-off/calendar';
import type { Board, Card } from '../../../shared/types';
import { RecentPages, Shortcuts, WeekAhead } from './TodayCards';
import { byDue, needsAttention, planWeek } from './today-plan';

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

const list = new Intl.ListFormat('en-GB');

export function TodayView() {
  const { data, settings, openCard, dialogs, enabled } = useWorkspace();
  if (!data) return <div className="page-scroll" />;
  const boardsOn = enabled('boards');
  const timeOffOn = enabled('time-off');
  // with boards turned off, Today shows no cards at all
  const boards = boardsOn ? data.boards : [];
  const cards = boardsOn ? data.cards : [];
  const me = settings.userName;
  const open = cards.filter((c) => !isDoneCard(boards, c));
  const mine = me ? open.filter((c) => c.assignee === me).sort(byDue) : [];
  const days = (c: Card) => (c.due ? daysUntil(c.due) : null);
  const late = mine.filter((c) => (days(c) ?? 1) < 0);
  const dueToday = mine.filter((c) => days(c) === 0);
  const soon = mine.filter((c) => { const d = days(c); return d !== null && d > 0 && d <= 6; });
  const later = mine.filter((c) => { const d = days(c); return d === null || d > 6; });
  const stuck = needsAttention(boards, cards, me);
  const stuckCount = stuck.blocked.length + stuck.late.length + stuck.unowned.length;
  // with nothing to list, one short card takes the place of the two and recent pages get the room
  const quiet = boardsOn && mine.length === 0 && stuckCount === 0;
  const timeOff = timeOffOn ? data.timeOff : [];
  const out = [...new Set(outOn(timeOff, todayIso()).map((o) => o.person))].filter((p) => p !== me);

  const date = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const summary = [
    me && boardsOn && (late.length || dueToday.length
      ? `You have ${list.format([late.length && `${plural(late.length, 'card')} late`, dueToday.length && `${plural(dueToday.length, 'card')} due today`].filter((x): x is string => !!x))}.`
      : 'Nothing of yours is late or due today.'),
    timeOffOn && (out.length ? `${list.format(out.map(firstName))} ${out.length === 1 ? 'is' : 'are'} out.` : 'Everyone else is in.')
  ].filter(Boolean).join(' ');

  return (
    <div className="page-scroll">
      <div className="page page-wide stack-lg">
        <header className="sp-pagehead">
          <div className="pagehead-text">
            <h1 className="sp-pagetitle">{greeting()}{me ? `, ${firstName(me)}` : ''}</h1>
            <p className="sp-muted">{[date, summary].filter(Boolean).join(' · ')}</p>
          </div>
          {boardsOn && !me && <button className="sp-btn sp-btn--secondary" onClick={dialogs.setName}>Set your name</button>}
        </header>

        {(boardsOn || timeOffOn) && <WeekAhead plan={planWeek(me ? mine : open, timeOff, todayIso())} mine={!!me} showOut={timeOffOn} />}

        <Shortcuts />

        <div className={'today-grid' + (quiet && enabled('docs') ? ' is-quiet' : '')}>
          {quiet && <section className="sp-card">
            <header className="sp-card__head"><h2 className="sp-card__title">Your work</h2></header>
            <p className="group-empty">{me ? 'No open cards assigned to you.' : 'Set your name to see the cards assigned to you.'} Nothing is blocked, late or waiting for an owner.</p>
          </section>}
          {boardsOn && !quiet && <section className="sp-card">
            <header className="sp-card__head"><h2 className="sp-card__title">Your work</h2><span className="sp-count">{mine.length}</span></header>
            {mine.length === 0 && <p className="group-empty">{me ? 'No open cards assigned to you.' : 'Set your name to see the cards assigned to you.'}</p>}
            <CardGroup title="Late" cards={late} boards={boards} onOpen={openCard} />
            <CardGroup title="Today" cards={dueToday} boards={boards} onOpen={openCard} />
            <CardGroup title="Next days" cards={soon} boards={boards} onOpen={openCard} />
            <CardGroup title="Later or no date" cards={later} boards={boards} onOpen={openCard} limit={5} />
          </section>}
          {boardsOn && !quiet && <section className="sp-card">
            <header className="sp-card__head"><h2 className="sp-card__title">Needs attention</h2>{stuckCount > 0 && <span className="sp-count">{stuckCount}</span>}</header>
            {stuckCount === 0 && <p className="group-empty">Nothing is blocked, late or waiting for an owner.</p>}
            <CardGroup title="Blocked" cards={stuck.blocked} boards={boards} onOpen={openCard} showAssignee limit={5} />
            <CardGroup title="Late in the team" cards={stuck.late} boards={boards} onOpen={openCard} showAssignee limit={5} />
            <CardGroup title="Urgent, with no owner" cards={stuck.unowned} boards={boards} onOpen={openCard} limit={5} />
          </section>}
          {enabled('docs') && <RecentPages />}
        </div>
      </div>
    </div>
  );
}

function CardGroup({ title, cards, boards, onOpen, showAssignee, limit = Infinity }: {
  title: string; cards: Card[]; boards: Board[]; onOpen: (b: string, id: string) => void; showAssignee?: boolean; limit?: number;
}) {
  const [all, setAll] = useState(false);
  if (!cards.length) return null;
  return (
    <div className="card-group">
      <h3>{title} <span className="sp-count">{cards.length}</span></h3>
      <ul>
        {(all ? cards : cards.slice(0, limit)).map((c) => <li key={c.board + c.id}><CardRow card={c} boards={boards} onOpen={onOpen} showAssignee={showAssignee} /></li>)}
      </ul>
      {!all && cards.length > limit && <button className="sp-btn sp-btn--ghost sp-btn--sm" onClick={() => setAll(true)}>Show {cards.length - limit} more</button>}
    </div>
  );
}

export function StatusIcon({ card, boards }: { card: Card; boards: Board[] }) {
  const column = columnOf(boards, card);
  const board = boards.find((b) => b.id === card.board);
  if (column?.done) return <DoneIcon size={16} className="tone-ok" />;
  if (isBlockedColumn(column?.name ?? '')) return <BlockedIcon size={16} className="tone-warn" />;
  if (board && board.columns[0]?.id === card.status) return <TodoIcon size={16} className="faint" />;
  return <InProgressIcon size={16} className="tone-info" />;
}

function CardRow({ card, boards, onOpen, showAssignee }: { card: Card; boards: Board[]; onOpen: (b: string, id: string) => void; showAssignee?: boolean }) {
  const done = isDoneCard(boards, card);
  return (
    <button className="card-row" onClick={() => onOpen(card.board, card.id)}>
      <StatusIcon card={card} boards={boards} />
      <span className="card-row-title">{card.title || 'Untitled card'}</span>
      {card.priority === 'high' && !done && <span className="sp-status sp-status--critical"><FlagIcon size={14} />High</span>}
      <span className="card-row-board">{boardName(boards, card.board)}</span>
      {showAssignee && card.assignee && <Avatar name={card.assignee} size="sm" />}
      {card.due && <DueBadge due={card.due} done={done} />}
    </button>
  );
}
