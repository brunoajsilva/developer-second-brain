import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { api, errorMessage, isConflict } from '../../lib/api';
import { plural, timeAgo } from '../../lib/format';
import { useToast } from '../../components/Toast';
import { ConfirmDialog, DialogActions, Modal } from '../../components/Modal';
import { ease } from '../../components/motion';
import { CopyIcon, EditIcon, ExternalIcon, KeyIcon, PlusIcon, ReadIcon, SearchIcon, SparkIcon, TrashIcon } from '../../components/Icons';
import { useWorkspace } from '../../app/workspace';
import type { PasswordEntry } from '../../../shared/types';

const REVEAL_MS = 20_000;

type Dialog = { kind: 'edit'; entry: PasswordEntry | null } | { kind: 'delete'; entry: PasswordEntry };

/** Shared logins of the open vault: anyone who opens the vault can see and edit them. */
export function PasswordsView() {
  const { vault, tick } = useWorkspace();
  const toast = useToast();
  const [data, setData] = useState<PasswordEntry[] | null>(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const fail = useCallback((e: unknown) => toast(errorMessage(e), 'error'), [toast]);
  const load = useCallback(() => api.listPasswords(vault.id).then(setData, fail), [vault.id, fail]);
  useEffect(() => { void load(); }, [load, tick]);
  useEffect(() => {
    if (!revealed) return;
    const t = setTimeout(() => setRevealed(null), REVEAL_MS);
    return () => clearTimeout(t);
  }, [revealed]);

  const entries = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = data ?? [];
    return q ? all.filter((e) => [e.title, e.username, e.url, e.notes].some((f) => f.toLowerCase().includes(q))) : all;
  }, [data, query]);
  const current = entries.find((e) => e.id === selected) ?? entries[0] ?? null;

  const copy = (entry: PasswordEntry, field: 'password' | 'username') =>
    api.copyPasswordField(vault.id, entry.id, field).then(() => toast(field === 'password' ? 'Password copied. The clipboard clears in 30 seconds.' : 'User copied.'), fail);
  const remove = (entry: PasswordEntry) => api.deletePassword(vault.id, entry.id).then(() => { toast(`Moved “${entry.title}” to the trash`); setSelected(null); void load(); }, fail);

  return (
    <div className="pw-screen">
      <nav className="pages-panel" aria-label="Passwords">
        <div className="pages-head">
          <span className="pages-icon"><KeyIcon size={16} /></span>
          <div className="grow ellipsis">
            <b>Passwords</b>
            <span className="muted small">{data ? plural(data.length, 'login') : 'Loading…'}</span>
          </div>
          <button className="icon-btn tiny" aria-label="New login" title="New login" onClick={() => setDialog({ kind: 'edit', entry: null })}><PlusIcon size={15} /></button>
        </div>
        <label className="pw-search">
          <SearchIcon size={14} className="faint" />
          <input placeholder="Filter" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Filter passwords" />
        </label>
        <div className="pages-scroll">
          {data && !data.length && <p className="empty-state small">No logins yet. Add the first one with +.</p>}
          {data && data.length > 0 && !entries.length && <p className="empty-state small">Nothing matches “{query}”.</p>}
          <ul className="tree">
            {entries.map((e) => (
              <li key={e.id}>
                <button className={'pw-row' + (current?.id === e.id ? ' active' : '')} onClick={() => { setSelected(e.id); setRevealed(null); }}>
                  <span className="pw-avatar">{e.title.slice(0, 1).toUpperCase()}</span>
                  <span className="stack-xs grow">
                    <span className="ellipsis">{e.title}</span>
                    <span className="faint small ellipsis">{e.username || hostOf(e.url) || '—'}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <p className="pages-hint">Anyone who opens this vault can see these logins.</p>
      </nav>

      <div className="page-stage">
        <AnimatePresence mode="wait" initial={false}>
          {current
            ? <motion.div key={current.id} className="page-scroll" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={ease}>
                <article className="pw-detail">
                  <header className="row">
                    <span className="pw-avatar big">{current.title.slice(0, 1).toUpperCase()}</span>
                    <div className="stack-xs grow">
                      <h1 className="ellipsis">{current.title}</h1>
                      <span className="faint small">Changed {current.updated ? timeAgo(Date.parse(current.updated)) : ''}{current.updatedBy ? ` by ${current.updatedBy}` : ''}</span>
                    </div>
                    <button className="btn small" onClick={() => setDialog({ kind: 'edit', entry: current })}><EditIcon size={14} />Edit</button>
                    <button className="icon-btn" aria-label="Delete" title="Delete" onClick={() => setDialog({ kind: 'delete', entry: current })}><TrashIcon size={16} /></button>
                  </header>
                  <dl className="pw-fields">
                    <Field label="User" value={current.username} mono action={current.username ? <button className="icon-btn tiny" title="Copy user" aria-label="Copy user" onClick={() => void copy(current, 'username')}><CopyIcon size={14} /></button> : null} />
                    <Field label="Password" mono value={!current.password ? '' : revealed === current.id ? current.password : '••••••••••••'}
                      action={current.password ? <>
                        <button className="icon-btn tiny" title={revealed === current.id ? 'Hide' : 'Show'} aria-label={revealed === current.id ? 'Hide password' : 'Show password'} onClick={() => setRevealed(revealed === current.id ? null : current.id)}><ReadIcon size={14} /></button>
                        <button className="icon-btn tiny" title="Copy password" aria-label="Copy password" onClick={() => void copy(current, 'password')}><CopyIcon size={14} /></button>
                      </> : null} />
                    <Field label="URL" value={current.url} action={safeUrl(current.url) ? <a className="icon-btn tiny" href={safeUrl(current.url)!} target="_blank" rel="noreferrer" title="Open" aria-label="Open URL"><ExternalIcon size={14} /></a> : null} />
                    {current.notes && <div className="pw-field"><dt>Notes</dt><dd className="pw-notes">{current.notes}</dd></div>}
                  </dl>
                </article>
              </motion.div>
            : <motion.div key="#empty" className="empty-state" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <p>{data?.length ? 'Pick a login on the left.' : 'Logins the team shares: databases, dashboards, test accounts…'}</p>
                <button className="btn primary" onClick={() => setDialog({ kind: 'edit', entry: null })}><PlusIcon size={15} />New login</button>
              </motion.div>}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {dialog?.kind === 'edit' && <EntryDialog key="edit" entry={dialog.entry} onClose={() => setDialog(null)}
          onSaved={(e) => { setDialog(null); setSelected(e.id); setQuery(''); void load(); }} />}
        {dialog?.kind === 'delete' && <ConfirmDialog key="delete" title={`Delete “${dialog.entry.title}”?`} danger confirmLabel="Delete"
          message="It moves to the vault's .trash folder, where you can recover it." onConfirm={() => void remove(dialog.entry)} onClose={() => setDialog(null)} />}
      </AnimatePresence>
    </div>
  );
}

function Field({ label, value, action, mono }: { label: string; value: string; action?: React.ReactNode; mono?: boolean }) {
  return (
    <div className="pw-field">
      <dt>{label}</dt>
      <dd className="row">
        <span className={'grow ellipsis' + (mono ? ' mono' : '') + (value ? '' : ' faint')}>{value || '—'}</span>
        {action}
      </dd>
    </div>
  );
}

const safeUrl = (url: string) => {
  const u = url.trim();
  if (!u) return null;
  const full = /^[a-z][a-z0-9+.-]*:/i.test(u) ? u : 'https://' + u;
  return /^https?:\/\//i.test(full) ? full : null;
};
const hostOf = (url: string) => { try { return new URL(safeUrl(url) ?? '').host; } catch { return ''; } };

function EntryDialog({ entry, onClose, onSaved }: { entry: PasswordEntry | null; onClose: () => void; onSaved: (e: PasswordEntry) => void }) {
  const { vault } = useWorkspace();
  const [form, setForm] = useState({ title: entry?.title ?? '', username: entry?.username ?? '', password: entry?.password ?? '', url: entry?.url ?? '', notes: entry?.notes ?? '' });
  const [show, setShow] = useState(!entry);
  const [error, setError] = useState('');
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { const value = e.target.value; setForm((f) => ({ ...f, [k]: value })); };
  const generate = () => api.generatePassword(20).then((password) => { setForm((f) => ({ ...f, password })); setShow(true); });
  const save = async () => {
    try {
      onSaved(await api.savePassword(vault.id, { id: entry?.id, ...form }, entry?.hash ?? null));
    } catch (e) {
      setError(isConflict(e) ? 'Someone changed this login meanwhile. Close this window to see their version, then edit again.' : errorMessage(e));
    }
  };
  return (
    <Modal title={entry ? `Edit “${entry.title}”` : 'New login'} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <label className="field"><span>Title</span><input className="input" autoFocus value={form.title} placeholder="e.g. Production database" onChange={set('title')} /></label>
        <label className="field"><span>User</span><input className="input mono" autoComplete="off" value={form.username} onChange={set('username')} /></label>
        <label className="field"><span>Password</span>
          <span className="row">
            <input className="input mono grow" type={show ? 'text' : 'password'} autoComplete="new-password" value={form.password} onChange={set('password')} />
            <button type="button" className="icon-btn bordered" title={show ? 'Hide' : 'Show'} aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}><ReadIcon size={15} /></button>
            <button type="button" className="btn" title="Generate a strong password" onClick={() => void generate()}><SparkIcon size={14} />Generate</button>
          </span>
        </label>
        <label className="field"><span>URL</span><input className="input" value={form.url} placeholder="https://" onChange={set('url')} /></label>
        <label className="field"><span>Notes</span><textarea className="input" rows={4} value={form.notes} placeholder="Who owns it, how to rotate it, 2FA…" onChange={set('notes')} /></label>
        {error && <p className="error-text">{error}</p>}
        <DialogActions>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn primary" disabled={!form.title.trim()}>{entry ? 'Save' : 'Add login'}</button>
        </DialogActions>
      </form>
    </Modal>
  );
}
