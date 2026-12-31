// Copying elements within a whiteboard or to another one, without React.
import { newElement, newId } from './whiteboard';
import type { WhiteboardElement, WhiteboardElementType } from '../../../shared/types';

export const CLIPBOARD_TYPE = 'application/x-secondbrain-whiteboard';
/** `vault` and `board`: where the image files of the elements are. */
export interface Copied { vault: string; board: string; elements: WhiteboardElement[] }

const TYPES: readonly string[] = ['note', 'rect', 'ellipse', 'image', 'arrow'] satisfies WhiteboardElementType[];

/** The elements with these ids and the arrows between them. An arrow is left out when one of its ends is. */
export function pick(elements: WhiteboardElement[], ids: string[]): WhiteboardElement[] {
  const chosen = new Set(elements.filter((e) => e.type !== 'arrow' && ids.includes(e.id)).map((e) => e.id));
  return elements.filter((e) => (e.type === 'arrow' ? chosen.has(e.from) && chosen.has(e.to) : chosen.has(e.id)));
}

/** New elements like these ones, moved by (dx, dy), in front of everything from `z` up. */
export function duplicate(elements: WhiteboardElement[], dx: number, dy: number, z: number): WhiteboardElement[] {
  const ids = new Map(elements.map((e) => [e.id, newId(e.type)]));
  return elements.map((e, i) => ({
    ...e, id: ids.get(e.id)!, z: z + i,
    ...(e.type === 'arrow' ? { from: ids.get(e.from) ?? '', to: ids.get(e.to) ?? '' } : { x: Math.round(e.x + dx), y: Math.round(e.y + dy) })
  }));
}

/** What `copy` put on the clipboard, or null when it holds something else. */
export function parseCopied(text: string): Copied | null {
  try {
    const raw = JSON.parse(text) as Copied;
    if (typeof raw.vault !== 'string' || typeof raw.board !== 'string' || !Array.isArray(raw.elements)) return null;
    const elements = raw.elements
      .filter((e) => TYPES.includes(e?.type) && typeof e.id === 'string' && [e.x, e.y, e.w, e.h].every(Number.isFinite))
      .map((e) => newElement(e.type, e));
    return elements.length ? { vault: raw.vault, board: raw.board, elements: pick(elements, elements.map((e) => e.id)) } : null;
  } catch {
    return null;
  }
}
