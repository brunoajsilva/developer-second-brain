import type { Board, BoardLayout } from '../../../shared/types';

export interface BoardGroup { id: string; name: string; boards: Board[] }

/** Boards in their collections and order. Boards with no place yet come last in `loose`, in the order given. */
export function arrangeBoards(boards: Board[], layout: BoardLayout): { collections: BoardGroup[]; loose: Board[] } {
  const left = new Map(boards.map((b) => [b.id, b]));
  // an id may be of a board that is gone, or that has not synced yet
  const take = (ids: string[]) => ids.flatMap((id) => {
    const board = left.get(id);
    left.delete(id);
    return board ? [board] : [];
  });
  const collections = layout.collections.map((c) => ({ id: c.id, name: c.name, boards: take(c.boards) }));
  return { collections, loose: [...take(layout.loose), ...left.values()] };
}

/** The same boards in the order the side panel shows them. */
export function inPanelOrder(boards: Board[], layout: BoardLayout): Board[] {
  const { collections, loose } = arrangeBoards(boards, layout);
  return [...collections.flatMap((c) => c.boards), ...loose];
}
