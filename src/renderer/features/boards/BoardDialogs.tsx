import { useState } from 'react';
import { AnimatePresence, Reorder } from 'motion/react';
import { api, errorMessage } from '../../lib/api';
import { ConfirmDialog, DialogActions, Modal } from '../../components/Modal';
import { Menu, anchorFrom } from '../../components/Menu';
import { CheckIcon, CloseIcon, GripIcon, PlusIcon } from '../../components/Icons';
import { useWorkspace } from '../../app/workspace';
import { plural } from '../../lib/format';
import { COLUMN_TONES } from '../../lib/tone';
import type { Board, Column, ColumnTone } from '../../../shared/types';

export function NewBoardDialog({ onClose }: { onClose: () => void }) {
  const { vault, reload, go, addToWorkspace } = useWorkspace();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const create = async () => {
    try {
      const board = await api.saveBoard(vault.id, {
        name: name.trim(),
        columns: [{ id: 'todo', name: 'To do' }, { id: 'in-progress', name: 'In progress' }, { id: 'done', name: 'Done', done: true }]
      });
      await addToWorkspace('boards', board.id);
      reload();
      onClose();
      go({ kind: 'board', boardId: board.id });
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Modal title="New board" description="Starts with To do, In progress and Done. You can change the columns in the board settings." onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (name.trim()) void create(); }}>
        <label className="sp-field"><span className="sp-field__label">Name</span><input className="sp-input" autoFocus placeholder="e.g. Sprint 24" value={name} onChange={(e) => setName(e.target.value)} /></label>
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
        message={`${plural(cardCount, 'card')} move with it to the vault's .trash folder, where you can recover them.`}
        onConfirm={() => void api.deleteBoard(vault.id, board.id).then(() => { onClose(); onDeleted(); }).catch((e) => setError(errorMessage(e)))}
        onClose={() => setConfirmDelete(false)} />
    );
  }
  return (
    <Modal title="Board settings" onClose={onClose}>
      <label className="sp-field"><span className="sp-field__label">Name</span><input className="sp-input" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="sp-field"><span className="sp-field__label">Description</span><input className="sp-input" value={description} placeholder="What is this board for?" onChange={(e) => setDescription(e.target.value)} /></label>
      <div className="sp-field">
        <span className="sp-field__label">Columns <span className="sp-muted">· drag to reorder, pick a colour, tick the column that counts as done</span></span>
        <Reorder.Group axis="y" values={columns} onReorder={setColumns} className="column-editor">
          {columns.map((c, i) => (
            <Reorder.Item key={c.key} value={c} className="column-row">
              <GripIcon size={16} className="grip" />
              <ColorButton name={c.name} tone={c.tone} onChange={(tone) => update(c.key, { tone })} />
              <input className="sp-input" value={c.name} aria-label={`Column ${i + 1} name`} onChange={(e) => update(c.key, { name: e.target.value })} />
              <label className="sp-check" title="Cards here count as done"><input type="checkbox" checked={!!c.done} onChange={(e) => update(c.key, { done: e.target.checked })} />Done</label>
              <button className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" aria-label="Remove column" disabled={columns.length < 2} onClick={() => setColumns(columns.filter((x) => x.key !== c.key))}><CloseIcon size={16} /></button>
            </Reorder.Item>
          ))}
        </Reorder.Group>
        <button className="sp-btn sp-btn--ghost self-start" onClick={() => setColumns([...columns, { id: '', key: 'new-' + Math.random().toString(36).slice(2, 7), name: 'New column' }])}><PlusIcon size={16} />Add column</button>
        <p className="sp-field__hint">Cards in a removed column move to the first column.</p>
      </div>
      {error && <p className="sp-field__error">{error}</p>}
      <DialogActions>
        <button className="sp-btn sp-btn--danger push-left" onClick={() => setConfirmDelete(true)}>Delete board…</button>
        <button className="sp-btn sp-btn--secondary" onClick={onClose}>Cancel</button>
        <button className="sp-btn sp-btn--primary" disabled={!name.trim()} onClick={() => void save()}>Save changes</button>
      </DialogActions>
    </Modal>
  );
}

/** Colour of a column: a swatch that opens the list of tones, each with its name. */
function ColorButton({ name, tone, onChange }: { name: string; tone?: ColumnTone; onChange: (tone: ColumnTone | undefined) => void }) {
  const [anchor, setAnchor] = useState<ReturnType<typeof anchorFrom> | null>(null);
  const swatch = (t?: ColumnTone) => <span className={'swatch' + (t ? ` is-${t}` : '')} />;
  const option = (t: ColumnTone | undefined, text: string) => ({
    label: <span className="swatch-option">{text}{t === tone && <><CheckIcon size={14} /><span className="sp-sr"> (current)</span></>}</span>,
    icon: swatch(t),
    onSelect: () => onChange(t)
  });
  const label = `Colour of ${name}: ${COLUMN_TONES.find(([t]) => t === tone)?.[1] ?? 'none'}`;
  return (
    <>
      <button type="button" className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={!!anchor} onClick={(e) => setAnchor(anchorFrom(e.currentTarget))}>{swatch(tone)}</button>
      <AnimatePresence>{anchor && <Menu anchor={anchor} minWidth={160} entries={[option(undefined, 'No colour'), ...COLUMN_TONES.map(([t, text]) => option(t, text))]} onClose={() => setAnchor(null)} />}</AnimatePresence>
    </>
  );
}
