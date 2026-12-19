import type { CSSProperties } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronRightIcon, MoreIcon, PageIcon, PlusIcon } from '../../components/Icons';
import { spring } from '../../components/motion';
import { baseName, parentOf, sortByOrder, withoutMd } from './doc-paths';
import type { DocSummary } from '../../../shared/types';

export interface TreeNode {
  key: string;
  name: string;
  doc?: DocSummary;
  children: TreeNode[];
  total: number;
}

/**
 * Builds the page tree of one collection ('' = loose pages). Folders without a page still show as nodes.
 * Children follow the folder's manual order (`orders`), then their name.
 */
export function buildTree(docs: DocSummary[], base: string, folders: string[], orders: Record<string, string[]>): TreeNode {
  const root: TreeNode = { key: base, name: base, children: [], total: 0 };
  const nodes = new Map<string, TreeNode>([[base, root]]);
  const ensure = (key: string): TreeNode => {
    const existing = nodes.get(key);
    if (existing) return existing;
    const parent = ensure(parentOf(key) === '' && base ? base : parentOf(key));
    const node: TreeNode = { key, name: baseName(key), children: [], total: 0 };
    parent.children.push(node);
    nodes.set(key, node);
    return node;
  };
  for (const f of folders) if (f !== base && (!base || f.startsWith(base + '/'))) ensure(f);
  for (const d of docs) {
    const node = ensure(withoutMd(d.path));
    node.doc = d;
    node.name = d.title || baseName(withoutMd(d.path));
  }
  const finish = (n: TreeNode): number => {
    n.children = sortByOrder(n.children, (c) => baseName(c.key), orders[n.key]);
    n.total = n.children.reduce((t, c) => t + finish(c), n.doc ? 1 : 0);
    return n.total;
  };
  finish(root);
  return root;
}

/** Where a dragged page lands relative to a row: as the sibling above, as a sub-page, or as the sibling below. */
export type DropPlace = 'before' | 'inside' | 'after';
export interface DropTarget { key: string; place: DropPlace }

export interface TreeActions {
  toggle: (key: string) => void;
  open: (path: string) => void;
  dropTarget: DropTarget | null;
  setDropTarget: (target: DropTarget | null) => void;
  /** Whether the page being dragged may land there. */
  canDrop: (target: DropTarget) => boolean;
  dragStart: (key: string) => void;
  dragEnd: () => void;
  drop: (target: DropTarget) => void;
  /** Whether a row may get sub-pages (pages nest two levels deep). */
  canNest: (key: string) => boolean;
  newSubPage: (key: string) => void;
  menu: (x: number, y: number, key: string) => void;
}

/** Top and bottom quarters of a row reorder; the middle nests (when nesting is allowed). */
function placeAt(e: React.DragEvent, nest: boolean): DropPlace {
  const r = e.currentTarget.getBoundingClientRect();
  const y = (e.clientY - r.top) / r.height;
  if (nest && y > 0.28 && y < 0.72) return 'inside';
  return y < 0.5 ? 'before' : 'after';
}

export function PageTree({ node, depth, activePath, collapsed, actions }: { node: TreeNode; depth: number; activePath: string | null; collapsed: Set<string>; actions: TreeActions }) {
  return (
    <ul className="tree" role={depth === 0 ? 'tree' : 'group'}>
      {node.children.map((child) => {
        const isCollapsed = collapsed.has(child.key);
        const hasChildren = child.children.length > 0;
        const active = !!child.doc && child.doc.path === activePath;
        const nest = actions.canNest(child.key);
        const drop = actions.dropTarget?.key === child.key ? actions.dropTarget.place : null;
        return (
          <li key={child.key} role="treeitem" aria-expanded={hasChildren ? !isCollapsed : undefined} aria-selected={active}>
            <div className={'tree-row' + (active ? ' active' : '') + (drop === 'inside' ? ' drop-over' : drop ? ' drop-' + drop : '')} style={{ '--depth': depth } as CSSProperties}
              draggable
              onDragStart={(e) => { e.dataTransfer.setData('text/x-page', child.key); e.dataTransfer.effectAllowed = 'move'; actions.dragStart(child.key); }}
              onDragEnd={actions.dragEnd}
              onDragOver={(e) => {
                e.stopPropagation();
                const target = { key: child.key, place: placeAt(e, nest) };
                if (!actions.canDrop(target)) { actions.setDropTarget(null); return; }
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (actions.dropTarget?.key !== target.key || actions.dropTarget.place !== target.place) actions.setDropTarget(target);
              }}
              onDragLeave={() => actions.setDropTarget(null)}
              onDrop={(e) => { e.preventDefault(); e.stopPropagation(); actions.drop({ key: child.key, place: placeAt(e, nest) }); }}
              onContextMenu={(e) => { e.preventDefault(); actions.menu(e.clientX, e.clientY, child.key); }}>
              {active && <motion.span layoutId="tree-pill" className="tree-pill" transition={spring} />}
              <button className="tree-toggle" tabIndex={hasChildren ? 0 : -1} aria-label={isCollapsed ? 'Expand' : 'Collapse'} style={{ visibility: hasChildren ? 'visible' : 'hidden' }} onClick={() => actions.toggle(child.key)}>
                <motion.span animate={{ rotate: isCollapsed ? 0 : 90 }} transition={spring} style={{ display: 'inline-flex' }}><ChevronRightIcon size={14} /></motion.span>
              </button>
              <button className="tree-label" title={child.name} onClick={() => (child.doc ? actions.open(child.doc.path) : actions.toggle(child.key))}>
                <PageIcon size={16} className="faint" /><span>{child.name}</span>
              </button>
              <span className="tree-actions">
                {nest && <button className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" title="New sub-page" aria-label={`New sub-page in ${child.name}`} onClick={() => actions.newSubPage(child.key)}><PlusIcon size={14} /></button>}
                <button className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" title="More actions" aria-label={`Actions for ${child.name}`} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); actions.menu(r.left, r.bottom + 4, child.key); }}><MoreIcon size={14} /></button>
              </span>
            </div>
            <AnimatePresence initial={false}>
              {hasChildren && !isCollapsed && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1, transitionEnd: { overflow: 'visible' } }} exit={{ height: 0, opacity: 0, overflow: 'hidden' }} transition={spring} style={{ overflow: 'hidden' }}>
                  <PageTree node={child} depth={depth + 1} activePath={activePath} collapsed={collapsed} actions={actions} />
                </motion.div>
              )}
            </AnimatePresence>
          </li>
        );
      })}
    </ul>
  );
}
