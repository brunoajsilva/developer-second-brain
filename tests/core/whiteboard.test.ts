import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { listAllCards, listBoards, saveBoard, saveCard } from '../../src/core/boards/boards';
import { listElements, saveWhiteboardImage, updateWhiteboard } from '../../src/core/boards/whiteboard';
import { buildSearchIndex, searchIndex } from '../../src/core/search/search-index';
import { listConflicts } from '../../src/core/conflicts/conflicts';
import { createVault } from '../../src/core/vault/vault';
import { tempDir } from './helpers';
import type { WhiteboardElement } from '../../src/shared/types';

const element = (id: string, extra: Partial<WhiteboardElement> = {}): WhiteboardElement => ({
  id, type: 'note', x: 10, y: -20, w: 180, h: 120, z: 1, tone: 'sand', text: 'Hello', image: '', from: '', to: '', fromSide: '', toSide: '', bendX: 0, bendY: 0, route: 'straight', line: 'solid', heads: 'end', ...extra
});

async function setup() {
  const vault = await tempDir();
  await createVault(vault, 'T', false, []);
  const board = await saveBoard(vault, { type: 'whiteboard', name: 'Architecture', columns: [] });
  const dir = path.join(vault, 'Boards', board.id);
  const create = (...elements: WhiteboardElement[]) => updateWhiteboard(vault, board.id, elements.map((e) => ({ op: 'create', element: e })));
  return { vault, board, dir, create };
}

describe('whiteboards', () => {
  it('keeps its type when it is renamed, and holds no cards', async () => {
    const { vault, board, dir } = await setup();
    await saveBoard(vault, { id: board.id, name: 'New name', columns: [] });
    expect(await fs.readFile(path.join(dir, '_board.md'), 'utf8')).toContain('type: whiteboard');
    expect(await listBoards(vault)).toMatchObject([{ type: 'whiteboard', name: 'New name', columns: [] }]);
    await expect(saveCard(vault, { board: board.id, title: 'x', status: '', assignee: '', due: '', priority: '', tags: [], body: '' }, null, 'me')).rejects.toThrow('no cards');
    expect(await listAllCards(vault)).toEqual([]);
  });

  it('is still a whiteboard after an older version saved the board without the type', async () => {
    const { vault, board, dir, create } = await setup();
    await create(element('note-a'));
    await fs.writeFile(path.join(dir, '_board.md'), '---\nname: Architecture\ncolumns:\n  - id: todo\n    name: To do\n---\n');
    expect((await listBoards(vault))[0].type).toBe('whiteboard');
    expect(await listElements(vault, board.id)).toHaveLength(1);
  });

  it('round-trips every type of element, back to front', async () => {
    const { vault, board, create } = await setup();
    const all = [
      element('note-a', { text: '---\ntitle: "x"\n\n- [ ] one' }),
      element('rect-b', { type: 'rect', z: 2, tone: '' }),
      element('image-c', { type: 'image', z: 3, tone: '', text: '', image: 'image-1.png' })
    ];
    await create(all[2], all[0], all[1], element('arrow-d', { type: 'arrow', z: 4, from: 'note-a', to: 'rect-b', fromSide: 'top', toSide: 'left', bendX: 40, bendY: -25, route: 'elbow', line: 'dashed', heads: 'both' }));
    const read = await listElements(vault, board.id);
    expect(read.slice(0, 3)).toEqual(all);
    expect(read[3]).toMatchObject({ type: 'arrow', from: 'note-a', to: 'rect-b', fromSide: 'top', toSide: 'left', bendX: 40, bendY: -25, route: 'elbow', line: 'dashed', heads: 'both' });
  });

  it('moves a note without undoing the text someone else wrote', async () => {
    const { vault, board, create } = await setup();
    await create(element('note-a'));
    await updateWhiteboard(vault, board.id, [{ op: 'patch', id: 'note-a', patch: { text: 'Theirs' }, baseText: 'Hello' }]);
    expect(await updateWhiteboard(vault, board.id, [{ op: 'patch', id: 'note-a', patch: { x: 99 } }])).toEqual([]);
    expect(await listElements(vault, board.id)).toMatchObject([{ x: 99, text: 'Theirs' }]);
  });

  it('reports text based on an old version, or on a deleted note, instead of overwriting', async () => {
    const { vault, board, create } = await setup();
    await create(element('note-a', { text: 'Theirs' }));
    const mine = { op: 'patch' as const, id: 'note-a', patch: { text: 'Mine', h: 200 }, baseText: 'Hello' };
    expect(await updateWhiteboard(vault, board.id, [mine])).toEqual(['note-a']);
    expect(await listElements(vault, board.id)).toMatchObject([{ text: 'Theirs', h: 200 }]);
    expect(await updateWhiteboard(vault, board.id, [{ op: 'delete', id: 'note-a' }, mine, { op: 'patch', id: 'note-a', patch: { x: 1 } }])).toEqual(['note-a']);
    expect(await listElements(vault, board.id)).toEqual([]);
    expect((await fs.readdir(path.join(vault, '.trash'))).length).toBe(1);
  });

  it('leaves out sync conflict copies and lists them as conflicts', async () => {
    const { vault, board, dir, create } = await setup();
    await create(element('note-a'));
    await fs.copyFile(path.join(dir, '_elements', 'note-a.md'), path.join(dir, '_elements', 'note-a-DESKTOP-7F3K.md'));
    expect(await listElements(vault, board.id)).toHaveLength(1);
    expect(await listConflicts(vault)).toHaveLength(1);
  });

  it('refuses ids and images that could leave the folder, and boards of another type', async () => {
    const { vault, board, create } = await setup();
    await expect(create(element('../x'))).rejects.toThrow('invalid element id');
    await expect(create(element('image-a', { type: 'image', image: '../../secret.png' }))).rejects.toThrow('invalid whiteboard element');
    await expect(saveWhiteboardImage(vault, board.id, 'svg', new Uint8Array(1))).rejects.toThrow('only png');
    expect(await saveWhiteboardImage(vault, board.id, 'png', new Uint8Array(1))).toMatch(/^image-.+\.png$/);
    const kanban = await saveBoard(vault, { name: 'K', columns: [{ id: 'a', name: 'A' }] });
    await expect(updateWhiteboard(vault, kanban.id, [])).rejects.toThrow('not a whiteboard');
  });

  it('finds a whiteboard by the text on it', async () => {
    const { vault, board, create } = await setup();
    await create(element('note-a', { text: 'Retry payments' }));
    expect(searchIndex(await buildSearchIndex(vault), 'v', 'V', 'payments')).toMatchObject([{ kind: 'whiteboard', ref: board.id, title: 'Architecture' }]);
  });
});
