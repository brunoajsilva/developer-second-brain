import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useIsPresent } from 'motion/react';
import { api } from '../../lib/api';
import { initials, plural } from '../../lib/format';
import { shortcut } from '../../lib/platform';
import { toneOf } from '../../lib/tone';
import { ease } from '../../components/motion';
import { VaultMark } from '../../components/VaultMark';
import { Menu, anchorFrom, type MenuAnchor, type MenuEntry } from '../../components/Menu';
import {
  BoardIcon, CalendarIcon, CheckUpdatesIcon, CollectionIcon, ConflictIcon, DownloadIcon, EditIcon, FolderOpenIcon, InboxIcon, KeyIcon, LockIcon, MoreIcon, PageIcon, PeopleIcon, PlusIcon,
  RestartIcon, SettingsIcon, SidebarIcon, SwitchIcon, TeamIcon, TodayIcon, ToolsIcon, TrashIcon, UserIcon
} from '../../components/Icons';
import { useWorkspace } from '../../app/workspace';
import { toolFeature } from '../../app/features';
import { TOOLS } from '../tools/registry';
import { AREA_GROUPS, areaOf, hasPanel, type Area } from '../../app/areas';
import { useToast } from '../../components/Toast';
import { describeCheck, useUpdateStatus } from '../updates/useUpdateStatus';
import type { View } from '../../app/navigation';
import type { Board } from '../../../shared/types';
import { WorkspaceSwitcher } from '../workspaces/WorkspaceSwitcher';
import { WorkspaceTag } from '../workspaces/WorkspaceTag';
import { mergeOrder, placeName } from '../docs/doc-paths';
import { ContextPanelSlot, type PanelSlot } from './ContextPanel';

interface SidebarProps {
  view: View;
  areas: Area[];
  panelOpen: boolean;
  onTogglePanel: () => void;
  onSlot: (update: (current: PanelSlot | null) => PanelSlot | null) => void;
  onArea: (area: Area) => void;
  onSwitchVault: () => void;
  onOpenVault: (vaultId: string) => void;
  onEditCollection: (collection: string) => void;
  onNewPage: (parent: string) => void;
  onNewCard: (boardId: string) => void;
  onBoardSettings: (boardId: string) => void;
  openCountByBoard: Map<string, number>;
  collections: [string, number][];
  boards: Board[];
}

type OpenMenu = { anchor: MenuAnchor & { align?: 'start' | 'end'; side?: 'below' | 'above' }; entries: MenuEntry[] };

const AREA_LABEL: Record<Area, string> = { today: 'Today', boards: 'Boards', docs: 'Docs', team: 'Team', passwords: 'Passwords', tools: 'Tools', conflicts: 'Conflicts' };
const AREA_ICON: Record<Area, ReactNode> = {
  today: <TodayIcon size={16} />, boards: <BoardIcon size={16} />, docs: <PageIcon size={16} />, team: <TeamIcon size={16} />,
  passwords: <KeyIcon size={16} />, tools: <ToolsIcon size={16} />, conflicts: <ConflictIcon size={16} />
};

/** Main menu: a rail with the areas of the vault and, where an area holds many objects, a panel with its own menu. */
export function Sidebar(props: SidebarProps) {
  const { view, areas, panelOpen, onTogglePanel, onArea, onSwitchVault, onOpenVault } = props;
  const { vault, vaults, settings, dialogs } = useWorkspace();
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const update = useUpdateStatus();
  const toast = useToast();
  const area = areaOf(view);
  const rail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    rail.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [area]);
  const checkForUpdates = () => void api.checkForUpdates().then((s) => { const r = describeCheck(s); toast(r.text, r.tone); }).catch(() => toast("Couldn't check for updates.", 'error'));
  const updateReady = update?.state === 'ready';

  const vaultMenu = (el: Element) => setMenu({
    // on phone widths the rail is at the bottom of the window
    anchor: anchorFrom(el, 'start', el.getBoundingClientRect().top > window.innerHeight / 2 ? 'above' : 'below'),
    entries: [
      { heading: 'Vaults' },
      ...vaults.filter((v) => v.available).slice(0, 9).map((v, i): MenuEntry => ({
        label: v.name, icon: v.personal ? <LockIcon size={16} /> : <TeamIcon size={16} />, hint: shortcut(`mod+${i + 1}`),
        onSelect: () => { if (v.id !== vault.id) onOpenVault(v.id); }
      })),
      { separator: true },
      { label: 'Show vault folder', icon: <FolderOpenIcon size={16} />, onSelect: () => void api.revealInFolder(vault.id, '') },
      { label: 'All vaults…', icon: <SwitchIcon size={16} />, hint: shortcut('mod+shift+O'), onSelect: onSwitchVault }
    ]
  });
  const userMenu = (el: Element) => setMenu({
    anchor: anchorFrom(el, 'start', 'above'),
    entries: [
      { label: <>Signed as <b>{settings.userName || 'nobody'}</b></>, icon: <UserIcon size={16} />, onSelect: dialogs.setName },
      { label: 'Settings', icon: <SettingsIcon size={16} />, hint: shortcut('mod+,'), onSelect: dialogs.settings },
      { separator: true },
      { label: 'Check for updates', icon: <CheckUpdatesIcon size={16} />, hint: update ? `v${update.current}` : undefined, onSelect: checkForUpdates }
    ]
  });

  return (
    <nav className="sidebar sp-sidebar sp-glass" aria-label="Main navigation">
      <div className="sp-rail">
        <button className="rail-vault" aria-label={`Vault: ${vault.name}. Switch vault`} title={`${vault.name} · switch vault`} aria-haspopup="menu" onClick={(e) => vaultMenu(e.currentTarget)}>
          <VaultMark vault={vault} switcher />
        </button>
        <div className="rail-areas" ref={rail}>
          {AREA_GROUPS.map((g) => ({ ...g, areas: g.areas.filter((a) => areas.includes(a)) })).filter((g) => g.areas.length > 0).map((g) => (
            <div key={g.label} className="rail-group" role="group" aria-label={g.label}>
              {g.areas.map((a) => (
                <RailItem key={a} icon={AREA_ICON[a]} label={AREA_LABEL[a]} current={a === area} news={a === 'conflicts' ? 'needs your attention' : undefined} onClick={() => onArea(a)} />
              ))}
            </div>
          ))}
        </div>
        {(updateReady || update?.state === 'available') && (
          <RailItem icon={updateReady ? <RestartIcon size={16} /> : <DownloadIcon size={16} />} label="Update" news={updateReady ? `version ${update!.latest} is ready, restart to finish` : `version ${update!.latest} is out, download it`}
            onClick={() => void api.installUpdate().catch((e: Error) => toast(e.message, 'error'))} />
        )}
        <button className="rail-account" aria-label={`Account: ${settings.userName || 'no name set'}`} aria-haspopup="menu" onClick={(e) => userMenu(e.currentTarget)}>
          <span className={'sp-avatar sp-avatar--lg sp-avatar--' + toneOf(settings.userName || '?')} aria-hidden>{initials(settings.userName || '?')}</span>
        </button>
      </div>

      {panelOpen && hasPanel(area) && <div className="panel-scrim" onClick={onTogglePanel} />}
      <AnimatePresence initial={false}>
        {panelOpen && hasPanel(area) && (
          <motion.div key="panel" className="panel-clip" initial={{ width: 0, opacity: 0 }} animate={{ width: 'auto', opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={ease}>
            <Panel {...props} area={area} onMenu={setMenu} />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>{menu && <Menu anchor={menu.anchor} entries={menu.entries} onClose={() => setMenu(null)} />}</AnimatePresence>
    </nav>
  );
}

function RailItem({ icon, label, current, news, onClick }: { icon: ReactNode; label: string; current?: boolean; news?: string; onClick: () => void }) {
  return (
    <button className="sp-rail__item" aria-current={current ? 'page' : undefined} aria-label={news ? `${label}, ${news}` : undefined} onClick={onClick}>
      <span className="sp-rail__icon">{icon}{news && <span className="sp-rail__dot" />}</span>
      <span className="sp-rail__label">{label}</span>
    </button>
  );
}

function Panel({ area, view, onTogglePanel, onSlot, onEditCollection, onNewPage, onNewCard, onBoardSettings, openCountByBoard, collections, boards, onMenu }: SidebarProps & { area: Area; onMenu: (menu: OpenMenu) => void }) {
  const { go, dialogs, enabled, scope } = useWorkspace();
  const head = (title: string, text: string, add?: { label: string; run: () => void }) => (
    <header className="sp-navpanel__head">
      <div><h2 className="sp-navpanel__title">{title}</h2><p className="sp-navpanel__desc">{text}</p></div>
      {add && <button className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" aria-label={add.label} title={add.label} onClick={add.run}><PlusIcon size={16} /></button>}
      <button className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" aria-label="Collapse side panel" aria-expanded="true" title={`Collapse (${shortcut('mod+\\')})`} onClick={onTogglePanel}><SidebarIcon size={16} /></button>
    </header>
  );

  if (area === 'team') {
    const people = view.kind === 'people';
    return (
      <div className="sp-navpanel">
        {head('Team', 'People and their time', { label: 'Manage team', run: dialogs.team })}
        {enabled('time-off') && <NavRow icon={<CalendarIcon size={16} />} title="Calendar" text="Who is out and when" current={view.kind === 'time-off'} onClick={() => go({ kind: 'time-off' })} />}
        {enabled('people') && <NavRow icon={<PeopleIcon size={16} />} title="People Follow-up" text="1:1s, feedback and reviews" expanded={people} onClick={() => go({ kind: 'people' })} />}
        <AnimatePresence initial={false}>
          {people && <Reveal key="people"><ContextPanelSlot id="people" onSlot={onSlot} /></Reveal>}
        </AnimatePresence>
      </div>
    );
  }
  if (area === 'passwords') return <div className="sp-navpanel">{head('Passwords', 'Shared with this vault')}<WorkspaceSwitcher /><ContextPanelSlot key="passwords" id="passwords" onSlot={onSlot} /></div>;
  if (area === 'tools') {
    const tools = TOOLS.filter((t) => enabled(toolFeature(t.id)));
    return (
      <div className="sp-navpanel">
        {head('Tools', 'They run on your computer')}
        {[...new Set(tools.map((t) => t.category))].map((category) => (
          <div key={category} className="panel-list" role="group" aria-label={category}>
            <div className="sp-label" aria-hidden="true">{category}</div>
            {tools.filter((t) => t.category === category).map((t) => (
              <NavRow key={t.id} icon={t.icon} title={t.name} text={t.summary} current={view.kind === 'tool' && view.toolId === t.id} onClick={() => go({ kind: 'tool', toolId: t.id })} />
            ))}
          </div>
        ))}
      </div>
    );
  }
  if (area === 'boards') {
    return (
      <div className="sp-navpanel">
        {head('Boards', plural(boards.length, 'board'), { label: 'New board', run: dialogs.newBoard })}
        <WorkspaceSwitcher />
        {boards.map((b) => {
          const open = openCountByBoard.get(b.id) ?? 0;
          return (
            <NavRow key={b.id} icon={<BoardIcon size={16} />} title={b.name} text={<><WorkspaceTag kind="boards" itemRef={b.id} />{open ? `${plural(open, 'card')} open` : 'Nothing open'}</>} current={view.kind === 'board' && view.boardId === b.id}
              onClick={() => go({ kind: 'board', boardId: b.id })}
              onMenu={(anchor) => onMenu({ anchor, entries: [
                { label: 'New card', icon: <PlusIcon size={16} />, onSelect: () => onNewCard(b.id) },
                { label: 'Board settings', icon: <SettingsIcon size={16} />, onSelect: () => onBoardSettings(b.id) },
                ...(scope.groups.length ? [{ label: 'Move to workspace…', icon: <SwitchIcon size={16} />, onSelect: () => dialogs.moveToWorkspace('boards', b.id, b.name) }] : [])
              ] })} />
          );
        })}
      </div>
    );
  }
  return (
    <div className="sp-navpanel">
      {head('Docs', plural(collections.filter(([c]) => c).length, 'collection'), { label: 'New collection', run: dialogs.newCollection })}
      <WorkspaceSwitcher />
      <Collections view={view} collections={collections} onSlot={onSlot} onNewPage={onNewPage} onEditCollection={onEditCollection} onMenu={onMenu} />
    </div>
  );
}

/**
 * Grows open and shrinks closed. The page tree moves to the new collection at once, so the one
 * closing is empty: it shrinks from the height it last had.
 */
function Reveal({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const height = useRef(0);
  const present = useIsPresent();
  useEffect(() => {
    const observer = new ResizeObserver(() => { if (box.current?.firstElementChild?.hasChildNodes()) height.current = box.current.offsetHeight; });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  return (
    <motion.div ref={box} className="panel-reveal" initial={{ height: 0, opacity: 0 }} transition={ease}
      animate={present ? { height: 'auto', opacity: 1 } : undefined} exit={{ height: [height.current, 0], opacity: 0 }}>
      {children}
    </motion.div>
  );
}

/** Collections of pages; the open one shows its page tree right below. Dragging reorders them, for the whole team (Docs/_order.md). */
function Collections({ view, collections, onSlot, onNewPage, onEditCollection, onMenu }: Pick<SidebarProps, 'view' | 'collections' | 'onSlot' | 'onNewPage' | 'onEditCollection'> & { onMenu: (menu: OpenMenu) => void }) {
  const { vault, data, go, reload, scope, dialogs } = useWorkspace();
  const toast = useToast();
  const [dragged, setDragged] = useState<string | null>(null);
  const [target, setTarget] = useState<{ name: string; place: 'before' | 'after' } | null>(null);
  const current = view.kind === 'docs' ? view.collection : null;

  const drop = (name: string, place: 'before' | 'after') => {
    const source = dragged;
    setDragged(null);
    setTarget(null);
    if (!source || source === name) return;
    const names = placeName(collections.map(([n]) => n).filter(Boolean), source, name, place);
    api.setDocOrder(vault.id, '', mergeOrder(names, data?.docOrders[''])).then(reload, () => toast("Couldn't save the order of the collections.", 'error'));
  };
  const placeOf = (e: React.DragEvent): 'before' | 'after' => { const r = e.currentTarget.getBoundingClientRect(); return e.clientY < r.top + r.height / 2 ? 'before' : 'after'; };
  const dragProps = (name: string): DragProps => ({
    draggable: true,
    onDragStart: (e) => { e.dataTransfer.setData('text/x-collection', name); e.dataTransfer.effectAllowed = 'move'; setDragged(name); },
    onDragEnd: () => { setDragged(null); setTarget(null); },
    onDragOver: (e) => {
      if (!dragged || dragged === name) return;
      e.preventDefault();
      const place = placeOf(e);
      if (target?.name !== name || target.place !== place) setTarget({ name, place });
    },
    onDragLeave: () => setTarget(null),
    onDrop: (e) => { e.preventDefault(); drop(name, placeOf(e)); }
  });

  return (
    <>
      {collections.map(([name, count]) => {
        const open = name === current;
        return (
          <div key={name || '#loose'}>
            <NavRow icon={name ? (open ? <FolderOpenIcon size={16} /> : <CollectionIcon size={16} />) : <InboxIcon size={16} />} title={name || 'Loose pages'} text={<>{name && <WorkspaceTag kind="collections" itemRef={name} />}{plural(count, 'page')}</>} expanded={open}
              drag={name ? dragProps(name) : undefined} dropPlace={target?.name === name ? target.place : null} onClick={() => go({ kind: 'docs', collection: name, path: null })}
              onMenu={(anchor) => onMenu({ anchor, entries: [
                { label: 'New page', icon: <PlusIcon size={16} />, onSelect: () => onNewPage(name) },
                ...(name
                  ? [{ label: 'Rename collection', icon: <EditIcon size={16} />, onSelect: () => onEditCollection(name) },
                    ...(scope.groups.length ? [{ label: 'Move to workspace…', icon: <SwitchIcon size={16} />, onSelect: () => dialogs.moveToWorkspace('collections', name, name) }] : []),
                    { separator: true } as const, { label: 'Delete collection…', icon: <TrashIcon size={16} />, danger: true, onSelect: () => onEditCollection(name) }]
                  : [{ label: 'Move into a collection…', icon: <CollectionIcon size={16} />, onSelect: () => onEditCollection('') }])
              ] })} />
            <AnimatePresence initial={false}>
              {open && <Reveal key="pages"><ContextPanelSlot id={'docs:' + name} onSlot={onSlot} /></Reveal>}
            </AnimatePresence>
          </div>
        );
      })}
    </>
  );
}

type DragProps = Pick<React.HTMLAttributes<HTMLDivElement>, 'onDragStart' | 'onDragEnd' | 'onDragOver' | 'onDragLeave' | 'onDrop'> & { draggable: true };

/** One object in the panel: name, a line of context and, when it has actions, its ⋯ menu (also on right click). */
function NavRow({ icon, title, text, current, expanded, onClick, onMenu, drag, dropPlace }: {
  icon: ReactNode; title: string; text: ReactNode; current?: boolean; expanded?: boolean; onClick: () => void; onMenu?: (anchor: OpenMenu['anchor']) => void; drag?: DragProps; dropPlace?: 'before' | 'after' | null;
}) {
  return (
    <div className={'sp-navitem' + (current ? ' is-current' : '') + (dropPlace ? ' drop-' + dropPlace : '')} {...drag} onContextMenu={onMenu && ((e) => { e.preventDefault(); onMenu({ x: e.clientX, y: e.clientY }); })}>
      <button className="sp-navitem__link" aria-current={current ? 'page' : undefined} aria-expanded={expanded} onClick={onClick}>
        {icon}
        <span className="sp-navitem__text"><span className="sp-navitem__title">{title}</span><span className="sp-navitem__desc">{text}</span></span>
      </button>
      {onMenu && <button className="sp-navitem__more" aria-label={`Actions for ${title}`} aria-haspopup="menu" onClick={(e) => onMenu(anchorFrom(e.currentTarget, 'end'))}><MoreIcon size={16} /></button>}
    </div>
  );
}
