import { describe, expect, it } from 'vitest';
import { boardProgress, percent } from '../../src/renderer/features/today/today-progress';
import type { Board, Card } from '../../src/shared/types';

const board = (id: string): Board => ({ id, name: id, description: '', columns: [{ id: 'todo', name: 'To do' }, { id: 'done', name: 'Done', done: true }] });
const NOW = Date.parse('2026-12-12T12:00:00Z');
const DAY = 86_400_000;
let n = 0;
const card = (b: string, status: string, updatedAgo = 0): Card => ({
  id: `c${++n}`, board: b, title: `Card ${n}`, status, assignee: '', due: '', priority: '', tags: [], order: '', created: '', updated: new Date(NOW - updatedAgo).toISOString(), updatedBy: '', body: '', hash: ''
});

describe('Today progress', () => {
  it('counts cards finished this week against those plus the open ones', () => {
    const [p] = boardProgress([board('a')], [card('a', 'done', DAY), card('a', 'todo'), card('a', 'todo')], NOW);
    expect(p).toMatchObject({ done: 1, total: 3 });
    expect(percent(p.done, p.total)).toBe(33);
  });

  it('leaves out cards finished more than a week ago', () => {
    const [p] = boardProgress([board('a')], [card('a', 'done', 10 * DAY), card('a', 'todo')], NOW);
    expect(p).toMatchObject({ done: 0, total: 1 });
  });

  it('drops boards with nothing this week and puts the busiest first, each with its own colour', () => {
    const cards = [card('a', 'todo'), card('b', 'todo'), card('b', 'todo'), card('c', 'done', 20 * DAY)];
    const progress = boardProgress([board('a'), board('b'), board('c')], cards, NOW);
    expect(progress.map((p) => p.board.id)).toEqual(['b', 'a']);
    expect(new Set(progress.map((p) => p.colour)).size).toBe(2);
  });

  it('lists open cards before the finished ones', () => {
    const [p] = boardProgress([board('a')], [card('a', 'done', DAY), card('a', 'todo')], NOW);
    expect(p.cards.map((c) => c.done)).toEqual([false, true]);
  });
});
