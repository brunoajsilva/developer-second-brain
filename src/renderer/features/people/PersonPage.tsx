import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { api, errorMessage } from '../../lib/api';
import { Avatar } from '../../components/Avatar';
import { ConfirmDialog } from '../../components/Modal';
import { useToast } from '../../components/Toast';
import { PillNav, Segmented } from '../../components/Choice';
import { spring } from '../../components/motion';
import { AgendaIcon, CloseIcon, EditIcon, FeedbackIcon, ImproveIcon, MeetingIcon, NoteIcon, PlusIcon, PraiseIcon, ReviewIcon, StartIcon, TrashIcon } from '../../components/Icons';
import { MarkdownView } from '../../components/markdown/MarkdownView';
import { useWorkspace } from '../../app/workspace';
import { todayIso } from '../time-off/calendar';
import { CADENCES, cadenceLabel, describeSince, oneOnOneStatus } from './one-on-one-status';
import { timeAgo } from '../../lib/format';
import type { PersonTab } from '../../app/navigation';
import type { FeedbackEntry, FeedbackKind, OneOnOnePerson, ReviewSummary } from '../../../shared/types';

export const KINDS: { kind: FeedbackKind; label: string; icon: ReactNode }[] = [
  { kind: 'praise', label: 'Praise', icon: <PraiseIcon size={14} /> },
  { kind: 'improve', label: 'To improve', icon: <ImproveIcon size={14} /> },
  { kind: 'note', label: 'Note', icon: <NoteIcon size={14} /> }
];
export const KIND_STATUS: Record<FeedbackKind, string> = { praise: 'positive', improve: 'warning', note: 'neutral' };
const longDate = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });


export function PersonPage({ storeId, person, record, initialTab, onChanged }: { storeId: string; person: string; record?: OneOnOnePerson; initialTab?: PersonTab; onChanged: () => void }) {
  const { go } = useWorkspace();
  const toast = useToast();
  const [tab, setTab] = useState<PersonTab>(initialTab ?? 'feedback');
  const status = oneOnOneStatus(record);
  const feedback = record?.feedback ?? [];
  const meetings = record?.meetings ?? [];
  const reviews = record?.reviews ?? [];

  const start = async () => {
    try {
      const id = await api.startOneOnOne(storeId, person, todayIso());
      onChanged();
      go({ kind: 'people', person, meeting: id });
    } catch (e) { toast(errorMessage(e), 'error'); }
  };
  const addToAgenda = async (topic: string) => {
    try {
      await api.setOneOnOneAgenda(storeId, person, [...(record?.agenda ?? []), topic]);
      onChanged();
      toast('Added to the next 1:1');
    } catch (e) { toast(errorMessage(e), 'error'); }
  };

  return (
    <div className="person-page">
      <header className="person-head">
        <Avatar name={person} size="lg" />
        <div className="grow stack-xs">
          <h1 className="sp-pagetitle">{person}</h1>
          <p className="sp-muted">
            {status.last ? <>Last 1:1 {describeSince(status.since!)}</> : 'No 1:1 yet'}
            {status.next && <> · <span className={status.overdue ? 'tone-warn strong' : ''}>{status.overdue ? 'due since' : 'next by'} {longDate(status.next)}</span></>}
          </p>
        </div>
      </header>

      <PillNav label={`About ${person}`} value={tab} onChange={setTab} options={[
        { value: 'feedback', label: 'Feedback', icon: <FeedbackIcon size={16} />, count: feedback.length },
        { value: 'one-on-ones', label: '1:1s', icon: <MeetingIcon size={16} />, count: meetings.length },
        { value: 'reviews', label: 'Reviews', icon: <ReviewIcon size={16} />, count: reviews.length }
      ]} />

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
          {tab === 'feedback'
            ? <FeedbackLog storeId={storeId} person={person} entries={feedback} onChanged={onChanged} onBringToOneOnOne={(t) => void addToAgenda(t)} />
            : tab === 'reviews'
            ? <Reviews storeId={storeId} person={person} reviews={reviews} onChanged={onChanged} />
            : <OneOnOnes storeId={storeId} person={person} record={record} onChanged={onChanged} onStart={() => void start()} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// ---------- Feedback

function FeedbackLog({ storeId, person, entries, onChanged, onBringToOneOnOne }: {
  storeId: string; person: string; entries: FeedbackEntry[]; onChanged: () => void; onBringToOneOnOne: (topic: string) => void;
}) {
  const toast = useToast();
  const [filter, setFilter] = useState<FeedbackKind | ''>('');
  const [editing, setEditing] = useState<FeedbackEntry | null>(null);
  const [removing, setRemoving] = useState<FeedbackEntry | null>(null);
  const shown = entries.filter((e) => !filter || e.kind === filter);

  return (
    <div className="feedback">
      <FeedbackComposer key={editing?.id ?? 'new'} storeId={storeId} person={person} editing={editing} onDone={() => { setEditing(null); onChanged(); }} onCancel={() => setEditing(null)} />
      {entries.length > 0 && (
        <div className="row wrap">
          <button className="sp-chip" aria-pressed={!filter} onClick={() => setFilter('')}>All <span className="sp-chip__value">{entries.length}</span></button>
          {KINDS.map((k) => {
            const n = entries.filter((e) => e.kind === k.kind).length;
            return n ? <button key={k.kind} className="sp-chip" aria-pressed={filter === k.kind} onClick={() => setFilter(filter === k.kind ? '' : k.kind)}>{k.icon}{k.label} <span className="sp-chip__value">{n}</span></button> : null;
          })}
        </div>
      )}
      {entries.length === 0 && <p className="empty-line">No feedback yet. Write down praise, things to improve and observations as they happen; they make reviews and 1:1s much easier.</p>}
      <ul className="feedback-list">
        <AnimatePresence initial={false}>
          {shown.map((e) => {
            const kind = KINDS.find((k) => k.kind === e.kind)!;
            return (
              <motion.li key={e.id} layout className="sp-card sp-card--compact feedback-item" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} transition={spring}>
                <div className="feedback-meta">
                  <span className={'sp-status sp-status--' + KIND_STATUS[e.kind]}>{kind.icon}{kind.label}</span>
                  <span className="sp-muted small">{longDate(e.date)}</span>
                  <span className="grow" />
                  <button className="sp-btn sp-btn--ghost sp-btn--sm" title="Add it to the agenda of the next 1:1" onClick={() => onBringToOneOnOne(e.text.split('\n')[0].slice(0, 140))}><AgendaIcon size={14} />Bring to next 1:1</button>
                  <button className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" aria-label="Edit feedback" onClick={() => setEditing(e)}><EditIcon size={14} /></button>
                  <button className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" aria-label="Delete feedback" onClick={() => setRemoving(e)}><TrashIcon size={14} /></button>
                </div>
                <MarkdownView text={e.text} vaultId={storeId} baseDir="" className="feedback-text" />
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
      <AnimatePresence>
        {removing && (
          <ConfirmDialog title="Delete this feedback?" message="It is removed from the feedback file." confirmLabel="Delete" danger onClose={() => setRemoving(null)}
            onConfirm={() => void api.deleteFeedback(storeId, person, removing.id).then(onChanged).catch((err) => toast(errorMessage(err), 'error'))} />
        )}
      </AnimatePresence>
    </div>
  );
}

function FeedbackComposer({ storeId, person, editing, onDone, onCancel }: { storeId: string; person: string; editing: FeedbackEntry | null; onDone: () => void; onCancel: () => void }) {
  const [kind, setKind] = useState<FeedbackKind>(editing?.kind ?? 'praise');
  const [date, setDate] = useState(editing?.date ?? todayIso());
  const [text, setText] = useState(editing?.text ?? '');
  const [error, setError] = useState('');
  const save = async () => {
    try {
      await api.saveFeedback(storeId, person, { id: editing?.id, kind, date, text });
      setText('');
      setError('');
      onDone();
    } catch (e) { setError(errorMessage(e)); }
  };
  return (
    <form className={'sp-card sp-card--compact composer' + (editing ? ' editing' : '')} onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div className="row wrap">
        <Segmented label="Kind of feedback" value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k.kind, label: k.label, icon: k.icon }))} />
        <span className="grow" />
        <input className="sp-input input-sm mono date-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
      </div>
      <textarea className="composer-text" aria-label="Feedback" rows={3} value={text} placeholder={`What did you notice about ${person.split(' ')[0]}? Be specific: the situation, what they did, the effect.`}
        onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void save(); } }} />
      {error && <p className="sp-field__error">{error}</p>}
      <div className="row end">
        <span className="sp-muted small grow">Markdown works. Ctrl/⌘+Enter saves.</span>
        {editing && <button type="button" className="sp-btn sp-btn--ghost sp-btn--sm" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="sp-btn sp-btn--primary sp-btn--sm" disabled={!text.trim()}><PlusIcon size={14} />{editing ? 'Save changes' : 'Add feedback'}</button>
      </div>
    </form>
  );
}

// ---------- 1:1s

function OneOnOnes({ storeId, person, record, onChanged, onStart }: { storeId: string; person: string; record?: OneOnOnePerson; onChanged: () => void; onStart: () => void }) {
  const { go } = useWorkspace();
  const toast = useToast();
  const [topic, setTopic] = useState('');
  const agenda = record?.agenda ?? [];
  const actions = record?.openActions ?? [];
  const meetings = record?.meetings ?? [];
  const cadence = record?.cadenceDays ?? 14;

  const setAgenda = (topics: string[]) => api.setOneOnOneAgenda(storeId, person, topics).then(onChanged).catch((e) => toast(errorMessage(e), 'error'));
  const completeAction = async (meeting: string, line: number) => {
    try {
      const note = await api.readOneOnOne(storeId, person, meeting);
      const lines = note.text.split('\n');
      if (!/\[ \]/.test(lines[line] ?? '')) { onChanged(); return; }
      lines[line] = lines[line].replace('[ ]', '[x]');
      await api.writeOneOnOne(storeId, person, meeting, lines.join('\n'), note.hash);
      onChanged();
    } catch (e) { toast(errorMessage(e), 'error'); }
  };

  return (
    <div className="one-on-ones">
      <div className="row wrap">
        <label className="inline-select">
          <span className="sp-muted">How often</span>
          <select value={cadence} onChange={(e) => void api.setOneOnOneCadence(storeId, person, Number(e.target.value)).then(onChanged).catch((err) => toast(errorMessage(err), 'error'))}>
            {CADENCES.map(([d, label]) => <option key={d} value={d}>{label}</option>)}
            {!CADENCES.some(([d]) => d === cadence) && <option value={cadence}>{cadenceLabel(cadence)}</option>}
          </select>
        </label>
        <span className="grow" />
        <button className="sp-btn sp-btn--primary" onClick={onStart}><StartIcon size={14} />Start 1:1</button>
      </div>
      <div className="ooo-grid">
        <section className="sp-card sp-card--compact">
          <header className="sp-card__head"><h2 className="sp-card__title">Next 1:1</h2><span className="sp-count">{agenda.length}</span></header>
          <form className="agenda-add" onSubmit={(e) => { e.preventDefault(); if (topic.trim()) { void setAgenda([...agenda, topic.trim()]); setTopic(''); } }}>
            <input className="sp-input" value={topic} aria-label="Topic for the next 1:1" placeholder="Add a topic to talk about" onChange={(e) => setTopic(e.target.value)} />
            <button className="sp-btn sp-btn--secondary sp-btn--lg" type="submit" disabled={!topic.trim()}>Add</button>
          </form>
          <ul className="agenda">
            <AnimatePresence initial={false}>
              {agenda.map((t, i) => (
                <motion.li key={t + i} layout initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={spring}>
                  <span className="agenda-dot" /><span className="grow">{t}</span>
                  <button className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" aria-label={`Remove ${t}`} onClick={() => void setAgenda(agenda.filter((_, k) => k !== i))}><CloseIcon size={13} /></button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {agenda.length === 0 && <p className="group-empty">Nothing yet. Topics added here move into the note when the 1:1 starts.</p>}
        </section>
        <section className="sp-card sp-card--compact">
          <header className="sp-card__head"><h2 className="sp-card__title">Open action items</h2><span className="sp-count">{actions.length}</span></header>
          <ul className="actions-list">
            <AnimatePresence initial={false}>
              {actions.map((a) => (
                <motion.li key={a.meeting + a.line} layout exit={{ opacity: 0, height: 0 }} transition={spring}>
                  <span className="sp-check"><input type="checkbox" aria-label={`Mark done: ${a.text}`} onChange={() => void completeAction(a.meeting, a.line)} /></span>
                  <span className="grow">{a.text}</span>
                  <button className="link sp-mono small" onClick={() => go({ kind: 'people', person, meeting: a.meeting })}>{a.meeting.slice(0, 10)}</button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {actions.length === 0 && <p className="group-empty">No open action items. Write “- [ ] …” in a 1:1 note to add one.</p>}
        </section>
      </div>

      <section className="stack">
        <h2 className="sp-card__title">Past 1:1s</h2>
        {meetings.length === 0 && (
          <button className="empty-cta" onClick={onStart}>No 1:1 notes yet. Start the first one; it opens a note with the agenda already in it.</button>
        )}
        <div className="meeting-list">
          {meetings.map((m) => (
            <button key={m.id} className="sp-card sp-card--compact meeting-card" onClick={() => go({ kind: 'people', person, meeting: m.id })}>
              <span className="meeting-date"><b>{new Date(m.date + 'T00:00:00Z').getUTCDate()}</b><span>{new Date(m.date + 'T00:00:00Z').toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })}</span></span>
              <span className="grow stack-xs">
                <span className="meeting-excerpt">{m.excerpt || 'Empty note'}</span>
                {m.openActions > 0 && <span className="small tone-link">{m.openActions} open action item{m.openActions === 1 ? '' : 's'}</span>}
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

// ---------- Reviews: free Markdown documents

function Reviews({ storeId, person, reviews, onChanged }: { storeId: string; person: string; reviews: ReviewSummary[]; onChanged: () => void }) {
  const { go } = useWorkspace();
  const toast = useToast();
  const suggested = (() => {
    const base = `${new Date().getFullYear()} review`;
    if (!reviews.some((r) => r.id.toLowerCase() === base.toLowerCase())) return base;
    for (let n = 2; ; n++) if (!reviews.some((r) => r.id.toLowerCase() === `${base} ${n}`)) return `${base} ${n}`;
  })();
  const create = async () => {
    try {
      const id = await api.createReview(storeId, person, suggested);
      onChanged();
      go({ kind: 'people', person, review: id });
    } catch (e) { toast(errorMessage(e), 'error'); }
  };
  return (
    <section className="sp-card">
      <header className="review-head">
        <div className="grow stack-xs"><h2 className="sp-card__title">Reviews</h2><span className="sp-muted small">Performance reviews, development plans, promotion notes</span></div>
        <button className="sp-btn sp-btn--secondary sp-btn--sm" onClick={() => void create()}><PlusIcon size={14} />New review</button>
      </header>
      {reviews.length === 0
        ? <p className="empty-line">Nothing written about {person.split(' ')[0]} yet. “New review” starts “{suggested}”; you can rename it inside.</p>
        : (
          <ul className="review-list">
            {reviews.map((r) => (
              <li key={r.id}>
                <button className="review-row" onClick={() => go({ kind: 'people', person, review: r.id })}>
                  <span className="action-icon is-plum"><ReviewIcon size={18} /></span>
                  <span className="grow stack-xs">
                    <b className="review-title">{r.id}</b>
                    <span className="sp-muted small ellipsis">{r.excerpt || 'Empty document'}</span>
                  </span>
                  <span className="sp-muted small review-when">Edited {timeAgo(r.modified)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
