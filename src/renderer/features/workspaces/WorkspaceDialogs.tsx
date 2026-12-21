import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { ConfirmDialog, DialogActions, Modal } from '../../components/Modal';
import { useWorkspace } from '../../app/workspace';
import { workspaceOf } from './scope';
import type { WorkspaceItemKind } from '../../../shared/types';

/** Creates a workspace (no id) or renames or deletes one. */
export function WorkspaceDialog({ id, onClose }: { id?: string; onClose: () => void }) {
  const { vault, scope, reload } = useWorkspace();
  const current = scope.groups.find((g) => g.id === id);
  const [name, setName] = useState(current?.name ?? '');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const save = async () => {
    try {
      const saved = await api.saveWorkspace(vault.id, { id, name });
      reload();
      scope.select(saved);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  if (confirmDelete && current) {
    return (
      <ConfirmDialog title={`Delete the workspace “${current.name}”?`} danger confirmLabel="Delete workspace"
        message="Only the grouping goes. Its collections, boards and logins stay, and show under All."
        onConfirm={() => void api.deleteWorkspace(vault.id, current.id).then(() => { scope.select(''); reload(); }).catch((e) => setError(errorMessage(e)))}
        onClose={onClose} />
    );
  }
  return (
    <Modal title={current ? 'Rename workspace' : 'New workspace'} description="A workspace groups collections, boards and logins, for example by product or team. It does not limit who can see them." onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <label className="sp-field"><span className="sp-field__label">Name</span><input className="sp-input" autoFocus maxLength={40} placeholder="e.g. Mobile" value={name} onChange={(e) => setName(e.target.value)} /></label>
        {error && <p className="sp-field__error">{error}</p>}
        <DialogActions>
          {current && <button type="button" className="sp-btn sp-btn--danger push-left" onClick={() => setConfirmDelete(true)}>Delete workspace…</button>}
          <button type="button" className="sp-btn sp-btn--secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="sp-btn sp-btn--primary" disabled={!name.trim()}>{current ? 'Rename' : 'Create workspace'}</button>
        </DialogActions>
      </form>
    </Modal>
  );
}

/** Puts a collection, board or login in a workspace, or in none. */
export function MoveToWorkspaceDialog({ kind, itemRef, title, onClose }: { kind: WorkspaceItemKind; itemRef: string; title: string; onClose: () => void }) {
  const { vault, scope, reload } = useWorkspace();
  const [target, setTarget] = useState(workspaceOf(scope.groups, kind, itemRef));
  const [error, setError] = useState('');
  const move = async () => {
    try {
      await api.assignToWorkspace(vault.id, kind, itemRef, target);
      reload();
      // follow the item, so what is on screen does not vanish from the side panel
      if (scope.selected && scope.selected !== target) scope.select(target);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Modal title={`Move “${title}”`} size="sm" onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void move(); }}>
        <label className="sp-field">
          <span className="sp-field__label">Workspace</span>
          <select className="sp-input" autoFocus value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">No workspace</option>
            {scope.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </label>
        {error && <p className="sp-field__error">{error}</p>}
        <DialogActions>
          <button type="button" className="sp-btn sp-btn--secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="sp-btn sp-btn--primary">Move</button>
        </DialogActions>
      </form>
    </Modal>
  );
}
