import { describe, expect, it } from 'vitest';
import { needsAttention, planWeek } from '../../src/renderer/features/today/today-plan';
import { addDays, todayIso } from '../../src/renderer/features/time-off/calendar';
import type { Board, Card } from '../../src/shared/types';

const board: Board = { id: 'b', type: 'kanban', name: 'B', description: '', columns: [{ id: 'todo', name: 'To do' }, { id: 'doing', name: 'Doing' }, { id: 'blocked', name: 'Blocked' }, { id: 'done', name: 'Done', done: true }] };
const card = (id: string, patch: Partial<Card> = {}): Card => ({ id, board: 'b', title: id, status: 'todo', assignee: '', due: '', priority: '', tags: [], order: '', created: '', updated: '', updatedBy: '', body: '', hash: '', ...patch });
const ids = (cards: Card[]) => cards.map((c) => c.id);
const today = todayIso();

describe('Today plan', () => {
  it('shows what is stuck once, leaving out done cards and my own late ones', () => {
    const past = addDays(today, -2);
    const cards = [
      card('blocked', { status: 'blocked', due: past, assignee: 'Ana' }), card('late', { due: past, assignee: 'Ana' }), card('mine', { due: past, assignee: 'Me' }),
      card('done', { status: 'done', due: past, assignee: 'Ana' }), card('urgent', { priority: 'high' }), card('soon', { due: addDays(today, 2) }), card('someday')
    ];
    const { blocked, late, unowned } = needsAttention([board], cards, 'Me');
    expect([ids(blocked), ids(late), ids(unowned)]).toEqual([['blocked'], ['late'], ['soon', 'urgent']]);
  });

  it('puts due cards, people away and holidays on their day', () => {
    const week = planWeek([card('a', { due: '2026-12-21' }), card('b', { due: '2026-12-30' })],
      [{ person: 'Ana', allowance: 22, allowanceByYear: {}, entries: [{ id: '1', type: 'vacation', start: '2026-12-20', end: '2026-12-21', note: '' }] }], '2026-12-20');
    expect(week).toHaveLength(7);
    expect(week.map((d) => d.out.length)).toEqual([1, 1, 0, 0, 0, 0, 0]);
    expect(ids(week[1].cards)).toEqual(['a']);
    expect(week[5]).toMatchObject({ date: '2026-12-25', holiday: { date: '2026-12-25' } });
  });
});
