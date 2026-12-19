import { useState, type ReactNode } from 'react';
import { Tabs } from '../../components/Choice';
import { VaultMark } from '../../components/VaultMark';
import { api, errorMessage } from '../../lib/api';
import { shortcut } from '../../lib/platform';
import { Modal } from '../../components/Modal';
import { BoardIcon, CalendarIcon, CloseIcon, CollectionIcon, KeyIcon, PeopleIcon } from '../../components/Icons';
import { useWorkspace } from '../../app/workspace';
import { AppSettings } from './AppSettings';
import { TeamSettings } from './TeamSettings';
import { FEATURE_GROUPS, type Feature, type FeatureId } from '../../app/features';

const ICONS: Partial<Record<FeatureId, ReactNode>> = {
  people: <PeopleIcon size={16} />,
  'time-off': <CalendarIcon size={16} />,
  boards: <BoardIcon size={16} />,
  docs: <CollectionIcon size={16} />,
  passwords: <KeyIcon size={16} />
};
const GROUPS = FEATURE_GROUPS.filter((g) => g.features.length);
const ALL_IDS = GROUPS.flatMap((g) => g.features.map((f) => f.id));

export type SettingsTab = 'app' | 'features' | 'team';
const TABS: { value: SettingsTab; label: string }[] = [{ value: 'app', label: 'App' }, { value: 'features', label: 'Features' }, { value: 'team', label: 'Team' }];

/** Settings, in three parts: the app on this computer, and the features and team of the open vault. */
export function SettingsDialog({ tab: first = 'app', onClose }: { tab?: SettingsTab; onClose: () => void }) {
  const { vault } = useWorkspace();
  const [tab, setTab] = useState<SettingsTab>(first);
  const scope = tab === 'app' ? <>On this computer</> : <>For everyone who opens <b>{vault.name}</b></>;

  return (
    <Modal onClose={onClose} className="settings" placement="center">
      <header className="settings-head">
        <VaultMark vault={vault} />
        <div className="stack-xs grow">
          <h2 className="sp-card__title">Settings</h2>
          <p>{scope}</p>
        </div>
        <button className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" aria-label="Close" onClick={onClose}><CloseIcon size={16} /></button>
      </header>
      <div className="settings-tabs"><Tabs id="settings" label="Settings sections" value={tab} onChange={setTab} options={TABS} /></div>

      <div className="settings-body" role="tabpanel" id={'settings-panel-' + tab} aria-labelledby={'settings-tab-' + tab}>
        {tab === 'app' ? <AppSettings /> : tab === 'team' ? <TeamSettings /> : <FeatureSettings />}
      </div>

      <footer className="settings-foot">
        <p className="sp-field__hint">{tab === 'features' ? 'Hiding never deletes files. Today and search are always on.' : `Open settings with ${shortcut('mod+,')}.`}</p>
        <button className="sp-btn sp-btn--primary" onClick={onClose}>Done</button>
      </footer>
    </Modal>
  );
}

/** Which features show in the sidebar, Today and ⌘K, for the open vault. */
function FeatureSettings() {
  const { vault, refreshSettings } = useWorkspace();
  // optimistic: the switch moves at once, the file is written behind it
  const [hidden, setHidden] = useState<Set<string>>(() => new Set(vault.hiddenFeatures ?? []));
  const [error, setError] = useState('');

  const save = (next: Set<string>) => {
    const previous = hidden;
    setHidden(next);
    setError('');
    api.setVaultFeatures(vault.id, [...next]).then(refreshSettings).catch((e) => { setHidden(previous); setError(errorMessage(e)); });
  };
  const setMany = (ids: FeatureId[], on: boolean) => {
    const next = new Set(hidden);
    for (const id of ids) { if (on) next.delete(id); else next.add(id); }
    save(next);
  };
  const shown = ALL_IDS.filter((id) => !hidden.has(id)).length;
  return (
    <>
      <div className="settings-summary">
        <span><b>{shown}</b> of {ALL_IDS.length} shown</span>
        <span className="sp-progress__track grow" aria-hidden><span className="sp-progress__fill" style={{ width: `${(shown / ALL_IDS.length) * 100}%` }} /></span>
        <button className="sp-btn sp-btn--secondary sp-btn--sm" disabled={shown === ALL_IDS.length} onClick={() => setMany(ALL_IDS, true)}>Show everything</button>
      </div>

      {GROUPS.map((group) => {
        const ids = group.features.map((f) => f.id);
        const onCount = ids.filter((id) => !hidden.has(id)).length;
        return (
          <section key={group.title} className="settings-group" aria-label={group.title}>
            <header className="settings-group-head">
              <h3>{group.title}</h3>
              {ids.length > 1 && <span className="sp-count">{onCount} of {ids.length}</span>}
              {ids.length > 1 && (
                <button className="link-btn" onClick={() => setMany(ids, onCount === 0)}>{onCount === 0 ? 'Show all' : 'Hide all'}</button>
              )}
            </header>
            <ul className="settings-list">
              {group.features.map((f) => <li key={f.id}><FeatureRow feature={f} on={!hidden.has(f.id)} onChange={(on) => setMany([f.id], on)} /></li>)}
            </ul>
          </section>
        );
      })}
      {error && <p className="sp-field__error">{error}</p>}
    </>
  );
}

/** The whole row is the switch: a bigger target than the knob, and one control for screen readers. */
function FeatureRow({ feature, on, onChange }: { feature: Feature; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="settings-row" onClick={() => onChange(!on)}>
      <span className="settings-icon">{feature.icon ?? ICONS[feature.id]}</span>
      <span className="settings-text">
        <span className="settings-name">{feature.name}</span>
        <span className="settings-desc">{feature.description}</span>
      </span>
      <span className="sp-toggle__track" aria-hidden />
    </button>
  );
}
