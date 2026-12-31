import { useState } from 'react';
import { Reorder } from 'motion/react';
import { api, errorMessage } from '../../lib/api';
import { ConfirmDialog, DialogActions, Modal } from '../../components/Modal';
import { Segmented } from '../../components/Choice';
import { ToneButton } from '../../components/ToneButton';
import { BoardIcon, CloseIcon, GripIcon, PlusIcon, WhiteboardIcon } from '../../components/Icons';
import { CollectionField } from './BoardCollectionDialogs';
import { useWorkspace } from '../../app/workspace';
import { plural } from '../../lib/format';
import type { Board, BoardType, Column } from '../../../shared/types';

export function NewBoardDialog({ collection: initialCollection = '', onClose }: { collection?: string; onClose: () => void }) {
  const { vault, data, reload, go, addToWorkspace } = useWorkspace();
  const [name, setName] = useState('');
  const [collection, setCollection] = useState(initialCollection);
  const [type, setType] = useState<BoardType>('kanban');
  const [error, setError] = useState('');
  const create = async () => {
    try {
      const board = await api.saveBoard(vault.id, {
        type,
        name: name.trim(),
        columns: type === 'whiteboard' ? [] : [{ id: 'todo', name: 'To do' }, { id: 'in-progress', name: 'In progress' }, { id: 'done', name: 'Done', done: true }]
      });
      if (collection) await api.placeBoard(vault.id, board.id, collection, null);
      await addToWorkspace('boards', board.id);
      reload();
      onClose();
      go({ kind: 'board', boardId: board.id });
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Modal title="New board" onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (name.trim()) void create(); }}>
        <label className="sp-field"><span className="sp-field__label">Name</span><input className="sp-input" autoFocus placeholder={type === 'kanban' ? 'e.g. Sprint 24' : 'e.g. Checkout architecture'} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <div className="sp-field">
          <span className="sp-field__label">Type</span>
          <Segmented full label="Type of board" value={type} onChange={setType} options={[
            { value: 'kanban', label: 'Kanban', icon: <BoardIcon size={16} /> },
            { value: 'whiteboard', label: 'Whiteboard', icon: <WhiteboardIcon size={16} /> }
          ]} />
          <p className="sp-field__hint">{type === 'kanban'
            ? 'Cards in columns. Starts with To do, In progress and Done; change them in the board settings.'
            : 'A free canvas for notes, shapes, arrows and images.'}</p>
        </div>
        {!!data?.boardLayout.collections.length && <CollectionField value={collection} onChange={setCollection} />}
        {error && <p className="sp-field__error">{error}</p>}
        <DialogActions>
          <button type="button" className="sp-btn sp-btn--secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="sp-btn sp-btn--primary" disabled={!name.trim()}>Create board</button>
        </DialogActions>
      </form>
    </Modal>
  );
}

type EditableColumn = Column & { key: string };

export function BoardSettingsDialog({ board, cardCount, onClose, onSaved, onDeleted }: { board: Board; cardCount: number; onClose: () => void; onSaved: () => void; onDeleted: () => void }) {
  const { vault } = useWorkspace();
  const [name, setName] = useState(board.name);
  const [description, setDescription] = useState(board.description);
  const [columns, setColumns] = useState<EditableColumn[]>(board.columns.map((c) => ({ ...c, key: c.id })));
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const update = (key: string, patch: Partial<Column>) => setColumns(columns.map((c) => (c.key === key ? { ...c, ...patch } : c)));
  const save = () =>
    api.saveBoard(vault.id, { id: board.id, name: name.trim(), description: description.trim(), columns: columns.map(({ key: _k, ...c }) => c) })
      .then(() => { onSaved(); onClose(); })
      .catch((e) => setError(errorMessage(e)));

  if (confirmDelete) {
    return (
      <ConfirmDialog title={`Delete the board “${board.name}”?`} danger confirmLabel="Delete board"
        message={board.type === 'whiteboard' ? "It moves with everything on it to the vault's .trash folder, where you can recover it." : `${plural(cardCount, 'card')} move with it to the vault's .trash folder, where you can recover them.`}
        onConfirm={() => void api.deleteBoard(vault.id, board.id).then(() => { onClose(); onDeleted(); }).catch((e) => setError(errorMessage(e)))}
        onClose={() => setConfirmDelete(false)} />
    );
  }
  return (
    <Modal title="Board settings" onClose={onClose}>
      <label className="sp-field"><span className="sp-field__label">Name</span><input className="sp-input" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="sp-field"><span className="sp-field__label">Description</span><input className="sp-input" value={description} placeholder="What is this board for?" onChange={(e) => setDescription(e.target.value)} /></label>
      {board.type === 'kanban' && <div className="sp-field">
        <span className="sp-field__label">Columns <span className="sp-muted">· drag to reorder, pick a colour, tick the column that counts as done</span></span>
        <Reorder.Group axis="y" values={columns} onReorder={setColumns} className="column-editor">
          {columns.map((c, i) => (
            <Reorder.Item key={c.key} value={c} className="column-row">
              <GripIcon size={16} className="grip" />
              <ToneButton name={c.name} tone={c.tone} onChange={(tone) => update(c.key, { tone })} />
              <input className="sp-input" value={c.name} aria-label={`Column ${i + 1} name`} onChange={(e) => update(c.key, { name: e.target.value })} />
              <label className="sp-check" title="Cards here count as done"><input type="checkbox" checked={!!c.done} onChange={(e) => update(c.key, { done: e.target.checked })} />Done</label>
              <button className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" aria-label="Remove column" disabled={columns.length < 2} onClick={() => setColumns(columns.filter((x) => x.key !== c.key))}><CloseIcon size={16} /></button>
            </Reorder.Item>
          ))}
        </Reorder.Group>
        <button className="sp-btn sp-btn--ghost self-start" onClick={() => setColumns([...columns, { id: '', key: 'new-' + Math.random().toString(36).slice(2, 7), name: 'New column' }])}><PlusIcon size={16} />Add column</button>
        <p className="sp-field__hint">Cards in a removed column move to the first column.</p>
      </div>}
      {error && <p className="sp-field__error">{error}</p>}
      <DialogActions>
        <button className="sp-btn sp-btn--danger push-left" onClick={() => setConfirmDelete(true)}>Delete board…</button>
        <button className="sp-btn sp-btn--secondary" onClick={onClose}>Cancel</button>
        <button className="sp-btn sp-btn--primary" disabled={!name.trim()} onClick={() => void save()}>Save changes</button>
      </DialogActions>
    </Modal>
  );
}
