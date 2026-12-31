import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { deleteBoard, saveBoard } from '../../src/core/boards/boards';
import { deleteBoardCollection, forgetBoard, listBoardCollections, placeBoard, placeBoardCollection, saveBoardCollection } from '../../src/core/boards/collections';
import { tempDir } from './helpers';

async function vaultWith(...names: string[]) {
  const vault = await tempDir();
  for (const name of names) await saveBoard(vault, { type: 'whiteboard', name, columns: [] });
  return vault;
}
const shape = async (vault: string) => {
  const { collections, loose } = await listBoardCollections(vault);
  return { ...Object.fromEntries(collections.map((c) => [c.id, c.boards])), loose };
};

describe('collections of boards', () => {
  it('creates and renames, refusing repeated names', async () => {
    const vault = await tempDir();
    const id = await saveBoardCollection(vault, { name: 'Payments' });
    await expect(saveBoardCollection(vault, { name: 'payments' })).rejects.toThrow('already taken');
    await saveBoardCollection(vault, { id, name: 'Money' });
    expect(await listBoardCollections(vault)).toEqual({ collections: [{ id: 'payments', name: 'Money', boards: [] }], loose: [] });
  });

  it('puts boards in place, in one collection at a time', async () => {
    const vault = await vaultWith('A', 'B', 'C', 'D');
    const x = await saveBoardCollection(vault, { name: 'X' });
    const y = await saveBoardCollection(vault, { name: 'Y' });
    await placeBoard(vault, 'a', x, null);
    await placeBoard(vault, 'b', x, { id: 'a', place: 'before' });
    expect(await shape(vault)).toEqual({ x: ['b', 'a'], y: [], loose: [] });
    await placeBoard(vault, 'a', y, null);
    expect(await shape(vault)).toEqual({ x: ['b'], y: ['a'], loose: [] });
    // among boards that never had a place
    await placeBoard(vault, 'a', '', { id: 'c', place: 'after' });
    expect(await shape(vault)).toEqual({ x: ['b'], y: [], loose: ['c', 'a', 'd'] });
    await placeBoardCollection(vault, y, { id: x, place: 'before' });
    expect((await listBoardCollections(vault)).collections.map((c) => c.id)).toEqual(['y', 'x']);
  });

  it('keeps the boards of a deleted collection, and forgets deleted boards', async () => {
    const vault = await vaultWith('A', 'B', 'C');
    const x = await saveBoardCollection(vault, { name: 'X' });
    await placeBoard(vault, 'a', x, null);
    await placeBoard(vault, 'b', x, null);
    await deleteBoard(vault, 'a');
    await forgetBoard(vault, 'a');
    await deleteBoardCollection(vault, x);
    expect(await shape(vault)).toEqual({ loose: ['c', 'b'] });
  });

  it('does not overwrite a file it cannot read', async () => {
    const vault = await vaultWith('A');
    const file = path.join(vault, 'Boards', '_collections.md');
    await fs.writeFile(file, '---\ncollections: [\n---\n');
    await expect(saveBoardCollection(vault, { name: 'X' })).rejects.toThrow('mistake');
    expect(await fs.readFile(file, 'utf8')).toBe('---\ncollections: [\n---\n');
  });
});
