import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { assignToWorkspace, deleteWorkspace, listWorkspaces, retargetWorkspaceItem, saveWorkspace } from '../../src/core/workspaces/workspaces';
import { tempDir } from './helpers';

describe('workspaces', () => {
  it('creates, renames and deletes, refusing repeated names', async () => {
    const vault = await tempDir();
    expect(await listWorkspaces(vault)).toEqual([]);
    const id = await saveWorkspace(vault, { name: 'Mobile' });
    await expect(saveWorkspace(vault, { name: 'mobile' })).rejects.toThrow('already taken');
    await saveWorkspace(vault, { id, name: 'Apps' });
    expect((await listWorkspaces(vault))[0]).toMatchObject({ id: 'mobile', name: 'Apps' });
    await deleteWorkspace(vault, id);
    expect(await listWorkspaces(vault)).toEqual([]);
  });

  it('keeps an item in one workspace and follows renames and deletes', async () => {
    const vault = await tempDir();
    const a = await saveWorkspace(vault, { name: 'A' });
    const b = await saveWorkspace(vault, { name: 'B' });
    await assignToWorkspace(vault, 'collections', 'Runbooks', a);
    await assignToWorkspace(vault, 'collections', 'Runbooks', b);
    expect((await listWorkspaces(vault)).map((w) => w.collections)).toEqual([[], ['Runbooks']]);
    await retargetWorkspaceItem(vault, 'collections', 'Runbooks', 'Ops');
    expect((await listWorkspaces(vault))[1].collections).toEqual(['Ops']);
    await retargetWorkspaceItem(vault, 'collections', 'Ops', null);
    expect((await listWorkspaces(vault))[1].collections).toEqual([]);
    await assignToWorkspace(vault, 'passwords', 'a1b2c3d4e5f6', a);
    await assignToWorkspace(vault, 'passwords', 'a1b2c3d4e5f6', '');
    expect((await listWorkspaces(vault))[0].passwords).toEqual([]);
  });

  it('moves several items at once', async () => {
    const vault = await tempDir();
    const a = await saveWorkspace(vault, { name: 'A' });
    const b = await saveWorkspace(vault, { name: 'B' });
    await assignToWorkspace(vault, 'boards', ['x', 'y'], a);
    await assignToWorkspace(vault, 'boards', ['y', 'z', 'z'], b);
    expect((await listWorkspaces(vault)).map((w) => w.boards)).toEqual([['x'], ['y', 'z']]);
    await assignToWorkspace(vault, 'boards', ['x', 'y', 'z'], '');
    expect((await listWorkspaces(vault)).map((w) => w.boards)).toEqual([[], []]);
    await expect(assignToWorkspace(vault, 'boards', [], a)).rejects.toThrow('nothing to move');
  });

  it('does not overwrite a file it cannot read', async () => {
    const vault = await tempDir();
    const file = path.join(vault, '_workspaces.md');
    await fs.writeFile(file, '---\nworkspaces: [\n---\n');
    await expect(saveWorkspace(vault, { name: 'A' })).rejects.toThrow('mistake');
    expect(await fs.readFile(file, 'utf8')).toBe('---\nworkspaces: [\n---\n');
  });
});
