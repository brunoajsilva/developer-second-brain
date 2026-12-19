import { useState } from 'react';
import { PageHeader } from '../../components/PageHeader';
import { Segmented } from '../../components/Choice';
import { useToast } from '../../components/Toast';
import { CloseIcon, CopyIcon, PasteIcon } from '../../components/Icons';
import { formatBytes } from './base64/base64';

export type ConvertMode = 'encode' | 'decode';

interface Props {
  title: string;
  description: string;
  /** What the encoded side is called, e.g. "Base64". */
  format: string;
  encodePlaceholder: string;
  decodePlaceholder: string;
  /** The one choice the encoder offers. */
  option: string;
  convert: (input: string, mode: ConvertMode, option: boolean) => string;
}

/** Two panes, text on one side and its encoded form on the other, converted as you type. */
export function TextConverter({ title, description, format, encodePlaceholder, decodePlaceholder, option, convert }: Props) {
  const [mode, setMode] = useState<ConvertMode>('encode');
  const [input, setInput] = useState('');
  const [checked, setChecked] = useState(false);
  const toast = useToast();
  const encoding = mode === 'encode';
  let output = '';
  let error = '';
  if (encoding ? input : input.trim()) {
    try { output = convert(input, mode, checked); } catch (e) { error = e instanceof Error ? e.message : "Couldn't convert this."; }
  }

  return (
    <div className="tool-page">
      <PageHeader title={title} text={description}
        actions={<Segmented label="Mode" value={mode} onChange={setMode} options={[{ value: 'encode', label: 'Encode' }, { value: 'decode', label: 'Decode' }]} />} />

      <div className="tool-grid even">
        <section className="tool-input">
          <div className="tool-bar">
            <h2>{encoding ? 'Text' : format}</h2>
            <span className="grow" />
            <button className="sp-btn sp-btn--ghost sp-btn--sm" onClick={() => void navigator.clipboard.readText().then(setInput)}><PasteIcon size={14} />Paste</button>
            {input && <button className="sp-btn sp-btn--ghost sp-btn--sm" onClick={() => setInput('')}><CloseIcon size={14} />Clear</button>}
          </div>
          <textarea className="code-area" aria-label={encoding ? 'Text to encode' : `${format} to decode`} spellCheck={false} autoFocus value={input} onChange={(e) => setInput(e.target.value)}
            placeholder={encoding ? encodePlaceholder : decodePlaceholder} />
          {encoding && (
            <div className="tool-options">
              <label className="sp-check"><input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />{option}</label>
            </div>
          )}
          {error && <p className="tool-status bad" role="alert">{error}</p>}
        </section>

        <section className="tool-result">
          <div className="tool-bar">
            <h2>{encoding ? format : 'Text'}</h2>
            <span className="grow" />
            <button className="sp-btn sp-btn--ghost sp-btn--sm" disabled={!output} onClick={() => { setInput(output); setMode(encoding ? 'decode' : 'encode'); }}>Use as input</button>
            <button className="sp-btn sp-btn--primary sp-btn--sm" disabled={!output} onClick={() => void navigator.clipboard.writeText(output).then(() => toast(encoding ? `${format} copied` : 'Text copied'))}><CopyIcon size={14} />Copy</button>
          </div>
          {output
            ? <>
                <textarea className="code-area" aria-label="Result" readOnly value={output} />
                <p className="tool-status">{formatBytes(new Blob([output]).size)}, from {formatBytes(new Blob([input]).size)}</p>
              </>
            : <div className="output-empty">{error ? 'Fix the input to see the result.' : 'The result shows up here as you type.'}</div>}
        </section>
      </div>
    </div>
  );
}
