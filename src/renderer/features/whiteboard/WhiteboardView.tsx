import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { api, errorMessage } from '../../lib/api';
import { useWindowKey } from '../../lib/hooks';
import { shortcut } from '../../lib/platform';
import { useWorkspace } from '../../app/workspace';
import { useToast } from '../../components/Toast';
import { Alert } from '../../components/Alert';
import { PageHeader } from '../../components/PageHeader';
import { ToneButton } from '../../components/ToneButton';
import { ArrowToolIcon, CircleIcon, CopyIcon, DownloadIcon, FitIcon, FlatIcon, ImageIcon, NoteIcon, PlusIcon, RedoIcon, SelectIcon, SettingsIcon, SquareIcon, TrashIcon, UndoIcon } from '../../components/Icons';
import { useWhiteboard } from './useWhiteboard';
import { ArrowOptions } from './ArrowOptions';
import { CLIPBOARD_TYPE, duplicate, parseCopied, pick, type Copied } from './clipboard';
import { drawJpg } from './export-image';
import { DEFAULT_ARROW, arrowShape, bendArrow, boxBetween, inArea, deletion, fit, nearestSide, newElement, resize, styleOf, toCanvas, zoomAt, type Point, type Viewport } from './whiteboard';
import type { ArrowSide, ArrowStyle, Board, WhiteboardElement } from '../../../shared/types';

type Placeable = 'note' | 'rect' | 'ellipse';
type Tool = 'select' | Placeable | 'arrow';

type Gesture =
  | { kind: 'pan'; start: Point; view: Viewport }
  | { kind: 'place'; type: Placeable }
  /** Corners are on the canvas. `base`: what was already selected, kept when Shift is held. */
  | { kind: 'area'; start: Point; from: Point; to: Point; base: string[] }
  | { kind: 'move'; start: Point; ids: string[]; dx: number; dy: number }
  | { kind: 'resize' | 'bend'; start: Point; id: string; dx: number; dy: number }
  | { kind: 'arrow'; from: string; fromSide: ArrowSide; start: Point };

interface Link { from: string; fromSide: ArrowSide; to: Point; over: string; toSide: ArrowSide }

const TOOLS: { id: Tool; name: string; key: string; icon: ReactNode }[] = [
  { id: 'select', name: 'Select and move: drag around things to select them, hold Space to move the canvas', key: 'V', icon: <SelectIcon size={16} /> },
  { id: 'note', name: 'Note', key: 'N', icon: <NoteIcon size={16} /> },
  { id: 'rect', name: 'Rectangle', key: 'R', icon: <SquareIcon size={16} /> },
  { id: 'ellipse', name: 'Ellipse', key: 'O', icon: <CircleIcon size={16} /> },
  { id: 'arrow', name: 'Arrow', key: 'A', icon: <ArrowToolIcon size={16} /> }
];
const DEFAULT_SIZE: Record<Placeable, { w: number; h: number }> = { note: { w: 180, h: 120 }, rect: { w: 180, h: 80 }, ellipse: { w: 160, h: 100 } };
const TYPE_NAME = { note: 'Note', rect: 'Rectangle', ellipse: 'Ellipse', image: 'Image', arrow: 'Arrow' } as const;
const MAX_IMAGE_SIDE = 360;
/** Pointer travel, in screen pixels, before a press becomes a drag. */
const DRAG_THRESHOLD = 3;
/** How far a copy is from the original. */
const COPY_OFFSET = 24;
/** An arrow pulled back to less than this from its own shape returns to it. */
const BEND_SNAP = 8;
const NUDGE: Record<string, Point> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };

const isTyping = (target: EventTarget | null) => target instanceof Element && !!target.closest('input, textarea, select, [contenteditable="true"]');
const dialogOpen = () => !!document.querySelector('[role="dialog"], [role="menu"]');

export function WhiteboardView({ board, onOpenSettings }: { board: Board; onOpenSettings: () => void }) {
  const { vault, tick } = useWorkspace();
  const toast = useToast();
  const wb = useWhiteboard(vault.id, board.id, tick);
  const canvas = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<Viewport | null>(null);
  const [tool, setTool] = useState<Tool>('select');
  const [selection, setSelection] = useState<string[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [gesture, setGesture] = useState<Gesture | null>(null);
  /** An arrow on its way: where it starts, where the pointer is, and the element and side it would reach. */
  const [link, setLink] = useState<Link | null>(null);
  const [arrowStyle, setArrowStyle] = useState<ArrowStyle>(DEFAULT_ARROW);
  const layer = useRef<HTMLDivElement>(null);
  /** What was last pasted and how many times, so each copy lands beside the one before. */
  const pasted = useRef({ raw: '', times: 0 });
  const [exporting, setExporting] = useState(false);
  /** Space is held: dragging moves the canvas, wherever it starts. */
  const [spaceHeld, setSpaceHeld] = useState(false);
  const pressed = useRef(false);
  const dragging = useRef(false);

  const all = wb.elements ?? [];
  const selected = all.filter((e) => selection.includes(e.id));
  const selectedArrows = selected.filter((e) => e.type === 'arrow');
  const currentStyle: ArrowStyle = styleOf(selectedArrows[0] ?? arrowStyle);
  const at: Viewport = view ?? { x: 0, y: 0, zoom: 1 };

  const bend = (arrow: WhiteboardElement, dx: number, dy: number, snap?: number) => {
    const from = all.find((e) => e.id === arrow.from);
    const to = all.find((e) => e.id === arrow.to);
    return from && to ? bendArrow(arrow, from, to, dx, dy, snap) : arrow;
  };

  // what is being dragged is drawn where it is going, and saved when it is dropped
  const dragged = (e: WhiteboardElement, g: Gesture | null): WhiteboardElement => {
    if (g?.kind === 'move' && g.ids.includes(e.id) && e.type !== 'arrow') return { ...e, x: Math.round(e.x + g.dx), y: Math.round(e.y + g.dy) };
    if (g?.kind === 'bend' && g.id === e.id) return bend(e, g.dx, g.dy, BEND_SNAP);
    return g?.kind === 'resize' && g.id === e.id ? resize(e, g.dx, g.dy) : e;
  };
  const shown = all.map((e) => dragged(e, gesture));
  const find = (id: string) => shown.find((e) => e.id === id);

  const fitAll = () => { const c = canvas.current; if (c) setView(fit(all, c.clientWidth, c.clientHeight)); };
  const loaded = wb.elements !== null;
  useLayoutEffect(() => { if (loaded) fitAll(); }, [loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Pointer position relative to the canvas, in screen pixels. */
  const local = (e: { clientX: number; clientY: number }): Point => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const middle = (): Point => ({ x: canvas.current!.clientWidth / 2, y: canvas.current!.clientHeight / 2 });

  // React listens to wheel passively, which would let the page scroll or zoom too
  useEffect(() => {
    const c = canvas.current!;
    const onWheel = (e: WheelEvent) => {
      if (e.target instanceof HTMLTextAreaElement && !e.ctrlKey && !e.metaKey && e.target.scrollHeight > e.target.clientHeight) return;
      e.preventDefault();
      const p = local(e);
      if (e.ctrlKey || e.metaKey) setView((v) => v && zoomAt(v, p, v.zoom * Math.exp(-Math.max(-30, Math.min(30, e.deltaY)) * 0.01)));
      else setView((v) => v && { ...v, x: v.x - (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX), y: v.y - (e.shiftKey && !e.deltaX ? 0 : e.deltaY) });
    };
    c.addEventListener('wheel', onWheel, { passive: false });
    return () => c.removeEventListener('wheel', onWheel);
  }, []);

  // ---------- Changes

  const place = (type: Placeable, p: Point) => {
    const { w, h } = DEFAULT_SIZE[type];
    const element = newElement(type, { x: Math.round(p.x - w / 2), y: Math.round(p.y - h / 2), w, h, z: wb.nextZ(), tone: type === 'note' ? 'sand' : '' });
    void wb.commit([{ before: null, after: element }]);
    setTool('select');
    setSelection([element.id]);
    setEditing(element.id);
  };

  const connect = (from: string, to: string, fromSide: ArrowSide = '', toSide: ArrowSide = '') => {
    const arrow = newElement('arrow', { z: wb.nextZ(), from, to, fromSide, toSide, ...arrowStyle });
    void wb.commit([{ before: null, after: arrow }]);
    setTool('select');
    setLink(null);
    setSelection([arrow.id]);
  };

  const styleArrows = (change: Partial<ArrowStyle>) => {
    setArrowStyle({ ...currentStyle, ...change }); // the next arrow starts like this one
    void wb.commit(selectedArrows.map((e) => ({ before: e, after: {
      ...e, ...change,
      // each path bends in its own way
      ...(change.route && change.route !== e.route ? { bendX: 0, bendY: 0 } : {})
    } })));
  };

  const exportJpg = async () => {
    setExporting(true);
    setEditing(null);
    try {
      // text that was being written is drawn once its editor is gone
      await new Promise((done) => setTimeout(done, 100));
      const { bytes, missing } = await drawJpg(layer.current!, at.zoom, (name) => api.readWhiteboardImage(vault.id, board.id, name));
      if (!(await api.exportJpg(board.name, bytes))) return;
      if (missing) toast(`Saved as JPG without ${missing === 1 ? 'one image that' : `${missing} images that`} could not be read.`, 'error');
      else toast('Saved as JPG');
    } catch (e) {
      toast(`Not exported: ${errorMessage(e)}`, 'error');
    } finally {
      setExporting(false);
    }
  };

  const remove = () => {
    void wb.commit(deletion(all, selection));
    setSelection([]);
    canvas.current?.focus();
  };

  const addImages = async (files: Iterable<File>, screen: Point) => {
    try {
      let shift = 0;
      for (const file of files) {
        if (!file.type.startsWith('image/')) continue;
        const bytes = new Uint8Array(await file.arrayBuffer());
        const bitmap = await createImageBitmap(file);
        const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
        const w = Math.max(40, Math.round(bitmap.width * scale));
        const h = Math.max(40, Math.round(bitmap.height * scale));
        bitmap.close();
        const image = await api.saveWhiteboardImage(vault.id, board.id, file.type.split('/')[1], bytes);
        const p = toCanvas(at, screen);
        const element = newElement('image', { x: Math.round(p.x - w / 2) + shift, y: Math.round(p.y - h / 2) + shift, w, h, z: wb.nextZ(), image });
        void wb.commit([{ before: null, after: element }]);
        setSelection([element.id]);
        shift += 24;
      }
    } catch (e) {
      wb.fail(e);
    }
  };

  const addCopies = (elements: WhiteboardElement[], dx: number, dy: number) => {
    const copies = duplicate(elements, dx, dy, wb.nextZ());
    if (!copies.length) return;
    void wb.commit(copies.map((after) => ({ before: null, after })));
    setTool('select');
    setLink(null);
    setSelection(copies.map((e) => e.id));
  };
  const duplicateSelection = () => addCopies(pick(all, selection), COPY_OFFSET, COPY_OFFSET);

  const pasteCopied = async (raw: string, copied: Copied) => {
    const again = pasted.current.raw === raw ? pasted.current.times + 1 : 1;
    pasted.current = { raw, times: again };
    const here = copied.vault === vault.id && copied.board === board.id;
    const boxes = copied.elements.filter((e) => e.type !== 'arrow');
    const left = Math.min(...boxes.map((e) => e.x));
    const top = Math.min(...boxes.map((e) => e.y));
    const right = Math.max(...boxes.map((e) => e.x + e.w));
    const bottom = Math.max(...boxes.map((e) => e.y + e.h));
    let shift = { x: COPY_OFFSET * again, y: COPY_OFFSET * again };
    // next to the original when it is on screen, otherwise in the middle of what is
    const from = toCanvas(at, { x: 0, y: 0 });
    const to = toCanvas(at, { x: canvas.current!.clientWidth, y: canvas.current!.clientHeight });
    const visible = here && right + shift.x > from.x && left + shift.x < to.x && bottom + shift.y > from.y && top + shift.y < to.y;
    if (!visible) {
      const m = toCanvas(at, middle());
      shift = { x: m.x - (left + right) / 2 + COPY_OFFSET * (again - 1), y: m.y - (top + bottom) / 2 + COPY_OFFSET * (again - 1) };
    }
    try {
      // images are files of the board they were copied from
      const elements = here ? copied.elements : await Promise.all(copied.elements.map(async (e) => (e.type !== 'image' ? e : {
        ...e, image: await api.saveWhiteboardImage(vault.id, board.id, e.image.split('.').pop()!.toLowerCase(), await api.readWhiteboardImage(copied.vault, copied.board, e.image))
      })));
      addCopies(elements, shift.x, shift.y);
    } catch (e) {
      toast(`Not pasted: ${errorMessage(e)}`, 'error');
    }
  };

  const pickTool = (next: Tool) => {
    setLink(null);
    // with two elements selected, the arrow tool joins them: a way to connect without dragging
    const ends = selected.filter((e) => e.type !== 'arrow');
    if (next === 'arrow' && ends.length === 2) {
      const [from, to] = selection.filter((id) => ends.some((e) => e.id === id));
      connect(from, to);
    } else setTool(next);
  };

  // ---------- Pointer

  /** The element (not an arrow) under a point of the window. */
  const boxAt = (e: { clientX: number; clientY: number }) => {
    const id = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-element]')?.dataset.element;
    const box = id ? find(id) : undefined;
    return box && box.type !== 'arrow' ? box : undefined;
  };
  const follow = (from: string, fromSide: ArrowSide, e: { clientX: number; clientY: number }): Link => {
    const to = toCanvas(at, local(e));
    const box = boxAt(e);
    const reached = box && box.id !== from ? box : undefined;
    const next: Link = { from, fromSide, to, over: reached?.id ?? '', toSide: reached ? nearestSide(reached, to) : '' };
    setLink(next);
    return next;
  };

  const selectArea = (area: Extract<Gesture, { kind: 'area' }>, e: { clientX: number; clientY: number }) => {
    const to = toCanvas(at, local(e));
    setGesture({ ...area, to });
    setSelection([...new Set([...area.base, ...inArea(all, boxBetween(area.from, to))])]);
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!view || (e.button !== 0 && e.button !== 1) || isTyping(e.target)) return;
    pressed.current = true;
    dragging.current = false;
    const start = { x: e.clientX, y: e.clientY };
    const target = e.target as Element;
    const id = target.closest<HTMLElement>('[data-element]')?.dataset.element;
    const element = id ? find(id) : undefined;
    if (e.button === 1 || spaceHeld) { e.preventDefault(); setGesture({ kind: 'pan', start, view }); return; }
    // an arrow starts at a connection dot, or anywhere on an element with the arrow tool; it can be dragged or clicked
    if (tool === 'arrow' || target.closest('[data-connect]')) {
      if (!element || element.type === 'arrow') setLink(null);
      else if (link && link.from !== element.id) connect(link.from, element.id, link.fromSide, nearestSide(element, toCanvas(view, local(e))));
      else setGesture({ kind: 'arrow', from: element.id, fromSide: startSide(element, target, toCanvas(view, local(e))), start });
      return;
    }
    if (tool !== 'select') { setGesture({ kind: 'place', type: tool }); return; }
    if (!element) {
      const base = e.shiftKey ? selection : [];
      setSelection(base);
      const from = toCanvas(view, local(e));
      // a finger has no wheel to move the canvas with
      setGesture(e.pointerType === 'touch' ? { kind: 'pan', start, view } : { kind: 'area', start, from, to: from, base });
      return;
    }
    if (target.closest('[data-resize]')) { setGesture({ kind: 'resize', start, id: element.id, dx: 0, dy: 0 }); return; }
    if (e.shiftKey) {
      setSelection(selection.includes(element.id) ? selection.filter((x) => x !== element.id) : [...selection, element.id]);
      return;
    }
    const ids = selection.includes(element.id) ? selection : [element.id];
    setSelection(ids);
    if (element.type !== 'arrow') setGesture({ kind: 'move', start, ids, dx: 0, dy: 0 });
    else if (ids.length === 1) setGesture({ kind: 'bend', start, id: element.id, dx: 0, dy: 0 });
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!gesture && link) follow(link.from, link.fromSide, e);
    if (!gesture || gesture.kind === 'place') return;
    if (!dragging.current) {
      if ('start' in gesture && Math.hypot(e.clientX - gesture.start.x, e.clientY - gesture.start.y) < DRAG_THRESHOLD) return;
      dragging.current = true;
      wb.hold(true);
      // only now: capturing on press would send the double click to the canvas instead of the element
      canvas.current?.setPointerCapture(e.pointerId);
    }
    if (gesture.kind === 'arrow') { follow(gesture.from, gesture.fromSide, e); return; }
    if (gesture.kind === 'area') { selectArea(gesture, e); return; }
    const dx = e.clientX - gesture.start.x;
    const dy = e.clientY - gesture.start.y;
    if (gesture.kind === 'pan') setView({ ...gesture.view, x: gesture.view.x + dx, y: gesture.view.y + dy });
    else setGesture({ ...gesture, dx: dx / at.zoom, dy: dy / at.zoom });
  };

  const endGesture = () => {
    pressed.current = false;
    dragging.current = false;
    setGesture(null);
    wb.hold(false);
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (gesture?.kind === 'area' && dragging.current) selectArea(gesture, e);
    if (gesture?.kind === 'place') place(gesture.type, toCanvas(at, local(e)));
    else if (gesture?.kind === 'arrow') {
      const end = follow(gesture.from, gesture.fromSide, e);
      // a click: the arrow follows the pointer until the second click
      if (!dragging.current) setTool('arrow');
      else if (end.over) connect(end.from, end.over, end.fromSide, end.toSide);
      else setLink(null);
    } else if (dragging.current && gesture && 'dx' in gesture) {
      // from where it is dropped: the last move may not have been drawn yet
      const last = { ...gesture, dx: (e.clientX - gesture.start.x) / at.zoom, dy: (e.clientY - gesture.start.y) / at.zoom };
      void wb.commit(all.map((x) => ({ before: x, after: dragged(x, last) })));
    }
    endGesture();
  };

  // ---------- Keyboard and clipboard

  useWindowKey((e) => {
    if (isTyping(e.target) || dialogOpen()) return;
    const key = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (key === 'z') { e.preventDefault(); if (e.shiftKey) wb.redo(); else wb.undo(); }
      else if (key === 'y') { e.preventDefault(); wb.redo(); }
      else if (key === 'd' && selection.length) { e.preventDefault(); duplicateSelection(); }
      else if (key === 'a') { e.preventDefault(); setSelection(all.map((x) => x.id)); }
      return;
    }
    if (e.altKey) return;
    if (e.key === ' ' && !e.shiftKey && (e.target === document.body || canvas.current?.contains(e.target as Node))) { e.preventDefault(); setSpaceHeld(true); return; }
    if (e.key === 'Escape') {
      if (gesture) endGesture();
      setTool('select');
      setLink(null);
      setSelection([]);
      return;
    }
    const picked = TOOLS.find((t) => t.key.toLowerCase() === key);
    if (picked && !e.shiftKey) { pickTool(picked.id); return; }
    // the rest acts on the selection, so buttons keep their own keys
    if (e.target !== document.body && !canvas.current?.contains(e.target as Node)) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && selection.length) { e.preventDefault(); remove(); }
    else if (NUDGE[e.key] && selection.length) {
      e.preventDefault();
      const step = e.shiftKey ? 1 : 10;
      const { x, y } = NUDGE[e.key];
      if (selected.length === 1 && selected[0].type === 'arrow') {
        void wb.commit([{ before: selected[0], after: bend(selected[0], x * step, y * step) }], `bend:${selected[0].id}`);
        return;
      }
      const moved = selected.filter((s) => s.type !== 'arrow');
      void wb.commit(moved.map((s) => ({ before: s, after: { ...s, x: s.x + x * step, y: s.y + y * step } })), `nudge:${moved.map((s) => s.id).join()}`);
    }
  });

  useEffect(() => {
    if (!spaceHeld) return;
    const release = (e: Event) => { if (!(e instanceof KeyboardEvent) || e.key === ' ') setSpaceHeld(false); };
    window.addEventListener('keyup', release);
    window.addEventListener('blur', release);
    return () => { window.removeEventListener('keyup', release); window.removeEventListener('blur', release); };
  }, [spaceHeld]);

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      // a tool plus Enter places in the middle, for people who do not use a pointer
      if (tool !== 'select' && tool !== 'arrow') place(tool, toCanvas(at, middle()));
      else if (selected.length === 1 && canEdit(selected[0])) setEditing(selected[0].id);
    } else if (e.key === ' ' && e.shiftKey) {
      e.preventDefault();
      const id = (e.target as HTMLElement).dataset.element;
      if (id) setSelection(selection.includes(id) ? selection.filter((x) => x !== id) : [...selection, id]);
    }
  };

  const copy = useRef<(e: ClipboardEvent) => void>(() => undefined);
  copy.current = (e) => {
    if (isTyping(e.target) || dialogOpen() || !e.clipboardData || !(window.getSelection()?.isCollapsed ?? true)) return;
    const elements = pick(all, selection);
    if (!elements.length) return;
    e.preventDefault();
    e.clipboardData.setData(CLIPBOARD_TYPE, JSON.stringify({ vault: vault.id, board: board.id, elements } satisfies Copied));
    e.clipboardData.setData('text/plain', elements.map((x) => x.text).filter(Boolean).join('\n\n'));
    // a cut leaves its place empty, so the first paste goes back there
    pasted.current = { raw: e.clipboardData.getData(CLIPBOARD_TYPE), times: e.type === 'cut' ? -1 : 0 };
    if (e.type === 'cut') remove();
  };
  const paste = useRef<(e: ClipboardEvent) => void>(() => undefined);
  paste.current = (e) => {
    if (isTyping(e.target) || dialogOpen() || !e.clipboardData) return;
    const raw = e.clipboardData.getData(CLIPBOARD_TYPE);
    const copied = raw ? parseCopied(raw) : null;
    if (copied) { e.preventDefault(); void pasteCopied(raw, copied); return; }
    if (!e.clipboardData.files.length) return;
    e.preventDefault();
    void addImages([...e.clipboardData.files], middle());
  };
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => paste.current(e);
    const onCopy = (e: ClipboardEvent) => copy.current(e);
    window.addEventListener('paste', onPaste);
    window.addEventListener('copy', onCopy);
    window.addEventListener('cut', onCopy);
    return () => {
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('copy', onCopy);
      window.removeEventListener('cut', onCopy);
    };
  }, []);

  // ---------- Drawing

  const boxes = shown.filter((e) => e.type !== 'arrow');
  const arrows = shown.filter((e) => e.type === 'arrow').map((e) => ({ e, from: find(e.from), to: find(e.to) }));
  const bending = tool === 'select' && !link && selection.length === 1 ? arrows.find((a) => a.e.id === selection[0]) : undefined;
  const handle = bending?.from && bending.to && arrowShape(bending.from, bending.to, bending.e).handle;
  const area = gesture?.kind === 'area' ? boxBetween(gesture.from, gesture.to) : null;
  const drawingFrom = link ? find(link.from) : undefined;
  const drawingTo = link && (find(link.over) ?? link.to);
  const coloured = selected.filter((e) => e.type === 'note' || e.type === 'rect' || e.type === 'ellipse');
  const zoomBy = (factor: number) => setView(zoomAt(at, middle(), at.zoom * factor));

  return (
    <div className="board-screen">
      <PageHeader title={board.name} text={board.description}
        actions={<>
          <button className="sp-icon-btn" onClick={() => void exportJpg()} disabled={exporting || !boxes.length} aria-label="Export as JPG" title="Export as JPG"><DownloadIcon size={16} /></button>
          <button className="sp-icon-btn" onClick={onOpenSettings} aria-label="Board settings" title="Board settings"><SettingsIcon size={16} /></button>
        </>} />
      {wb.error && <Alert tone="critical">{wb.error}</Alert>}

      <div className="wb">
        <div ref={canvas} className={`wb-canvas tool-${tool}` + (gesture?.kind === 'pan' ? ' is-panning' : spaceHeld ? ' can-pan' : '') + (link ? ' is-linking' : '')} tabIndex={0} role="group" aria-label={`Whiteboard ${board.name}`}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => { setLink(null); endGesture(); }} onKeyDown={onKeyDown}
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void addImages([...e.dataTransfer.files], local(e)); }}>
          <div ref={layer} className="wb-layer" style={{ transform: `translate(${at.x}px, ${at.y}px) scale(${at.zoom})`, visibility: view ? undefined : 'hidden' }}>
            <svg className="wb-arrows" width="1" height="1">
              {arrows.map(({ e, from, to }) => from && to && (
                <g key={e.id} data-element={e.id} className={selection.includes(e.id) ? 'is-selected' : ''} tabIndex={0} role="img" aria-label={`Arrow from ${describe(from)} to ${describe(to)}`}
                  onFocus={() => { if (!pressed.current) setSelection([e.id]); }}>
                  <Arrow from={from} to={to} style={e} />
                </g>
              ))}
              {drawingFrom && drawingTo && <g className="is-drawing"><Arrow from={drawingFrom} to={drawingTo} style={{ ...arrowStyle, fromSide: link?.fromSide, toSide: link?.toSide }} /></g>}
            </svg>
            {boxes.map((e) => (
              <div key={e.id} data-element={e.id} data-image={e.image || undefined} tabIndex={0} role="group" aria-label={describe(e)}
                className={`wb-el is-${e.type}` + (e.tone ? ` tone-${e.tone}` : '') + (selection.includes(e.id) ? ' is-selected' : '') + (link?.over === e.id ? ' is-target' : '')}
                style={{ left: e.x, top: e.y, width: e.w, ...(editing === e.id ? { minHeight: e.h } : { height: e.h }) }}
                onFocus={(ev) => { if (!pressed.current && ev.target === ev.currentTarget && !selection.includes(e.id)) setSelection([e.id]); }}
                onDoubleClick={() => { if (canEdit(e)) { setSelection([e.id]); setEditing(e.id); } }}>
                {e.type === 'image'
                  ? <img src={`vault://${vault.id}/Boards/${board.id}/_attachments/${encodeURIComponent(e.image)}`} alt="" draggable={false} />
                  : editing === e.id
                    ? <TextEditor element={e} onSave={wb.commitText} onClose={(refocus) => { setEditing((id) => (id === e.id ? null : id)); if (refocus) canvas.current?.focus(); }} />
                    : <p>{e.text}</p>}
                {selection.length === 1 && selection[0] === e.id && editing !== e.id && <span className="wb-resize" data-resize />}
                {(tool === 'select' || tool === 'arrow') && (!gesture || link) && editing !== e.id && SIDES.map((side) => {
                  const lit = link && (link.from === e.id ? link.fromSide === side : link.over === e.id && link.toSide === side);
                  return <span key={side} className={`wb-connect at-${side}` + (lit ? ' is-lit' : '')} data-connect={side} title={link ? undefined : 'Drag to another element, or click, to draw an arrow'} />;
                })}
              </div>
            ))}
            {area && <div className="wb-area" style={{ left: area.x, top: area.y, width: area.w, height: area.h, borderWidth: 1 / at.zoom }} />}
            {bending && handle && <span className="wb-bend" data-element={bending.e.id} style={{ left: handle.x, top: handle.y }} title="Drag to change the shape. Double-click to go back."
              onDoubleClick={() => void wb.commit([{ before: bending.e, after: { ...bending.e, bendX: 0, bendY: 0 } }])} />}
          </div>
          {wb.elements?.length === 0 && !editing && <p className="wb-empty">Pick a note or a shape above and click here, or paste an image.</p>}
        </div>

        <div className="wb-bar wb-tools" role="toolbar" aria-label="Whiteboard tools">
          {TOOLS.map((t) => (
            <button key={t.id} className={'sp-icon-btn sp-icon-btn--sm ' + (tool === t.id ? 'sp-icon-btn--dark' : 'sp-icon-btn--ghost')} aria-pressed={tool === t.id} aria-label={t.name} title={`${t.name} (${t.key})`} onClick={() => pickTool(t.id)}>{t.icon}</button>
          ))}
          <BarButton label="Image" onClick={() => picker.current?.click()}><ImageIcon size={16} /></BarButton>
          <input ref={picker} type="file" accept="image/png,image/jpeg,image/gif,image/webp" multiple hidden onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; void addImages(files, middle()); }} />
          <span className="wb-sep" />
          <BarButton label="Undo" hint={shortcut('mod+Z')} disabled={!wb.canUndo} onClick={wb.undo}><UndoIcon size={16} /></BarButton>
          <BarButton label="Redo" hint={shortcut('mod+shift+Z')} disabled={!wb.canRedo} onClick={wb.redo}><RedoIcon size={16} /></BarButton>
          {selected.length > 0 && <>
            <span className="wb-sep" />
            {coloured.length > 0 && <ToneButton name={coloured.length === 1 ? TYPE_NAME[coloured[0].type].toLowerCase() : 'the selection'} tone={coloured[0].tone || undefined}
              onChange={(tone) => void wb.commit(coloured.map((e) => ({ before: e, after: { ...e, tone: tone ?? '' } })))} />}
            {selected.length > selectedArrows.length && <BarButton label="Duplicate" hint={shortcut('mod+D')} onClick={duplicateSelection}><CopyIcon size={16} /></BarButton>}
            <BarButton label="Delete" onClick={remove}><TrashIcon size={16} /></BarButton>
          </>}
        </div>

        {(tool === 'arrow' || link || selectedArrows.length > 0) && (
          <div className="wb-options">
            <ArrowOptions value={currentStyle} onChange={styleArrows} />
            {(tool === 'arrow' || link) && (
              <p className="wb-hint" role="status">{boxes.length < 2 ? 'An arrow joins two elements. Add two notes or shapes first.'
                : link ? 'Now pick the element it points to. Esc cancels.' : 'Drag from one element to another, or click one and then the other.'}</p>
            )}
          </div>
        )}

        <div className="wb-bar wb-zoom" role="toolbar" aria-label="Zoom">
          <BarButton label="Zoom out" onClick={() => zoomBy(1 / 1.25)}><FlatIcon size={16} /></BarButton>
          <button className="wb-zoom-value" title="Back to 100%" aria-label={`Zoom ${Math.round(at.zoom * 100)}%, back to 100%`} onClick={() => setView(zoomAt(at, middle(), 1))}>{Math.round(at.zoom * 100)}%</button>
          <BarButton label="Zoom in" onClick={() => zoomBy(1.25)}><PlusIcon size={16} /></BarButton>
          <BarButton label="Show everything" onClick={fitAll}><FitIcon size={16} /></BarButton>
        </div>
      </div>
    </div>
  );
}

/** Side an arrow starts from: the dot that was pressed, or the closest one. From the middle of the element, whichever suits. */
function startSide(element: WhiteboardElement, target: Element, p: Point): ArrowSide {
  const dot = target.closest<HTMLElement>('[data-connect]')?.dataset.connect;
  if (dot) return dot as ArrowSide;
  const central = Math.abs(p.x - element.x - element.w / 2) < element.w / 5 && Math.abs(p.y - element.y - element.h / 2) < element.h / 5;
  return central ? '' : nearestSide(element, p);
}

const SIDES = ['top', 'right', 'bottom', 'left'] as const;

function Arrow({ from, to, style }: { from: WhiteboardElement; to: WhiteboardElement | Point; style: Parameters<typeof arrowShape>[2] }) {
  const { line, heads } = arrowShape(from, to, style);
  return <>
    <path className="wb-arrow-hit" d={line} />
    <path className={'wb-arrow' + (style.line === 'dashed' ? ' is-dashed' : '')} d={line} />
    {heads && <path className="wb-arrow" d={heads} />}
  </>;
}

const canEdit = (e: WhiteboardElement) => e.type !== 'image' && e.type !== 'arrow';
const describe = (e: WhiteboardElement) => (e.text ? `${TYPE_NAME[e.type]}: ${e.text.slice(0, 80)}` : TYPE_NAME[e.type]);

function BarButton({ label, hint, disabled, onClick, children }: { label: string; hint?: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return <button className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" aria-label={label} title={hint ? `${label} (${hint})` : label} disabled={disabled} onClick={onClick}>{children}</button>;
}

/** Text of an element. Saves shortly after each pause and when it closes; the element grows to hold what was written. */
function TextEditor({ element, onSave, onClose }: {
  element: WhiteboardElement; onSave: (base: WhiteboardElement, after: WhiteboardElement, key: string) => Promise<boolean>; onClose: (refocus: boolean) => void;
}) {
  const [text, setText] = useState(element.text);
  const area = useRef<HTMLTextAreaElement>(null);
  const saved = useRef(element.text);
  const key = useRef(`text:${element.id}:${Date.now()}`);
  const closed = useRef(false);

  const save = () => {
    if (closed.current || text === saved.current) return;
    const base = { ...element, text: saved.current };
    saved.current = text;
    const h = Math.max(element.h, (area.current?.parentElement?.offsetHeight ?? 0));
    void onSave(base, { ...element, text, h }, key.current).then((ok) => { if (!ok) { closed.current = true; onClose(false); } });
  };
  const latest = useRef(save);
  latest.current = save;

  useEffect(() => {
    const timer = setTimeout(() => latest.current(), 800);
    return () => clearTimeout(timer);
  }, [text]);
  useLayoutEffect(() => {
    area.current?.focus();
    area.current?.select();
    // leaving the screen while writing
    return () => latest.current();
  }, []);

  return (
    <textarea ref={area} aria-label="Text" value={text} maxLength={20_000} onChange={(e) => setText(e.target.value)}
      onBlur={() => { save(); onClose(false); }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); e.stopPropagation(); save(); onClose(true); }
      }} />
  );
}
