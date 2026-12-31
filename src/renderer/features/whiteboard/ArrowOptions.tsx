import type { ArrowStyle } from '../../../shared/types';

/** Each option is drawn as what it does. */
const GROUPS: { [K in keyof ArrowStyle]: { name: string; options: { value: ArrowStyle[K]; name: string; path: string; dashed?: boolean }[] } } = {
  route: { name: 'Path', options: [
    { value: 'straight', name: 'Straight', path: 'M4 15L20 5' },
    { value: 'curved', name: 'Curved', path: 'M3 15C14 15 10 5 21 5' },
    { value: 'elbow', name: 'Right angles', path: 'M3 15L12 15L12 5L21 5' }
  ] },
  line: { name: 'Line', options: [
    { value: 'solid', name: 'Solid line', path: 'M3 10L21 10' },
    { value: 'dashed', name: 'Dashed line', path: 'M3 10L21 10', dashed: true }
  ] },
  heads: { name: 'Ends', options: [
    { value: 'end', name: 'One arrowhead', path: 'M3 10L21 10M16 5L21 10L16 15' },
    { value: 'both', name: 'Arrowheads on both ends', path: 'M3 10L21 10M16 5L21 10L16 15M8 5L3 10L8 15' },
    { value: 'none', name: 'No arrowheads', path: 'M3 10L21 10M3 7L3 13M21 7L21 13' }
  ] }
};

/** Look of the selected arrows, or of the next one. */
export function ArrowOptions({ value, onChange }: { value: ArrowStyle; onChange: (change: Partial<ArrowStyle>) => void }) {
  return (
    <div className="wb-bar" role="toolbar" aria-label="Arrow style">
      {(Object.keys(GROUPS) as (keyof ArrowStyle)[]).map((field, i) => (
        <div key={field} className="wb-group" role="group" aria-label={GROUPS[field].name}>
          {i > 0 && <span className="wb-sep" />}
          {GROUPS[field].options.map((o) => (
            <button key={o.value} className={'sp-icon-btn sp-icon-btn--sm ' + (value[field] === o.value ? 'sp-icon-btn--dark' : 'sp-icon-btn--ghost')}
              aria-pressed={value[field] === o.value} aria-label={o.name} title={o.name} onClick={() => onChange({ [field]: o.value })}>
              <svg width="24" height="20" viewBox="0 0 24 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={o.dashed ? '3 4.5' : undefined} aria-hidden="true"><path d={o.path} /></svg>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
