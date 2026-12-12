import { useId } from 'react';
import { isDoneCard } from '../../app/useVaultData';
import { useWorkspace } from '../../app/workspace';
import { addDays, dayOfWeek, outOn, todayIso } from '../time-off/calendar';
import type { Board, Card } from '../../../shared/types';
import { boardProgress, localDay, percent, type BoardProgress } from './today-progress';

/** The top of Today in the stone theme: the week's progress as stacked stones, a strip of the week's days and one card per board. */

export function TodayHero({ boards, cards }: { boards: Board[]; cards: Card[] }) {
  const { data, go, enabled } = useWorkspace();
  const progress = boardProgress(boards, cards);
  const stones = progress.slice(0, 4);
  const done = progress.reduce((n, p) => n + p.done, 0);
  const total = progress.reduce((n, p) => n + p.total, 0);
  const today = todayIso();
  const weekday = new Date().toLocaleDateString('en-GB', { weekday: 'long' });
  const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const outToday = enabled('time-off') ? outOn(data?.timeOff ?? [], today).length : 0;

  return (
    <div className="today-hero">
      <section className="hero-card" aria-label="This week">
        <div className="hero-title">
          <h1>{weekday}</h1>
          <p>{date}{outToday ? ` · ${outToday} out today` : ''}</p>
        </div>
        <Stones progress={stones} />
        <div className="hero-total">
          <b>{percent(done, total)}%</b>
          <p>{done} of {total} done this week</p>
          <ul>
            {stones.map((p) => (
              <li key={p.board.id}>
                <i style={{ background: p.colour }} />
                <button onClick={() => go({ kind: 'board', boardId: p.board.id })}>{p.board.name}</button>
                <span>{p.done}/{p.total}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <WeekStrip boards={boards} cards={cards} today={today} />

      {progress.length > 0 && (
        <section className="hero-boards" aria-label="Boards this week">
          {progress.slice(0, 3).map((p) => (
            <div key={p.board.id} className="hero-board">
              <header><span>{p.board.name}</span><b>{percent(p.done, p.total)}%</b></header>
              <div className="hero-bar"><i style={{ width: `${percent(p.done, p.total)}%`, background: p.colour }} /></div>
              <p className="hero-sub">{p.done} of {p.total} done</p>
              <ul>
                {p.cards.slice(0, 4).map(({ card, done: isDone }) => (
                  <li key={card.id} className={isDone ? 'done' : ''}><i style={{ background: p.colour }} />{card.title || 'Untitled card'}</li>
                ))}
              </ul>
              <button className="hero-open" onClick={() => go({ kind: 'board', boardId: p.board.id })}>Open →</button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

/** Each board is a stone; the darker part is how much of its week is done. */
function Stones({ progress }: { progress: BoardProgress[] }) {
  const uid = useId().replace(/:/g, '');
  // widest at the bottom; [half width, half height, centre y]
  const shapes: [number, number, number][] = [[62, 13, 112], [50, 11, 88], [41, 10, 66], [31, 9, 46]];
  const shown = progress.length ? progress : [];
  return (
    <svg className="stones" width="140" height="134" viewBox="0 0 140 134" role="img" aria-label={shown.map((p) => `${p.board.name} ${percent(p.done, p.total)}%`).join(', ') || 'No cards this week'}>
      <ellipse cx="70" cy="128" rx="58" ry="5" className="stones-shadow" />
      {shown.length === 0 && <ellipse cx="70" cy="112" rx="62" ry="13" className="stones-empty" />}
      {shown.map((p, i) => {
        const [rx, ry, cy] = shapes[i];
        const width = (rx * 2 * p.done) / p.total;
        return (
          <g key={p.board.id}>
            <clipPath id={`${uid}-${i}`}><rect x={70 - rx} y={cy - ry} width={width} height={ry * 2} /></clipPath>
            <ellipse cx="70" cy={cy} rx={rx} ry={ry} fill={p.colour} opacity="0.38" />
            <ellipse cx="70" cy={cy} rx={rx} ry={ry} fill={p.colour} clipPath={`url(#${uid}-${i})`} />
          </g>
        );
      })}
    </svg>
  );
}

/** Monday to Sunday of this week; each ring fills with the cards finished that day, relative to the busiest day. */
function WeekStrip({ boards, cards, today }: { boards: Board[]; cards: Card[]; today: string }) {
  const { data, enabled } = useWorkspace();
  const monday = addDays(today, -((dayOfWeek(today) + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const finished = new Map<string, number>();
  for (const c of cards) if (isDoneCard(boards, c)) { const d = localDay(c.updated); finished.set(d, (finished.get(d) ?? 0) + 1); }
  const busiest = Math.max(1, ...days.map((d) => finished.get(d) ?? 0));
  const timeOff = enabled('time-off') ? data?.timeOff ?? [] : [];
  const r = 13;
  const c = 2 * Math.PI * r;
  return (
    <section className="week-strip" aria-label="This week">
      {days.map((d) => {
        const count = finished.get(d) ?? 0;
        const away = outOn(timeOff, d).length;
        const label = new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short' });
        return (
          <div key={d} className={'week-day' + (d === today ? ' today' : '') + (d > today ? ' future' : '')}
            title={`${count} card${count === 1 ? '' : 's'} finished${away ? ` · ${away} out` : ''}`}>
            <span className="week-name">{label}</span>
            <span className="week-ring">
              <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden>
                <circle cx="17" cy="17" r={r} className="ring-track" />
                <circle cx="17" cy="17" r={r} className="ring-fill" strokeDasharray={`${(c * count) / busiest} ${c}`} transform="rotate(-90 17 17)" />
              </svg>
              <b>{Number(d.slice(8))}</b>
            </span>
            {away > 0 && <i className="week-away" />}
          </div>
        );
      })}
    </section>
  );
}
