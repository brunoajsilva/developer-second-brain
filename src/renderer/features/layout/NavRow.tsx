import type { ReactNode } from 'react';
import { MoreIcon } from '../../components/Icons';
import { anchorFrom, type MenuAnchor, type MenuEntry } from '../../components/Menu';

export type OpenMenu = { anchor: MenuAnchor & { align?: 'start' | 'end'; side?: 'below' | 'above' }; entries: MenuEntry[] };
/** Where something dragged lands: next to the row, or inside what it stands for. */
export type DropPlace = 'before' | 'after' | 'into';
export type DragProps = Pick<React.HTMLAttributes<HTMLDivElement>, 'onDragStart' | 'onDragEnd' | 'onDragOver' | 'onDragLeave' | 'onDrop'> & { draggable: boolean };

/** One object in the panel: name, a line of context and, when it has actions, its ⋯ menu (also on right click). */
export function NavRow({ icon, title, text, current, expanded, onClick, onMenu, drag, dropPlace }: {
  icon: ReactNode; title: string; text: ReactNode; current?: boolean; expanded?: boolean; onClick: () => void; onMenu?: (anchor: OpenMenu['anchor']) => void; drag?: DragProps; dropPlace?: DropPlace | null;
}) {
  return (
    <div className={'sp-navitem' + (current ? ' is-current' : '') + (dropPlace ? ' drop-' + dropPlace : '')} {...drag} onContextMenu={onMenu && ((e) => { e.preventDefault(); onMenu({ x: e.clientX, y: e.clientY }); })}>
      <button className="sp-navitem__link" aria-current={current ? 'page' : undefined} aria-expanded={expanded} onClick={onClick}>
        {icon}
        <span className="sp-navitem__text"><span className="sp-navitem__title">{title}</span><span className="sp-navitem__desc">{text}</span></span>
      </button>
      {onMenu && <button className="sp-navitem__more" aria-label={`Actions for ${title}`} aria-haspopup="menu" onClick={(e) => onMenu(anchorFrom(e.currentTarget, 'end'))}><MoreIcon size={16} /></button>}
    </div>
  );
}
