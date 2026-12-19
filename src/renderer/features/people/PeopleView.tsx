import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { api, errorMessage } from '../../lib/api';
import { useLoader } from '../../lib/hooks';
import { Avatar } from '../../components/Avatar';
import { Alert } from '../../components/Alert';
import { EmptyState } from '../../components/EmptyState';
import { InContextPanel } from '../layout/ContextPanel';
import { ease } from '../../components/motion';
import { ClockIcon, PlusIcon, TeamIcon, WarningIcon } from '../../components/Icons';
import { useWorkspace } from '../../app/workspace';
import type { PersonTab } from '../../app/navigation';
import { usePeople } from '../time-off/TimeOffView';
import { describeSince, oneOnOneStatus } from './one-on-one-status';
import { PersonPage } from './PersonPage';
import { NotePage } from './NotePage';
import type { OneOnOnePerson } from '../../../shared/types';

/** 1:1s, feedback and reviews, kept in the open vault. */
export function PeopleView({ person, meeting, review, tab }: { person?: string; meeting?: string; review?: string; tab?: PersonTab }) {
  const { vault, settings, go, tick, dialogs } = useWorkspace();
  const storeId = vault.id;
  const [version, setVersion] = useState(0);
  const records = useLoader(() => api.listOneOnOnes(storeId), [storeId, version, tick]);
  const team = usePeople();
  const me = settings.userName;
  const people = useMemo(() => {
    const names = new Set([...team, ...(records.data ?? []).map((r) => r.person)]);
    names.delete(me);
    return [...names].filter(Boolean).sort((a, b) => a.localeCompare(b));
  }, [team, records.data, me]);
  const recordOf = (p: string): OneOnOnePerson | undefined => records.data?.find((r) => r.person === p);
  const selected = person && people.includes(person) ? person : undefined;

  // open the first person when none is selected
  useEffect(() => { if (!person && people.length) go({ kind: 'people', person: people[0] }, true); }, [person, people.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const reload = () => setVersion((v) => v + 1);
  return (
    <div className="people-screen">
      <InContextPanel id="people">
        <nav className="panel-list" aria-label="People">
          {people.length === 0 && <p className="empty-line">No one in the team yet.</p>}
          {people.map((p) => {
            const status = oneOnOneStatus(recordOf(p));
            const actions = recordOf(p)?.openActions.length ?? 0;
            return (
              <div key={p} className={'sp-navitem' + (p === selected ? ' is-current' : '')}>
                <button className="sp-navitem__link" aria-current={p === selected ? 'page' : undefined} onClick={() => go({ kind: 'people', person: p })}>
                  <Avatar name={p} />
                  <span className="sp-navitem__text">
                    <span className="sp-navitem__title">{p}</span>
                    <span className="sp-navitem__desc">{status.last ? `1:1 ${describeSince(status.since!)}` : 'No 1:1 yet'}{status.overdue && <span className="tone-warn">{' · '}<ClockIcon size={12} /> due</span>}</span>
                  </span>
                </button>
                {actions > 0 && <span className="sp-count" title="Open action items">{actions}<span className="sp-sr"> open action items</span></span>}
              </div>
            );
          })}
        </nav>
        {!vault.personal && (
          <div className="sp-alert store-note sp-alert--warning">
            <WarningIcon size={16} />
            <span>“{vault.name}” is a shared vault: anyone with the folder can read these notes.</span>
          </div>
        )}
      </InContextPanel>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={(selected ?? '#none') + (meeting ? '/m/' + meeting : review ? '/r/' + review : '')} className="person-stage" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={ease}>
          {records.error && <Alert tone="critical" inset>{records.error}</Alert>}
          {selected && (meeting || review)
            ? <NotePage storeId={storeId} person={selected} note={meeting ? { type: 'meeting', id: meeting } : { type: 'review', id: review! }} onChanged={reload} />
            : selected
              ? <PersonPage storeId={storeId} person={selected} record={recordOf(selected)} initialTab={tab} onChanged={reload} />
              : <EmptyState icon={<TeamIcon size={24} />} title={people.length ? 'Pick someone' : 'No one in the team yet'} text={people.length ? 'Choose a person in the side panel.' : 'Add the people you work with to keep 1:1 notes, feedback and reviews about them.'}
                  action={people.length ? undefined : <button className="sp-btn sp-btn--primary" onClick={dialogs.team}><PlusIcon size={16} />Add people</button>} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
