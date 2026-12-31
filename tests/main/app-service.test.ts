import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { AppService } from '../../src/main/services/app-service';
import { tempDir } from '../core/helpers';

const services: AppService[] = [];
async function service(copied: string[] = []) {
  const dir = await tempDir('service');
  const s = new AppService(path.join(dir, 'settings.json'), { pickFolder: async () => null, saveFile: async () => false, revealInFolder: () => undefined, notifyVaultChanged: () => undefined, copyText: (text) => void copied.push(text), applyTheme: () => undefined,
    updates: { status: () => ({ mode: 'off', current: '0.0.0', state: 'idle' }), check: async () => ({ mode: 'off', current: '0.0.0', state: 'idle' }), install: async () => undefined } });
  services.push(s);
  return { s, dir };
}
afterEach(async () => { await Promise.all(services.splice(0).map((s) => s.stop())); });

describe('AppService', () => {
  it('saves shared logins and copies a password to the clipboard', async () => {
    const copied: string[] = [];
    const { s, dir } = await service(copied);
    const vault = ((await s.invoke('createVault', ['Team', dir, false])) as { ok: true; value: { id: string } }).value;
    const saved = await s.invoke('savePassword', [vault.id, { title: 'Grafana', username: 'ops', password: 'pw-1', url: '', notes: '' }, null]);
    const id = (saved as { ok: true; value: { id: string } }).value.id;
    expect(await s.invoke('listPasswords', [vault.id])).toMatchObject({ ok: true, value: [{ title: 'Grafana', password: 'pw-1' }] });
    await s.invoke('copyPasswordField', [vault.id, id, 'password']);
    expect(copied).toEqual(['pw-1']);
  });

  it('creates a vault in its own subfolder and serves it over the invoke contract', async () => {
    const { s, dir } = await service();
    const created = await s.invoke('createVault', ['Team Notes', dir, false]);
    expect(created.ok).toBe(true);
    const vault = (created as { ok: true; value: { id: string; path: string } }).value;
    expect(vault.path).toBe(path.join(dir, 'Team Notes'));
    const boards = await s.invoke('listBoards', [vault.id]);
    expect(boards).toMatchObject({ ok: true, value: [{ name: 'Team board' }] });
  });

  it('maps errors to codes and rejects unknown methods', async () => {
    const { s } = await service();
    expect(await s.invoke('listBoards', ['nope'])).toMatchObject({ ok: false, error: { code: 'invalid', message: 'unknown vault' } });
    expect(await s.invoke('constructor', [])).toMatchObject({ ok: false, error: { code: 'error' } });
  });

  it('migrates a legacy vault the first time it is opened', async () => {
    const { s, dir } = await service();
    const legacy = path.join(dir, 'Old');
    await fs.mkdir(path.join(legacy, 'Boards', 'b'), { recursive: true });
    await fs.writeFile(path.join(legacy, '_cofre.md'), '---\nid: aaaa1111\nnome: Antigo\n---\n');
    await fs.writeFile(path.join(legacy, 'Boards', 'b', '_board.md'), '---\nnome: B\nestados:\n  - id: x\n    nome: X\n---\n');
    const opened = await s.invoke('openFolder', [legacy]);
    expect(opened).toMatchObject({ ok: true, value: { status: 'opened', vault: { id: 'aaaa1111', name: 'Antigo' } } });
    await expect(fs.stat(path.join(legacy, '_vault.md'))).resolves.toBeTruthy();
    expect(await s.invoke('listBoards', ['aaaa1111'])).toMatchObject({ ok: true, value: [{ name: 'B', columns: [{ id: 'x', name: 'X' }] }] });
  });

  it('keeps the features hidden per vault in _vault.md, so the whole team shares them', async () => {
    const { s, dir } = await service();
    const a = (await s.invoke('createVault', ['A', dir, false])) as { ok: true; value: { id: string; path: string } };
    const b = (await s.invoke('createVault', ['B', dir, false])) as { ok: true; value: { id: string } };
    expect(await s.invoke('setVaultFeatures', [a.value.id, ['boards', 'tool:jwt', 'boards', '', 42]])).toMatchObject({ ok: true });
    const vaults = (await s.invoke('listVaults', [])) as { ok: true; value: { id: string; hiddenFeatures?: string[] }[] };
    expect(vaults.value.find((v) => v.id === a.value.id)?.hiddenFeatures).toEqual(['boards', 'tool:jwt']);
    expect(vaults.value.find((v) => v.id === b.value.id)?.hiddenFeatures).toBeUndefined();
    const file = await fs.readFile(path.join(a.value.path, '_vault.md'), 'utf8');
    expect(file).toContain('hiddenFeatures');
    expect(file).toContain('name: A');

    // a teammate opening the same folder sees the same features
    const other = await service();
    await other.s.invoke('openFolder', [a.value.path]);
    const theirs = (await other.s.invoke('listVaults', [])) as { ok: true; value: { hiddenFeatures?: string[] }[] };
    expect(theirs.value[0].hiddenFeatures).toEqual(['boards', 'tool:jwt']);

    await s.invoke('setVaultFeatures', [a.value.id, []]);
    const cleared = (await s.invoke('listVaults', [])) as { ok: true; value: { id: string; hiddenFeatures?: string[] }[] };
    expect(cleared.value.find((v) => v.id === a.value.id)).not.toHaveProperty('hiddenFeatures');
  });

  it('moves features hidden by older versions from the local settings into the vault', async () => {
    const { s, dir } = await service();
    const a = (await s.invoke('createVault', ['A', dir, false])) as { ok: true; value: { id: string; path: string } };
    await s.stop();
    const settingsFile = path.join(dir, 'settings.json');
    const raw = JSON.parse(await fs.readFile(settingsFile, 'utf8'));
    raw.vaults[0].hiddenFeatures = ['docs'];
    await fs.writeFile(settingsFile, JSON.stringify(raw));
    // a new start of the app, as after updating from a version that kept them locally
    const s2 = new AppService(settingsFile, { pickFolder: async () => null, saveFile: async () => false, revealInFolder: () => undefined, notifyVaultChanged: () => undefined, copyText: () => undefined, applyTheme: () => undefined,
      updates: { status: () => ({ mode: 'off', current: '0.0.0', state: 'idle' }), check: async () => ({ mode: 'off', current: '0.0.0', state: 'idle' }), install: async () => undefined } });
    services.push(s2);
    expect(await s2.invoke('listBoards', [a.value.id])).toMatchObject({ ok: true });
    expect(await fs.readFile(path.join(a.value.path, '_vault.md'), 'utf8')).toContain('docs');
    const settings = JSON.parse(await fs.readFile(settingsFile, 'utf8'));
    expect(settings.vaults[0]).not.toHaveProperty('hiddenFeatures');
    expect(await s2.invoke('listVaults', [])).toMatchObject({ ok: true, value: [{ hiddenFeatures: ['docs'] }] });
  });

});
