// Images pasted or dropped into the app, stored next to what uses them.
import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { pathExists } from './file-store';
import { ValidationError } from './paths';

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp']);

/** Writes the image under a name of its own and returns that name. */
export async function writeImage(dir: string, extension: string, bytes: Uint8Array): Promise<string> {
  const ext = extension.toLowerCase().replace(/^\./, '');
  if (!IMAGE_EXTENSIONS.has(ext)) throw new ValidationError('only png, jpg, gif or webp images are accepted');
  if (bytes.byteLength > MAX_IMAGE_BYTES) throw new ValidationError('image is too large (max 10 MB)');
  await fs.mkdir(dir, { recursive: true });
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const base = `image-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  let name = `${base}.${ext}`;
  for (let k = 2; await pathExists(path.join(dir, name)); k++) name = `${base}-${k}.${ext}`;
  await fs.writeFile(path.join(dir, name), bytes);
  return name;
}
