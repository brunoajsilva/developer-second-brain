import { useEffect, useState, type DragEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { api } from '../../lib/api';
import { plural } from '../../lib/format';
import { ease } from '../../components/motion';
import { useToast } from '../../components/Toast';
import { BoardIcon, CollectionIcon, EditIcon, FolderOpenIcon, InboxIcon, PlusIcon, SettingsIcon, SwitchIcon, TrashIcon, WhiteboardIcon } from '../../components/Icons';
import { useWorkspace } from '../../app/workspace';
import { arrangeBoards, type BoardGroup } from '../boards/arrange';
import { workspaceOf } from '../workspaces/scope';
import { WorkspaceTag } from '../workspaces/WorkspaceTag';
import { NavRow, type DragProps, type DropPlace, type OpenMenu } from './NavRow';
import type { View } from '../../app/navigation';
import type { Beside, Board } from '../../../shared/types';

type Item = { kind: 'board' | 'collection'; id: string };

/** Boards by collection. Dragging reorders both, and moves boards between collections, for the whole team (Boards/_collections.md). */
export function BoardList({ view, openCountByBoard, onNewCard, onBoardSettings, onMenu }: {
  view: View; openCountByBoard: Map<string, number>; onNewCard: (boardId: string) => void; onBoardSettings: (boardId: string) => void; onMenu: (menu: OpenMenu) => void;
}) {
  const { vault, data, go, reload, scope, dialogs } = useWorkspace();
  const toast = useToast();
  const [dragged, setDragged] = useState<Item | null>(null);
  const [target, setTarget] = useState<(Item & { place: DropPlace }) | null>(null);
  const current = view.kind === 'board' ? view.boardId : '';

  const { collections: all, loose: allLoose } = arrangeBoards(data?.boards ?? [], data?.boardLayout ?? { collections: [], loose: [] });
  const inScope = (boards: Board[]) => boards.filter((b) => scope.has('boards', b.id));
  // in a workspace, a collection shows while it is empty or has something of that workspace
  const collections = all.map((c) => ({ ...c, total: c.boards.length, boards: inScope(c.boards) })).filter((c) => !c.total || c.boards.length);
  const loose = inScope(allLoose);

  // one collection is open at a time, like in Docs: the one of the board on screen, until another is clicked
  const home = current ? all.find((c) => c.boards.some((b) => b.id === current))?.id ?? '' : null;
  const [opened, setOpened] = useState(home);
  useEffect(() => setOpened(home), [current, home]);

  /** Where `dragged` would land on a row, if it can. */
  const placeOn = (e: DragEvent, row: Item): DropPlace | null => {
    if (!dragged || (dragged.kind === row.kind && dragged.id === row.id)) return null;
    if (dragged.kind === 'board' && row.kind === 'collection') return 'into';
    if (dragged.kind !== row.kind || (row.kind === 'collection' && !row.id)) return null;
    const r = e.currentTarget.getBoundingClientRect();
    return e.clientY < r.top + r.height / 2 ? 'before' : 'after';
  };
  const drop = (row: Item, collection: string, place: DropPlace) => {
    const item = dragged!;
    const beside: Beside | null = place === 'into' ? null : { id: row.id, place };
    const saved = item.kind === 'collection' ? api.placeBoardCollection(vault.id, item.id, beside!) : api.placeBoard(vault.id, item.id, collection, beside);
    saved.then(reload, () => toast(`Couldn't move the ${item.kind}.`, 'error'));
  };
  /** `collection`: the one the row is or is in. */
  const dragProps = (row: Item, collection: string): DragProps => ({
    draggable: row.kind === 'board' || !!row.id,
    onDragStart: (e) => { e.dataTransfer.setData('text/x-' + row.kind, row.id); e.dataTransfer.effectAllowed = 'move'; setDragged(row); },
    onDragEnd: () => { setDragged(null); setTarget(null); },
    onDragOver: (e) => {
      const place = placeOn(e, row);
      if (!place) return;
      e.preventDefault();
      if (target?.kind !== row.kind || target.id !== row.id || target.place !== place) setTarget({ ...row, place });
    },
    onDragLeave: () => setTarget(null),
    onDrop: (e) => {
      const place = placeOn(e, row);
      e.preventDefault();
      setDragged(null);
      setTarget(null);
      if (place) drop(row, collection, place);
    }
  });
  const dropPlace = (row: Item) => (target?.kind === row.kind && target.id === row.id ? target.place : null);

  const boardRow = (b: Board, collection: string) => {
    const open = openCountByBoard.get(b.id) ?? 0;
    const row: Item = { kind: 'board', id: b.id };
    return (
      <NavRow key={b.id} icon={b.type === 'whiteboard' ? <WhiteboardIcon size={16} /> : <BoardIcon size={16} />} title={b.name} current={b.id === current}
        text={<><WorkspaceTag kind="boards" itemRef={b.id} />{b.type === 'whiteboard' ? 'Whiteboard' : open ? `${plural(open, 'card')} open` : 'Nothing open'}</>}
        drag={dragProps(row, collection)} dropPlace={dropPlace(row)} onClick={() => go({ kind: 'board', boardId: b.id })}
        onMenu={(anchor) => onMenu({ anchor, entries: [
          ...(b.type === 'kanban' ? [{ label: 'New card', icon: <PlusIcon size={16} />, onSelect: () => onNewCard(b.id) }] : []),
          { label: 'Board settings', icon: <SettingsIcon size={16} />, onSelect: () => onBoardSettings(b.id) },
          ...(all.length ? [{ label: 'Move to collection…', icon: <CollectionIcon size={16} />, onSelect: () => dialogs.moveToCollection(b.id) }] : []),
          ...(scope.groups.length ? [{ label: 'Move to workspace…', icon: <SwitchIcon size={16} />, onSelect: () => dialogs.moveToWorkspace('boards', b.id, b.name) }] : [])
        ] })} />
    );
  };

  const groupRow = ({ id, name, boards }: BoardGroup) => {
    const open = opened === id;
    // all of them, also the ones the selected workspace hides
    const ids = all.find((c) => c.id === id)?.boards.map((b) => b.id) ?? [];
    const sameWorkspace = new Set(ids.map((b) => workspaceOf(scope.groups, 'boards', b))).size === 1;
    const row: Item = { kind: 'collection', id };
    return (
      <div key={id || '#loose'} className="panel-list">
        <NavRow icon={!id ? <InboxIcon size={16} /> : open ? <FolderOpenIcon size={16} /> : <CollectionIcon size={16} />} title={name} text={boards.length ? <>{sameWorkspace && <WorkspaceTag kind="boards" itemRef={ids[0]} />}{plural(boards.length, 'board')}</> : 'Empty. Drag boards here'} expanded={open}
          drag={dragProps(row, id)} dropPlace={dropPlace(row)} onClick={() => setOpened(open ? null : id)}
          onMenu={id ? (anchor) => onMenu({ anchor, entries: [
            { label: 'New board', icon: <PlusIcon size={16} />, onSelect: () => dialogs.newBoard(id) },
            { label: 'Rename collection', icon: <EditIcon size={16} />, onSelect: () => dialogs.boardCollection(id) },
            ...(scope.groups.length && ids.length ? [{ label: 'Move to workspace…', icon: <SwitchIcon size={16} />, onSelect: () => dialogs.moveToWorkspace('boards', ids, name) }] : []),
            { separator: true }, { label: 'Delete collection…', icon: <TrashIcon size={16} />, danger: true, onSelect: () => dialogs.boardCollection(id) }
          ] }) : undefined} />
        <AnimatePresence initial={false}>
          {open && boards.length > 0 && (
            <motion.div key="boards" className="panel-reveal" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={ease}>
              <div className="panel-list panel-nested" role="group" aria-label={name}>{boards.map((b) => boardRow(b, id))}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  if (!collections.length) return <>{loose.map((b) => boardRow(b, ''))}</>;
  return <>{collections.map(groupRow)}{loose.length > 0 && groupRow({ id: '', name: 'Loose boards', boards: loose })}</>;
}
