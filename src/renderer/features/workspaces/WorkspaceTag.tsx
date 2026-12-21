import { toneOf } from '../../lib/tone';
import { useWorkspace } from '../../app/workspace';
import { workspaceOf } from './scope';
import type { WorkspaceItemKind } from '../../../shared/types';

/** Says which workspace an item is in, only under All: with one selected they are all from it. */
export function WorkspaceTag({ kind, itemRef }: { kind: WorkspaceItemKind; itemRef: string }) {
  const { scope } = useWorkspace();
  if (scope.selected) return null;
  const group = scope.groups.find((g) => g.id === workspaceOf(scope.groups, kind, itemRef));
  return group ? <span className={'sp-tag workspace-tag sp-tag--' + toneOf(group.name)} title={`Workspace: ${group.name}`}>{group.name}</span> : null;
}
