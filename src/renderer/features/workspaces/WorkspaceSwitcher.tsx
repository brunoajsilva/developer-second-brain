import { useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { Menu, anchorFrom } from '../../components/Menu';
import { CheckIcon, EditIcon, PlusIcon } from '../../components/Icons';
import { useWorkspace } from '../../app/workspace';

/** Picks the workspace shown in the Docs, Boards and Passwords side panels. */
export function WorkspaceSwitcher() {
  const { scope, dialogs, switchWorkspace } = useWorkspace();
  const [anchor, setAnchor] = useState<ReturnType<typeof anchorFrom> | null>(null);
  const current = scope.groups.find((g) => g.id === scope.selected);
  const option = (id: string, name: string) => ({
    label: <span className="swatch-option">{name}{id === scope.selected && <><CheckIcon size={14} /><span className="sp-sr"> (current)</span></>}</span>,
    onSelect: () => switchWorkspace(id)
  });
  return (
    <>
      <button type="button" className="sp-btn sp-btn--secondary sp-btn--sm workspace-switch" aria-haspopup="menu" aria-expanded={!!anchor}
        aria-label={`Workspace: ${current?.name ?? 'All'}. Switch workspace`} onClick={(e) => setAnchor(anchorFrom(e.currentTarget))}>
        <span className="ellipsis">{current?.name ?? 'All workspaces'}</span>
        <span aria-hidden="true">▾</span>
      </button>
      <AnimatePresence>
        {anchor && <Menu anchor={anchor} onClose={() => setAnchor(null)} entries={[
          option('', 'All workspaces'),
          ...scope.groups.map((g) => option(g.id, g.name)),
          { separator: true },
          { label: 'New workspace…', icon: <PlusIcon size={16} />, onSelect: () => dialogs.workspace() },
          ...(current ? [{ label: 'Rename or delete…', icon: <EditIcon size={16} />, onSelect: () => dialogs.workspace(current.id) }] : [])
        ]} />}
      </AnimatePresence>
    </>
  );
}
