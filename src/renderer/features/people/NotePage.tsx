import { useEffect, useRef, useState } from 'react';
import { Segmented } from '../../components/Choice';
import { AnimatePresence, motion } from 'motion/react';
import { api, errorMessage, isConflict } from '../../lib/api';
import { useDebounced, useLoader, useWindowKey } from '../../lib/hooks';
import { timeAgo } from '../../lib/format';
import { shortcut } from '../../lib/platform';
import { ConfirmDialog } from '../../components/Modal';
import { useToast } from '../../components/Toast';
import { BackIcon, EditIcon, ReadIcon, PlusIcon, TrashIcon } from '../../components/Icons';
import { MarkdownEditor } from '../../components/markdown/MarkdownEditor';
import { MarkdownView, toggleTaskOnLine } from '../../components/markdown/MarkdownView';
import { Avatar } from '../../components/Avatar';
import { useWorkspace } from '../../app/workspace';
import { KINDS, KIND_STATUS } from './PersonPage';
import { addBullet } from './quote';
import type { ConflictData, DocFile } from '../../../shared/types';

export type PersonNote = { type: 'meeting'; id: string } | { type: 'review'; id: string };

/** Starting points offered while a document is still empty. */
const TEMPLATES = [
  { name: 'Performance review', text: '## Summary\n\n\n## What went well\n\n- \n\n## What to improve\n\n- \n\n## Goals for next period\n\n- [ ] \n' },
  { name: 'Development plan', text: '## Where they want to grow\n\n\n## Strengths to build on\n\n- \n\n## Actions\n\n- [ ] \n\n## How we will know it worked\n\n' },
  { name: 'Promotion notes', text: '## Role being considered\n\n\n## Evidence\n\n- \n\n## Gaps\n\n- \n\n## Recommendation\n\n' }
];

/** Reads, writes and deletes one kind of private note about a person. */
function noteIo(storeId: string, person: string, note: PersonNote) {
  return note.type === 'meeting'
    ? {
        read: () => api.readOneOnOne(storeId, person, note.id),
        write: (text: string, hash: string) => api.writeOneOnOne(storeId, person, note.id, text, hash),
        remove: () => api.deleteOneOnOne(storeId, person, note.id)
      }
    : {
        read: () => api.readReview(storeId, person, note.id),
        write: (text: string, hash: string) => api.writeReview(storeId, person, note.id, text, hash),
        remove: () => api.deleteReview(storeId, person, note.id)
      };
}

/**
 * One private note about a person: a 1:1 or a free document such as a performance review.
 * Opens in edit mode when it was just created; saves on its own.
 */
export function NotePage({ storeId, person, note, onChanged }: { storeId: string; person: string; note: PersonNote; onChanged: () => void }) {
  const { go } = useWorkspace();
  const toast = useToast();
  const io = noteIo(storeId, person, note);
  const backTab = note.type === 'meeting' ? 'one-on-ones' : 'reviews';
  const firstName = person.split(' ')[0];
  const [doc, setDoc] = useState<DocFile | null>(null);
  const [text, setText] = useState('');
  const [mode, setMode] = useState<'read' | 'edit'>('read');
  const [status, setStatus] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  // the editor only reads its text when it mounts: bump this to show text put there from outside
  const [seed, setSeed] = useState(0);
  const records = useLoader(() => api.listOneOnOnes(storeId), [storeId, person]);
  const feedback = note.type === 'review' ? records.data?.find((r) => r.person === person)?.feedback ?? [] : [];
  const hash = useRef('');
  const dirty = useRef(false);
  const textRef = useRef('');
  textRef.current = text;

  useEffect(() => {
    io.read()
      .then((d) => {
        setDoc(d); setText(d.text); hash.current = d.hash;
        // a note created in the last minute (or still empty) was just started: go straight to writing
        if (Date.now() - d.modified < 60_000 || !d.text.trim()) setMode('edit');
      })
      .catch((e) => toast(errorMessage(e), 'error'));
  }, [storeId, person, note.type, note.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    if (!dirty.current) return;
    try {
      const r = await io.write(textRef.current, hash.current);
      hash.current = r.hash;
      dirty.current = false;
      setStatus('Saved');
      onChanged();
    } catch (e) {
      if (isConflict(e)) {
        const current = (e.data as ConflictData).current;
        setStatus('Changed elsewhere; reloaded');
        dirty.current = false;
        hash.current = current.hash;
        setText(current.text);
        toast('This note was changed on another computer. Showing that version.', 'error');
      } else setStatus(errorMessage(e));
    }
  };
  const debounced = useDebounced(() => void save(), 800);
  useEffect(() => () => { if (dirty.current) void save(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const change = (t: string) => { setText(t); textRef.current = t; dirty.current = true; setStatus('Saving…'); debounced.schedule(); };
  const toggleMode = () => { if (mode === 'edit') { debounced.cancel(); void save(); setMode('read'); } else setMode('edit'); };
  useWindowKey((e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e' && !document.querySelector('[role="dialog"]')) { e.preventDefault(); toggleMode(); } });

  const rename = async (title: string) => {
    if (note.type !== 'review' || !title.trim() || title.trim() === note.id) return;
    try {
      debounced.flush();
      const id = await api.renameReview(storeId, person, note.id, title);
      onChanged();
      go({ kind: 'people', person, review: id }, true);
    } catch (e) { toast(errorMessage(e), 'error'); }
  };

  const insert = (next: string) => { change(next); setSeed((n) => n + 1); setMode('edit'); };
  const quote = (kind: string, label: string, date: string, body: string) => insert(addBullet(textRef.current, kind, `${label}, ${date}: ${body}`));

  if (!doc) return <div className="page-loading" />;
  const hint = note.type === 'meeting'
    ? <>“- [ ] …” lines become action items that stay on {firstName}’s page until done · <b>{shortcut('mod+E')}</b> to finish</>
    : <>Write whatever you need in Markdown · <b>{shortcut('mod+E')}</b> to finish</>;
  return (
    <div className="page-layout note-layout">
      <article className="page-article">
      <div className="page-toolbar">
        <button className="sp-btn sp-btn--ghost sp-btn--sm" onClick={() => { debounced.flush(); go({ kind: 'people', person, tab: backTab }); }}><BackIcon size={14} />{person}</button>
        <Segmented label="Mode" value={mode} onChange={toggleMode} options={[
            { value: 'read', label: 'Read', icon: <ReadIcon size={14} />, title: shortcut('mod+E') },
            { value: 'edit', label: 'Edit', icon: <EditIcon size={14} />, title: shortcut('mod+E') }
          ]} />
        <span className="grow" />
        <AnimatePresence mode="wait">
          <motion.span key={status || 'edited'} className="save-state" initial={{ opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{status || `Edited ${timeAgo(doc.modified)}`}</motion.span>
        </AnimatePresence>
        <button className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" aria-label={note.type === 'meeting' ? 'Delete this 1:1 note' : 'Delete this document'} title="Delete" onClick={() => setConfirmDelete(true)}><TrashIcon size={16} /></button>
      </div>
      <div className="page-content note-content">
        <header className="note-head">
          <p className="row sp-muted small"><Avatar name={person} size="sm" />{note.type === 'meeting' ? '1:1 with' : 'About'} {person}</p>
          {note.type === 'review' && (
            <input key={note.id} className="title-input" defaultValue={note.id} aria-label="Document name" spellCheck={false}
              onBlur={(e) => void rename(e.currentTarget.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = note.id; e.currentTarget.blur(); } }} />
          )}
          {mode === 'edit' && <p className="sp-muted small">{hint}</p>}
        </header>
        {note.type === 'review' && !text.trim() && (
          <div className="row wrap" role="group" aria-label="Start from a template">
            <span className="sp-label">Start from</span>
            {TEMPLATES.map((t) => <button key={t.name} className="sp-btn sp-btn--secondary sp-btn--sm" onClick={() => insert(t.text)}>{t.name}</button>)}
          </div>
        )}
        {mode === 'edit'
          ? <div className="editor-plain"><MarkdownEditor key={seed} text={text} onChange={change} docs={[]} hint="Start writing…" /></div>
          : <div onDoubleClick={() => setMode('edit')}>
              <MarkdownView text={text} vaultId={storeId} baseDir="" onToggleTask={(line) => { const next = toggleTaskOnLine(textRef.current, line); if (next !== null) { change(next); debounced.flush(); } }}
                empty={<button className="empty-cta" onClick={() => setMode('edit')}>This document is empty. Start writing.</button>} />
            </div>}
      </div>
      </article>
      {note.type === 'review' && (
        <aside className="sp-card sp-card--compact note-aside" aria-label={`Feedback about ${person}`}>
          <header className="stack-xs"><h2 className="sp-card__title">Feedback to draw on</h2><span className="sp-muted small">What you noted about {firstName}, newest first</span></header>
          {feedback.length === 0
            ? <p className="sp-muted small">No feedback yet. What you add on {firstName}’s page shows up here.</p>
            : <ul className="note-feedback">
                {feedback.map((f) => {
                  const kind = KINDS.find((k) => k.kind === f.kind)!;
                  return (
                    <li key={f.id}>
                      <div className="row"><span className={'sp-status sp-status--' + KIND_STATUS[f.kind]}>{kind.icon}{kind.label}</span><span className="sp-muted small grow">{f.date}</span>
                        <button className="sp-btn sp-btn--ghost sp-btn--sm" aria-label={`Add to document: ${f.text.slice(0, 40)}`} onClick={() => quote(f.kind, kind.label, f.date, f.text)}><PlusIcon size={14} />Add</button>
                      </div>
                      <p className="small">{f.text}</p>
                    </li>
                  );
                })}
              </ul>}
        </aside>
      )}
      <AnimatePresence>
        {confirmDelete && (
          <ConfirmDialog title={note.type === 'meeting' ? 'Delete this 1:1 note?' : `Delete “${note.id}”?`} message="It moves to the vault's .trash folder, where you can recover it." confirmLabel="Delete" danger onClose={() => setConfirmDelete(false)}
            onConfirm={() => { debounced.cancel(); dirty.current = false; void io.remove().then(() => { onChanged(); go({ kind: 'people', person, tab: backTab }, true); }); }} />
        )}
      </AnimatePresence>
    </div>
  );
}
