// Draws a whole whiteboard, not just the part on screen, into a JPG. Everything is read from the elements as the browser
// laid them out, so lines break in the same places and colours follow the theme.

const PADDING = 48;
/** Sharp enough to zoom into, unless the board is so large that the picture would not fit in memory. */
const SCALE = 2;
const MAX_SIDE = 8000;
const MAX_PIXELS = 40_000_000;

/** `missing`: how many images could not be read, and are left out. */
export async function drawJpg(layer: HTMLElement, zoom: number, readImage: (name: string) => Promise<Uint8Array>): Promise<{ bytes: Uint8Array; missing: number }> {
  const boxes = [...layer.querySelectorAll<HTMLElement>('.wb-el')];
  const arrows = [...layer.querySelectorAll<SVGPathElement>('g[data-element] .wb-arrow')];
  const areas = [
    ...boxes.map((b) => ({ x: b.offsetLeft, y: b.offsetTop, width: b.offsetWidth, height: b.offsetHeight })),
    ...arrows.map((a) => a.getBBox())
  ];
  const left = Math.min(...areas.map((a) => a.x)) - PADDING;
  const top = Math.min(...areas.map((a) => a.y)) - PADDING;
  const width = Math.max(...areas.map((a) => a.x + a.width)) + PADDING - left;
  const height = Math.max(...areas.map((a) => a.y + a.height)) + PADDING - top;
  const scale = Math.min(SCALE, MAX_SIDE / width, MAX_SIDE / height, Math.sqrt(MAX_PIXELS / (width * height)));

  // read before drawing: the page may change while images load
  const origin = layer.getBoundingClientRect();
  const theme = getComputedStyle(layer);
  const background = getComputedStyle(layer.closest('.wb')!).backgroundColor;
  const drawings = boxes.map((b) => {
    const style = getComputedStyle(b);
    const text = b.querySelector('p');
    return {
      x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight,
      ellipse: b.classList.contains('is-ellipse'),
      image: b.dataset.image,
      fill: style.backgroundColor, stroke: style.borderTopColor, border: parseFloat(style.borderTopWidth) || 0,
      radius: parseFloat(getComputedStyle(b.querySelector('img') ?? b).borderTopLeftRadius) || 0,
      ink: style.color, font: `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`,
      spacing: style.letterSpacing === 'normal' ? '0px' : style.letterSpacing,
      lines: text ? linesOf(text).map((l) => ({ text: l.text, x: (l.x - origin.left) / zoom, y: (l.y - origin.top) / zoom })) : []
    };
  });
  const paths = arrows.map((a) => ({ path: new Path2D(a.getAttribute('d')!), dashed: a.classList.contains('is-dashed') }));
  const arrowColour = theme.getPropertyValue('--line-control');

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const c = canvas.getContext('2d')!;
  c.fillStyle = background;
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.scale(scale, scale);
  c.translate(-left, -top);

  c.strokeStyle = arrowColour;
  c.lineWidth = 2;
  c.lineCap = c.lineJoin = 'round';
  for (const { path, dashed } of paths) {
    c.setLineDash(dashed ? [7, 7] : []);
    c.stroke(path);
  }
  c.setLineDash([]);

  let missing = 0;
  for (const d of drawings) {
    c.save();
    c.beginPath();
    const inset = d.border / 2;
    if (d.ellipse) c.ellipse(d.x + d.w / 2, d.y + d.h / 2, d.w / 2 - inset, d.h / 2 - inset, 0, 0, 2 * Math.PI);
    else c.roundRect(d.x + inset, d.y + inset, d.w - d.border, d.h - d.border, Math.max(0, d.radius - inset));
    if (d.image) {
      c.clip();
      try {
        const picture = await createImageBitmap(new Blob([new Uint8Array(await readImage(d.image))]));
        const fit = Math.min(d.w / picture.width, d.h / picture.height);
        const w = picture.width * fit;
        const h = picture.height * fit;
        c.drawImage(picture, d.x + (d.w - w) / 2, d.y + (d.h - h) / 2, w, h);
      } catch {
        missing++;
      }
    } else {
      c.fillStyle = d.fill;
      c.fill();
      if (d.border) { c.strokeStyle = d.stroke; c.lineWidth = d.border; c.stroke(); }
      c.clip();
      c.fillStyle = d.ink;
      c.font = d.font;
      c.letterSpacing = d.spacing;
      const ascent = c.measureText('x').fontBoundingBoxAscent;
      for (const line of d.lines) c.fillText(line.text, line.x, line.y + ascent);
    }
    c.restore();
  }
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.92));
  if (!blob) throw new Error('The picture could not be created.');
  return { bytes: new Uint8Array(await blob.arrayBuffer()), missing };
}

/** The lines of a text as shown, each with the screen position of its top left corner. What is cut off at the bottom is left out. */
function linesOf(p: HTMLElement): { text: string; x: number; y: number }[] {
  const lines: { text: string; x: number; y: number }[] = [];
  const node = p.firstChild;
  if (!(node instanceof Text)) return lines;
  const bottom = p.getBoundingClientRect().bottom;
  const range = document.createRange();
  // whole characters: an emoji is several units long
  for (const { segment, index } of new Intl.Segmenter().segment(node.data)) {
    range.setStart(node, index);
    range.setEnd(node, index + segment.length);
    const r = range.getClientRects()[0];
    if (!r || segment === '\n') continue;
    if (r.top >= bottom) break;
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - r.top) < r.height / 2) last.text += segment;
    else lines.push({ text: segment, x: r.left, y: r.top });
  }
  return lines;
}
