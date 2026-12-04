import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { deleteEntry, generatePassword, listEntries, readEntry, saveEntry } from '../../src/core/passwords/passwords';
import { ConflictError } from '../../src/core/fs/file-store';
import { tempDir } from './helpers';

describe('shared passwords', () => {
  it('stores each login as a readable Markdown file and lists them by title', async () => {
    const v = await tempDir();
    expect(await listEntries(v)).toEqual([]);
    const saved = await saveEntry(v, { title: 'Prod database', username: 'admin', password: 's3cret: "x"', url: 'https://db.example', notes: 'rotate monthly' }, null, 'Ana');
    await saveEntry(v, { title: 'A first', username: '', password: '', url: '', notes: '' }, null, 'Ana');
    const raw = await fs.readFile(path.join(v, 'Passwords', saved.id + '.md'), 'utf8');
    expect(raw).toContain('title: Prod database');
    expect(raw).toContain('rotate monthly');
    expect((await listEntries(v)).map((e) => e.title)).toEqual(['A first', 'Prod database']);
    expect(await readEntry(v, saved.id)).toMatchObject({ username: 'admin', password: 's3cret: "x"', notes: 'rotate monthly', updatedBy: 'Ana' });
  });

  it('updates with conflict detection and deletes to the trash', async () => {
    const v = await tempDir();
    const first = await saveEntry(v, { title: 'VPN', username: 'team', password: 'p1', url: '', notes: '' }, null, 'Ana');
    const second = await saveEntry(v, { id: first.id, title: 'VPN office', username: 'team', password: 'p2', url: '', notes: 'new' }, first.hash, 'Rui');
    expect(await readEntry(v, first.id)).toMatchObject({ title: 'VPN office', password: 'p2', updatedBy: 'Rui' });
    await expect(saveEntry(v, { id: first.id, title: 'stale', username: '', password: '', url: '', notes: '' }, first.hash, 'Ana')).rejects.toBeInstanceOf(ConflictError);
    await expect(saveEntry(v, { title: ' ', username: '', password: '', url: '', notes: '' }, null, 'Ana')).rejects.toThrow(/title/);
    expect(second.hash).not.toBe(first.hash);
    await deleteEntry(v, first.id);
    expect(await listEntries(v)).toEqual([]);
    await expect(readEntry(v, '../../x')).rejects.toThrow();
  });

  it('generates passwords of the asked length from the allowed alphabet', () => {
    const p = generatePassword(32);
    expect(p).toHaveLength(32);
    expect(p).toMatch(/^[A-Za-z2-9!#$%&*+\-=?@_]+$/);
    expect(generatePassword(2)).toHaveLength(8);
    expect(generatePassword(20)).not.toBe(generatePassword(20));
  });
});
