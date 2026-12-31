import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { useToast } from '../../components/Toast';
import { applyChanges, invert, isChange, newId, toOperations, type Change } from './whiteboard';
import type { WhiteboardElement } from '../../../shared/types';

/** Changes with the same key in a row (typing in one note, nudging with the arrow keys) are undone together. */
interface Step { changes: Change[]; key?: string }
const MAX_STEPS = 100;

/**
 * The elements of a whiteboard. Changes show at once and are saved in order in the background; the files are read again
 * when they change on disk, but never in the middle of a drag or while something is still being saved.
 */
export function useWhiteboard(vaultId: string, boardId: string, tick: number) {
  const toast = useToast();
  const [elements, setElements] = useState<WhiteboardElement[] | null>(null);
  const [error, setError] = useState('');
  const [steps, setSteps] = useState({ undo: 0, redo: 0 });
  const latest = useRef<WhiteboardElement[]>([]);
  const undoSteps = useRef<Step[]>([]);
  const redoSteps = useRef<Step[]>([]);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);
  const held = useRef(false);
  const stale = useRef(false);
  const version = useRef(0);

  const show = useCallback((next: WhiteboardElement[]) => { latest.current = next; setElements(next); }, []);

  const load = useCallback(async (): Promise<void> => {
    if (pending.current || held.current) { stale.current = true; return; }
    stale.current = false;
    const started = version.current;
    try {
      const list = await api.listWhiteboard(vaultId, boardId);
      // something changed here while the files were being read: what was read is already old
      if (started !== version.current || pending.current || held.current) { stale.current = true; settle(); return; }
      show(list);
    } catch (e) {
      setError(errorMessage(e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vaultId, boardId, show]);
  const settle = () => { if (stale.current && !pending.current && !held.current) void load(); };
  useEffect(() => void load(), [load, tick]);

  /** Shows the changes and saves them. Returns the ids whose text could not be saved. */
  const send = (changes: Change[]): Promise<string[]> => {
    show(applyChanges(latest.current, changes));
    version.current++;
    pending.current++;
    const operations = toOperations(changes);
    const saved = queue.current.then(() => api.updateWhiteboard(vaultId, boardId, operations));
    queue.current = saved.then(() => undefined, () => undefined);
    return saved
      .then((conflicts) => { setError(''); if (conflicts.length) stale.current = true; return conflicts; })
      .catch((e) => { setError(`Not saved: ${errorMessage(e)}`); return []; })
      .finally(() => { pending.current--; settle(); });
  };

  const count = () => setSteps({ undo: undoSteps.current.length, redo: redoSteps.current.length });

  const commit = (all: Change[], key?: string): Promise<string[]> => {
    const changes = all.filter(isChange);
    if (!changes.length) return Promise.resolve([]);
    const top = undoSteps.current[undoSteps.current.length - 1];
    if (key && top?.key === key) top.changes = top.changes.map((c, i) => ({ before: c.before, after: changes[i].after }));
    else undoSteps.current = [...undoSteps.current.slice(1 - MAX_STEPS), { changes, key }];
    redoSteps.current = [];
    count();
    return send(changes);
  };

  const replay = (from: typeof undoSteps, to: typeof undoSteps, direction: (c: Change[]) => Change[]) => {
    const step = from.current.pop();
    if (!step) return;
    to.current.push({ changes: step.changes });
    count();
    void send(direction(step.changes)).then((conflicts) => {
      if (conflicts.length) toast('Someone else changed that text, so it stays as it is now.', 'error');
    });
  };

  /**
   * Saves what was typed. `base` is the element as it was when that text was last read or saved: if a teammate changed
   * or deleted it since, their version stays and this one becomes a new element beside it.
   */
  const commitText = async (base: WhiteboardElement, after: WhiteboardElement, key: string): Promise<boolean> => {
    if (!(await commit([{ before: base, after }], key)).length) return true;
    undoSteps.current = undoSteps.current.filter((s) => s.key !== key);
    void commit([{ before: null, after: { ...after, id: newId(after.type), x: after.x + 24, y: after.y + 24, z: nextZ() } }]);
    toast('Someone else changed this while you were writing. Your version is in a copy beside it.', 'error');
    return false;
  };

  const nextZ = () => latest.current.reduce((z, e) => Math.max(z, e.z), 0) + 1;

  return {
    elements, error, commit, commitText, nextZ,
    undo: () => replay(undoSteps, redoSteps, invert),
    redo: () => replay(redoSteps, undoSteps, (c) => c),
    canUndo: steps.undo > 0,
    canRedo: steps.redo > 0,
    /** While true (a drag), changes on disk wait. */
    hold: (value: boolean) => { held.current = value; settle(); },
    fail: (e: unknown) => setError(errorMessage(e))
  };
}
