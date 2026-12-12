import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { api, errorMessage } from '../../lib/api';
import { firstName } from '../../lib/format';
import { Avatar } from '../../components/Avatar';
import { ease, spring } from '../../components/motion';
import { BackIcon, ForwardIcon, PlusIcon } from '../../components/Icons';
import { useWorkspace } from '../../app/workspace';
import { TimeOffDialog, type TimeOffDraft } from './TimeOffDialog';
import { TYPE_LABELS, TYPE_SHORT, addDays, dayOfWeek, daysInMonth, entriesOn, holidayOn, iso, isWeekend, isWorkingDay, outOn, todayIso, vacationBalance, workingDays } from './calendar';
import type { TimeOffEntry, TimeOffPerson } from '../../../shared/types';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
type Scale = 'calendar' | 'month' | 'year';
const WEEKDAY_LONG = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const fmtDay = (d: string) => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3)}`;
const halfLabel = (h?: 'am' | 'pm') => (h === 'am' ? 'morning' : h === 'pm' ? 'afternoon' : '');

/** Everyone who can be on the map: the team, people with time off, and me first. */
export function usePeople(): string[] {
  const { data, settings } = useWorkspace();
  return useMemo(() => {
    const me = settings.userName;
    // me first, then the team (and anyone assigned to a card), then anyone who already has time off
    const names = new Set([me, ...(data?.people ?? []), ...(data?.timeOff ?? []).map((p) => p.person)]);
    return [...names].filter(Boolean).sort((a, b) => (a === me ? -1 : b === me ? 1 : a.localeCompare(b)));
  }, [data, settings.userName]);
}

export function TimeOffView() {
  const { data, settings, reload } = useWorkspace();
  const people = usePeople();
  const records = useMemo(() => data?.timeOff ?? [], [data]);
  const today = todayIso();
  const [scale, setScale] = useState<Scale>('calendar');
  const [cursor, setCursor] = useState(() => ({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) }));
  const [draft, setDraft] = useState<TimeOffDraft | null>(null);
  const [direction, setDirection] = useState(1);

  const recordOf = (person: string): TimeOffPerson => records.find((r) => r.person === person) ?? { person, allowance: 22, allowanceByYear: {}, entries: [] };
  const step = (n: number) => {
    setDirection(n);
    setCursor((c) => {
      if (scale === 'year') return { ...c, year: c.year + n };
      const m = c.month + n;
      return m < 1 ? { year: c.year - 1, month: 12 } : m > 12 ? { year: c.year + 1, month: 1 } : { ...c, month: m };
    });
  };
  const goToday = () => setCursor({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) });
  const outToday = outOn(records, today);
  const me = settings.userName || people[0] || '';

  return (
    <div className="page-scroll">
      <div className="page-wide stack-lg">
        <header className="time-off-head">
          <div className="stack-xs grow">
            <h1>Time off</h1>
            <p className="muted">
              {outToday.length ? <>Out today: {outToday.map((o) => `${firstName(o.person)} (${TYPE_SHORT[o.entry.type].toLowerCase()}${o.entry.half ? `, ${o.entry.half === 'am' ? 'morning' : 'afternoon'}` : ''})`).join(', ')}.</> : 'Everyone is in today.'} Drag across days to book time off; drag a bar to move it or pull its edges to resize.
            </p>
          </div>
          <div className="period-nav">
            <button className="icon-btn bordered" aria-label={scale === 'year' ? 'Previous year' : 'Previous month'} onClick={() => step(-1)}><BackIcon size={16} /></button>
            <button className="btn" onClick={goToday}>Today</button>
            <button className="icon-btn bordered" aria-label={scale === 'year' ? 'Next year' : 'Next month'} onClick={() => step(1)}><ForwardIcon size={16} /></button>
            <h2 className="period-title">{scale === 'year' ? cursor.year : `${MONTHS[cursor.month - 1]} ${cursor.year}`}</h2>
          </div>
          <div className="segmented">
            <button className={scale === 'calendar' ? 'on' : ''} onClick={() => setScale('calendar')}>Calendar</button>
            <button className={scale === 'month' ? 'on' : ''} onClick={() => setScale('month')}>Timeline</button>
            <button className={scale === 'year' ? 'on' : ''} onClick={() => setScale('year')}>Year</button>
          </div>
          <button className="btn primary" onClick={() => setDraft({ person: me, start: today, end: today })}><PlusIcon size={15} />Add time off</button>
        </header>

        <Legend />

        <AnimatePresence mode="wait" custom={direction} initial={false}>
          <motion.div key={`${scale}-${cursor.year}-${scale === 'year' ? '' : cursor.month}`} custom={direction}
            initial={{ opacity: 0, x: direction * 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: direction * -10 }} transition={ease}>
            {scale === 'calendar'
              ? <MonthCalendar year={cursor.year} month={cursor.month} people={people} recordOf={recordOf} today={today} onBook={setDraft} onChanged={reload} />
              : scale === 'month'
              ? <MonthMap year={cursor.year} month={cursor.month} people={people} recordOf={recordOf} today={today} onBook={setDraft} />
              : <YearMap year={cursor.year} people={people} recordOf={recordOf} today={today} onOpenMonth={(m) => { setCursor({ year: cursor.year, month: m }); setScale('calendar'); }} />}
          </motion.div>
        </AnimatePresence>

        <Balances year={cursor.year} people={people} recordOf={recordOf} onChanged={reload} />
      </div>
      <AnimatePresence>
        {draft && <TimeOffDialog key="dialog" draft={draft} people={people} records={records} onClose={() => setDraft(null)} onSaved={reload} />}
      </AnimatePresence>
    </div>
  );
}

function Legend() {
  return (
    <div className="legend">
      {(Object.keys(TYPE_LABELS) as (keyof typeof TYPE_LABELS)[]).map((t) => <span key={t}><i className={'type-dot ' + t} />{TYPE_LABELS[t]}</span>)}
      <span><i className="swatch holiday" />Public holiday</span>
      <span><i className="swatch weekend" />Weekend</span>
      <span><i className="swatch half" />Half day</span>
    </div>
  );
}

interface Segment { entry: TimeOffEntry; from: number; to: number; clippedStart: boolean; clippedEnd: boolean }

/** Contiguous bars for one person inside a range of days (indexes into `days`). */
function segmentsFor(record: TimeOffPerson, days: string[]): Segment[] {
  const first = days[0];
  const last = days[days.length - 1];
  return record.entries
    .filter((e) => e.start <= last && e.end >= first)
    .map((e) => ({
      entry: e,
      from: e.start < first ? 0 : days.indexOf(e.start),
      to: e.end > last ? days.length - 1 : days.indexOf(e.end),
      clippedStart: e.start < first,
      clippedEnd: e.end > last
    }));
}

interface DayEntry { person: string; entry: TimeOffEntry }

/** A classic month calendar (Monday first): who is away shows up as chips inside each day, with a side panel for the selected day. */
type CalDrag =
  | { kind: 'create'; anchor: string; to: string }
  | { kind: 'move' | 'start' | 'end'; anchor: string; to: string; person: string; entry: TimeOffEntry };
const diffDays = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
/** The day cell under the pointer (bars sit on top of the cells, so ask the document for the whole stack). */
const dateAt = (x: number, y: number) => document.elementsFromPoint(x, y).map((el) => (el as HTMLElement).dataset?.date).find(Boolean);
/** The period a drag would result in. */
function dragRange(d: CalDrag): [string, string] {
  if (d.kind === 'create') return d.anchor <= d.to ? [d.anchor, d.to] : [d.to, d.anchor];
  const { start, end } = d.entry;
  if (d.kind === 'move') { const n = diffDays(d.anchor, d.to); return [addDays(start, n), addDays(end, n)]; }
  if (d.kind === 'start') return [d.to < end ? d.to : end, end];
  return [start, d.to > start ? d.to : start];
}

function MonthCalendar({ year, month, people, recordOf, today, onBook, onChanged }: {
  year: number; month: number; people: string[]; recordOf: (p: string) => TimeOffPerson; today: string; onBook: (d: TimeOffDraft) => void; onChanged: () => void;
}) {
  const { vault } = useWorkspace();
  const [drag, setDrag] = useState<CalDrag | null>(null);
  const [error, setError] = useState('');
  const justDragged = useRef(false);
  const moved = !!drag && drag.to !== drag.anchor;
  const range = drag && moved ? dragRange(drag) : null;

  useEffect(() => {
    if (!drag) return;
    const move = (e: MouseEvent) => {
      const d = dateAt(e.clientX, e.clientY);
      if (d) setDrag((cur) => (cur && cur.to !== d ? { ...cur, to: d } : cur));
    };
    const up = () => {
      setDrag(null);
      if (drag.to === drag.anchor) return;
      justDragged.current = true;
      setTimeout(() => { justDragged.current = false; }, 0);
      const [start, end] = dragRange(drag);
      if (drag.kind === 'create') { onBook({ person: people[0] ?? '', start, end }); return; }
      const e = drag.entry;
      setError('');
      api.saveTimeOff(vault.id, drag.person, { id: e.id, type: e.type, start, end, ...(e.half && start === end ? { half: e.half } : {}), note: e.note })
        .then(onChanged).catch((err) => setError(errorMessage(err)));
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setDrag(null); };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); window.removeEventListener('keydown', esc); };
  }, [drag, people, vault.id, onBook, onChanged]);
  const startDrag = (e: React.MouseEvent, kind: 'move' | 'start' | 'end', person: string, entry: TimeOffEntry) => {
    if (e.button !== 0) return;
    const at = dateAt(e.clientX, e.clientY);
    if (!at) return;
    if (kind !== 'move') e.stopPropagation();
    setDrag({ kind, anchor: at, to: at, person, entry });
  };
  const first = iso(year, month, 1);
  const count = daysInMonth(year, month);
  const lead = (dayOfWeek(first) + 6) % 7; // Monday = 0
  const weeks = Math.ceil((lead + count) / 7);
  const cells = useMemo(() => Array.from({ length: weeks * 7 }, (_, i) => addDays(first, i - lead)), [first, lead, weeks]);
  const monthKey = first.slice(0, 7);
  const [selected, setSelected] = useState(() => (today.startsWith(monthKey) ? today : first));
  const active = selected.startsWith(monthKey) ? selected : first;

  const book = (d: string) => { setSelected(d); onBook({ person: people[0] ?? '', start: d, end: d }); };
  const weekBars = (days: string[]) => {
    const segs = people
      .flatMap((person) => recordOf(person).entries
        .filter((e) => e.start <= days[6] && e.end >= days[0])
        .map((entry) => ({ person, entry, from: entry.start < days[0] ? 0 : days.indexOf(entry.start), to: entry.end > days[6] ? 6 : days.indexOf(entry.end), cs: entry.start < days[0], ce: entry.end > days[6] })))
      .sort((x, y) => x.from - y.from || (y.to - y.from) - (x.to - x.from) || x.person.localeCompare(y.person));
    const laneEnd: number[] = [];
    return segs.map((sg) => {
      let lane = laneEnd.findIndex((end) => end < sg.from);
      if (lane < 0) lane = laneEnd.length;
      laneEnd[lane] = sg.to;
      return { ...sg, lane };
    });
  };
  const outOnDay = (d: string): DayEntry[] => people.flatMap((person) => entriesOn(recordOf(person), d).map((entry) => ({ person, entry })));
  const threshold = Math.max(2, Math.ceil(people.length * 0.4));

  // Everything that touches this month, soonest first, for the agenda below the grid.
  const monthStart = first;
  const monthEnd = iso(year, month, count);
  const agenda = people
    .flatMap((person) => recordOf(person).entries.filter((e) => e.start <= monthEnd && e.end >= monthStart).map((entry) => ({ person, entry })))
    .sort((a, b) => a.entry.start.localeCompare(b.entry.start) || a.person.localeCompare(b.person));

  const dayItems = outOnDay(active);
  const activeHoliday = holidayOn(active);

  return (
    <div className="cal-layout">
      {error && <p className="banner error inset" style={{ gridColumn: '1 / -1' }}>{error}</p>}
      <div className={'cal' + (drag ? ' dragging' : '')} role="grid" aria-label={`Time off in ${MONTHS[month - 1]} ${year}`}>
        <div className="cal-head" role="row">{WEEKDAY_LONG.map((w) => <div key={w} role="columnheader">{w}</div>)}</div>
        <div className="cal-body">
          {Array.from({ length: weeks }, (_, w) => {
            const days = cells.slice(w * 7, w * 7 + 7);
            const bars = weekBars(days);
            const lanes = bars.reduce((n, x) => Math.max(n, x.lane + 1), 0);
            return (
              <div key={days[0]} className="cal-week" style={{ gridTemplateRows: `30px repeat(${lanes}, 22px) minmax(8px, 1fr)` }}>
                {days.map((d, i) => {
                  const inMonth = d.startsWith(monthKey);
                  const h = holidayOn(d);
                  const away = outOnDay(d).length;
                  const crowded = inMonth && isWorkingDay(d) && away >= threshold;
                  return (
                    <div key={d} role="gridcell" tabIndex={inMonth ? 0 : -1} aria-selected={d === active}
                      aria-label={`${d}${h ? ', ' + h.name : ''}${away ? `, ${away} away` : ''}`}
                      className={'cal-day' + (inMonth ? '' : ' outside') + (isWeekend(d) ? ' weekend' : '') + (h && !h.optional ? ' holiday' : '') + (d === today ? ' today' : '') + (d === active ? ' active' : '') + (crowded ? ' crowded' : '') + (range && d >= range[0] && d <= range[1] ? ' selecting' : '')}
                      data-date={d}
                      style={{ gridColumn: i + 1, gridRow: '1 / -1' }}
                      onMouseDown={(e) => { if (inMonth && e.button === 0 && !(e.target as HTMLElement).closest('.cal-add')) { e.preventDefault(); setDrag({ kind: 'create', anchor: d, to: d }); } }}
                      onClick={() => { if (inMonth && !justDragged.current) setSelected(d); }}
                      onDoubleClick={() => inMonth && book(d)}
                      onKeyDown={(e) => { if (inMonth && e.key === 'Enter') { e.preventDefault(); setSelected(d); } }}>
                      <div className="cal-day-top">
                        <b className="cal-num">{Number(d.slice(8))}</b>
                        {inMonth && h && <span className="cal-holiday" title={h.name + (h.optional ? ' (optional)' : '')}>{h.name}</span>}
                        {crowded && <span className="cal-count" title={`${away} people away`}>{away}</span>}
                        {inMonth && <button className="cal-add" aria-label={`Add time off on ${d}`} title="Add time off" onClick={(e) => { e.stopPropagation(); book(d); }}><PlusIcon size={12} /></button>}
                      </div>
                    </div>
                  );
                })}
                {bars.map(({ person, entry, from, to, lane, cs, ce }) => (
                  <button key={person + entry.id + days[0]} className={`cal-bar ${entry.type}${entry.half ? ' half ' + entry.half : ''}${cs ? ' clip-start' : ''}${ce ? ' clip-end' : ''}${drag && drag.kind !== 'create' && drag.entry.id === entry.id ? ' dragging' : ''}`}
                    onMouseDown={(e) => startDrag(e, 'move', person, entry)}
                    style={{ gridColumn: `${from + 1} / ${to + 2}`, gridRow: lane + 2 }}
                    title={`${person}: ${TYPE_LABELS[entry.type]} · ${entry.start}${entry.end !== entry.start ? ' to ' + entry.end : ''}${entry.half ? ` (${halfLabel(entry.half)})` : ''}${entry.note ? ' · ' + entry.note : ''}`}
                    onClick={() => { if (justDragged.current) return; setSelected(entry.start >= monthStart && entry.start <= monthEnd ? entry.start : days[from]); onBook({ person, start: entry.start, end: entry.end, entry }); }}>
                    {!cs && <span className="cal-handle start" onMouseDown={(e) => startDrag(e, 'start', person, entry)} onClick={(e) => e.stopPropagation()} />}
                    <span className="ellipsis">{firstName(person)}{entry.half ? ` · ${entry.half === 'am' ? 'AM' : 'PM'}` : ''}{to > from && entry.note ? ` · ${entry.note}` : ''}</span>
                    {!ce && <span className="cal-handle end" onMouseDown={(e) => startDrag(e, 'end', person, entry)} onClick={(e) => e.stopPropagation()} />}
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      </div>

      <aside className="cal-side">
        <section className="panel cal-panel">
          <header className="cal-panel-head">
            <div className="stack-xs grow">
              <h2>{fmtDay(active)} <span className="muted">· {WEEKDAY_LONG[(dayOfWeek(active) + 6) % 7]}</span></h2>
              {activeHoliday && <span className="small tone-warn">{activeHoliday.name}{activeHoliday.optional ? ' (optional)' : ''}</span>}
              {!activeHoliday && isWeekend(active) && <span className="small muted">Weekend</span>}
            </div>
            <button className="btn small" onClick={() => onBook({ person: people[0] ?? '', start: active, end: active })}><PlusIcon size={14} />Add</button>
          </header>
          {dayItems.length === 0
            ? <p className="muted small cal-empty">Everyone is in.</p>
            : <ul className="cal-list">
                {dayItems.map(({ person, entry }) => (
                  <li key={person + entry.id}>
                    <button className="cal-item" onClick={() => onBook({ person, start: entry.start, end: entry.end, entry })}>
                      <Avatar name={person} size={26} />
                      <span className="grow stack-xs">
                        <span className="strong">{person}</span>
                        <span className="small muted">{TYPE_SHORT[entry.type]}{entry.half ? `, ${halfLabel(entry.half)}` : ''}{entry.start !== entry.end ? ` · ${fmtDay(entry.start)} to ${fmtDay(entry.end)}` : ''}{entry.note ? ` · ${entry.note}` : ''}</span>
                      </span>
                      <i className={'type-dot ' + entry.type} />
                    </button>
                  </li>
                ))}
              </ul>}
        </section>

        <section className="panel cal-panel">
          <header className="cal-panel-head"><h2>{MONTHS[month - 1]} overview</h2><span className="muted small">{agenda.length} {agenda.length === 1 ? 'entry' : 'entries'}</span></header>
          {agenda.length === 0
            ? <p className="muted small cal-empty">Nothing booked this month.</p>
            : <ul className="cal-list">
                {agenda.map(({ person, entry }) => (
                  <li key={person + entry.id}>
                    <button className="cal-item" onClick={() => { setSelected(entry.start < monthStart ? monthStart : entry.start); }}>
                      <i className={'type-dot ' + entry.type} />
                      <span className="grow stack-xs">
                        <span><span className="strong">{firstName(person)}</span> <span className="muted">· {TYPE_SHORT[entry.type]}</span></span>
                        <span className="small muted">{entry.start === entry.end ? fmtDay(entry.start) : `${fmtDay(entry.start)} to ${fmtDay(entry.end)}`}{entry.half ? ` (${halfLabel(entry.half)})` : ''}</span>
                      </span>
                      <span className="small muted">{workingDays(entry)}d</span>
                    </button>
                  </li>
                ))}
              </ul>}
        </section>
      </aside>
    </div>
  );
}

function MonthMap({ year, month, people, recordOf, today, onBook }: {
  year: number; month: number; people: string[]; recordOf: (p: string) => TimeOffPerson; today: string; onBook: (d: TimeOffDraft) => void;
}) {
  const days = useMemo(() => Array.from({ length: daysInMonth(year, month) }, (_, i) => iso(year, month, i + 1)), [year, month]);
  const [drag, setDrag] = useState<{ person: string; from: number; to: number } | null>(null);
  useEffect(() => {
    if (!drag) return;
    const up = () => {
      const [a, b] = [Math.min(drag.from, drag.to), Math.max(drag.from, drag.to)];
      onBook({ person: drag.person, start: days[a], end: days[b] });
      setDrag(null);
    };
    window.addEventListener('mouseup', up);
    return () => window.removeEventListener('mouseup', up);
  }, [drag, days, onBook]);

  const columns = `200px repeat(${days.length}, minmax(26px, 1fr))`;
  const threshold = Math.max(2, Math.ceil(people.length * 0.4));
  const outCount = days.map((d) => (!isWorkingDay(d) ? 0 : people.filter((p) => entriesOn(recordOf(p), d).length > 0).length));

  return (
    <div className="time-map" role="grid" aria-label={`Time off in ${MONTHS[month - 1]} ${year}`}>
      <div className="map-row map-header" style={{ gridTemplateColumns: columns }}>
        <div className="map-person head" />
        {days.map((d) => {
          const h = holidayOn(d);
          return (
            <div key={d} className={'map-day-head' + (isWeekend(d) ? ' weekend' : '') + (h ? (h.optional ? ' optional' : ' holiday') : '') + (d === today ? ' today' : '')} title={h ? `${h.name}${h.optional ? ' (optional)' : ''}` : undefined}>
              <span>{WEEKDAY[dayOfWeek(d)]}</span><b>{Number(d.slice(8))}</b>
            </div>
          );
        })}
      </div>
      {people.length === 0 && <p className="empty-state small">Add people to the team to see them here.</p>}
      {people.map((person) => {
        const record = recordOf(person);
        const balance = vacationBalance(record, year, today);
        return (
          <div key={person} className="map-row" style={{ gridTemplateColumns: columns }} role="row">
            <div className="map-person">
              <Avatar name={person} size={24} />
              <span className="grow ellipsis">{person}</span>
              <span className={'balance-chip' + (balance.remaining < 0 ? ' over' : '')} title={`${balance.remaining} of ${balance.allowance} vacation days left in ${year}`}>{balance.remaining}</span>
            </div>
            {days.map((d, i) => {
              const h = holidayOn(d);
              const selected = drag?.person === person && i >= Math.min(drag.from, drag.to) && i <= Math.max(drag.from, drag.to);
              return (
                <div key={d} role="gridcell" aria-label={`${person}, ${d}`}
                  className={'map-cell' + (isWeekend(d) ? ' weekend' : '') + (h && !h.optional ? ' holiday' : '') + (d === today ? ' today' : '') + (selected ? ' selecting' : '')}
                  style={{ gridColumn: i + 2, gridRow: 1 }}
                  onMouseDown={(e) => { if (e.button === 0) { e.preventDefault(); setDrag({ person, from: i, to: i }); } }}
                  onMouseEnter={() => drag?.person === person && setDrag({ ...drag, to: i })} />
              );
            })}
            {segmentsFor(record, days).map((s) => (
              <motion.button key={s.entry.id} layout className={`map-bar ${s.entry.type}${s.entry.half ? ' half ' + s.entry.half : ''}${s.clippedStart ? ' clip-start' : ''}${s.clippedEnd ? ' clip-end' : ''}`}
                style={{ gridColumn: `${s.from + 2} / ${s.to + 3}`, gridRow: 1 }} transition={spring}
                initial={{ opacity: 0, scaleX: 0.6 }} animate={{ opacity: 1, scaleX: 1 }}
                title={`${TYPE_LABELS[s.entry.type]}: ${s.entry.start}${s.entry.end !== s.entry.start ? ' to ' + s.entry.end : ''}${s.entry.half ? (s.entry.half === 'am' ? ' (morning)' : ' (afternoon)') : ''} · ${workingDays(s.entry)} working day(s)${s.entry.note ? ' · ' + s.entry.note : ''}`}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={() => onBook({ person, start: s.entry.start, end: s.entry.end, entry: s.entry })}>
                <span>{s.to - s.from >= 2 ? (s.entry.note || TYPE_SHORT[s.entry.type]) : ''}</span>
              </motion.button>
            ))}
          </div>
        );
      })}
      <div className="map-row map-footer" style={{ gridTemplateColumns: columns }}>
        <div className="map-person head">Out</div>
        {outCount.map((n, i) => (
          <div key={days[i]} className={'map-count' + (n >= threshold ? ' crowded' : '')} title={n ? `${n} out on ${days[i]}` : undefined}>{n || ''}</div>
        ))}
      </div>
    </div>
  );
}

function YearMap({ year, people, recordOf, today, onOpenMonth }: { year: number; people: string[]; recordOf: (p: string) => TimeOffPerson; today: string; onOpenMonth: (m: number) => void }) {
  const days = useMemo(() => {
    const out: string[] = [];
    for (let d = iso(year, 1, 1); d.startsWith(String(year)); d = addDays(d, 1)) out.push(d);
    return out;
  }, [year]);
  const columns = `200px repeat(${days.length}, minmax(2px, 1fr))`;
  return (
    <div className="time-map year" role="grid" aria-label={`Time off in ${year}`}>
      <div className="map-row map-header" style={{ gridTemplateColumns: columns }}>
        <div className="map-person head" />
        {MONTHS.map((m, i) => {
          const start = days.indexOf(iso(year, i + 1, 1));
          return <button key={m} className="map-month" style={{ gridColumn: `${start + 2} / span ${daysInMonth(year, i + 1)}` }} onClick={() => onOpenMonth(i + 1)}>{m.slice(0, 3)}</button>;
        })}
      </div>
      {people.map((person) => {
        const record = recordOf(person);
        return (
          <div key={person} className="map-row" style={{ gridTemplateColumns: columns }}>
            <div className="map-person"><Avatar name={person} size={22} /><span className="grow ellipsis">{person}</span></div>
            {days.map((d, i) => {
              const h = holidayOn(d);
              const month = Number(d.slice(5, 7));
              return <div key={d} className={'year-cell' + (isWeekend(d) ? ' weekend' : '') + (h && !h.optional ? ' holiday' : '') + (d.endsWith('-01') ? ' month-start' : '') + (d === today ? ' today' : '')} style={{ gridColumn: i + 2, gridRow: 1 }} onClick={() => onOpenMonth(month)} />;
            })}
            {segmentsFor(record, days).map((s) => (
              <div key={s.entry.id} className={`year-bar ${s.entry.type}${s.entry.half ? ' half' : ''}`} style={{ gridColumn: `${s.from + 2} / ${s.to + 3}`, gridRow: 1 }}
                title={`${TYPE_LABELS[s.entry.type]}: ${s.entry.start}${s.entry.end !== s.entry.start ? ' to ' + s.entry.end : ''}${s.entry.note ? ' · ' + s.entry.note : ''}`} />
            ))}
          </div>
        );
      })}
    </div>
  );
}

function Balances({ year, people, recordOf, onChanged }: { year: number; people: string[]; recordOf: (p: string) => TimeOffPerson; onChanged: () => void }) {
  const { vault } = useWorkspace();
  const [editing, setEditing] = useState<{ person: string; value: string } | null>(null);
  const [error, setError] = useState('');
  const save = async () => {
    if (!editing) return;
    try {
      await api.setTimeOffAllowance(vault.id, editing.person, Number(editing.value.replace(',', '.')), String(year));
      setEditing(null);
      onChanged();
    } catch (e) { setError(errorMessage(e)); }
  };
  return (
    <section className="panel">
      <header className="panel-head"><h2>Vacation days in {year}</h2><span className="muted small">Working days only; public holidays and weekends are not counted.</span></header>
      {error && <p className="banner error inset">{error}</p>}
      <table className="balances">
        <thead><tr><th>Person</th><th>Allowance</th><th>Taken</th><th>Booked</th><th>Left</th><th className="bar-col" /></tr></thead>
        <tbody>
          {people.map((person) => {
            const b = vacationBalance(recordOf(person), year);
            const pct = (n: number) => `${Math.max(0, Math.min(100, (n / Math.max(b.allowance, 1)) * 100))}%`;
            return (
              <tr key={person}>
                <td><span className="row"><Avatar name={person} size={22} />{person}</span></td>
                <td>
                  {editing?.person === person
                    ? <input className="input small allowance-input" autoFocus value={editing.value} onChange={(e) => setEditing({ person, value: e.target.value })}
                        onBlur={() => void save()} onKeyDown={(e) => { if (e.key === 'Enter') void save(); if (e.key === 'Escape') setEditing(null); }} />
                    : <button className="allowance" title="Change the allowance for this year" onClick={() => setEditing({ person, value: String(b.allowance) })}>{b.allowance}</button>}
                </td>
                <td>{b.taken}</td>
                <td>{b.planned}</td>
                <td className={b.remaining < 0 ? 'tone-danger strong' : 'strong'}>{b.remaining}</td>
                <td className="bar-col">
                  <span className="balance-bar" aria-hidden>
                    <motion.i className="taken" initial={false} animate={{ width: pct(b.taken) }} transition={spring} />
                    <motion.i className="planned" initial={false} animate={{ width: pct(b.planned) }} transition={spring} />
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
