import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { api, errorMessage } from '../../lib/api';
import { InContextPanel } from '../layout/ContextPanel';
import { EmptyState } from '../../components/EmptyState';
import { plural } from '../../lib/format';
import { ConfirmDialog, DialogActions, Modal } from '../../components/Modal';
import { Menu, type MenuEntry } from '../../components/Menu';
import { useToast } from '../../components/Toast';
import { ease } from '../../components/motion';
import { EditIcon, PageIcon, PlusIcon, TrashIcon } from '../../components/Icons';
import { useWorkspace } from '../../app/workspace';
import { MAX_PAGE_DEPTH, baseName, fitsUnder, joinPath, mergeOrder, pageLevel, parentOf, placeName, toFileName, withoutMd } from './doc-paths';
import { PageTree, buildTree, type DropTarget, type TreeActions, type TreeNode } from './PageTree';
import { PageView } from './PageView';

type Dialog = { kind: 'rename'; key: string; name: string } | { kind: 'delete'; key: string; count: number };
const OVERVIEW_PAGE = /\/(overview|welcome|readme|index|vis[aã]o geral)\.md$/i;

export function DocsView({ collection, path, onNewPage }: { collection: string; path: string | null; onNewPage: (parent: string) => void }) {
  const { vault, data, reload, go, leaveDeleted } = useWorkspace();
  const toast = useToast();
  const allDocs = useMemo(() => data?.docs ?? [], [data]);
  const allFolders = useMemo(() => data?.docFolders ?? [], [data]);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; key: string } | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const orders = useMemo(() => data?.docOrders ?? {}, [data]);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [error, setError] = useState('');

  // pages of this collection; loose pages are root pages and the sub-pages of root pages
  const rootPages = useMemo(() => new Set(allDocs.filter((d) => !d.path.includes('/')).map((d) => withoutMd(d.path))), [allDocs]);
  const isLoose = (p: string) => { const i = p.indexOf('/'); return i < 0 || rootPages.has(p.slice(0, i)); };
  const docs = collection ? allDocs.filter((d) => d.path.startsWith(collection + '/')) : allDocs.filter((d) => isLoose(d.path));
  const folders = collection ? allFolders.filter((f) => f === collection || f.startsWith(collection + '/')) : allFolders.filter((f) => rootPages.has(f.split('/')[0]));
  const tree = useMemo(() => buildTree(docs, collection, folders, orders), [docs, collection, folders, orders]); // eslint-disable-line react-hooks/exhaustive-deps
  const findNode = (key: string, n: TreeNode = tree): TreeNode | null => (n.key === key ? n : n.children.reduce<TreeNode | null>((hit, c) => hit ?? findNode(key, c), null));

  // open the collection's overview (or its first page) automatically
  const ordered = [...docs].sort((a, b) => a.path.split('/').length - b.path.split('/').length || a.path.localeCompare(b.path));
  const first = (ordered.find((d) => OVERVIEW_PAGE.test(d.path)) ?? ordered[0])?.path ?? null;
  // drawn right away, so an "empty" screen never flashes before the address catches up
  const shown = path ?? first;
  useEffect(() => {
    if (!path && first) go({ kind: 'docs', collection, path: first });
  }, [path, first, collection]); // eslint-disable-line react-hooks/exhaustive-deps

  const openPage = (p: string | null) => go({ kind: 'docs', collection, path: p });
  const hasPage = (key: string) => allDocs.some((d) => d.path === key + '.md');
  const hasFolder = (key: string) => allFolders.includes(key);
  const fail = (e: unknown) => setError(errorMessage(e));

  /** Moves a page together with its sub-pages, and keeps the selection pointing at it. */
  const moveNode = async (from: string, to: string) => {
    if (from === to) return;
    if (hasPage(from)) await api.moveDoc(vault.id, from + '.md', to + '.md');
    if (hasFolder(from)) await api.renameDocFolder(vault.id, from, to);
    const remap = (x: string) => (x === from + '.md' ? to + '.md' : x.startsWith(from + '/') ? to + x.slice(from.length) : x);
    const nextCollection = collection === from ? to : collection.startsWith(from + '/') ? to + collection.slice(from.length) : collection;
    go({ kind: 'docs', collection: nextCollection, path: path ? remap(path) : null }, true);
  };
  const rename = async () => {
    if (dialog?.kind !== 'rename') return;
    const name = toFileName(dialog.name);
    if (!name) return;
    try {
      await moveNode(dialog.key, joinPath(parentOf(dialog.key), name));
      setDialog(null);
      reload();
    } catch (e) { fail(e); }
  };
  const remove = async (key: string) => {
    try {
      if (hasPage(key)) await api.deleteDoc(vault.id, key + '.md');
      if (hasFolder(key)) await api.deleteDocFolder(vault.id, key);
      reload();
      toast(`Moved “${baseName(key)}” to the trash`);
      if (collection === key || collection.startsWith(key + '/')) leaveDeleted({ collection: key });
      else if (path && (path === key + '.md' || path.startsWith(key + '/'))) openPage(null);
    } catch (e) { fail(e); }
  };
  // the parent a page lands in: the row itself when nesting, otherwise the row's parent ('' at the top of loose pages)
  const parentFor = (t: DropTarget) => (t.place === 'inside' ? t.key : t.key === collection ? collection : parentOf(t.key));
  const canDrop = (t: DropTarget, source = dragging) => {
    if (!source || source === t.key || t.key.startsWith(source + '/')) return false;
    if (t.place === 'inside' && parentOf(source) === t.key) return false; // already there
    return fitsUnder(parentFor(t), source, allDocs, allFolders);
  };
  /** Moves the page if its parent changes, then saves its place among the new siblings. */
  const dropOn = async (t: DropTarget) => {
    setDropTarget(null);
    const source = dragging;
    setDragging(null);
    if (!source || !canDrop(t, source)) return;
    const parent = parentFor(t);
    const name = baseName(source);
    const siblings = (findNode(parent)?.children ?? []).map((c) => baseName(c.key));
    try {
      if (parentOf(source) !== parent) await moveNode(source, joinPath(parent, name));
      if (t.place !== 'inside') await api.setDocOrder(vault.id, parent, mergeOrder(placeName(siblings, name, baseName(t.key), t.place), orders[parent]));
      else if (orders[parent]?.length) await api.setDocOrder(vault.id, parent, mergeOrder([...siblings.filter((n) => n !== name), name], orders[parent]));
      reload();
    } catch (e) { fail(e); reload(); }
  };
  // while dragging a sub-page, a row to take it out of its parent
  const topLevelDrop = !!dragging && canDrop({ key: collection, place: 'inside' });
  const pagesUnder = (key: string) => allDocs.filter((d) => d.path === key + '.md' || d.path.startsWith(key + '/')).length;

  const actions: TreeActions = {
    toggle: (k) => setCollapsed((c) => { const n = new Set(c); if (n.has(k)) n.delete(k); else n.add(k); return n; }),
    open: openPage,
    dropTarget,
    setDropTarget,
    canDrop: (t) => canDrop(t),
    dragStart: setDragging,
    dragEnd: () => { setDragging(null); setDropTarget(null); },
    drop: (t) => void dropOn(t),
    canNest: (key) => pageLevel(key, allDocs) < MAX_PAGE_DEPTH,
    newSubPage: onNewPage,
    menu: (x, y, key) => setMenu({ x, y, key })
  };
  const menuEntries: MenuEntry[] = menu ? [
    ...(pageLevel(menu.key, allDocs) < MAX_PAGE_DEPTH ? [{ label: 'New sub-page', icon: <PlusIcon size={16} />, onSelect: () => onNewPage(menu.key) }] : []),
    { label: 'Rename', icon: <EditIcon size={16} />, onSelect: () => setDialog({ kind: 'rename', key: menu.key, name: baseName(menu.key) }) },
    { separator: true },
    { label: 'Delete…', icon: <TrashIcon size={16} />, danger: true, onSelect: () => setDialog({ kind: 'delete', key: menu.key, count: pagesUnder(menu.key) }) }
  ] : [];

  return (
    <div className="docs-screen">
      <InContextPanel id={'docs:' + collection}>
        <nav className="pages" aria-label={`Pages in ${collection || 'Loose pages'}`}>
          {docs.length === 0 && <p className="empty-line">No pages yet.</p>}
          <PageTree node={tree} depth={0} activePath={shown} collapsed={collapsed} actions={actions} />
          {topLevelDrop && (
            <div className={'top-drop' + (dropTarget?.key === collection && dropTarget.place === 'inside' ? ' drop-over' : '')}
              onDragOver={(e) => { e.preventDefault(); if (dropTarget?.key !== collection) setDropTarget({ key: collection, place: 'inside' }); }}
              onDragLeave={() => setDropTarget(null)} onDrop={(e) => { e.preventDefault(); void dropOn({ key: collection, place: 'inside' }); }}>Move to the top level</div>
          )}
          <button className="sp-btn sp-btn--ghost sp-btn--sm pages-new" onClick={() => onNewPage(collection)}><PlusIcon size={16} />New page</button>
        </nav>
      </InContextPanel>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={shown ?? '#none:' + collection} className="page-stage" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={ease}>
          {shown
            ? <PageView path={shown} onNewSubPage={(k) => onNewPage(k)} onDeleted={() => { reload(); openPage(null); }} onMoved={(p) => { reload(); go({ kind: 'docs', collection, path: p }, true); }} />
            : <EmptyState icon={<PageIcon size={24} />} title={docs.length ? 'Pick a page' : 'This collection is empty'} text={docs.length ? 'Choose one in the side panel, or write a new one.' : 'Pages you write here show up in the side panel.'}
                action={<button className="sp-btn sp-btn--primary" onClick={() => onNewPage(collection)}><PlusIcon size={16} />New page</button>} />}
        </motion.div>
      </AnimatePresence>

      <AnimatePresence>
        {error && !dialog && <motion.button className="floating-error" onClick={() => setError('')} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{error}</motion.button>}
      </AnimatePresence>
      <AnimatePresence>{menu && <Menu anchor={{ x: menu.x, y: menu.y }} entries={menuEntries} onClose={() => setMenu(null)} />}</AnimatePresence>
      <AnimatePresence>
        {dialog?.kind === 'rename' && (
          <Modal key="rename" title="Rename page"
            description="The page title is its file name, so this renames the file and its sub-pages folder. [[Links]] that use the old name need updating." onClose={() => setDialog(null)}>
            <form className="stack" onSubmit={(e) => { e.preventDefault(); void rename(); }}>
              <label className="sp-field"><span className="sp-field__label">Name</span><input className="sp-input" autoFocus value={dialog.name} onChange={(e) => setDialog({ ...dialog, name: e.target.value })} /></label>
              {error && <p className="sp-field__error">{error}</p>}
              <DialogActions>
                <button type="button" className="sp-btn sp-btn--secondary" onClick={() => setDialog(null)}>Cancel</button>
                <button type="submit" className="sp-btn sp-btn--primary" disabled={!dialog.name.trim()}>Rename</button>
              </DialogActions>
            </form>
          </Modal>
        )}
        {dialog?.kind === 'delete' && (
          <ConfirmDialog key="delete" title={`Delete “${baseName(dialog.key)}”?`} danger confirmLabel="Delete"
            message={`${dialog.count > 1 ? `Includes ${plural(dialog.count - 1, 'sub-page')}. ` : ''}It moves to the vault's .trash folder, where you can recover it.`}
            onConfirm={() => void remove(dialog.key)} onClose={() => setDialog(null)} />
        )}
      </AnimatePresence>
    </div>
  );
}
