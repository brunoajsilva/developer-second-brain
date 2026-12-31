// Collections group boards, and keep the order of both. Nothing moves on disk: Boards/_collections.md lists what each
// one holds, so links to a board and older versions of the app keep working. A board is in one collection at most.
//
// Boards/_collections.md
//   ---
//   collections:
//     - id: mobile
//       name: Mobile
//       boards: [sprint-24, checkout-architecture]
//   loose: [ideas]
//   ---
import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { pathExists, readTextFile, writeTextFile } from '../fs/file-store';
import { asList, asText, parseFrontmatter, stringifyFrontmatter } from '../fs/frontmatter';
import { ID_PATTERN, ValidationError, slugify } from '../fs/paths';
import { BOARDS_DIR, BOARD_COLLECTIONS_FILE } from '../vault/layout';
import { findBoard, listBoards } from './boards';
import type { BoardCollection, BoardLayout, Beside } from '../../shared/types';

const MAX_NAME = 60;
const NOTE = 'Collections of boards, top to bottom, and the order of the boards in each one. "loose" is the order of the boards in none. Kept by SecondBrain.';

async function read(vault: string): Promise<{ layout: BoardLayout; hash: string | null }> {
  const file = path.join(vault, BOARDS_DIR, BOARD_COLLECTIONS_FILE);
  if (!(await pathExists(file))) return { layout: { collections: [], loose: [] }, hash: null };
  const { text, hash } = await readTextFile(file);
  const { data, valid } = parseFrontmatter(text);
  // never rewrite a file that cannot be read: it would lose the team's collections
  if (!valid) throw new ValidationError(`${BOARDS_DIR}/${BOARD_COLLECTIONS_FILE} has a mistake in its header. Fix it to use collections.`);
  const seen = new Set<string>();
  const boardIds = (value: unknown) => asList(value).filter((id) => ID_PATTERN.test(id) && !seen.has(id) && seen.add(id));
  const collections: BoardCollection[] = [];
  for (const raw of Array.isArray(data.collections) ? data.collections : []) {
    const o = (raw ?? {}) as Record<string, unknown>;
    const id = asText(o.id);
    if (!ID_PATTERN.test(id) || collections.some((c) => c.id === id)) continue;
    collections.push({ id, name: asText(o.name).trim() || id, boards: boardIds(o.boards) });
  }
  return { layout: { collections, loose: boardIds(data.loose) }, hash };
}

/** Reads, changes and writes the file; nothing is written when the change leaves it as it was. */
async function change(vault: string, apply: (layout: BoardLayout) => void): Promise<void> {
  const { layout, hash } = await read(vault);
  const before = JSON.stringify(layout);
  apply(layout);
  if (JSON.stringify(layout) === before) return;
  await fs.mkdir(path.join(vault, BOARDS_DIR), { recursive: true });
  await writeTextFile(path.join(vault, BOARDS_DIR, BOARD_COLLECTIONS_FILE), stringifyFrontmatter({ ...layout }, `<!-- ${NOTE} -->`), hash);
}

const find = (layout: BoardLayout, id: string): BoardCollection => {
  const collection = layout.collections.find((c) => c.id === id);
  if (!collection) throw new ValidationError('collection not found');
  return collection;
};

/** Puts `item` next to the one `beside` names, or at the end. */
function insert<T>(list: T[], item: T, idOf: (x: T) => string, beside: Beside | null): void {
  const i = beside ? list.findIndex((x) => idOf(x) === beside.id) : -1;
  list.splice(i < 0 ? list.length : beside!.place === 'before' ? i : i + 1, 0, item);
}

export async function listBoardCollections(vault: string): Promise<BoardLayout> {
  return (await read(vault)).layout;
}

/** Creates (no id) or renames a collection. Returns its id. */
export async function saveBoardCollection(vault: string, input: { id?: string; name: string }): Promise<string> {
  const name = (input.name ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, MAX_NAME);
  if (!name) throw new ValidationError('give the collection a name');
  let id = input.id ?? '';
  await change(vault, (layout) => {
    if (layout.collections.some((c) => c.id !== id && c.name.toLowerCase() === name.toLowerCase())) throw new ValidationError('that name is already taken');
    if (id) {
      find(layout, id).name = name;
      return;
    }
    const base = slugify(name, 30) || 'collection';
    id = base;
    for (let k = 2; layout.collections.some((c) => c.id === id); k++) id = `${base}-${k}`;
    layout.collections.push({ id, name, boards: [] });
  });
  return id;
}

/** Removes the grouping only: its boards stay, in no collection. */
export async function deleteBoardCollection(vault: string, id: string): Promise<void> {
  const boards = await listBoards(vault);
  await change(vault, (layout) => {
    const { boards: freed } = find(layout, id);
    layout.collections = layout.collections.filter((c) => c.id !== id);
    layout.loose = [...allLoose(layout, boards.map((b) => b.id).filter((b) => !freed.includes(b))), ...freed];
  });
}

export async function placeBoardCollection(vault: string, id: string, beside: Beside): Promise<void> {
  if (beside.id === id) return;
  await change(vault, (layout) => {
    const collection = find(layout, id);
    layout.collections = layout.collections.filter((c) => c.id !== id);
    insert(layout.collections, collection, (c) => c.id, beside);
  });
}

/** Boards in no collection: the ones with a place, then the rest as they come (by name). */
function allLoose(layout: BoardLayout, boardIds: string[]): string[] {
  const placed = new Set([...layout.loose, ...layout.collections.flatMap((c) => c.boards)]);
  return [...layout.loose, ...boardIds.filter((id) => !placed.has(id))];
}

/** Puts a board in a collection ('' = in none), next to another board or at the end. */
export async function placeBoard(vault: string, boardId: string, collectionId: string, beside: Beside | null): Promise<void> {
  if (beside?.id === boardId) return;
  await findBoard(vault, boardId);
  const boards = await listBoards(vault);
  await change(vault, (layout) => {
    const target = collectionId ? find(layout, collectionId) : null;
    if (!target) layout.loose = allLoose(layout, boards.map((b) => b.id));
    remove(layout, boardId);
    insert(target ? target.boards : layout.loose, boardId, (id) => id, beside);
  });
}

function remove(layout: BoardLayout, boardId: string): void {
  for (const c of layout.collections) c.boards = c.boards.filter((id) => id !== boardId);
  layout.loose = layout.loose.filter((id) => id !== boardId);
}

/** Forgets a deleted board, so a new one with the same id does not take its place. */
export const forgetBoard = (vault: string, boardId: string): Promise<void> => change(vault, (layout) => remove(layout, boardId));
