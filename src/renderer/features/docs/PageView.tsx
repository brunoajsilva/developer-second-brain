import { useEffect, useMemo, useRef, useState } from 'react';
import { Segmented } from '../../components/Choice';
import { AnimatePresence, motion } from 'motion/react';
import { api, errorMessage, isConflict } from '../../lib/api';
import { useDebounced, useLoader, useWindowKey } from '../../lib/hooks';
import { timeAgo } from '../../lib/format';
import { shortcut } from '../../lib/platform';
import { ConfirmDialog, DialogActions, Modal } from '../../components/Modal';
import { Alert } from '../../components/Alert';
import { Menu, anchorFrom, type MenuEntry } from '../../components/Menu';
import { useToast } from '../../components/Toast';
import { MarkdownEditor } from '../../components/markdown/MarkdownEditor';
import { MarkdownView, toggleTaskOnLine } from '../../components/markdown/MarkdownView';
import { EditIcon, FolderOpenIcon, InProgressIcon, LinkIcon, MoreIcon, PageIcon, ParentPageIcon, PlusIcon, ReadIcon, TrashIcon } from '../../components/Icons';
import { useWorkspace } from '../../app/workspace';
import { MAX_PAGE_DEPTH, baseName, joinPath, pageLevel, parentOf, parentOptions, toFileName, withoutMd } from './doc-paths';
import type { ConflictData, DocFile, FileVersion } from '../../../shared/types';

/** One page: read mode with backlinks, or the Markdown editor. Saves on its own while editing. */
export function PageView({ path, onNewSubPage, onDeleted, onMoved }: { path: string; onNewSubPage: (key: string) => void; onDeleted: () => void; onMoved: (path: string) => void }) {
  const { vault, data, tick, openLink, openCard, openDoc, reload } = useWorkspace();
  const toast = useToast();
  const docs = useMemo(() => data?.docs ?? [], [data]);
  const folders = useMemo(() => data?.docFolders ?? [], [data]);
  const [doc, setDoc] = useState<DocFile | null>(null);
  const [text, setText] = useState('');
  const [mode, setMode] = useState<'read' | 'edit'>('read');
  const [status, setStatus] = useState('');
  const [conflict, setConflict] = useState<FileVersion | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [move, setMove] = useState<{ parent: string; name: string } | null>(null);
  const [menu, setMenu] = useState<ReturnType<typeof anchorFrom> | null>(null);
  const [error, setError] = useState('');
  const hash = useRef('');
  const dirty = useRef(false);
  const textRef = useRef('');
  textRef.current = text;

  const load = () => api.readDoc(vault.id, path).then((d) => { setDoc(d); setText(d.text); hash.current = d.hash; dirty.current = false; setStatus(''); }).catch((e) => setError(errorMessage(e)));
  useEffect(() => { void load(); }, [vault.id, path]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!dirty.current) void load(); }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (force?: string) => {
    if (!dirty.current && !force) return;
    try {
      const r = await api.writeDoc(vault.id, path, textRef.current, force ?? hash.current);
      hash.current = r.hash;
      dirty.current = false;
      setStatus('Saved');
      setConflict(null);
      reload();
    } catch (e) {
      if (isConflict(e)) { setConflict((e.data as ConflictData).current); setStatus('Conflict'); }
      else setStatus(errorMessage(e));
    }
  };
  const debounced = useDebounced(() => void save(), 900);
  useEffect(() => () => { if (dirty.current) void save(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (t: string) => { setText(t); textRef.current = t; dirty.current = true; setStatus('Saving…'); debounced.schedule(); };
  const toggleMode = () => {
    if (mode === 'edit') { debounced.cancel(); void save(); setMode('read'); } else setMode('edit');
  };
  useWindowKey((e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e' && !document.querySelector('[role="dialog"]')) { e.preventDefault(); toggleMode(); }
  });

  const title = docs.find((d) => d.path === path)?.title || baseName(withoutMd(path));
  const backlinks = useLoader(() => api.backlinks(vault.id, { kind: 'doc', title, ref: path }), [vault.id, path, tick, title]);
  const subPages = docs.filter((d) => parentOf(d.path) === withoutMd(path));
  const parentPage = docs.find((d) => withoutMd(d.path) === parentOf(withoutMd(path)));
  const dir = parentOf(path);

  if (!doc) return <div className="page-loading">{error}</div>;

  const copyLink = () => void navigator.clipboard.writeText(`[[${title}]]`).then(() => toast('Link copied. Paste it in any page or card.'));
  const menuEntries: MenuEntry[] = [
    { label: 'Move or rename…', icon: <EditIcon size={16} />, onSelect: () => { setError(''); setMove({ parent: parentOf(path), name: baseName(withoutMd(path)) }); } },
    { label: 'Copy link', icon: <LinkIcon size={16} />, hint: '[[…]]', onSelect: copyLink },
    { label: 'Show file in folder', icon: <FolderOpenIcon size={16} />, onSelect: () => void api.revealInFolder(vault.id, 'Docs/' + path) },
    { separator: true },
    { label: 'Delete page…', icon: <TrashIcon size={16} />, danger: true, onSelect: () => setConfirmDelete(true) }
  ];

  return (
    <div className="page-layout">
      <article className="page-article">
        <div className="page-toolbar">
          <Segmented label="Mode" value={mode} onChange={toggleMode} options={[
            { value: 'read', label: 'Read', icon: <ReadIcon size={14} />, title: shortcut('mod+E') },
            { value: 'edit', label: 'Edit', icon: <EditIcon size={14} />, title: shortcut('mod+E') }
          ]} />
          {pageLevel(withoutMd(path), docs) < MAX_PAGE_DEPTH && <button className="sp-btn sp-btn--ghost sp-btn--sm" onClick={() => onNewSubPage(withoutMd(path))}><PlusIcon size={14} />Sub-page</button>}
          <span className="grow" />
          <AnimatePresence mode="wait">
            <motion.span key={status || 'edited'} className={'save-state' + (status === 'Conflict' ? ' bad' : '')} initial={{ opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              {status || `Edited ${timeAgo(doc.modified)}`}
            </motion.span>
          </AnimatePresence>
          <button className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" aria-label="More page actions" title="More" onClick={(e) => setMenu(anchorFrom(e.currentTarget, 'end'))}><MoreIcon size={16} /></button>
        </div>
        {error && <Alert tone="critical" onDismiss={() => setError('')}>{error}</Alert>}

        <div className="page-content">
          {parentPage && (
            <button className="page-parent" onClick={() => openDoc(parentPage.path)} title={`Open ${parentPage.title}`}>
              <ParentPageIcon size={13} />Sub-page of <b>{parentPage.title}</b>
            </button>
          )}
          {mode === 'edit'
            ? (
              <div className="editor-frame">
                <p className="editor-hint"><b>[[</b> links a page · paste images with {shortcut('mod+V')} · <b>{shortcut('mod+E')}</b> to finish</p>
                <MarkdownEditor text={text} onChange={change} docs={docs}
                  onPasteImage={async (f) => api.saveAttachment(vault.id, path, f.name.split('.').pop() || f.type.split('/')[1] || 'png', new Uint8Array(await f.arrayBuffer()))} />
              </div>
            )
            : (
              <div onDoubleClick={(e) => { if (!(e.target as HTMLElement).closest('a,input,button,summary')) setMode('edit'); }}>
                <MarkdownView text={text} vaultId={vault.id} baseDir={dir} onOpenLink={(t) => openLink(t, dir)}
                  onToggleTask={(line) => { const next = toggleTaskOnLine(textRef.current, line); if (next !== null) change(next); }}
                  empty={<button className="empty-cta" onClick={() => setMode('edit')}>This page is empty. Start writing.</button>} />
              </div>
            )}

          {mode === 'read' && subPages.length > 0 && (
            <section className="subpages">
              <h3>Sub-pages</h3>
              <div className="subpage-grid">
                {subPages.map((d) => (
                  <button key={d.path} className="sp-card sp-card--soft sp-card--compact subpage" onClick={() => openDoc(d.path)}>
                    <PageIcon size={16} className="faint" />
                    <span className="grow"><b>{d.title}</b><span className="sp-muted small">Edited {timeAgo(d.modified)}</span></span>
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="backlinks">
            <h3><LinkIcon size={14} />Linked from</h3>
            {(backlinks.data ?? []).length === 0
              ? <p className="sp-muted small">Nothing links here yet. Use <code>[[{title}]]</code> in another page or card.</p>
              : (
                <div className="row wrap">
                  {(backlinks.data ?? []).map((b) => (
                    <button key={b.ref} className="ref-chip" onClick={() => { if (b.kind === 'doc') openDoc(b.ref); else { const [board, id] = b.ref.split('/'); openCard(board, id); } }}>
                      {b.kind === 'card' ? <InProgressIcon size={14} className="tone-info" /> : <PageIcon size={14} />}{b.title}
                    </button>
                  ))}
                </div>
              )}
          </section>
        </div>
      </article>

      <AnimatePresence>{menu && <Menu anchor={menu} entries={menuEntries} onClose={() => setMenu(null)} />}</AnimatePresence>
      <AnimatePresence>
        {move && (
          <Modal key="move" title="Move or rename page" description="Sub-pages move with it. The file name is the page title, so [[links]] that use the old name need updating." onClose={() => setMove(null)}>
            <label className="sp-field"><span className="sp-field__label">Name</span><input className="sp-input" autoFocus value={move.name} onChange={(e) => setMove({ ...move, name: e.target.value })} /></label>
            <label className="sp-field">
              <span className="sp-field__label">Inside</span>
              <select className="sp-input" value={move.parent} onChange={(e) => setMove({ ...move, parent: e.target.value })}>
                <option value="">Top level (no collection)</option>
                {parentOptions(docs, folders, withoutMd(path)).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
            {error && <p className="sp-field__error">{error}</p>}
            <DialogActions>
              <button className="sp-btn sp-btn--secondary" onClick={() => setMove(null)}>Cancel</button>
              <button className="sp-btn sp-btn--primary" disabled={!toFileName(move.name)} onClick={() => {
                const from = withoutMd(path);
                const to = joinPath(move.parent, toFileName(move.name));
                if (to === from) { setMove(null); return; }
                void save()
                  .then(async () => {
                    await api.moveDoc(vault.id, path, to + '.md');
                    if (folders.includes(from)) await api.renameDocFolder(vault.id, from, to);
                  })
                  .then(() => { setMove(null); onMoved(to + '.md'); })
                  .catch((e) => setError(errorMessage(e)));
              }}>Move page</button>
            </DialogActions>
          </Modal>
        )}
        {confirmDelete && (
          <ConfirmDialog key="delete" title="Delete this page?" danger confirmLabel="Delete page"
            message={`${folders.includes(withoutMd(path)) ? 'Its sub-pages are deleted too. ' : ''}It moves to the vault's .trash folder, where you can recover it.`}
            onConfirm={() => {
              debounced.cancel();
              dirty.current = false;
              void api.deleteDoc(vault.id, path).then(() => (folders.includes(withoutMd(path)) ? api.deleteDocFolder(vault.id, withoutMd(path)) : undefined)).then(onDeleted);
            }}
            onClose={() => setConfirmDelete(false)} />
        )}
        {conflict && (
          <Modal key="conflict" title="Someone else changed this page" description="The file changed on another computer while you were editing." size="sm" placement="center" onClose={() => setConflict(null)}>
            <DialogActions>
              <button className="sp-btn sp-btn--secondary" onClick={() => { dirty.current = false; setConflict(null); setText(conflict.text); hash.current = conflict.hash; setStatus(''); }}>Keep theirs</button>
              <button className="sp-btn sp-btn--secondary" onClick={() => {
                const merged = `<<<<<<< mine\n${textRef.current}\n=======\n${conflict.text}\n>>>>>>> theirs\n`;
                setText(merged); textRef.current = merged; dirty.current = true; void save(conflict.hash); setMode('edit');
              }}>Merge with markers</button>
              <button className="sp-btn sp-btn--primary" onClick={() => void save(conflict.hash)}>Keep mine</button>
            </DialogActions>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}
