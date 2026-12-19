import type { ColumnTone, Tone } from '../../shared/types';

export type { Tone };

/** Colours a column can have, in the order of the picker, with the name people see. */
export const COLUMN_TONES: readonly [ColumnTone, string][] = [
  ['rose', 'Red'], ['clay', 'Orange'], ['sand', 'Yellow'], ['lime', 'Lime'], ['sage', 'Green'],
  ['teal', 'Teal'], ['sky', 'Blue'], ['lilac', 'Purple'], ['plum', 'Pink'], ['stone', 'Grey']
];

const TONES: Tone[] = ['sky', 'sage', 'sand', 'clay', 'plum'];

/** A stable tone for a name (person, tag, vault), so it looks the same on every screen. */
export const toneOf = (name: string): Tone => TONES[[...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % TONES.length];
