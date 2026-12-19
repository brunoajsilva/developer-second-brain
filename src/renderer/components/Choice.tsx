import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';

export interface Option<T extends string> {
  value: T;
  label: ReactNode;
  icon?: ReactNode;
  count?: number;
  title?: string;
}

interface ChoiceProps<T extends string> {
  /** Says what is being chosen, for screen readers. */
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
}

/** Arrow keys move the choice and the focus, as in a native radio group. */
function onArrow<T extends string>(e: KeyboardEvent, { value, options, onChange }: ChoiceProps<T>) {
  const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
  if (!step) return;
  e.preventDefault();
  const next = (options.findIndex((o) => o.value === value) + step + options.length) % options.length;
  onChange(options[next].value);
  (e.currentTarget.children[next] as HTMLElement).focus();
}

/** One of 2 to 5 views or values of the same thing. */
export function Segmented<T extends string>(props: ChoiceProps<T> & { full?: boolean }) {
  const { label, value, options, onChange, full } = props;
  return (
    <div className={'sp-seg' + (full ? ' seg-full' : '')} role="radiogroup" aria-label={label} onKeyDown={(e) => onArrow(e, props)}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} tabIndex={o.value === value ? 0 : -1} className="sp-seg__item" title={o.title}
          onClick={() => o.value !== value && onChange(o.value)}>{o.icon}{o.label}</button>
      ))}
    </div>
  );
}

/** Sections of one window or card. Each tab is `<id>-tab-<value>` and controls `<id>-panel-<value>`. */
export function Tabs<T extends string>(props: ChoiceProps<T> & { id: string }) {
  const { id, label, value, options, onChange } = props;
  return (
    <div className="sp-tabs" role="tablist" aria-label={label} onKeyDown={(e) => onArrow(e, props)}>
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" id={`${id}-tab-${o.value}`} aria-controls={`${id}-panel-${o.value}`} aria-selected={o.value === value} tabIndex={o.value === value ? 0 : -1}
          className="sp-tabs__item" onClick={() => o.value !== value && onChange(o.value)}>{o.icon}{o.label}</button>
      ))}
    </div>
  );
}

/** Sections of an area, or the main filter of a list. The current one is black. */
export function PillNav<T extends string>(props: ChoiceProps<T>) {
  const { label, value, options, onChange } = props;
  const list = useRef<HTMLDivElement>(null);
  // when the pills do not all fit, keep the current one in view
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [value]);
  return (
    <div ref={list} className="sp-pillnav" role="tablist" aria-label={label} onKeyDown={(e) => onArrow(e, props)}>
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={o.value === value} tabIndex={o.value === value ? 0 : -1} className="sp-pillnav__item" title={o.title}
          onClick={() => o.value !== value && onChange(o.value)}>{o.icon}{o.label}{o.count !== undefined && <span className="sp-count">{o.count}</span>}</button>
      ))}
    </div>
  );
}
