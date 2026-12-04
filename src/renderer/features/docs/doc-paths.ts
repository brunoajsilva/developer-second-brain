import type { DocSummary } from '../../../shared/types';

// A page "A/B.md" has the key "A/B"; its sub-pages live in the folder "A/B/".
export const baseName = (p: string) => p.replace(/^.*\//, '');
export const parentOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
export const joinPath = (a: string, b: string) => (a ? a + '/' + b : b);
export const withoutMd = (p: string) => p.replace(/\.md$/i, '');

/** A safe file name from a title (no characters Windows forbids, no .md, no leading/trailing dots). */
export const toFileName = (title: string) => title.trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\.md$/i, '').replace(/^[. ]+|[. ]+$/g, '');

/** Pages nest two levels deep inside a collection: a page and its sub-pages. */
export const MAX_PAGE_DEPTH = 2;

const rootPagesOf = (docs: DocSummary[]) => new Set(docs.filter((d) => !d.path.includes('/')).map((d) => withoutMd(d.path)));

/**
 * Level of a key inside its collection: a collection is 0, its pages 1, their sub-pages 2.
 * Loose pages have no collection folder, so "A" is 1 and "A/B" is 2.
 */
export function pageLevel(key: string, docs: DocSummary[]): number {
  if (!key) return 0;
  const segments = key.split('/');
  return rootPagesOf(docs).has(segments[0]) ? segments.length : segments.length - 1;
}

/** How many levels a page brings along: 0 for a page without sub-pages, 1 with sub-pages… */
export function subtreeHeight(key: string, docs: DocSummary[], folders: string[]): number {
  const depth = key.split('/').length;
  let height = 0;
  for (const k of [...docs.map((d) => withoutMd(d.path)), ...folders]) {
    if (k.startsWith(key + '/')) height = Math.max(height, k.split('/').length - depth);
  }
  return height;
}

/** Whether `key` (with its sub-pages) fits under `parent` without going past MAX_PAGE_DEPTH. */
export const fitsUnder = (parent: string, key: string, docs: DocSummary[], folders: string[]) =>
  pageLevel(parent, docs) + 1 + subtreeHeight(key, docs, folders) <= MAX_PAGE_DEPTH;

/** Sorts by the manual order of the folder; names not in it come after, alphabetically. */
export function sortByOrder<T>(items: T[], nameOf: (item: T) => string, order: string[] | undefined): T[] {
  const rank = new Map((order ?? []).map((n, i) => [n, i]));
  return [...items].sort((a, b) => {
    const x = rank.get(nameOf(a)) ?? Infinity;
    const y = rank.get(nameOf(b)) ?? Infinity;
    return x !== y ? x - y : nameOf(a).localeCompare(nameOf(b));
  });
}

/** A new order for some names of a folder, keeping the place of the names this list does not cover. */
export const mergeOrder = (ordered: string[], existing: string[] | undefined) => [...ordered, ...(existing ?? []).filter((n) => !ordered.includes(n))];

/** Moves `name` next to `anchor` (before or after) in a list of sibling names. */
export function placeName(siblings: string[], name: string, anchor: string, where: 'before' | 'after'): string[] {
  const rest = siblings.filter((n) => n !== name);
  const i = rest.indexOf(anchor);
  if (i < 0) return [...rest, name];
  rest.splice(where === 'before' ? i : i + 1, 0, name);
  return rest;
}

/**
 * Pages and collections a new or moved page can hang from, indented by depth. Only parents that keep the page
 * within MAX_PAGE_DEPTH are offered. `exclude` is the page being moved: it and its subtree are left out.
 */
export function parentOptions(docs: DocSummary[], folders: string[], exclude?: string): { value: string; label: string }[] {
  const m = new Map<string, string>();
  for (const f of folders) m.set(f, baseName(f));
  for (const d of docs) m.set(withoutMd(d.path), d.title || baseName(withoutMd(d.path)));
  const height = exclude ? subtreeHeight(exclude, docs, folders) : 0;
  return [...m.entries()]
    .filter(([k]) => !exclude || (k !== exclude && !k.startsWith(exclude + '/')))
    .filter(([k]) => pageLevel(k, docs) + 1 + height <= MAX_PAGE_DEPTH)
    .sort((x, y) => x[0].localeCompare(y[0]))
    .map(([k, label]) => ({ value: k, label: ' '.repeat(k.split('/').length - 1) + label }));
}
