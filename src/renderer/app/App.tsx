import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { api } from '../lib/api';
import { useMediaQuery, useWindowKey } from '../lib/hooks';
import { applyTheme } from '../lib/theme';
import { ToastProvider, useToast } from '../components/Toast';
import { view as viewMotion, ease } from '../components/motion';
import type { Settings, VaultInfo, WorkspaceItemKind } from '../../shared/types';
import { useWorkspaceScope } from '../features/workspaces/useWorkspaceScope';
import { inScope } from '../features/workspaces/scope';
import { MoveToWorkspaceDialog, WorkspaceDialog } from '../features/workspaces/WorkspaceDialogs';
import { EmptyState } from '../components/EmptyState';
import { BoardIcon, CollectionIcon } from '../components/Icons';
import { type View, screenKey, useNavigation } from './navigation';
import { useVaultData } from './useVaultData';
import { WorkspaceContext, useWorkspace, type Workspace } from './workspace';
import { Sidebar } from '../features/layout/Sidebar';
import { TopBar, type Crumb } from '../features/layout/TopBar';
import type { PanelSlot } from '../features/layout/ContextPanel';
import { NameDialog } from '../features/layout/NameDialog';
import { VaultPicker } from '../features/vaults/VaultPicker';
import { TodayView } from '../features/today/TodayView';
import { BoardView } from '../features/boards/BoardView';
import { WhiteboardView } from '../features/whiteboard/WhiteboardView';
import { BoardSettingsDialog, NewBoardDialog } from '../features/boards/BoardDialogs';
import { BoardCollectionDialog, MoveBoardDialog } from '../features/boards/BoardCollectionDialogs';
import { DocsView } from '../features/docs/DocsView';
import { parentOf, withoutMd } from '../features/docs/doc-paths';
import { NewPageDialog } from '../features/docs/NewPageDialog';
import { CreateLinkedPageDialog, EditCollectionDialog, NewCollectionDialog } from '../features/docs/CollectionDialogs';
import { CommandPalette, type PaletteTarget } from '../features/search/CommandPalette';
import { ConflictsView } from '../features/conflicts/ConflictsView';
import { QuickCapture } from '../features/capture/QuickCapture';
import { AREA_FEATURE, AREA_GROUPS, areaOf, hasPanel, type Area } from './areas';
import { TOOLS, findTool } from '../features/tools/registry';
import { TimeOffView } from '../features/time-off/TimeOffView';
import { PeopleView } from '../features/people/PeopleView';
import { SettingsDialog, type SettingsTab } from '../features/settings/SettingsDialog';
import { PasswordsView } from '../features/passwords/PasswordsView';
import { featureCheck, featureOfView, toolFeature } from './features';

const SIDEBAR_KEY = 'secondbrain.sidebarCollapsed';
const readCollapsed = () => { try { return localStorage.getItem(SIDEBAR_KEY) === '1'; } catch { return false; } };

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <Root />
      </ToastProvider>
    </MotionConfig>
  );
}

/** Loads settings and decides between the vault picker and an open vault. */
function Root() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [vaults, setVaults] = useState<VaultInfo[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const firstLoad = useRef(true);

  const refresh = useCallback(async () => {
    const [s, v] = await Promise.all([api.getSettings(), api.listVaults()]);
    setSettings(s);
    setVaults(v);
    applyTheme(s.theme);
    return { s, v };
  }, []);

  useEffect(() => {
    void refresh().then(({ s, v }) => {
      if (!firstLoad.current) return;
      firstLoad.current = false;
      if (s.openLastVault && v.find((x) => x.id === s.activeVaultId && x.available)) setOpenId(s.activeVaultId);
    });
  }, [refresh]);

  const open = useCallback((id: string) => {
    void api.setActiveVault(id);
    setOpenId(id);
    void refresh();
  }, [refresh]);
  const close = useCallback(() => { setOpenId(null); void refresh(); }, [refresh]);

  if (!settings) return <div className="boot" />;
  const vault = vaults.find((v) => v.id === openId);
  return (
    <AnimatePresence mode="wait">
      {vault
        ? <motion.div key={'vault:' + vault.id} className="fill" initial={{ opacity: 0, scale: 0.985 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.985 }} transition={ease}>
            <OpenVault vault={vault} vaults={vaults} settings={settings} onOpenVault={open} onSwitchVault={close} onSettingsChanged={() => void refresh()} />
          </motion.div>
        : <motion.div key="picker" className="fill" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={ease}>
            <VaultPicker settings={settings} vaults={vaults} onOpen={open} onChanged={() => void refresh()} />
          </motion.div>}
    </AnimatePresence>
  );
}

type Dialog =
  | { kind: 'new-board'; collection?: string } | { kind: 'board-collection'; id?: string } | { kind: 'move-board'; boardId: string } | { kind: 'new-collection' } | { kind: 'edit-collection'; collection: string } | { kind: 'name' }
  | { kind: 'link'; title: string; parent: string } | { kind: 'new-page'; parent: string } | { kind: 'capture'; boardId?: string }
  | { kind: 'workspace'; id?: string } | { kind: 'move'; itemKind: WorkspaceItemKind; ref: string | string[]; title: string }
  | { kind: 'board-settings'; boardId: string } | { kind: 'settings'; tab?: SettingsTab };

function OpenVault({ vault, vaults, settings, onOpenVault, onSwitchVault, onSettingsChanged }: {
  vault: VaultInfo; vaults: VaultInfo[]; settings: Settings; onOpenVault: (id: string) => void; onSwitchVault: () => void; onSettingsChanged: () => void;
}) {
  const nav = useNavigation();
  const { view, go } = nav;
  const toast = useToast();
  const [tick, setTick] = useState(0);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [palette, setPalette] = useState(false);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  // on narrow windows the panel opens over the content and closes after choosing something
  const narrow = useMediaQuery('(max-width: 1023px)');
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [panelSlot, setPanelSlot] = useState<PanelSlot | null>(null);
  const area = areaOf(view);
  const panelOpen = narrow ? overlayOpen : !collapsed;
  const { data, reload, openCountByBoard, collectionOf, collections } = useVaultData(vault.id, tick);
  const enabled = useMemo(() => featureCheck(vault.hiddenFeatures), [vault.hiddenFeatures]);
  const scope = useWorkspaceScope(vault.id, data?.workspaces);
  const shownCollections = useMemo(() => collections.filter(([name]) => scope.has('collections', name)), [collections, scope]);
  const shownBoards = useMemo(() => (data?.boards ?? []).filter((b) => scope.has('boards', b.id)), [data, scope]);
  const failureKey = data?.failures.join('|') ?? '';
  useEffect(() => { if (failureKey) toast(`Could not load ${failureKey.split('|').join('; ')}`, 'error'); }, [failureKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // reload (debounced) when files change on disk
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = window.bridge.onVaultChanged((change) => {
      if (change.vaultId !== vault.id) return;
      // _vault.md holds the features the team turned off: a teammate's change shows here too
      if (change.path === '_vault.md') onSettingsChanged();
      clearTimeout(timer);
      timer = setTimeout(() => setTick((n) => n + 1), 250);
    });
    return () => { off(); clearTimeout(timer); };
  }, [vault.id, onSettingsChanged]);
  useEffect(() => window.bridge.onQuickCapture(() => {
    if (enabled('boards')) setDialog({ kind: 'capture' });
    else toast('Boards are turned off in this vault. Turn them on in Settings.', 'error');
  }), [enabled, toast]);

  // a screen whose feature was just turned off falls back to Today
  const viewFeature = featureOfView(view);
  useEffect(() => { if (viewFeature && !enabled(viewFeature)) go({ kind: 'today' }, true); }, [viewFeature, enabled, go]);

  const togglePanel = useCallback(() => {
    if (narrow) { setOverlayOpen((o) => !o); return; }
    setCollapsed((c) => {
      try { localStorage.setItem(SIDEBAR_KEY, c ? '0' : '1'); } catch { /* storage unavailable */ }
      return !c;
    });
  }, [narrow]);
  const viewKey = JSON.stringify(view);
  useEffect(() => setOverlayOpen(false), [viewKey, narrow]);

  // search, links and Today can open something outside the selected workspace: show All then.
  // Only when the screen changes, and only for what is already loaded (not for something just created).
  useEffect(() => {
    if (!scope.selected) return;
    const hidden = view.kind === 'board'
      ? !!data?.boards.some((b) => b.id === view.boardId) && !scope.has('boards', view.boardId)
      : view.kind === 'docs' && (view.collection
        ? collections.some(([c]) => c === view.collection) && !scope.has('collections', view.collection)
        : !!view.path);
    if (hidden) scope.select('');
  }, [viewKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const switchWorkspace = useCallback((id: string) => {
    scope.select(id);
    if (!id) return;
    const has = (kind: WorkspaceItemKind, ref: string) => inScope(scope.groups, id, kind, ref);
    if (view.kind === 'board' && !has('boards', view.boardId)) {
      go({ kind: 'board', boardId: data?.boards.find((b) => has('boards', b.id))?.id ?? '' });
    } else if (view.kind === 'docs' && !has('collections', view.collection)) {
      const first = collections.find(([c]) => has('collections', c));
      if (first) go({ kind: 'docs', collection: first[0], path: null });
    }
  }, [scope, view, data, collections, go]);

  const addToWorkspace = useCallback(async (kind: WorkspaceItemKind, ref: string) => {
    if (scope.selected) await api.assignToWorkspace(vault.id, kind, ref, scope.selected);
  }, [scope.selected, vault.id]);

  // Window › Toggle side panel, in the macOS menu bar
  useEffect(() => window.bridge.onTogglePanel(() => { if (hasPanel(area)) togglePanel(); }), [area, togglePanel]);

  useWindowKey((e) => {
    if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); nav.back(); return; }
    if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); nav.forward(); return; }
    if (!(e.ctrlKey || e.metaKey)) return;
    const key = e.key.toLowerCase();
    if (key === 'k') { e.preventDefault(); setPalette((p) => !p); }
    else if (key === ',') { e.preventDefault(); setDialog({ kind: 'settings' }); }
    else if (key === '\\') { e.preventDefault(); if (hasPanel(area)) togglePanel(); }
    else if (e.shiftKey && key === 'o') { e.preventDefault(); onSwitchVault(); }
    else if (/^[1-9]$/.test(e.key)) {
      const target = vaults.filter((v) => v.available)[Number(e.key) - 1];
      if (target) { e.preventDefault(); if (target.id !== vault.id) onOpenVault(target.id); }
    }
  });
  useEffect(() => {
    const onMouse = (e: MouseEvent) => {
      if (e.button === 3) { e.preventDefault(); nav.back(); } else if (e.button === 4) { e.preventDefault(); nav.forward(); }
    };
    window.addEventListener('mouseup', onMouse);
    return () => window.removeEventListener('mouseup', onMouse);
  }, [nav]);

  const openCard = useCallback((boardId: string, cardId: string) => go({ kind: 'board', boardId, cardId }), [go]);
  const openDoc = useCallback((path: string) => go({ kind: 'docs', collection: collectionOf(path), path }), [go, collectionOf]);

  const openLink = useCallback((target: string, folderHint = '') => {
    const t = target.trim();
    if (!t) return;
    if (t.startsWith('#')) {
      const id = t.slice(1).toLowerCase();
      const card = data?.cards.find((c) => c.id.toLowerCase() === id);
      if (card) openCard(card.board, card.id);
      else toast(`No card with the id ${t}.`, 'error');
      return;
    }
    const key = t.toLowerCase();
    const doc = data?.docs.find((d) => {
      const stem = d.path.replace(/\.md$/i, '');
      return d.title.toLowerCase() === key || stem.toLowerCase() === key || stem.replace(/^.*\//, '').toLowerCase() === key;
    });
    if (doc) openDoc(doc.path);
    else setDialog({ kind: 'link', title: t, parent: folderHint || (view.kind === 'docs' ? view.collection : '') || shownCollections.find(([c]) => c)?.[0] || '' });
  }, [data, openCard, openDoc, toast, view, shownCollections]);

  const leaveDeleted = useCallback((gone: { board: string } | { collection: string }) => {
    // the lists may still hold what was just deleted, so look for the neighbour around it
    const neighbour = (names: string[], name: string) => names[names.indexOf(name) + 1] ?? names[names.indexOf(name) - 1] ?? '';
    if ('board' in gone) {
      if (view.kind === 'board' && view.boardId === gone.board) go({ kind: 'board', boardId: neighbour(shownBoards.map((b) => b.id), gone.board) }, true);
    } else if (view.kind === 'docs' && (view.collection === gone.collection || view.collection.startsWith(gone.collection + '/'))) {
      go({ kind: 'docs', collection: neighbour(shownCollections.map(([name]) => name), gone.collection), path: null }, true);
    }
  }, [view, shownBoards, shownCollections, go]);

  const workspace: Workspace = useMemo(() => ({
    vault, vaults, settings, data, tick,
    reload: () => setTick((n) => n + 1),
    refreshSettings: onSettingsChanged,
    go, openCard, openDoc, leaveDeleted, openLink, collectionOf, collections, openCountByBoard, enabled, panelSlot, scope, switchWorkspace, addToWorkspace,
    dialogs: {
      newBoard: (collection) => setDialog({ kind: 'new-board', collection }),
      boardCollection: (id) => setDialog({ kind: 'board-collection', id }),
      moveToCollection: (boardId) => setDialog({ kind: 'move-board', boardId }),
      newCollection: () => setDialog({ kind: 'new-collection' }),
      workspace: (id) => setDialog({ kind: 'workspace', id }),
      moveToWorkspace: (itemKind, ref, title) => setDialog({ kind: 'move', itemKind, ref, title }),
      setName: () => setDialog({ kind: 'name' }),
      team: () => setDialog({ kind: 'settings', tab: 'team' }),
      settings: () => setDialog({ kind: 'settings' })
    }
  }), [vault, vaults, settings, data, tick, go, openCard, openDoc, leaveDeleted, openLink, collectionOf, collections, openCountByBoard, enabled, panelSlot, scope, switchWorkspace, addToWorkspace]);

  const currentBoard = view.kind === 'board' ? data?.boards.find((b) => b.id === view.boardId) : undefined;

  const boardCollection = currentBoard && data?.boardLayout.collections.find((c) => c.boards.includes(currentBoard.id));

  // the rail: areas turned on in this vault, plus sync conflicts while there are any
  const tools = TOOLS.filter((t) => enabled(toolFeature(t.id)));
  const conflicts = data?.conflicts.length ?? 0;
  const areas = AREA_GROUPS.flatMap((g) => g.areas).filter((a) => {
    if (a === 'tools') return tools.length > 0;
    if (a === 'conflicts') return conflicts > 0 || area === 'conflicts';
    if (a === 'team') return enabled('people') || enabled('time-off');
    const feature = AREA_FEATURE[a];
    return !feature || enabled(feature);
  });
  // going back to an area opens what was last open in it
  const last = useRef<Partial<Record<Area, View>>>({});
  useEffect(() => { last.current[area] = view.kind === 'board' ? { kind: 'board', boardId: view.boardId } : view; }, [area, view]);
  const openArea = (next: Area) => {
    if (next === area && hasPanel(next)) { togglePanel(); return; }
    const before = last.current[next];
    if (next === 'boards') {
      const id = before?.kind === 'board' && shownBoards.some((b) => b.id === before.boardId) ? before.boardId : shownBoards[0]?.id ?? '';
      go({ kind: 'board', boardId: id });
    } else if (next === 'docs') {
      const known = before?.kind === 'docs' && shownCollections.some(([c]) => c === before.collection) && (!before.path || data?.docs.some((d) => d.path === before.path));
      go(known ? before : { kind: 'docs', collection: shownCollections[0]?.[0] ?? '', path: null });
    } else if (next === 'tools') {
      go(before?.kind === 'tool' && tools.some((t) => t.id === before.toolId) ? before : { kind: 'tool', toolId: tools[0].id });
    } else if (next === 'team') {
      const known = before && enabled(featureOfView(before)!);
      go(known ? before : { kind: enabled('time-off') ? 'time-off' : 'people' });
    }
    else go({ kind: next });
  };

  const crumbs: Crumb[] = [{ label: vault.name, onClick: () => go({ kind: 'today' }) }];
  if (view.kind === 'today') crumbs.push({ label: 'Today' });
  if (view.kind === 'conflicts') crumbs.push({ label: 'Sync conflicts' });
  if (view.kind === 'time-off') crumbs.push({ label: 'Team' }, { label: 'Calendar' });
  if (view.kind === 'people') {
    crumbs.push({ label: 'Team' }, { label: 'People Follow-up', onClick: () => go({ kind: 'people' }) });
    if (view.person) crumbs.push({ label: view.person, onClick: () => go({ kind: 'people', person: view.person }) });
    if (view.meeting) crumbs.push({ label: `1:1 ${view.meeting.slice(0, 10)}` });
    if (view.review) crumbs.push({ label: view.review });
  }
  if (view.kind === 'passwords') crumbs.push({ label: 'Passwords' });
  if (view.kind === 'tool') crumbs.push({ label: 'Tools' }, { label: findTool(view.toolId)?.name ?? view.toolId });
  if (view.kind === 'board') crumbs.push({ label: 'Boards' }, ...(boardCollection ? [{ label: boardCollection.name }] : []), ...(view.boardId ? [{ label: currentBoard?.name ?? view.boardId }] : []));
  if (view.kind === 'docs') {
    crumbs.push({ label: view.collection || 'Loose pages', onClick: () => go({ kind: 'docs', collection: view.collection, path: null }) });
    if (view.path) {
      // parent pages come between the collection and the page, so a sub-page shows where it sits
      const docs = data?.docs ?? [];
      const ancestors = [];
      for (let key = parentOf(withoutMd(view.path)); key; key = parentOf(key)) {
        const parent = docs.find((d) => withoutMd(d.path) === key);
        if (parent) ancestors.unshift(parent);
      }
      for (const parent of ancestors) crumbs.push({ label: parent.title, onClick: () => go({ kind: 'docs', collection: view.collection, path: parent.path }) });
      crumbs.push({ label: docs.find((d) => d.path === view.path)?.title ?? view.path });
    }
  }

  const boardsOn = enabled('boards');
  const docsOn = enabled('docs');
  const jump = (target: PaletteTarget) => {
    setPalette(false);
    if (target.kind === 'board') go({ kind: 'board', boardId: target.id });
    else if (target.kind === 'collection') go({ kind: 'docs', collection: target.name, path: null });
    else if (target.kind === 'doc') openDoc(target.path);
    else if (target.kind === 'action') target.run();
    else {
      const r = target.result;
      if (r.vaultId !== vault.id) { onOpenVault(r.vaultId); return; }
      if (r.kind === 'doc') openDoc(r.ref);
      else if (r.kind === 'whiteboard') go({ kind: 'board', boardId: r.ref });
      else { const [b, id] = r.ref.split('/'); openCard(b, id); }
    }
  };
  const paletteActions = [
    ...(boardsOn ? [{ label: 'New card', run: () => setDialog({ kind: 'capture', boardId: currentBoard?.id }) }] : []),
    ...(docsOn ? [{ label: 'New page', run: () => setDialog({ kind: 'new-page', parent: view.kind === 'docs' ? view.collection : '' }) }] : []),
    ...(boardsOn ? [{ label: 'New board', run: () => setDialog({ kind: 'new-board' }) }, { label: 'New collection of boards', run: () => setDialog({ kind: 'board-collection' }) }] : []),
    ...(docsOn ? [{ label: 'New collection', run: () => setDialog({ kind: 'new-collection' }) }] : []),
    { label: 'Go to Today', run: () => go({ kind: 'today' }) },
    ...(enabled('people') ? [{ label: 'Go to People Follow-up (1:1s, feedback and reviews)', keywords: ['1:1', 'one on one', 'feedback', 'people', 'manager', 'review', 'performance'], run: () => go({ kind: 'people' }) }] : []),
    ...(enabled('time-off') ? [{ label: 'Go to Calendar', keywords: ['time off', 'vacation', 'holiday', 'leave', 'férias', 'absence'], run: () => go({ kind: 'time-off' }) }] : []),
    ...(enabled('passwords') ? [{ label: 'Go to Passwords', keywords: ['password', 'login', 'credentials', 'secret', 'access', 'senha', 'acessos'], run: () => go({ kind: 'passwords' }) }] : []),
    ...TOOLS.filter((t) => enabled(toolFeature(t.id))).map((t) => ({ label: `Open ${t.name}`, keywords: t.keywords, run: () => go({ kind: 'tool', toolId: t.id }) })),
    { label: 'Settings', keywords: ['preferences', 'appearance', 'theme', 'dark', 'features', 'tools', 'hide', 'show', 'toggle', 'team', 'configurações'], run: () => setDialog({ kind: 'settings' }) },
    { label: 'Switch vault', run: onSwitchVault },
    ...(hasPanel(area) ? [{ label: panelOpen ? 'Collapse side panel' : 'Show side panel', run: togglePanel }] : [])
  ];

  const closeDialog = () => setDialog(null);
  const emptyScope = !scope.selected || !data ? null
    : view.kind === 'board' && !shownBoards.length ? 'boards'
    : view.kind === 'docs' && !shownCollections.length ? 'collections'
    : null;
  return (
    <WorkspaceContext.Provider value={workspace}>
      <div className="shell">
        <div className="shell-ambient sp-ambient" aria-hidden="true" />
        <div className="titlebar-strip drag" aria-hidden="true" />
        <Sidebar view={view} areas={areas} panelOpen={panelOpen} onTogglePanel={togglePanel} onSlot={setPanelSlot} onArea={openArea} onSwitchVault={onSwitchVault} onOpenVault={onOpenVault}
          onEditCollection={(c) => setDialog({ kind: 'edit-collection', collection: c })} onNewPage={(parent) => setDialog({ kind: 'new-page', parent })} onNewCard={(boardId) => setDialog({ kind: 'capture', boardId })}
          onBoardSettings={(boardId) => setDialog({ kind: 'board-settings', boardId })} openCountByBoard={openCountByBoard} collections={shownCollections} boards={shownBoards} />
        <div className="main-column">
          <TopBar crumbs={crumbs} canGoBack={nav.canGoBack} canGoForward={nav.canGoForward} onBack={nav.back} onForward={nav.forward}
            onSearch={() => setPalette(true)} onShowPanel={hasPanel(area) && !panelOpen ? togglePanel : undefined} />
          <main className="stage">
            <AnimatePresence mode="wait" custom={nav.direction} initial={false}>
              <motion.div key={screenKey(view)} className="screen" custom={nav.direction} variants={viewMotion} initial="enter" animate="center" exit="exit" transition={ease}>
                {view.kind === 'today' && <TodayView />}
                {emptyScope && (
                  <div className="empty-fill">
                    <EmptyState icon={emptyScope === 'boards' ? <BoardIcon size={24} /> : <CollectionIcon size={24} />} title={`No ${emptyScope} in this workspace`}
                      text="Create one here, or move an existing one with its ⋯ menu under All workspaces."
                      action={<button className="sp-btn sp-btn--primary" onClick={() => setDialog({ kind: emptyScope === 'boards' ? 'new-board' : 'new-collection' })}>{emptyScope === 'boards' ? 'New board' : 'New collection'}</button>} />
                  </div>
                )}
                {!emptyScope && currentBoard?.type === 'whiteboard' && <WhiteboardView board={currentBoard} onOpenSettings={() => setDialog({ kind: 'board-settings', boardId: currentBoard.id })} />}
                {!emptyScope && view.kind === 'board' && currentBoard?.type !== 'whiteboard' && <BoardView boardId={view.boardId} cardId={view.cardId} onOpenSettings={() => setDialog({ kind: 'board-settings', boardId: view.boardId })} />}
                {!emptyScope && view.kind === 'docs' && <DocsView collection={view.collection} path={view.path} onNewPage={(parent) => setDialog({ kind: 'new-page', parent })} />}
                {view.kind === 'conflicts' && <ConflictsView />}
                {view.kind === 'time-off' && <TimeOffView />}
                {view.kind === 'people' && <PeopleView person={view.person} meeting={view.meeting} review={view.review} tab={view.tab} />}
                {view.kind === 'passwords' && <PasswordsView />}
                {view.kind === 'tool' && <ToolScreen toolId={view.toolId} />}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>

      <CommandPalette open={palette} actions={paletteActions} onClose={() => setPalette(false)} onSelect={jump} />
      <AnimatePresence>
        {dialog?.kind === 'new-board' && <NewBoardDialog key="nb" collection={dialog.collection} onClose={closeDialog} />}
        {dialog?.kind === 'board-collection' && <BoardCollectionDialog key="bc" id={dialog.id} onClose={closeDialog} />}
        {dialog?.kind === 'move-board' && <MoveBoardDialog key="mb" boardId={dialog.boardId} onClose={closeDialog} />}
        {dialog?.kind === 'new-collection' && <NewCollectionDialog key="nc" onClose={closeDialog} />}
        {dialog?.kind === 'edit-collection' && <EditCollectionDialog key="ec" collection={dialog.collection} onClose={closeDialog} />}
        {dialog?.kind === 'workspace' && <WorkspaceDialog key="ws" id={dialog.id} onClose={closeDialog} />}
        {dialog?.kind === 'move' && <MoveToWorkspaceDialog key="mv" kind={dialog.itemKind} itemRef={dialog.ref} title={dialog.title} onClose={closeDialog} />}
        {dialog?.kind === 'link' && <CreateLinkedPageDialog key="lk" title={dialog.title} parent={dialog.parent} onClose={closeDialog} />}
        {dialog?.kind === 'new-page' && <NewPageDialog key="np" parent={dialog.parent} onClose={closeDialog} />}
        {dialog?.kind === 'name' && <NameDialog key="nm" current={settings.userName} onClose={closeDialog} onSaved={() => { onSettingsChanged(); reload(); }} />}
        {dialog?.kind === 'settings' && <SettingsDialog key="st" tab={dialog.tab} onClose={closeDialog} />}
        {dialog?.kind === 'capture' && <QuickCapture key="qc" boardId={dialog.boardId} onClose={closeDialog} />}
        {dialog?.kind === 'board-settings' && data?.boards.find((b) => b.id === dialog.boardId) && (
          <BoardSettingsDialog key="bs" board={data.boards.find((b) => b.id === dialog.boardId)!} cardCount={data.cards.filter((c) => c.board === dialog.boardId).length}
            onClose={closeDialog} onSaved={reload} onDeleted={() => { leaveDeleted({ board: dialog.boardId }); reload(); }} />
        )}
      </AnimatePresence>
    </WorkspaceContext.Provider>
  );
}

function ToolScreen({ toolId }: { toolId: string }) {
  const tool = findTool(toolId);
  if (!tool) return <div className="page-scroll"><p className="empty-line">This tool does not exist.</p></div>;
  const Component = tool.component;
  return (
    <div className="page-scroll">
      <div className="page stack-lg">
        <Component />
      </div>
    </div>
  );
}
