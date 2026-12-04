// Shared passwords: one Markdown file per login in Passwords/, open to anyone who can open the vault.
//
// Passwords/<id>.md
//   ---
//   title: Grafana prod
//   username: ops
//   password: ...
//   url: https://grafana.example.com
//   updated: 2026-12-04T10:00:00.000Z
//   updatedBy: Ana
//   ---
//   Notes in Markdown.
import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { randomBytes } from 'node:crypto';
import { moveToTrash, pathExists, readTextFile, writeTextFile } from '../fs/file-store';
import { asText, parseFrontmatter, stringifyFrontmatter } from '../fs/frontmatter';
import { ValidationError } from '../fs/paths';
import { PASSWORDS_DIR } from '../vault/layout';
import type { PasswordEntry, PasswordInput } from '../../shared/types';

const ID_PATTERN = /^[a-f0-9]{12}$/;
const LIMITS = { title: 200, username: 500, password: 2000, url: 2000, notes: 20_000 } as const;

const dir = (vault: string) => path.join(vault, PASSWORDS_DIR);
function entryFile(vault: string, id: string): string {
  if (!ID_PATTERN.test(id)) throw new ValidationError('invalid entry');
  return path.join(dir(vault), id + '.md');
}

function clean(input: PasswordInput): Omit<PasswordEntry, 'id' | 'hash' | 'updated' | 'updatedBy'> {
  const text = (v: unknown, max: number, field: string) => {
    const s = typeof v === 'string' ? v : '';
    if (s.length > max) throw new ValidationError(`${field} is too long`);
    return s;
  };
  const title = text(input.title, LIMITS.title, 'the title').trim();
  if (!title) throw new ValidationError('give the entry a title');
  return {
    title,
    username: text(input.username, LIMITS.username, 'the user').trim(),
    password: text(input.password, LIMITS.password, 'the password'),
    url: text(input.url, LIMITS.url, 'the URL').trim(),
    notes: text(input.notes, LIMITS.notes, 'the notes')
  };
}

async function readEntryFile(vault: string, id: string): Promise<PasswordEntry> {
  const { text, hash } = await readTextFile(entryFile(vault, id));
  const { data, body } = parseFrontmatter(text);
  return {
    id,
    hash,
    title: asText(data.title) || id,
    username: asText(data.username),
    password: asText(data.password),
    url: asText(data.url),
    notes: body.replace(/\n+$/, ''),
    updated: asText(data.updated),
    updatedBy: asText(data.updatedBy)
  };
}

export async function readEntry(vault: string, id: string): Promise<PasswordEntry> {
  if (!(await pathExists(entryFile(vault, id)))) throw new ValidationError('entry not found');
  return readEntryFile(vault, id);
}

/** Every entry, by title. */
export async function listEntries(vault: string): Promise<PasswordEntry[]> {
  let names: string[];
  try {
    names = await fs.readdir(dir(vault));
  } catch {
    return [];
  }
  const entries: PasswordEntry[] = [];
  for (const name of names) {
    const id = name.replace(/\.md$/i, '');
    if (name.toLowerCase().endsWith('.md') && ID_PATTERN.test(id)) entries.push(await readEntryFile(vault, id));
  }
  return entries.sort((a, b) => a.title.localeCompare(b.title));
}

/** Creates (no id) or updates an entry. expectedHash guards against overwriting a teammate's change. */
export async function saveEntry(vault: string, input: PasswordInput, expectedHash: string | null, user: string): Promise<PasswordEntry> {
  const id = input.id ?? randomBytes(6).toString('hex');
  if (input.id) await readEntry(vault, input.id); // must exist
  const { notes, ...fields } = clean(input);
  const entry = { id, ...fields, notes, updated: new Date().toISOString(), updatedBy: user };
  const text = stringifyFrontmatter({ title: entry.title, username: entry.username, password: entry.password, url: entry.url, updated: entry.updated, updatedBy: entry.updatedBy }, notes);
  const written = await writeTextFile(entryFile(vault, id), text, input.id ? expectedHash ?? undefined : null);
  return { ...entry, hash: written.hash };
}

export async function deleteEntry(vault: string, id: string): Promise<void> {
  const file = entryFile(vault, id);
  if (!(await pathExists(file))) throw new ValidationError('entry not found');
  await moveToTrash(vault, file);
}

/** A random password from letters, digits and symbols (no look-alike characters). */
export function generatePassword(length = 20): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!#$%&*+-=?@_';
  const n = Math.min(Math.max(Math.floor(length) || 20, 8), 128);
  let out = '';
  // rejection sampling keeps every character equally likely
  while (out.length < n) for (const b of randomBytes(n * 2)) if (b < 256 - (256 % alphabet.length) && out.length < n) out += alphabet[b % alphabet.length];
  return out;
}
