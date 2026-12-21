import type { WorkspaceGroup, WorkspaceItemKind } from '../../../shared/types';

/** The workspace an item is in, or '' when it is in none. */
export const workspaceOf = (groups: WorkspaceGroup[], kind: WorkspaceItemKind, ref: string) => groups.find((g) => g[kind].includes(ref))?.id ?? '';

/** Whether an item shows with this workspace selected ('' = All, which shows everything). */
export const inScope = (groups: WorkspaceGroup[], selected: string, kind: WorkspaceItemKind, ref: string) =>
  !selected || workspaceOf(groups, kind, ref) === selected;

/** Items split by the workspace they are in, in the order of the workspaces; those in none come last (group null). Empty parts are left out. */
export function groupByWorkspace<T extends { kind: WorkspaceItemKind; ref: string }>(groups: WorkspaceGroup[], items: T[]): { group: WorkspaceGroup | null; items: T[] }[] {
  return [...groups, null]
    .map((group) => ({ group, items: items.filter((i) => workspaceOf(groups, i.kind, i.ref) === (group?.id ?? '')) }))
    .filter((part) => part.items.length > 0);
}
