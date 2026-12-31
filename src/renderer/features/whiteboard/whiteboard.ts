// What a whiteboard does to its elements, without React: changes and their opposite, arrows, and the view onto the canvas.
import type { ArrowSide, ArrowStyle, WhiteboardElement, WhiteboardElementType, WhiteboardOperation } from '../../../shared/types';

export interface Point { x: number; y: number }
export interface Box extends Point { w: number; h: number }
/** Canvas point (0, 0) is at (x, y) on screen, drawn at `zoom`. */
export interface Viewport extends Point { zoom: number }

/** An element before and after. No `before`: it was added. No `after`: it was deleted. */
export interface Change { before: WhiteboardElement | null; after: WhiteboardElement | null }

export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 3;
export const MIN_SIZE = 40;

export const DEFAULT_ARROW: ArrowStyle = { route: 'straight', line: 'solid', heads: 'end' };

/** Only the look of an arrow, without what makes it that arrow (its id and what it connects). */
export const styleOf = ({ route, line, heads }: ArrowStyle): ArrowStyle => ({ route, line, heads });

/** A new element: what is not given is empty. */
export function newElement(type: WhiteboardElementType, fields: Partial<WhiteboardElement>): WhiteboardElement {
  return { id: newId(type), type, x: 0, y: 0, w: MIN_SIZE, h: MIN_SIZE, z: 0, tone: '', text: '', image: '', from: '', to: '', fromSide: '', toSide: '', bendX: 0, bendY: 0, ...DEFAULT_ARROW, ...fields };
}

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

export function newId(type: WhiteboardElementType): string {
  return `${type}-${[...crypto.getRandomValues(new Uint8Array(10))].map((b) => ALPHABET[b % ALPHABET.length]).join('')}`;
}

const FIELDS = ['x', 'y', 'w', 'h', 'z', 'tone', 'text', 'image', 'from', 'to', 'fromSide', 'toSide', 'bendX', 'bendY', 'route', 'line', 'heads'] as const;
type Patch = Partial<Omit<WhiteboardElement, 'id' | 'type'>>;

function difference(before: WhiteboardElement, after: WhiteboardElement): Patch {
  return Object.fromEntries(FIELDS.filter((f) => before[f] !== after[f]).map((f) => [f, after[f]]));
}

export const isChange = ({ before, after }: Change) => !before || !after || Object.keys(difference(before, after)).length > 0;

/** Only the fields that changed are touched, so what a teammate changed meanwhile stays. */
export function applyChanges(elements: WhiteboardElement[], changes: Change[]): WhiteboardElement[] {
  const byId = new Map(elements.map((e) => [e.id, e]));
  for (const { before, after } of changes) {
    if (!after) { if (before) byId.delete(before.id); continue; }
    const current = byId.get(after.id);
    if (!before) byId.set(after.id, after);
    else if (current) byId.set(after.id, { ...current, ...difference(before, after) });
  }
  return [...byId.values()].sort((a, b) => a.z - b.z || a.id.localeCompare(b.id));
}

export const invert = (changes: Change[]): Change[] => changes.map(({ before, after }) => ({ before: after, after: before })).reverse();

export function toOperations(changes: Change[]): WhiteboardOperation[] {
  return changes.filter(isChange).map(({ before, after }): WhiteboardOperation => {
    if (!after) return { op: 'delete', id: before!.id };
    if (!before) return { op: 'create', element: after };
    const patch = difference(before, after);
    return { op: 'patch', id: after.id, patch, ...('text' in patch ? { baseText: before.text } : {}) };
  });
}

/** Deleting something also deletes the arrows that touch it. */
export function deletion(elements: WhiteboardElement[], ids: string[]): Change[] {
  const gone = new Set(ids);
  return elements.filter((e) => gone.has(e.id) || (e.type === 'arrow' && (gone.has(e.from) || gone.has(e.to)))).map((e) => ({ before: e, after: null }));
}

const center = (b: Box): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/** Where the line from the middle of `e` towards `target` leaves its outline, plus a small gap. */
export function edgePoint(e: Box & { type?: WhiteboardElementType }, target: Point, gap = 6): Point {
  const c = center(e);
  const dx = target.x - c.x;
  const dy = target.y - c.y;
  const distance = Math.hypot(dx, dy);
  if (!distance) return c;
  const toEdge = e.type === 'ellipse'
    ? 1 / Math.hypot(dx / (e.w / 2), dy / (e.h / 2))
    : Math.min(dx ? e.w / 2 / Math.abs(dx) : Infinity, dy ? e.h / 2 / Math.abs(dy) : Infinity);
  const t = Math.min(1, toEdge + gap / distance);
  return { x: c.x + dx * t, y: c.y + dy * t };
}

const OUT: Record<Exclude<ArrowSide, ''>, Point> = { top: { x: 0, y: -1 }, right: { x: 1, y: 0 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 } };
const opposite = (d: Point): Point => ({ x: -d.x || 0, y: -d.y || 0 });
const along = (p: Point, d: Point, n: number): Point => ({ x: p.x + d.x * n, y: p.y + d.y * n });
/** Middle of the side of `b` that looks towards `out`, plus a small gap. */
const sidePoint = (b: Box, out: Point, gap = 6): Point => ({ x: b.x + b.w / 2 + out.x * (b.w / 2 + gap), y: b.y + b.h / 2 + out.y * (b.h / 2 + gap) });

/** The side of `b` closest to a point: where an arrow dropped there is attached. */
export function nearestSide(b: Box, p: Point): Exclude<ArrowSide, ''> {
  const dx = (p.x - b.x - b.w / 2) / b.w;
  const dy = (p.y - b.y - b.h / 2) / b.h;
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'bottom' : 'top';
}

interface Elbow { points: Point[]; handle: Point; free: Point }
const FREE: Point = { x: 1, y: 1 };

/**
 * Corners of a line with right angles that leaves `a` towards `da` and reaches `b` from the side `db` looks to.
 * `bend` moves its middle part, which can only go where `free` is not 0.
 */
function elbow(a: Point, da: Point, b: Point, db: Point, bend: Point): Elbow {
  if (da.x === 0) {
    // the same thing lying on its side
    const flip = (p: Point): Point => ({ x: p.y, y: p.x });
    const e = elbow(flip(a), flip(da), flip(b), flip(db), flip(bend));
    return { points: e.points.map(flip), handle: flip(e.handle), free: flip(e.free) };
  }
  const stub = 24;
  const a1 = along(a, da, stub);
  const b1 = along(b, db, stub);
  if (db.x === 0) {
    const direct = da.x * (b.x - a.x) > 0 && db.y * (a.y - b.y) > 0;
    if (direct && !bend.x && !bend.y) return { points: [a, { x: b.x, y: a.y }, b], handle: { x: b.x, y: a.y }, free: FREE };
    const corner = direct ? { x: b.x + bend.x, y: a.y + bend.y } : { x: a1.x + bend.x, y: b1.y + bend.y };
    return { points: [a, { x: corner.x, y: a.y }, corner, { x: b.x, y: corner.y }, b], handle: corner, free: FREE };
  }
  const upright = (x: number): Elbow => ({ points: [a, { x, y: a.y }, { x, y: b.y }, b], handle: { x, y: (a.y + b.y) / 2 }, free: { x: 1, y: 0 } });
  // it never goes behind the side it leaves from or arrives at
  if (da.x === db.x) return upright(da.x > 0 ? Math.max(a1.x, b1.x) + Math.max(0, bend.x) : Math.min(a1.x, b1.x) + Math.min(0, bend.x));
  if (da.x * (b.x - a.x) > 0) {
    const room = Math.max(0, Math.abs(b.x - a.x) / 2 - stub);
    return upright((a.x + b.x) / 2 + Math.min(room, Math.max(-room, bend.x)));
  }
  const y = (a.y + b.y) / 2 + bend.y;
  return { points: [a, a1, { x: a1.x, y }, { x: b1.x, y }, b1, b], handle: { x: (a1.x + b1.x) / 2, y }, free: { x: 0, y: 1 } };
}

type ArrowLook = ArrowStyle & Partial<Pick<WhiteboardElement, 'fromSide' | 'toSide' | 'bendX' | 'bendY'>>;
/** Line and heads are apart, so a dashed line keeps solid heads. `handle` is where the line is pulled from, in the directions that are not 0 in `free`. */
export interface ArrowShape { line: string; heads: string; handle: Point; free: Point }

/** SVG paths of an arrow from one element to another, or to a loose point while it is being drawn. */
export function arrowShape(from: WhiteboardElement, to: WhiteboardElement | Point, style: ArrowLook): ArrowShape {
  const loose = !('w' in to);
  const target: Box = loose ? { ...to, w: 0, h: 0 } : to;
  const c = center(from);
  const d = center(target);
  const bend: Point = { x: style.bendX ?? 0, y: style.bendY ?? 0 };
  /** `next` and `previous`: where the line goes right after `a` and comes from right before `b`. */
  const shape = (line: string, a: Point, next: Point, previous: Point, b: Point, handle: Point, free = FREE): ArrowShape => {
    const head = (p: Point, back: Point) => {
      const angle = Math.atan2(p.y - back.y, p.x - back.x);
      const wing = (turn: number) => at({ x: p.x - 11 * Math.cos(angle + turn), y: p.y - 11 * Math.sin(angle + turn) });
      return `M${wing(0.45)}L${at(p)}L${wing(-0.45)}`;
    };
    return { line, handle, free, heads: (style.heads === 'none' ? '' : head(b, previous)) + (style.heads === 'both' ? head(a, next) : '') };
  };
  const fixedA = style.fromSide ? OUT[style.fromSide] : null;
  const fixedB = style.toSide && !loose ? OUT[style.toSide] : null;

  if (style.route === 'straight') {
    const endB = fixedB ? sidePoint(target, fixedB) : d;
    const a = fixedA ? sidePoint(from, fixedA) : edgePoint(from, endB);
    const b = loose || fixedB ? endB : edgePoint(to, fixedA ? a : c);
    const handle = along({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, bend, 1);
    if (!bend.x && !bend.y) return shape(`M${at(a)}L${at(b)}`, a, b, a, b, handle);
    // two straight parts: ends without a fixed side turn towards the corner
    const a2 = fixedA ? a : edgePoint(from, handle);
    const b2 = loose || fixedB ? b : edgePoint(to, handle);
    return shape(`M${at(a2)}L${at(handle)}L${at(b2)}`, a2, handle, handle, b2, handle);
  }
  // with no side chosen: the ones that face each other, along the axis with more room between the two
  const roomX = Math.abs(d.x - c.x) - (from.w + target.w) / 2;
  const roomY = Math.abs(d.y - c.y) - (from.h + target.h) / 2;
  const facing: Point = roomX >= roomY ? { x: d.x < c.x ? -1 : 1, y: 0 } : { x: 0, y: d.y < c.y ? -1 : 1 };
  const da = fixedA ?? facing;
  const db = fixedB ?? opposite(facing);
  const a = sidePoint(from, da);
  const b = loose ? d : sidePoint(target, db);
  if (style.route === 'elbow') {
    const { points, handle, free } = elbow(a, da, b, db, bend);
    // the line always leaves and arrives square to the side, also when a pulled corner ends up on top of an end
    return shape('M' + points.map(at).join('L'), a, along(a, da, 1), along(b, db, 1), b, handle, free);
  }
  const reach = (n: Point) => Math.max(30, Math.abs(n.x ? b.x - a.x : b.y - a.y) / 2);
  // moving both control points by 4/3 of the bend moves the middle of the curve by exactly the bend
  const c1 = along(along(a, da, reach(da)), bend, 4 / 3);
  const c2 = along(along(b, db, reach(db)), bend, 4 / 3);
  const handle = { x: (a.x + 3 * c1.x + 3 * c2.x + b.x) / 8, y: (a.y + 3 * c1.y + 3 * c2.y + b.y) / 8 };
  return shape(`M${at(a)}C${at(c1)} ${at(c2)} ${at(b)}`, a, c1, c2, b, handle);
}

/** An arrow with its middle pulled by (dx, dy). Within `snap` of its own shape it goes back to it. */
export function bendArrow(arrow: WhiteboardElement, from: WhiteboardElement, to: WhiteboardElement, dx: number, dy: number, snap = 0): WhiteboardElement {
  const own = arrowShape(from, to, { ...arrow, bendX: 0, bendY: 0 }).handle;
  const { handle, free } = arrowShape(from, to, { ...arrow, bendX: arrow.bendX + dx, bendY: arrow.bendY + dy });
  // what the shape allowed, not what was asked: pulling back later then answers at once
  const bendX = free.x ? Math.round(handle.x - own.x) : 0;
  const bendY = free.y ? Math.round(handle.y - own.y) : 0;
  return Math.hypot(bendX, bendY) < snap ? { ...arrow, bendX: 0, bendY: 0 } : { ...arrow, bendX, bendY };
}
const at = (p: Point) => `${round(p.x)} ${round(p.y)}`;
const round = (n: number) => Math.round(n * 10) / 10;

/** The box between two opposite corners, in any order. */
export const boxBetween = (a: Point, b: Point): Box => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });

/** Ids of what an area touches. An arrow counts when both its ends do, or when its middle is inside. */
export function inArea(elements: WhiteboardElement[], area: Box): string[] {
  const byId = new Map(elements.map((e) => [e.id, e]));
  const touched = new Set(elements
    .filter((e) => e.type !== 'arrow' && e.x < area.x + area.w && e.x + e.w > area.x && e.y < area.y + area.h && e.y + e.h > area.y)
    .map((e) => e.id));
  return elements.filter((e) => {
    if (e.type !== 'arrow') return touched.has(e.id);
    if (touched.has(e.from) && touched.has(e.to)) return true;
    const from = byId.get(e.from);
    const to = byId.get(e.to);
    if (!from || !to) return false;
    const { x, y } = arrowShape(from, to, e).handle;
    return x >= area.x && x <= area.x + area.w && y >= area.y && y <= area.y + area.h;
  }).map((e) => e.id);
}

export const toCanvas = (v: Viewport, p: Point): Point => ({ x: (p.x - v.x) / v.zoom, y: (p.y - v.y) / v.zoom });

/** Zooms while the canvas point under `at` (on screen) stays where it is. */
export function zoomAt(v: Viewport, at: Point, zoom: number): Viewport {
  const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
  const p = toCanvas(v, at);
  return { x: at.x - p.x * next, y: at.y - p.y * next, zoom: next };
}

/** Shows everything, centred, never larger than 100%. */
export function fit(elements: WhiteboardElement[], width: number, height: number, padding = 80): Viewport {
  const boxes = elements.filter((e) => e.type !== 'arrow');
  if (!boxes.length) return { x: width / 2, y: height / 2, zoom: 1 };
  const left = Math.min(...boxes.map((b) => b.x));
  const top = Math.min(...boxes.map((b) => b.y));
  const w = Math.max(...boxes.map((b) => b.x + b.w)) - left;
  const h = Math.max(...boxes.map((b) => b.y + b.h)) - top;
  const zoom = Math.min(1, Math.max(MIN_ZOOM, Math.min((width - 2 * padding) / w, (height - 2 * padding) / h)));
  return { x: width / 2 - (left + w / 2) * zoom, y: height / 2 - (top + h / 2) * zoom, zoom };
}

/** New size while dragging the corner. Images keep their proportions. */
export function resize(e: WhiteboardElement, dx: number, dy: number): WhiteboardElement {
  if (e.type !== 'image') return { ...e, w: Math.round(Math.max(MIN_SIZE, e.w + dx)), h: Math.round(Math.max(MIN_SIZE, e.h + dy)) };
  const scale = Math.max(MIN_SIZE / Math.min(e.w, e.h), 1 + (dx / e.w + dy / e.h) / 2);
  return { ...e, w: Math.round(e.w * scale), h: Math.round(e.h * scale) };
}
