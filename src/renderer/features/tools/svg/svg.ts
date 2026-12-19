/* Text work on SVG source, without a DOM: formatting, minifying and reading the size of the drawing. */

const TOKEN = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE(?:[^>[]|\[[^\]]*\])*>|<\/?[^\s<>/!?]+(?:\s+[^\s=<>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*\s*\/?>|[^<]+|</gi;
/** Inside these, spaces and line breaks are part of the content. */
const VERBATIM = /^<(text|style|script|title|desc)[\s>]/i;

function tokens(source: string): string[] {
  const all = source.match(TOKEN) ?? [];
  const out: string[] = [];
  for (let i = 0; i < all.length; i++) {
    const name = all[i].match(VERBATIM)?.[1];
    if (!name || all[i].endsWith('/>')) { out.push(all[i]); continue; }
    let block = all[i];
    while (i + 1 < all.length) {
      block += all[++i];
      if (all[i].toLowerCase().startsWith(`</${name.toLowerCase()}`)) break;
    }
    out.push(block);
  }
  return out;
}

/** One space between attributes; what is inside quotes stays as written. */
const tidyTag = (tag: string) => tag.replace(/("[^"]*"|'[^']*')|\s+/g, (_m, quoted: string | undefined) => quoted ?? ' ').replace(/ (\/?>)$/, '$1');
const isTag = (t: string) => /^<[^!?]/.test(t) && !VERBATIM.test(t);

export function formatSvg(source: string): string {
  const lines: string[] = [];
  let depth = 0;
  for (const token of tokens(source)) {
    const t = token.trim();
    if (!t) continue;
    if (t.startsWith('</')) depth = Math.max(0, depth - 1);
    lines.push('  '.repeat(depth) + (isTag(t) ? tidyTag(t) : t));
    if (isTag(t) && !t.startsWith('</') && !t.endsWith('/>')) depth++;
  }
  return lines.join('\n');
}

export function minifySvg(source: string): string {
  return tokens(source).filter((t) => t.trim() && !t.startsWith('<!--')).map((t) => (isTag(t) ? tidyTag(t) : t.trim())).join('');
}

/** The opening <svg …> tag, skipping the XML declaration and comments before it. */
const rootTag = (source: string) => tokens(source).find((t) => /^<svg[\s/>]/i.test(t));

const attribute = (tag: string, name: string) => {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`));
  return m ? (m[1] ?? m[2]) : null;
};
const pixels = (value: string | null) => (value && /^\s*\d*\.?\d+\s*(px)?\s*$/.test(value) ? parseFloat(value) : null);

/** Size in pixels, from width and height or else from the viewBox. Null when the drawing states neither. */
export function svgSize(source: string): { width: number; height: number } | null {
  const tag = rootTag(source);
  if (!tag) return null;
  const width = pixels(attribute(tag, 'width'));
  const height = pixels(attribute(tag, 'height'));
  const box = attribute(tag, 'viewBox')?.trim().split(/[\s,]+/).map(Number);
  const ratio = box && box.length === 4 && box[2] > 0 && box[3] > 0 ? box[3] / box[2] : null;
  if (width && height) return { width, height };
  if (ratio) return width ? { width, height: width * ratio } : height ? { width: height / ratio, height } : { width: box![2], height: box![3] };
  return null;
}

/** An image needs the namespace and an explicit size; both are added to what is drawn, never to what you wrote. */
export function renderable(source: string): string {
  const tag = rootTag(source);
  if (!tag) return source;
  const size = svgSize(source) ?? { width: 300, height: 150 };
  let next = tag.replace(/\s(width|height)\s*=\s*(?:"[^"]*"|'[^']*')/g, '');
  const added = `${attribute(tag, 'xmlns') ? '' : ' xmlns="http://www.w3.org/2000/svg"'} width="${size.width}" height="${size.height}"`;
  next = next.replace(/^<svg/i, (m) => m + added);
  return source.replace(tag, () => next);
}
