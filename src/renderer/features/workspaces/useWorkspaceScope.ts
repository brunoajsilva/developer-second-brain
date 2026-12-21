import { useCallback, useMemo, useState } from 'react';
import { inScope } from './scope';
import type { WorkspaceGroup, WorkspaceItemKind } from '../../../shared/types';

export interface WorkspaceScope {
  groups: WorkspaceGroup[];
  /** Selected workspace id; '' shows everything. */
  selected: string;
  select: (id: string) => void;
  has: (kind: WorkspaceItemKind, ref: string) => boolean;
}

const key = (vaultId: string) => 'secondbrain.workspace.' + vaultId;
const read = (vaultId: string) => { try { return localStorage.getItem(key(vaultId)) ?? ''; } catch { return ''; } };

/** Which workspace this person is looking at. Remembered per vault on this computer, not shared with the team. */
export function useWorkspaceScope(vaultId: string, groups: WorkspaceGroup[] | undefined): WorkspaceScope {
  const [stored, setStored] = useState(() => read(vaultId));
  const select = useCallback((id: string) => {
    try { localStorage.setItem(key(vaultId), id); } catch { /* storage unavailable */ }
    setStored(id);
  }, [vaultId]);
  // while loading, keep what was chosen; a workspace a teammate deleted falls back to All
  const selected = !groups || groups.some((g) => g.id === stored) ? stored : '';
  return useMemo(() => ({
    groups: groups ?? [],
    selected,
    select,
    has: (kind, ref) => inScope(groups ?? [], selected, kind, ref)
  }), [groups, selected, select]);
}
