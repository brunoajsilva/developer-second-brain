import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { useLoader } from '../../lib/hooks';
import { Avatar } from '../../components/Avatar';
import { useWorkspace } from '../../app/workspace';

/** Who is in the team of the open vault: the people cards can be assigned to. */
export function TeamSettings() {
  const { vault, reload } = useWorkspace();
  const team = useLoader(() => api.listTeam(vault.id), [vault.id]);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const run = (f: () => Promise<void>) => { setError(''); void f().then(() => { team.reload(); reload(); }).catch((e) => setError(errorMessage(e))); };
  const members = team.data ?? [];
  return (
    <>
      <p className="sp-muted small">People here can be assigned to cards. The list lives in the vault's _team.md, so everyone sharing <b>{vault.name}</b> sees the same team.</p>
      <form className="row align-end" onSubmit={(e) => { e.preventDefault(); const n = name.trim(); if (n) run(async () => { await api.addTeamMember(vault.id, n); setName(''); }); }}>
        <label className="sp-field grow"><span className="sp-field__label">Full name</span><input className="sp-input" autoFocus placeholder="e.g. Ana Costa" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <button className="sp-btn sp-btn--primary sp-btn--lg" type="submit" disabled={!name.trim()}>Add</button>
      </form>
      {error && <p className="sp-field__error">{error}</p>}
      <ul className="people-list">
        {members.length === 0 && <li className="empty-line">No one yet. Add the people in your team.</li>}
        {members.map((m) => (
          <li key={m}>
            <Avatar name={m} />
            <span className="grow">{m}</span>
            <button className="sp-btn sp-btn--ghost sp-btn--sm" aria-label={`Remove ${m}`} onClick={() => run(() => api.removeTeamMember(vault.id, m))}>Remove</button>
          </li>
        ))}
      </ul>
    </>
  );
}
