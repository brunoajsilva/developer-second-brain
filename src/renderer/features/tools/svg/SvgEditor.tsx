import { useEffect, useMemo, useRef, useState } from 'react';
import { PageHeader } from '../../../components/PageHeader';
import { Segmented } from '../../../components/Choice';
import { useToast } from '../../../components/Toast';
import { CloseIcon, CopyIcon, PasteIcon, SaveIcon, UploadIcon } from '../../../components/Icons';
import { formatBytes } from '../base64/base64';
import { formatSvg, minifySvg, renderable, svgSize } from './svg';

type Zoom = 'fit' | '1' | '2' | '4';
type Backdrop = 'checker' | 'light' | 'dark';

const SAMPLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
  <circle cx="60" cy="60" r="52" fill="#f3f2ef" stroke="#1c1c1a" stroke-width="4"/>
  <path d="M34 62l18 18 36-40" fill="none" stroke="#c0522b" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
const MAX_PNG_SIDE = 8192;

/** Kept while the app is open, so leaving the tool does not throw the drawing away. */
let draft = '';

/** Why the source is not valid SVG, or null when it is. */
function problem(source: string): string | null {
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
  const error = doc.querySelector('parsererror');
  if (error) return (error.querySelector('div')?.textContent ?? error.textContent ?? 'Invalid SVG').trim();
  return doc.documentElement.localName === 'svg' ? null : 'The first element has to be <svg>.';
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** SVG source on one side, the drawing on the other, redrawn as you type. */
export function SvgEditor() {
  const [input, setInput] = useState(draft);
  const [debounced, setDebounced] = useState(draft);
  const [zoom, setZoom] = useState<Zoom>('fit');
  const [backdrop, setBackdrop] = useState<Backdrop>('checker');
  const [scale, setScale] = useState(2);
  const [over, setOver] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const toast = useToast();

  useEffect(() => { draft = input; const t = setTimeout(() => setDebounced(input), 150); return () => clearTimeout(t); }, [input]);

  const source = debounced.trim();
  const error = useMemo(() => (source ? problem(renderable(source)) : null), [source]);
  const drawable = !!source && !error;
  const size = drawable ? svgSize(source) : null;
  // drawn as an image: scripts in a pasted file never run, and nothing is fetched from outside
  const url = useMemo(() => (drawable ? URL.createObjectURL(new Blob([renderable(source)], { type: 'image/svg+xml' })) : ''), [drawable, source]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const open = (f: File | undefined) => { if (f) void f.text().then(setInput).catch(() => toast("Couldn't read that file.", 'error')); };
  const savePng = () => {
    const img = new Image();
    img.onerror = () => toast("Couldn't turn this drawing into a PNG.", 'error');
    img.onload = () => {
      const factor = Math.min(scale, MAX_PNG_SIDE / Math.max(img.width, img.height));
      const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(img.width * factor)), height: Math.max(1, Math.round(img.height * factor)) });
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => (blob ? save(blob, 'drawing.png') : img.onerror?.(new Event('error'))), 'image/png');
    };
    img.src = url;
  };

  return (
    <div className="tool-page">
      <PageHeader title="SVG editor" text="Paste or open an SVG, edit its code and see the drawing change as you type. Save it as SVG or PNG." />

      <div className="tool-grid even">
        <section className={'tool-input' + (over ? ' drop-over' : '')}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); open(e.dataTransfer.files[0]); }}>
          <div className="tool-bar">
            <h2>Code</h2>
            <span className="grow" />
            {!input && <button className="sp-btn sp-btn--ghost sp-btn--sm" onClick={() => setInput(SAMPLE)}>Try a sample</button>}
            <button className="sp-btn sp-btn--ghost sp-btn--sm" onClick={() => file.current?.click()}><UploadIcon size={14} />Open file</button>
            <button className="sp-btn sp-btn--ghost sp-btn--sm" onClick={() => void navigator.clipboard.readText().then(setInput)}><PasteIcon size={14} />Paste</button>
            {input && <button className="sp-btn sp-btn--ghost sp-btn--sm" onClick={() => setInput('')}><CloseIcon size={14} />Clear</button>}
            <input ref={file} type="file" accept=".svg,image/svg+xml" hidden onChange={(e) => { open(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
          <textarea className="code-area" aria-label="SVG code" spellCheck={false} autoFocus value={input} onChange={(e) => setInput(e.target.value)} placeholder="<svg …> … </svg>, or drop a file here" />
          <div className="tool-options">
            <button className="sp-btn sp-btn--secondary sp-btn--sm" disabled={!drawable} onClick={() => setInput(formatSvg(input))}>Format</button>
            <button className="sp-btn sp-btn--secondary sp-btn--sm" disabled={!drawable} onClick={() => setInput(minifySvg(input))}>Minify</button>
            <span className="grow" />
            <button className="sp-btn sp-btn--ghost sp-btn--sm" disabled={!input} onClick={() => void navigator.clipboard.writeText(input).then(() => toast('SVG copied'))}><CopyIcon size={14} />Copy</button>
          </div>
          {error && <p className="tool-status bad" role="alert">{error}</p>}
        </section>

        <section className="tool-result">
          <div className="tool-bar">
            <h2>Preview</h2>
            <span className="grow" />
            <Segmented label="Zoom" value={zoom} onChange={setZoom} options={[{ value: 'fit', label: 'Fit' }, { value: '1', label: '100%' }, { value: '2', label: '200%' }, { value: '4', label: '400%' }]} />
            <Segmented label="Background" value={backdrop} onChange={setBackdrop} options={[{ value: 'checker', label: 'Grid' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
          </div>
          {drawable
            ? <div className={'preview-canvas svg-canvas ' + (backdrop === 'checker' ? 'checker' : 'on-' + backdrop)}>
                <img src={url} alt="Preview of the drawing" className={zoom === 'fit' ? 'fit' : ''} style={zoom === 'fit' ? undefined : { width: (size?.width ?? 300) * Number(zoom) }} />
              </div>
            : <div className="output-empty">{error ? 'Fix the error to see the drawing.' : 'The drawing shows up here as you type.'}</div>}
          <div className="tool-options">
            <span className="sp-muted small">{drawable ? `${size ? `${Math.round(size.width)} × ${Math.round(size.height)} px` : 'No size stated'} · ${formatBytes(new Blob([input]).size)}` : ''}</span>
            <span className="grow" />
            <div className="row wrap">
              <label className="inline-select">
                <span className="sp-muted">PNG scale</span>
                <select value={scale} onChange={(e) => setScale(Number(e.target.value))}><option value={1}>1×</option><option value={2}>2×</option><option value={4}>4×</option></select>
              </label>
              <button className="sp-btn sp-btn--secondary sp-btn--sm" disabled={!drawable} onClick={savePng}><SaveIcon size={14} />Save PNG</button>
              <button className="sp-btn sp-btn--primary sp-btn--sm" disabled={!drawable} onClick={() => save(new Blob([input], { type: 'image/svg+xml' }), 'drawing.svg')}><SaveIcon size={14} />Save SVG</button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
