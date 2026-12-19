import { useState } from 'react';
import { Segmented } from '../../components/Choice';
import { api, errorMessage } from '../../lib/api';
import { applyTheme } from '../../lib/theme';
import { useWorkspace } from '../../app/workspace';
import { describeCheck, useUpdateStatus } from '../updates/useUpdateStatus';
import type { Theme } from '../../../shared/types';

const THEMES: { value: Theme; label: string }[] = [{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }];

/** The app on this computer: how it looks, who you are, how it starts and which version runs. */
export function AppSettings() {
  const { settings, refreshSettings, reload } = useWorkspace();
  const [theme, setTheme] = useState<Theme>(settings.theme);
  const [name, setName] = useState(settings.userName);
  const [error, setError] = useState('');
  const [checked, setChecked] = useState('');
  const update = useUpdateStatus();
  const fail = (e: unknown) => setError(errorMessage(e));

  const changeTheme = (next: Theme) => {
    const previous = theme;
    setTheme(next);
    applyTheme(next);
    api.setTheme(next).then(refreshSettings).catch((e) => { setTheme(previous); applyTheme(previous); fail(e); });
  };
  const checkForUpdates = () => {
    setChecked('Checking for updates…');
    api.checkForUpdates().then((s) => setChecked(describeCheck(s).text)).catch(() => setChecked("Couldn't check for updates."));
  };

  return (
    <>
      <section className="settings-group" aria-label="Appearance">
        <header className="settings-group-head"><h3>Appearance</h3></header>
        <Segmented full label="Theme" value={theme} onChange={changeTheme} options={THEMES} />
        <p className="sp-field__hint">System follows the light or dark setting of this computer.</p>
      </section>

      <form className="settings-group" onSubmit={(e) => { e.preventDefault(); setError(''); api.setUserName(name.trim()).then(() => { refreshSettings(); reload(); }).catch(fail); }}>
        <div className="row align-end">
          <label className="sp-field grow"><span className="sp-field__label">Your name</span><input className="sp-input" placeholder="e.g. Ana Costa" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <button className="sp-btn sp-btn--secondary sp-btn--lg" type="submit" disabled={!name.trim() || name.trim() === settings.userName}>Save name</button>
        </div>
        <p className="sp-field__hint">Shows the cards assigned to you and signs your changes.</p>
      </form>

      <section className="settings-group" aria-label="Start">
        <header className="settings-group-head"><h3>Start</h3></header>
        <div className="settings-list">
          <button type="button" role="switch" aria-checked={settings.openLastVault} className="settings-row" onClick={() => void api.setOpenLastVault(!settings.openLastVault).then(refreshSettings).catch(fail)}>
            <span className="settings-text">
              <span className="settings-name">Open the last vault</span>
              <span className="settings-desc">Skip the list of vaults when the app starts.</span>
            </span>
            <span className="sp-toggle__track" aria-hidden />
          </button>
        </div>
      </section>

      <section className="settings-group" aria-label="Updates">
        <header className="settings-group-head"><h3>Updates</h3></header>
        <div className="row wrap">
          <span className="grow">{update ? `Version ${update.current}` : ''}</span>
          <button type="button" className="sp-btn sp-btn--secondary sp-btn--sm" onClick={checkForUpdates}>Check for updates</button>
        </div>
        <p className="sp-field__hint" role="status">{checked}</p>
      </section>
      {error && <p className="sp-field__error">{error}</p>}
    </>
  );
}
