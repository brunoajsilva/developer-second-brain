/** Thin bar with its value always written next to it. */
export function ProgressBar({ label, done, total, colour }: { label: string; done: number; total: number; colour?: string }) {
  return (
    <div className="sp-progress">
      <div className="sp-progress__row"><span>{label}</span><b>{done} / {total}</b></div>
      <div className="sp-progress__track" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={total} aria-label={label}>
        <div className="sp-progress__fill" style={{ width: `${total ? (done / total) * 100 : 0}%`, background: colour }} />
      </div>
    </div>
  );
}
