import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { api, errorMessage, isConflict } from '../../lib/api';
import { timeAgo } from '../../lib/format';
import { useToast } from '../../components/Toast';
import { ConfirmDialog, DialogActions, Modal } from '../../components/Modal';
import { EmptyState } from '../../components/EmptyState';
import { toneOf } from '../../lib/tone';
import { InContextPanel } from '../layout/ContextPanel';
import { ease } from '../../components/motion';
import { CopyIcon, EditIcon, ExternalIcon, KeyIcon, PlusIcon, HideIcon, ShowIcon, SearchIcon, SparkIcon, TrashIcon } from '../../components/Icons';
import { useWorkspace } from '../../app/workspace';
import { WorkspaceTag } from '../workspaces/WorkspaceTag';
import type { PasswordEntry } from '../../../shared/types';

const REVEAL_MS = 20_000;

type Dialog = { kind: 'edit'; entry: PasswordEntry | null } | { kind: 'delete'; entry: PasswordEntry };

/** Shared logins of the open vault: anyone who opens the vault can see and edit them. */
export function PasswordsView() {
  const { vault, tick, scope, dialogs, reload } = useWorkspace();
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
    const all = (data ?? []).filter((e) => scope.has('passwords', e.id));
    return q ? all.filter((e) => [e.title, e.username, e.url, e.notes].some((f) => f.toLowerCase().includes(q))) : all;
  }, [data, query, scope]);
  const hiddenByScope = !!data?.length && !data.some((e) => scope.has('passwords', e.id));
  const current = entries.find((e) => e.id === selected) ?? entries[0] ?? null;

  const copy = (entry: PasswordEntry, field: 'password' | 'username') =>
    api.copyPasswordField(vault.id, entry.id, field).then(() => toast(field === 'password' ? 'Password copied. The clipboard clears in 30 seconds.' : 'User copied.'), fail);
  const remove = (entry: PasswordEntry) => api.deletePassword(vault.id, entry.id).then(() => { toast(`Moved “${entry.title}” to the trash`); setSelected(null); void load(); }, fail);

  return (
    <div className="pw-screen">
      <InContextPanel id="passwords">
        <label className="sp-search search-sm panel-search">
          <SearchIcon size={16} />
          <input type="search" placeholder="Filter logins" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Filter logins" />
        </label>
        <nav className="panel-list" aria-label="Logins">
          {data && !data.length && <p className="empty-line">No logins yet.</p>}
          {hiddenByScope && <p className="empty-line">No logins in this workspace.</p>}
          {data && data.length > 0 && !hiddenByScope && !entries.length && <p className="empty-line">Nothing matches “{query}”.</p>}
          {entries.map((e) => (
            <div key={e.id} className={'sp-navitem' + (current?.id === e.id ? ' is-current' : '')}>
              <button className="sp-navitem__link" aria-current={current?.id === e.id ? 'page' : undefined} onClick={() => { setSelected(e.id); setRevealed(null); }}>
                <LoginMark title={e.title} />
                <span className="sp-navitem__text"><span className="sp-navitem__title">{e.title}</span><span className="sp-navitem__desc"><WorkspaceTag kind="passwords" itemRef={e.id} />{e.username || hostOf(e.url) || 'No user'}</span></span>
              </button>
            </div>
          ))}
        </nav>
        <button className="sp-btn sp-btn--secondary sp-btn--sm panel-add" onClick={() => setDialog({ kind: 'edit', entry: null })}><PlusIcon size={16} />New login</button>
      </InContextPanel>

      <div className="page-stage">
        <AnimatePresence mode="wait" initial={false}>
          {current
            ? <motion.div key={current.id} className="page-scroll" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={ease}>
                <article className="pw-detail">
                  <header className="row wrap">
                    <LoginMark title={current.title} large />
                    <div className="stack-xs grow">
                      <h1 className="sp-pagetitle ellipsis">{current.title}</h1>
                      <span className="faint small">Changed {current.updated ? timeAgo(Date.parse(current.updated)) : ''}{current.updatedBy ? ` by ${current.updatedBy}` : ''}</span>
                    </div>
                    <button className="sp-btn sp-btn--secondary sp-btn--sm" onClick={() => setDialog({ kind: 'edit', entry: current })}><EditIcon size={14} />Edit</button>
                    {scope.groups.length > 0 && <button className="sp-btn sp-btn--ghost sp-btn--sm" onClick={() => dialogs.moveToWorkspace('passwords', current.id, current.title)}>Move to workspace…</button>}
                    <button className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" aria-label="Delete" title="Delete" onClick={() => setDialog({ kind: 'delete', entry: current })}><TrashIcon size={16} /></button>
                  </header>
                  <dl className="sp-card sp-card--flush pw-fields">
                    <Field label="User" value={current.username} mono action={current.username ? <button className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" title="Copy user" aria-label="Copy user" onClick={() => void copy(current, 'username')}><CopyIcon size={14} /></button> : null} />
                    <Field label="Password" mono value={!current.password ? '' : revealed === current.id ? current.password : '••••••••••••'}
                      action={current.password ? <>
                        <button className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" title={revealed === current.id ? 'Hide' : 'Show'} aria-label={revealed === current.id ? 'Hide password' : 'Show password'} onClick={() => setRevealed(revealed === current.id ? null : current.id)}>{revealed === current.id ? <HideIcon size={16} /> : <ShowIcon size={16} />}</button>
                        <button className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" title="Copy password" aria-label="Copy password" onClick={() => void copy(current, 'password')}><CopyIcon size={14} /></button>
                      </> : null} />
                    <Field label="URL" value={current.url} action={safeUrl(current.url) ? <a className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" href={safeUrl(current.url)!} target="_blank" rel="noreferrer" title="Open" aria-label="Open URL"><ExternalIcon size={14} /></a> : null} />
                    {current.notes && <div className="pw-field"><dt>Notes</dt><dd className="pw-notes">{current.notes}</dd></div>}
                  </dl>
                </article>
              </motion.div>
            : <motion.div key="#empty" className="empty-fill" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <EmptyState icon={<KeyIcon size={24} />} title={hiddenByScope ? 'No logins in this workspace' : data?.length ? 'Nothing matches the filter' : 'No logins yet'} text="Logins the team shares: databases, dashboards, test accounts…"
                  action={<button className="sp-btn sp-btn--primary" onClick={() => setDialog({ kind: 'edit', entry: null })}><PlusIcon size={16} />New login</button>} />
              </motion.div>}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {dialog?.kind === 'edit' && <EntryDialog key="edit" entry={dialog.entry} onClose={() => setDialog(null)}
          onSaved={(e) => { setDialog(null); setSelected(e.id); setQuery(''); reload(); void load(); }} />}
        {dialog?.kind === 'delete' && <ConfirmDialog key="delete" title={`Delete “${dialog.entry.title}”?`} danger confirmLabel="Delete"
          message="It moves to the vault's .trash folder, where you can recover it." onConfirm={() => void remove(dialog.entry)} onClose={() => setDialog(null)} />}
      </AnimatePresence>
    </div>
  );
}

/** First letter of the login on its tone, like an avatar but square: it is a thing, not a person. */
function LoginMark({ title, large }: { title: string; large?: boolean }) {
  return <span className={'sp-avatar login-mark sp-avatar--' + toneOf(title) + (large ? ' sp-avatar--lg' : '')} aria-hidden>{title.slice(0, 1).toUpperCase()}</span>;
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
  const { vault, addToWorkspace } = useWorkspace();
  const [form, setForm] = useState({ title: entry?.title ?? '', username: entry?.username ?? '', password: entry?.password ?? '', url: entry?.url ?? '', notes: entry?.notes ?? '' });
  const [show, setShow] = useState(!entry);
  const [error, setError] = useState('');
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { const value = e.target.value; setForm((f) => ({ ...f, [k]: value })); };
  const generate = () => api.generatePassword(20).then((password) => { setForm((f) => ({ ...f, password })); setShow(true); });
  const save = async () => {
    try {
      const saved = await api.savePassword(vault.id, { id: entry?.id, ...form }, entry?.hash ?? null);
      if (!entry) await addToWorkspace('passwords', saved.id);
      onSaved(saved);
    } catch (e) {
      setError(isConflict(e) ? 'Someone changed this login meanwhile. Close this window to see their version, then edit again.' : errorMessage(e));
    }
  };
  return (
    <Modal title={entry ? `Edit “${entry.title}”` : 'New login'} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <label className="sp-field"><span className="sp-field__label">Title</span><input className="sp-input" autoFocus value={form.title} placeholder="e.g. Production database" onChange={set('title')} /></label>
        <label className="sp-field"><span className="sp-field__label">User</span><input className="sp-input mono" autoComplete="off" value={form.username} onChange={set('username')} /></label>
        <label className="sp-field"><span className="sp-field__label">Password</span>
          <span className="row">
            <input className="sp-input mono grow" type={show ? 'text' : 'password'} autoComplete="new-password" value={form.password} onChange={set('password')} />
            <button type="button" className="sp-icon-btn" title={show ? 'Hide' : 'Show'} aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>{show ? <HideIcon size={16} /> : <ShowIcon size={16} />}</button>
            <button type="button" className="sp-btn sp-btn--secondary" title="Generate a strong password" onClick={() => void generate()}><SparkIcon size={14} />Generate</button>
          </span>
        </label>
        <label className="sp-field"><span className="sp-field__label">URL</span><input className="sp-input" value={form.url} placeholder="https://" onChange={set('url')} /></label>
        <label className="sp-field"><span className="sp-field__label">Notes</span><textarea className="sp-input" rows={4} value={form.notes} placeholder="Who owns it, how to rotate it, 2FA…" onChange={set('notes')} /></label>
        {error && <p className="sp-field__error">{error}</p>}
        <DialogActions>
          <button type="button" className="sp-btn sp-btn--secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="sp-btn sp-btn--primary" disabled={!form.title.trim()}>{entry ? 'Save' : 'Add login'}</button>
        </DialogActions>
      </form>
    </Modal>
  );
}
