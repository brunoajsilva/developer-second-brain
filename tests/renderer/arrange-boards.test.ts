import { expect, it } from 'vitest';
import { arrangeBoards, inPanelOrder } from '../../src/renderer/features/boards/arrange';
import type { Board } from '../../src/shared/types';

const board = (id: string): Board => ({ id, type: 'kanban', name: id, description: '', columns: [] });

it('arranges boards by collection, ignoring ids it does not know and keeping boards without a place', () => {
  const boards = ['a', 'b', 'c', 'd'].map(board);
  const layout = { collections: [{ id: 'x', name: 'X', boards: ['c', 'gone', 'a'] }, { id: 'y', name: 'Y', boards: [] }], loose: ['d'] };
  const { collections, loose } = arrangeBoards(boards, layout);
  expect(collections.map((c) => c.boards.map((b) => b.id))).toEqual([['c', 'a'], []]);
  expect(loose.map((b) => b.id)).toEqual(['d', 'b']);
  expect(inPanelOrder(boards, layout).map((b) => b.id)).toEqual(['c', 'a', 'd', 'b']);
});
