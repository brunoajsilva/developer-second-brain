import { isDoneCard } from '../../app/useVaultData';
import type { Board, Card } from '../../../shared/types';

/*
 * Progress on Today is "this week": cards finished in the last 7 days against those plus the cards still open,
 * so a board's old history does not dilute it.
 */

const WEEK_MS = 7 * 86_400_000;
/** One soft colour per board, in the order the stones stack from the bottom. */
const STONE_COLOURS = ['var(--data-sage, #86b98a)', 'var(--data-rose, #efa7a2)', 'var(--data-apricot, #f0a268)', 'var(--data-sand, #d9cbb0)'];

export interface BoardProgress {
  board: Board;
  done: number;
  total: number;
  colour: string;
  cards: { card: Card; done: boolean }[];
}

export const localDay = (stamp: string) => { const d = new Date(stamp); return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const percent = (done: number, total: number) => (total ? Math.round((done / total) * 100) : 0);

/** This week's progress per board, busiest boards first (they get the stones). */
export function boardProgress(boards: Board[], cards: Card[], now = Date.now()): BoardProgress[] {
  const since = now - WEEK_MS;
  return boards
    .map((board) => {
      const onBoard = cards.filter((c) => c.board === board.id);
      const recentDone = onBoard.filter((c) => isDoneCard(boards, c) && Date.parse(c.updated) >= since);
      const open = onBoard.filter((c) => !isDoneCard(boards, c));
      return {
        board, done: recentDone.length, total: recentDone.length + open.length, colour: '',
        cards: [...open.map((card) => ({ card, done: false })), ...recentDone.map((card) => ({ card, done: true }))]
      };
    })
    .filter((p) => p.total > 0)
    .sort((a, b) => b.total - a.total)
    .map((p, i) => ({ ...p, colour: STONE_COLOURS[i % STONE_COLOURS.length] }));
}

