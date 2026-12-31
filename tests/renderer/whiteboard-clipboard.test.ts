import { expect, it } from 'vitest';
import { duplicate, parseCopied, pick } from '../../src/renderer/features/whiteboard/clipboard';
import { newElement } from '../../src/renderer/features/whiteboard/whiteboard';

const a = newElement('note', { id: 'a', x: 10, y: 20, text: 'A' });
const b = newElement('rect', { id: 'b', x: 200 });
const c = newElement('rect', { id: 'c' });
const ab = newElement('arrow', { id: 'ab', from: 'a', to: 'b', route: 'curved', bendY: 30 });
const bc = newElement('arrow', { id: 'bc', from: 'b', to: 'c' });

it('copies what is selected with the arrows between, joined to the copies', () => {
  const picked = pick([a, b, c, ab, bc], ['a', 'b', 'bc']);
  expect(picked.map((e) => e.id)).toEqual(['a', 'b', 'ab']);
  const [a2, b2, arrow] = duplicate(picked, 24, 24, 9);
  expect(a2).toMatchObject({ x: 34, y: 44, z: 9, text: 'A' });
  expect(arrow).toMatchObject({ from: a2.id, to: b2.id, z: 11, route: 'curved', bendY: 30 });
  expect(new Set([a2.id, b2.id, arrow.id, 'a', 'b', 'ab']).size).toBe(6);
});

it('reads back what it copied and nothing else', () => {
  expect(parseCopied(JSON.stringify({ vault: 'v', board: 'x', elements: [a, b, ab] }))).toEqual({ vault: 'v', board: 'x', elements: [a, b, ab] });
  for (const bad of ['', 'text', '{}', '{"vault":"v","board":"x","elements":[null,{"type":"note"}]}']) expect(parseCopied(bad)).toBeNull();
});
