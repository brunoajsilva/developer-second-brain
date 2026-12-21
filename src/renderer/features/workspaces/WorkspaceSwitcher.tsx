import { useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { Menu, anchorFrom, type MenuEntry } from '../../components/Menu';
import { CheckIcon, EditIcon, PlusIcon, SwitchIcon } from '../../components/Icons';
import { useWorkspace } from '../../app/workspace';
import { WorkspaceMark } from './WorkspaceMark';

/** Picks the workspace shown in the Docs, Boards and Passwords side panels. */
export function WorkspaceSwitcher() {
  const { scope, dialogs, switchWorkspace } = useWorkspace();
  const [menu, setMenu] = useState<{ anchor: ReturnType<typeof anchorFrom>; width: number } | null>(null);
  const current = scope.groups.find((g) => g.id === scope.selected);

  const option = (id: string, label: string, name?: string): MenuEntry => ({
    label: <span className="swatch-option"><span className="ellipsis">{label}</span>{id === scope.selected && <><CheckIcon size={16} /><span className="sp-sr"> (current)</span></>}</span>,
    icon: <WorkspaceMark name={name} small />,
    onSelect: () => switchWorkspace(id)
  });
  const entries: MenuEntry[] = [
    { heading: 'Workspaces' },
    option('', 'All workspaces'),
    ...scope.groups.map((g) => option(g.id, g.name, g.name)),
    { separator: true },
    { label: 'New workspace…', icon: <PlusIcon size={16} />, onSelect: () => dialogs.workspace() },
    ...(current ? [{ label: 'Rename or delete…', icon: <EditIcon size={16} />, onSelect: () => dialogs.workspace(current.id) }] : [])
  ];

  return (
    <>
      <button type="button" className="workspace-switch" aria-haspopup="menu" aria-expanded={!!menu}
        aria-label={`Workspace: ${current?.name ?? 'All'}. Switch workspace`}
        onClick={(e) => setMenu({ anchor: anchorFrom(e.currentTarget), width: e.currentTarget.offsetWidth })}>
        <WorkspaceMark name={current?.name} />
        <span className="sp-navitem__text">
          <span className="sp-navitem__desc">Workspace</span>
          <span className="sp-navitem__title">{current?.name ?? 'All workspaces'}</span>
        </span>
        <SwitchIcon size={16} />
      </button>
      <AnimatePresence>{menu && <Menu anchor={menu.anchor} minWidth={menu.width} entries={entries} onClose={() => setMenu(null)} />}</AnimatePresence>
    </>
  );
}
