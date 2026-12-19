import { isDoneCard, columnOf } from '../../app/useVaultData';
import { daysUntil, isBlockedColumn } from '../../lib/format';
import { addDays, holidayOn, outOn, type Holiday } from '../time-off/calendar';
import type { Board, Card, TimeOffPerson } from '../../../shared/types';

/* What Today shows, worked out from the vault's data. Every list answers "what do I do about it?". */

export const byDue = (a: Card, b: Card) => (a.due || '9').localeCompare(b.due || '9');
const days = (c: Card) => (c.due ? daysUntil(c.due) : null);
const isBlocked = (boards: Board[], c: Card) => isBlockedColumn(columnOf(boards, c)?.name ?? '');

export interface PlanDay {
  date: string;
  holiday?: Holiday;
  cards: Card[];
  out: string[];
}

/** Today and the six days after it: what is due, who is away, and public holidays. */
export const planWeek = (cards: Card[], timeOff: TimeOffPerson[], today: string): PlanDay[] =>
  Array.from({ length: 7 }, (_, i) => addDays(today, i)).map((date) => ({
    date,
    holiday: holidayOn(date),
    cards: cards.filter((c) => c.due === date),
    out: [...new Set(outOn(timeOff, date).map((o) => o.person))]
  }));

export interface Attention {
  blocked: Card[];
  late: Card[];
  unowned: Card[];
}

/** Cards that are stuck. Each shows once: blocked, then late in someone else's hands, then urgent with no owner. */
export function needsAttention(boards: Board[], cards: Card[], me: string): Attention {
  const open = cards.filter((c) => !isDoneCard(boards, c)).sort(byDue);
  const blocked = open.filter((c) => isBlocked(boards, c));
  const rest = open.filter((c) => !blocked.includes(c));
  return {
    blocked,
    late: rest.filter((c) => c.assignee && c.assignee !== me && (days(c) ?? 0) < 0),
    unowned: rest.filter((c) => !c.assignee && (c.priority === 'high' || (days(c) ?? 99) <= 7))
  };
}
