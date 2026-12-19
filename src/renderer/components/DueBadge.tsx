import { daysUntil, describeDue, formatDay } from '../lib/format';
import { ClockIcon, WarningIcon } from './Icons';

/** A card's due date. Late and soon are states, so they carry an icon and a word, never only a colour. */
export function DueBadge({ due, done }: { due: string; done?: boolean }) {
  const d = daysUntil(due);
  if (d === null) return null;
  if (!done && d < 0) return <span className="sp-status sp-status--critical" title={describeDue(due)}><WarningIcon size={14} />{formatDay(due)} · late</span>;
  if (!done && d <= 2) return <span className="sp-status sp-status--warning" title={formatDay(due)}><ClockIcon size={14} />{d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : formatDay(due)}</span>;
  return <span className="due" title={describeDue(due)}>{formatDay(due)}</span>;
}
