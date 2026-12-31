// Workspaces group collections, boards and logins of one vault. Nothing moves on disk: _workspaces.md lists
// what each one holds. An item is in one workspace at most; the rest shows only under "All".
//
// _workspaces.md
//   ---
//   workspaces:
//     - id: mobile
//       name: Mobile
//       collections: [Architecture]
//       boards: [mobile-sprint]
//       passwords: [a1b2c3d4e5f6]
//   ---
import * as path from 'node:path';
import { pathExists, readTextFile, writeTextFile } from '../fs/file-store';
import { asList, asText, parseFrontmatter, stringifyFrontmatter } from '../fs/frontmatter';
import { ID_PATTERN, ValidationError, slugify } from '../fs/paths';
import { WORKSPACES_FILE } from '../vault/layout';
import type { WorkspaceGroup, WorkspaceItemKind } from '../../shared/types';

const KINDS: WorkspaceItemKind[] = ['collections', 'boards', 'passwords'];
const MAX_NAME = 40;
const NOTE = 'Workspaces of this vault: which collections, boards and logins each one holds. Kept by SecondBrain.';

async function read(vault: string): Promise<{ groups: WorkspaceGroup[]; hash: string | null }> {
  const file = path.join(vault, WORKSPACES_FILE);
  if (!(await pathExists(file))) return { groups: [], hash: null };
  const { text, hash } = await readTextFile(file);
  const { data, valid } = parseFrontmatter(text);
  // never rewrite a file that cannot be read: it would lose the team's workspaces
  if (!valid) throw new ValidationError(`${WORKSPACES_FILE} has a mistake in its header. Fix it to use workspaces.`);
  const groups: WorkspaceGroup[] = [];
  for (const raw of Array.isArray(data.workspaces) ? data.workspaces : []) {
    const o = (raw ?? {}) as Record<string, unknown>;
    const id = asText(o.id);
    if (!ID_PATTERN.test(id) || groups.some((g) => g.id === id)) continue;
    groups.push({ id, name: asText(o.name).trim() || id, collections: asList(o.collections), boards: asList(o.boards), passwords: asList(o.passwords) });
  }
  return { groups, hash };
}

/** Reads, changes and writes the file; nothing is written when the change leaves it as it was. */
async function change(vault: string, apply: (groups: WorkspaceGroup[]) => WorkspaceGroup[]): Promise<void> {
  const { groups, hash } = await read(vault);
  const before = JSON.stringify(groups);
  const next = apply(groups);
  if (JSON.stringify(next) === before) return;
  await writeTextFile(path.join(vault, WORKSPACES_FILE), stringifyFrontmatter({ workspaces: next }, `<!-- ${NOTE} -->`), hash);
}

export async function listWorkspaces(vault: string): Promise<WorkspaceGroup[]> {
  return (await read(vault)).groups;
}

/** Creates (no id) or renames a workspace. Returns its id. */
export async function saveWorkspace(vault: string, input: { id?: string; name: string }): Promise<string> {
  const name = (input.name ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, MAX_NAME);
  if (!name) throw new ValidationError('give the workspace a name');
  let id = input.id ?? '';
  await change(vault, (groups) => {
    if (groups.some((g) => g.id !== id && g.name.toLowerCase() === name.toLowerCase())) throw new ValidationError('that name is already taken');
    if (id) {
      const group = groups.find((g) => g.id === id);
      if (!group) throw new ValidationError('workspace not found');
      group.name = name;
      return groups;
    }
    const base = slugify(name, 30) || 'workspace';
    id = base;
    for (let k = 2; groups.some((g) => g.id === id); k++) id = `${base}-${k}`;
    return groups.concat({ id, name, collections: [], boards: [], passwords: [] });
  });
  return id;
}

/** Removes the grouping only: what was inside stays where it is. */
export async function deleteWorkspace(vault: string, id: string): Promise<void> {
  await change(vault, (groups) => groups.filter((g) => g.id !== id));
}

/** Puts one or more items in a workspace ('' = in none), taking them out of the ones they were in. */
export async function assignToWorkspace(vault: string, kind: WorkspaceItemKind, ref: string | string[], workspaceId: string): Promise<void> {
  const refs = [...new Set([ref].flat())];
  if (!KINDS.includes(kind)) throw new ValidationError('unknown kind of item');
  if (!refs.length || refs.some((r) => !r)) throw new ValidationError('nothing to move');
  await change(vault, (groups) => {
    if (workspaceId && !groups.some((g) => g.id === workspaceId)) throw new ValidationError('workspace not found');
    for (const g of groups) {
      if (g.id !== workspaceId) g[kind] = g[kind].filter((x) => !refs.includes(x));
      else g[kind] = g[kind].concat(refs.filter((r) => !g[kind].includes(r)));
    }
    return groups;
  });
}

/** Follows an item that was renamed, or forgets one that was deleted (to = null). */
export async function retargetWorkspaceItem(vault: string, kind: WorkspaceItemKind, from: string, to: string | null): Promise<void> {
  await change(vault, (groups) => {
    for (const g of groups) g[kind] = g[kind].flatMap((x) => (x !== from ? [x] : to ? [to] : []));
    return groups;
  });
}
