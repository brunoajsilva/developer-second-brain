import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { ConfirmDialog, DialogActions, Modal } from '../../components/Modal';
import { useWorkspace } from '../../app/workspace';

/** Creates a collection of boards (no id) or renames or deletes one. */
export function BoardCollectionDialog({ id, onClose }: { id?: string; onClose: () => void }) {
  const { vault, data, reload } = useWorkspace();
  const current = data?.boardLayout.collections.find((c) => c.id === id);
  const [name, setName] = useState(current?.name ?? '');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const save = () => api.saveBoardCollection(vault.id, { id, name }).then(() => { reload(); onClose(); }).catch((e) => setError(errorMessage(e)));

  if (confirmDelete && current) {
    return (
      <ConfirmDialog title={`Delete the collection “${current.name}”?`} danger confirmLabel="Delete collection"
        message="Only the grouping goes. Its boards stay, outside any collection."
        onConfirm={() => void api.deleteBoardCollection(vault.id, current.id).then(reload).catch((e) => setError(errorMessage(e)))}
        onClose={onClose} />
    );
  }
  return (
    <Modal title={current ? 'Rename collection' : 'New collection of boards'} description={current ? undefined : 'A collection groups related boards. Drag boards into it in the side panel.'} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <label className="sp-field"><span className="sp-field__label">Name</span><input className="sp-input" autoFocus maxLength={60} placeholder="e.g. Payments" value={name} onChange={(e) => setName(e.target.value)} /></label>
        {error && <p className="sp-field__error">{error}</p>}
        <DialogActions>
          {current && <button type="button" className="sp-btn sp-btn--danger push-left" onClick={() => setConfirmDelete(true)}>Delete collection…</button>}
          <button type="button" className="sp-btn sp-btn--secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="sp-btn sp-btn--primary" disabled={!name.trim()}>{current ? 'Rename' : 'Create collection'}</button>
        </DialogActions>
      </form>
    </Modal>
  );
}

/** Which collection a board is in. */
export function CollectionField({ value, onChange, autoFocus }: { value: string; onChange: (id: string) => void; autoFocus?: boolean }) {
  const { data } = useWorkspace();
  return (
    <label className="sp-field">
      <span className="sp-field__label">Collection</span>
      <select className="sp-input" autoFocus={autoFocus} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">No collection</option>
        {data?.boardLayout.collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    </label>
  );
}

export function MoveBoardDialog({ boardId, onClose }: { boardId: string; onClose: () => void }) {
  const { vault, data, reload } = useWorkspace();
  const before = data?.boardLayout.collections.find((c) => c.boards.includes(boardId))?.id ?? '';
  const [target, setTarget] = useState(before);
  const [error, setError] = useState('');
  const move = async () => {
    try {
      if (target !== before) await api.placeBoard(vault.id, boardId, target, null);
      reload();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Modal title={`Move “${data?.boards.find((b) => b.id === boardId)?.name ?? boardId}”`} size="sm" onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void move(); }}>
        <CollectionField autoFocus value={target} onChange={setTarget} />
        {error && <p className="sp-field__error">{error}</p>}
        <DialogActions>
          <button type="button" className="sp-btn sp-btn--secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="sp-btn sp-btn--primary">Move</button>
        </DialogActions>
      </form>
    </Modal>
  );
}
