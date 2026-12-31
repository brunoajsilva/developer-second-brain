import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { api, errorMessage } from '../../lib/api';
import { useLoader } from '../../lib/hooks';
import { checklistProgress, firstName } from '../../lib/format';
import { Avatar } from '../../components/Avatar';
import { Alert } from '../../components/Alert';
import { DueBadge } from '../../components/DueBadge';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { PillNav } from '../../components/Choice';
import { ProgressBar } from '../../components/ProgressBar';
import { toneOf } from '../../lib/tone';
import { spring } from '../../components/motion';
import { BoardIcon, FlagIcon, PlusIcon, SearchIcon, SettingsIcon, TeamIcon } from '../../components/Icons';
import { useWorkspace } from '../../app/workspace';
import { CardDialog } from './CardDialog';
import { ColumnIcon } from './ColumnIcon';
import type { Card } from '../../../shared/types';

export function BoardView({ boardId, cardId, onOpenSettings }: { boardId: string; cardId?: string; onOpenSettings: () => void }) {
  const ws = useWorkspace();
  const { vault, tick, settings, data, go, dialogs } = ws;
  const cards = useLoader(() => (boardId ? api.listCards(vault.id, boardId) : Promise.resolve([])), [vault.id, boardId, tick]);
  const board = data?.boards.find((b) => b.id === boardId);
  const me = settings.userName;

  const [selectedId, setSelectedId] = useState<string | null>(cardId ?? null);
  const [person, setPerson] = useState('');
  const [highOnly, setHighOnly] = useState(false);
  const [tag, setTag] = useState('');
  const [query, setQuery] = useState('');
  const [dropTarget, setDropTarget] = useState<{ column: string; before: string | null } | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [error, setError] = useState('');
  const dragged = useRef<string | null>(null);

  useEffect(() => setSelectedId(cardId ?? null), [cardId]);

  const all = cards.data ?? [];
  const q = query.trim().toLowerCase();
  const visible = useMemo(() => all.filter((c) =>
    (!person || c.assignee === person) && (!highOnly || c.priority === 'high') && (!tag || c.tags.includes(tag)) &&
    (!q || c.title.toLowerCase().includes(q) || c.body.toLowerCase().includes(q) || c.tags.some((t) => t.toLowerCase().includes(q)))
  ), [all, person, highOnly, tag, q]);
  const others = useMemo(() => [...new Set(all.map((c) => c.assignee).filter((n) => n && n !== me))].sort(), [all, me]);
  const allTags = useMemo(() => [...new Set(all.flatMap((c) => c.tags))].sort((a, b) => a.localeCompare(b)), [all]);

  if (cards.error) return <div className="page-scroll"><Alert tone="critical">{cards.error}</Alert></div>;
  if (!board) {
    return (
      <div className="page-scroll empty-fill">
        {data && <EmptyState icon={<BoardIcon size={24} />} title={boardId ? 'This board no longer exists' : 'No boards yet'} text={boardId ? 'It was deleted or renamed. Pick another one in the side panel.' : 'A board keeps cards in columns, from to do to done.'}
          action={<button className="sp-btn sp-btn--primary" onClick={() => dialogs.newBoard()}><PlusIcon size={16} />New board</button>} />}
      </div>
    );
  }

  const doneIds = new Set(board.columns.filter((c) => c.done).map((c) => c.id));
  const doneCount = all.filter((c) => doneIds.has(c.status)).length;
  const filtered = !!(person || highOnly || tag || q);
  const run = async (f: () => Promise<unknown>) => {
    setError('');
    try { await f(); } catch (e) { setError(errorMessage(e)); cards.reload(); }
  };

  const drop = (status: string, before: string | null) => {
    const id = dragged.current;
    dragged.current = null;
    setDropTarget(null);
    if (!id || id === before) return;
    // optimistic: move it locally, then persist
    const moving = all.find((c) => c.id === id);
    if (moving) {
      const rest = all.filter((c) => c.id !== id);
      const at = before ? rest.findIndex((c) => c.id === before) : -1;
      const moved = { ...moving, status };
      cards.setData(at < 0 ? [...rest, moved] : [...rest.slice(0, at), moved, ...rest.slice(at)]);
    }
    void run(async () => { await api.moveCard(vault.id, boardId, id, status, before); cards.reload(); ws.reload(); });
  };

  const create = (status: string, title: string) => run(async () => {
    await api.saveCard(vault.id, { board: boardId, title, status, assignee: me, due: '', priority: '', tags: tag ? [tag] : [], body: '' }, null);
    cards.reload();
    ws.reload();
  });

  const closeCard = () => {
    setSelectedId(null);
    if (cardId) go({ kind: 'board', boardId }, true);
  };
  const selected = selectedId ? all.find((c) => c.id === selectedId) : undefined;
  const mineCount = all.filter((c) => c.assignee === me).length;

  return (
    <div className="board-screen">
      <PageHeader title={board.name} text={board.description} actions={<>
        <div className="board-progress"><ProgressBar label="Done" done={doneCount} total={all.length} /></div>
        <button className="sp-btn sp-btn--secondary" onClick={dialogs.team}><TeamIcon size={16} />Team</button>
        <button className="sp-icon-btn" onClick={onOpenSettings} aria-label="Board settings" title="Board settings"><SettingsIcon size={16} /></button>
      </>} />

      <div className="toolbar" role="group" aria-label="Filters">
        <label className="sp-search">
          <SearchIcon size={16} />
          <input placeholder="Filter cards" aria-label="Filter cards" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <PillNav label="Assignee" value={person} onChange={setPerson} options={[
          { value: '', label: 'Everyone', count: all.length },
          ...(me ? [{ value: me, label: 'Mine', count: mineCount }] : []),
          ...others.map((n) => ({ value: n, label: firstName(n), icon: <Avatar name={n} size="sm" />, title: n, count: all.filter((c) => c.assignee === n).length }))
        ]} />
        <button className="sp-chip" aria-pressed={highOnly} onClick={() => setHighOnly(!highOnly)}><FlagIcon size={14} />High priority</button>
        {allTags.length > 0 && (
          <select className={'sp-chip chip-select' + (tag ? ' is-on' : '')} aria-label="Filter by tag" value={tag} onChange={(e) => setTag(e.target.value)}>
            <option value="">Any tag</option>
            {allTags.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        )}
        <AnimatePresence>
          {filtered && (
            <motion.span className="sp-muted small" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              Showing {visible.length} of {all.length} · <button className="link" onClick={() => { setPerson(''); setHighOnly(false); setTag(''); setQuery(''); }}>Clear</button>
            </motion.span>
          )}
        </AnimatePresence>
      </div>
      {error && <Alert tone="critical">{error}</Alert>}

      <div className="sp-kanban columns">
        {board.columns.map((column, i) => {
          const list = visible.filter((c) => c.status === column.id);
          const over = dropTarget?.column === column.id;
          return (
            <section key={column.id} className={'sp-column column' + (column.tone ? ` is-${column.tone}` : '') + (over ? ' drop-over' : '')}
              onDragOver={(e) => { e.preventDefault(); if (!over || dropTarget?.before !== null) setDropTarget({ column: column.id, before: null }); }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropTarget(null); }}
              onDrop={(e) => { e.preventDefault(); drop(column.id, null); }}>
              <header className="sp-column__head">
                <ColumnIcon column={column} index={i} />
                <h2 className="ellipsis">{column.name}</h2>
                <span className="sp-count">{list.length}</span>
                <button className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" aria-label={`Add card to ${column.name}`} title="Add card" onClick={() => setAdding(column.id)}><PlusIcon size={14} /></button>
              </header>
              <div className="column-body">
                <AnimatePresence initial={false}>
                  {list.map((c) => (
                    <CardTile key={c.id} card={c} done={!!column.done} selected={c.id === selectedId} activeTag={tag}
                      dropBefore={over && dropTarget?.before === c.id}
                      onOpen={() => setSelectedId(c.id)} onTag={(t) => setTag(tag === t ? '' : t)}
                      onDragStart={() => { dragged.current = c.id; }} onDragEnd={() => { dragged.current = null; setDropTarget(null); }}
                      onDragOver={() => setDropTarget({ column: column.id, before: c.id })} onDrop={() => drop(column.id, c.id)} />
                  ))}
                </AnimatePresence>
                {over && dropTarget?.before === null && <motion.div layout className="drop-line" />}
                {list.length === 0 && !over && <p className="column-empty">{filtered ? 'No matching cards' : 'Drop cards here'}</p>}
                {adding === column.id
                  ? <InlineAdd onAdd={(t) => void create(column.id, t)} onClose={() => setAdding(null)} />
                  : <button className="sp-btn sp-btn--ghost sp-btn--sm add-card" onClick={() => setAdding(column.id)}><PlusIcon size={14} />Add card</button>}
              </div>
            </section>
          );
        })}
      </div>

      <AnimatePresence>
        {selected && (
          <CardDialog key={selected.id} card={selected} board={board} tags={allTags}
            onClose={closeCard} onSaved={() => { cards.reload(); ws.reload(); }} />
        )}
      </AnimatePresence>
    </div>
  );
}

function CardTile({ card, done, selected, activeTag, dropBefore, onOpen, onTag, onDragStart, onDragEnd, onDragOver, onDrop }: {
  card: Card; done: boolean; selected: boolean; activeTag: string; dropBefore: boolean;
  onOpen: () => void; onTag: (t: string) => void; onDragStart: () => void; onDragEnd: () => void; onDragOver: () => void; onDrop: () => void;
}) {
  const progress = checklistProgress(card.body);
  return (
    <motion.div layout="position" transition={spring} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}>
      {dropBefore && <motion.div layout className="drop-line" />}
      <article className={'sp-task card-tile' + (selected ? ' selected' : '') + (done ? ' done' : '')} draggable tabIndex={0}
        onClick={onOpen} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(); }}
        onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; onDragStart(); }} onDragEnd={onDragEnd}
        onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); onDragOver(); }}
        onDrop={(e) => { e.preventDefault(); e.stopPropagation(); onDrop(); }}>
        {((card.priority === 'high' && !done) || card.tags.length > 0) && (
          <div className="sp-task__top">
            {card.priority === 'high' && !done && <span className="sp-status sp-status--critical"><FlagIcon size={14} />High</span>}
            {card.tags.map((t) => <button key={t} className={'sp-tag tag-btn sp-tag--' + toneOf(t)} aria-pressed={t === activeTag} title={`Filter by ${t}`} onClick={(e) => { e.stopPropagation(); onTag(t); }}>{t}</button>)}
          </div>
        )}
        <h3 className="sp-task__title">{card.title || 'Untitled card'}</h3>
        {progress.total > 0 && <ProgressBar label="Checklist" done={progress.done} total={progress.total} />}
        <footer className="sp-task__foot">
          <Avatar name={card.assignee} size="sm" />
          <span className="grow" />
          {card.due && <DueBadge due={card.due} done={done} />}
        </footer>
      </article>
    </motion.div>
  );
}

function InlineAdd({ onAdd, onClose }: { onAdd: (title: string) => void; onClose: () => void }) {
  const [title, setTitle] = useState('');
  return (
    <motion.form className="inline-add" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={spring}
      onSubmit={(e) => { e.preventDefault(); if (title.trim()) { onAdd(title.trim()); setTitle(''); } }}>
      <textarea autoFocus rows={2} aria-label="Card title" placeholder="Card title, then Enter" value={title} onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (title.trim()) { onAdd(title.trim()); setTitle(''); } }
          if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
        }}
        onBlur={() => !title.trim() && onClose()} />
      <div className="row end">
        <button type="button" className="sp-btn sp-btn--ghost sp-btn--sm" onClick={onClose}>Cancel</button>
        <button type="submit" className="sp-btn sp-btn--primary sp-btn--sm" disabled={!title.trim()}>Add card</button>
      </div>
    </motion.form>
  );
}

