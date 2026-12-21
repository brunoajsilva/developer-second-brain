import type { WorkspaceGroup, WorkspaceItemKind } from '../../../shared/types';

/** The workspace an item is in, or '' when it is in none. */
export const workspaceOf = (groups: WorkspaceGroup[], kind: WorkspaceItemKind, ref: string) => groups.find((g) => g[kind].includes(ref))?.id ?? '';

/** Whether an item shows with this workspace selected ('' = All, which shows everything). */
export const inScope = (groups: WorkspaceGroup[], selected: string, kind: WorkspaceItemKind, ref: string) =>
  !selected || workspaceOf(groups, kind, ref) === selected;
