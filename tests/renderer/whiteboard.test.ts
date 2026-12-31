import { describe, expect, it } from 'vitest';
import { DEFAULT_ARROW, applyChanges, arrowShape, bendArrow, boxBetween, inArea, nearestSide, newElement, styleOf, deletion, edgePoint, fit, invert, resize, toCanvas, toOperations, zoomAt } from '../../src/renderer/features/whiteboard/whiteboard';
import type { WhiteboardElement } from '../../src/shared/types';

const element = (id: string, extra: Partial<WhiteboardElement> = {}): WhiteboardElement => ({
  id, type: 'rect', x: 0, y: 0, w: 100, h: 100, z: 1, tone: '', text: '', image: '', from: '', to: '', fromSide: '', toSide: '', bendX: 0, bendY: 0, route: 'straight', line: 'solid', heads: 'end', ...extra
});
const a = element('a');
const b = element('b', { x: 300, z: 2 });
const arrow = element('arrow', { type: 'arrow', from: 'a', to: 'b', z: 3 });

describe('whiteboard', () => {
  it('deletes the arrows of what is deleted, and undoing brings all of it back', () => {
    const changes = deletion([a, b, arrow], ['a']);
    const after = applyChanges([a, b, arrow], changes);
    expect(after).toEqual([b]);
    expect(applyChanges(after, invert(changes))).toEqual([a, b, arrow]);
  });

  it('undoes only what was changed', () => {
    const change = [{ before: a, after: { ...a, x: 50 } }];
    const theirs = { ...a, x: 50, text: 'Theirs' };
    expect(applyChanges([theirs], invert(change))).toEqual([{ ...theirs, x: 0 }]);
  });

  it('sends the smallest operation, with the base when the text changes', () => {
    expect(toOperations([{ before: a, after: { ...a, x: 5 } }, { before: a, after: { ...a, text: 'n' } }, { before: a, after: a }, { before: a, after: null }])).toEqual([
      { op: 'patch', id: 'a', patch: { x: 5 } }, { op: 'patch', id: 'a', patch: { text: 'n' }, baseText: '' }, { op: 'delete', id: 'a' }
    ]);
  });

  it('starts arrows at the outline of the shape', () => {
    expect(edgePoint(a, { x: 500, y: 50 }, 0)).toEqual({ x: 100, y: 50 });
    const p = edgePoint({ ...a, type: 'ellipse' }, { x: 150, y: 150 }, 0);
    expect(Math.hypot(p.x - 50, p.y - 50)).toBeCloseTo(50);
  });

  it('draws each type of arrow, with as many heads as asked', () => {
    const shape = (style: object) => arrowShape(a, b, { ...DEFAULT_ARROW, ...style });
    expect(shape({}).line).toBe('M106 50L294 50');
    expect(shape({ route: 'curved' }).line).toBe('M106 50C200 50 200 50 294 50');
    expect(shape({ route: 'elbow' }).line).toBe('M106 50L200 50L200 50L294 50');
    expect(shape({ heads: 'none' }).heads).toBe('');
    expect(shape({ heads: 'both' }).heads.match(/M/g)).toHaveLength(2);
    // below: out of the bottom, into the top
    expect(arrowShape(a, { ...b, x: 40, y: 300 }, { ...DEFAULT_ARROW, route: 'elbow' }).line).toBe('M50 106L50 200L90 200L90 294');
  });

  it('attaches to the side closest to the pointer, and keeps to the chosen sides', () => {
    expect([{ x: 50, y: 5 }, { x: 95, y: 40 }, { x: 60, y: 110 }, { x: -9, y: 50 }].map((p) => nearestSide(a, p))).toEqual(['top', 'right', 'bottom', 'left']);
    const line = (route: 'straight' | 'elbow', fromSide: 'top' | 'right' | 'left', toSide: 'top' | 'right' | 'bottom') => arrowShape(a, { ...b, y: 200 }, { ...DEFAULT_ARROW, route, fromSide, toSide }).line;
    expect(line('straight', 'top', 'bottom')).toBe('M50 -6L350 306');
    expect(line('elbow', 'right', 'top')).toBe('M106 50L350 50L350 194');
    expect(line('elbow', 'right', 'right')).toBe('M106 50L430 50L430 250L406 250');
    expect(line('elbow', 'left', 'right')).toBe('M-6 50L-30 50L-30 150L430 150L430 250L406 250');
  });

  it('bends an arrow through the point it is pulled to', () => {
    const bent = (route: 'straight' | 'curved' | 'elbow', dx: number, dy: number) => bendArrow({ ...arrow, route }, a, b, dx, dy, 8);
    const shape = (route: 'straight' | 'curved' | 'elbow', dx: number, dy: number) => arrowShape(a, b, bent(route, dx, dy));
    expect(shape('straight', 0, 100).handle).toEqual({ x: 200, y: 150 });
    expect(shape('straight', 0, 100).line).toContain('L200 150L');
    expect(shape('curved', 10, 90).handle).toEqual({ x: 210, y: 140 });
    // the middle of a stepped line only moves sideways
    expect(bent('elbow', 40, 70)).toMatchObject({ bendX: 40, bendY: 0 });
    expect(shape('elbow', 40, 70).line).toBe('M106 50L240 50L240 50L294 50');
    // and never behind the side it arrives at
    expect(bent('elbow', 500, 0)).toMatchObject({ bendX: 70, bendY: 0 });
    expect(bendArrow({ ...arrow, route: 'elbow', fromSide: 'right', toSide: 'right' }, a, { ...b, y: 200 }, -90, 0)).toMatchObject({ bendX: 0, bendY: 0 });
    expect(bent('curved', 3, -4)).toMatchObject({ bendX: 0, bendY: 0 });
  });

  it('selects what an area touches, with the arrows between', () => {
    const all = [a, b, arrow];
    expect(inArea(all, boxBetween({ x: 120, y: 90 }, { x: -20, y: -20 }))).toEqual(['a']);
    expect(inArea(all, boxBetween({ x: 90, y: 90 }, { x: 310, y: 95 }))).toEqual(['a', 'b', 'arrow']);
    expect(inArea(all, boxBetween({ x: 150, y: 40 }, { x: 250, y: 60 }))).toEqual(['arrow']);
    expect(inArea(all, boxBetween({ x: 120, y: 60 }, { x: 250, y: 90 }))).toEqual([]);
  });

  it('copies only the look of an arrow to the next one', () => {
    const first = newElement('arrow', { from: 'a', to: 'b', fromSide: 'top', toSide: 'left', route: 'curved' });
    const second = newElement('arrow', { from: 'b', to: 'a', ...styleOf(first) });
    expect(second).toMatchObject({ from: 'b', to: 'a', fromSide: '', toSide: '', route: 'curved' });
    expect(second.id).not.toBe(first.id);
  });

  it('zooms around the pointer, within limits', () => {
    const view = { x: 10, y: 20, zoom: 1 };
    const at = { x: 200, y: 100 };
    const zoomed = zoomAt(view, at, 2);
    expect(toCanvas(zoomed, at)).toEqual(toCanvas(view, at));
    expect(zoomAt(view, at, 99).zoom).toBe(3);
  });

  it('fits everything in the middle, never above 100%', () => {
    expect(fit([a], 1000, 600)).toEqual({ x: 450, y: 250, zoom: 1 });
    expect(fit([a, element('c', { x: 1900 })], 1000, 600).zoom).toBeCloseTo(0.42);
  });

  it('keeps the proportions of an image, and a minimum size', () => {
    const image = element('i', { type: 'image', w: 200, h: 100 });
    expect(resize(image, 200, 100)).toMatchObject({ w: 400, h: 200 });
    expect(resize(image, -999, -999)).toMatchObject({ w: 80, h: 40 });
    expect(resize(a, -999, 20)).toMatchObject({ w: 40, h: 120 });
  });
});
