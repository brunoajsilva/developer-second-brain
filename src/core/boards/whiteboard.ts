// Whiteboards are boards of type "whiteboard". Each element (note, shape, image, arrow) is one Markdown file in
// Boards/<id>/_elements/, so two people moving different things never touch the same file. The subfolder also keeps
// versions of the app from before whiteboards from reading the elements as cards.
import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { moveToTrash, pathExists, readTextFile, writeTextFile } from '../fs/file-store';
import { asText, parseFrontmatter, stringifyFrontmatter } from '../fs/frontmatter';
import { ID_PATTERN, ValidationError } from '../fs/paths';
import { writeImage } from '../fs/images';
import { ATTACHMENTS_DIR, ELEMENTS_DIR } from '../vault/layout';
import { boardFolder, findBoard, isColumnTone } from './boards';
import type { ArrowSide, ArrowStyle, WhiteboardElement, WhiteboardElementType, WhiteboardOperation } from '../../shared/types';

const TYPES: readonly string[] = ['note', 'rect', 'ellipse', 'image', 'arrow'] satisfies WhiteboardElementType[];
/** The first one of each is the default, and is left out of the file. */
const ROUTES: ArrowStyle['route'][] = ['straight', 'curved', 'elbow'];
const LINES: ArrowStyle['line'][] = ['solid', 'dashed'];
const HEADS: ArrowStyle['heads'][] = ['end', 'both', 'none'];
const SIDES: ArrowSide[] = ['', 'top', 'right', 'bottom', 'left'];
const oneOf = <T extends string>(values: T[], value: unknown): T => values.find((v) => v === value) ?? values[0];
const IMAGE_NAME = /^[\w-]+\.(png|jpe?g|gif|webp)$/i;
const MAX_POSITION = 1_000_000;
const MIN_SIZE = 20;
const MAX_SIZE = 10_000;
const MAX_TEXT = 20_000;

/** Text as it survives a round trip through the file. */
const cleanText = (s: string) => s.replace(/\r\n/g, '\n').replace(/^\n+|\n+$/g, '');
const clamp = (value: unknown, min: number, max: number) => {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : Math.max(min, 0);
};
const asId = (value: unknown) => (ID_PATTERN.test(asText(value)) ? asText(value) : '');

/** Accepts anything (hand-written files, the renderer) and returns a valid element, or null. */
function toElement(id: string, raw: Record<string, unknown>, text: string): WhiteboardElement | null {
  const type = asText(raw.type);
  if (!TYPES.includes(type)) return null;
  const image = asText(raw.image);
  const element: WhiteboardElement = {
    id,
    type: type as WhiteboardElementType,
    x: clamp(raw.x, -MAX_POSITION, MAX_POSITION),
    y: clamp(raw.y, -MAX_POSITION, MAX_POSITION),
    w: clamp(raw.w, MIN_SIZE, MAX_SIZE),
    h: clamp(raw.h, MIN_SIZE, MAX_SIZE),
    z: clamp(raw.z, 0, Number.MAX_SAFE_INTEGER),
    tone: isColumnTone(raw.tone) ? raw.tone : '',
    text: cleanText(text),
    image: IMAGE_NAME.test(image) ? image : '',
    from: asId(raw.from),
    to: asId(raw.to),
    fromSide: oneOf(SIDES, raw.fromSide),
    toSide: oneOf(SIDES, raw.toSide),
    bendX: clamp(raw.bendX, -MAX_POSITION, MAX_POSITION),
    bendY: clamp(raw.bendY, -MAX_POSITION, MAX_POSITION),
    route: oneOf(ROUTES, raw.route),
    line: oneOf(LINES, raw.line),
    heads: oneOf(HEADS, raw.heads)
  };
  if (type === 'arrow' && (!element.from || !element.to || element.from === element.to)) return null;
  if (type === 'image' && !element.image) return null;
  return element;
}

/** Only the fields that mean something for this type of element. */
function header(e: WhiteboardElement): Record<string, unknown> {
  if (e.type === 'arrow') {
    return {
      type: e.type, from: e.from, to: e.to, z: e.z,
      ...(e.fromSide ? { fromSide: e.fromSide } : {}),
      ...(e.toSide ? { toSide: e.toSide } : {}),
      ...(e.bendX ? { bendX: e.bendX } : {}),
      ...(e.bendY ? { bendY: e.bendY } : {}),
      ...(e.route !== ROUTES[0] ? { route: e.route } : {}),
      ...(e.line !== LINES[0] ? { line: e.line } : {}),
      ...(e.heads !== HEADS[0] ? { heads: e.heads } : {})
    };
  }
  return {
    type: e.type, x: e.x, y: e.y, w: e.w, h: e.h, z: e.z,
    ...(e.tone ? { tone: e.tone } : {}),
    ...(e.type === 'image' ? { image: e.image } : {})
  };
}

export async function readWhiteboardImage(vault: string, boardId: string, name: string): Promise<Uint8Array> {
  if (!IMAGE_NAME.test(name)) throw new ValidationError('invalid image name');
  return fs.readFile(path.join(boardFolder(vault, boardId), ATTACHMENTS_DIR, name));
}

const elementsDir = (vault: string, boardId: string) => path.join(boardFolder(vault, boardId), ELEMENTS_DIR);

async function readElement(file: string): Promise<WhiteboardElement | null> {
  const { data, body } = parseFrontmatter((await readTextFile(file)).text);
  return toElement(path.basename(file, '.md'), data, body);
}

/** Elements from back to front. Files that are not elements, such as sync conflict copies, are left out. */
export async function listElements(vault: string, boardId: string): Promise<WhiteboardElement[]> {
  const dir = elementsDir(vault, boardId);
  let names: string[];
  try {
    names = await fs.readdir(dir);
  } catch {
    return [];
  }
  const files = names.filter((n) => n.endsWith('.md') && ID_PATTERN.test(n.slice(0, -3)));
  const elements = await Promise.all(files.map((n) => readElement(path.join(dir, n)).catch(() => null)));
  return elements.filter((e) => e !== null).sort((a, b) => a.z - b.z || a.id.localeCompare(b.id));
}

/**
 * Applies changes in order. A patch only writes the fields it names, so moving a note never undoes what a teammate wrote in it.
 * Returns the ids whose new text was not saved, because the text on disk is no longer the one it was based on.
 */
export async function updateWhiteboard(vault: string, boardId: string, operations: WhiteboardOperation[]): Promise<string[]> {
  if ((await findBoard(vault, boardId)).type !== 'whiteboard') throw new ValidationError('This board is not a whiteboard.');
  const dir = elementsDir(vault, boardId);
  const conflicts: string[] = [];
  for (const op of operations) {
    const id = op.op === 'create' ? op.element.id : op.id;
    if (!ID_PATTERN.test(id)) throw new ValidationError('invalid element id');
    const file = path.join(dir, `${id}.md`);
    const exists = await pathExists(file);

    if (op.op === 'delete') {
      if (exists) await moveToTrash(vault, file);
      continue;
    }
    if (op.op === 'create') {
      await write(file, toElement(id, { ...op.element }, op.element.text));
      continue;
    }
    const patch = { ...op.patch };
    const current = exists ? await readElement(file) : null;
    if (!current) {
      // deleted by someone else: a move is dropped, but what was written is handed back
      if (patch.text !== undefined) conflicts.push(id);
      continue;
    }
    if (patch.text !== undefined && op.baseText !== undefined && current.text !== cleanText(op.baseText) && current.text !== cleanText(patch.text)) {
      conflicts.push(id);
      delete patch.text;
      if (Object.keys(patch).length === 0) continue;
    }
    const next = { ...current, ...patch, type: current.type };
    await write(file, toElement(id, next, next.text));
  }
  return conflicts;
}

async function write(file: string, element: WhiteboardElement | null): Promise<void> {
  if (!element) throw new ValidationError('invalid whiteboard element');
  if (element.text.length > MAX_TEXT) throw new ValidationError('This text is too long for a whiteboard.');
  await writeTextFile(file, stringifyFrontmatter(header(element), element.text));
}

/** Stores an image next to the board and returns its file name, for an element of type "image". */
export async function saveWhiteboardImage(vault: string, boardId: string, extension: string, bytes: Uint8Array): Promise<string> {
  await findBoard(vault, boardId);
  return writeImage(path.join(boardFolder(vault, boardId), ATTACHMENTS_DIR), extension, bytes);
}
