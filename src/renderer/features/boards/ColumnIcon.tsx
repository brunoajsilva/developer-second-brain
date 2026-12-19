import { BlockedIcon, DoneIcon, InProgressIcon, TodoIcon } from '../../components/Icons';
import { isBlockedColumn } from '../../lib/format';
import type { Column } from '../../../shared/types';

/** A column's state, always shown next to its name. */
export function ColumnIcon({ column, index }: { column: Column; index: number }) {
  if (column.done) return <DoneIcon size={16} className="tone-ok" />;
  if (isBlockedColumn(column.name)) return <BlockedIcon size={16} className="tone-warn" />;
  if (index === 0) return <TodoIcon size={16} className="faint" />;
  return <InProgressIcon size={16} className="tone-info" />;
}
