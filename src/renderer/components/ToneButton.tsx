import { useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { Menu, anchorFrom } from './Menu';
import { CheckIcon } from './Icons';
import { COLUMN_TONES } from '../lib/tone';
import type { ColumnTone } from '../../shared/types';

/** Colour of something: a swatch that opens the list of tones, each with its name. */
export function ToneButton({ name, tone, onChange }: { name: string; tone?: ColumnTone; onChange: (tone: ColumnTone | undefined) => void }) {
  const [anchor, setAnchor] = useState<ReturnType<typeof anchorFrom> | null>(null);
  const swatch = (t?: ColumnTone) => <span className={'swatch' + (t ? ` is-${t}` : '')} />;
  const option = (t: ColumnTone | undefined, text: string) => ({
    label: <span className="swatch-option">{text}{t === tone && <><CheckIcon size={14} /><span className="sp-sr"> (current)</span></>}</span>,
    icon: swatch(t),
    onSelect: () => onChange(t)
  });
  const label = `Colour of ${name}: ${COLUMN_TONES.find(([t]) => t === tone)?.[1] ?? 'none'}`;
  return (
    <>
      <button type="button" className="sp-icon-btn sp-icon-btn--ghost sp-icon-btn--sm" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={!!anchor} onClick={(e) => setAnchor(anchorFrom(e.currentTarget))}>{swatch(tone)}</button>
      <AnimatePresence>{anchor && <Menu anchor={anchor} minWidth={160} entries={[option(undefined, 'No colour'), ...COLUMN_TONES.map(([t, text]) => option(t, text))]} onClose={() => setAnchor(null)} />}</AnimatePresence>
    </>
  );
}
