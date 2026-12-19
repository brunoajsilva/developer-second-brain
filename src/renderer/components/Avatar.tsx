import { initials } from '../lib/format';
import { toneOf } from '../lib/tone';

/** Initials on a soft tone that comes from the name. sm 24px in lists, md 32px, lg 40px in headers. */
export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const sized = size === 'md' ? '' : ` sp-avatar--${size}`;
  if (!name) return <span className={'sp-avatar avatar-empty' + sized} role="img" aria-label="Unassigned" title="Unassigned" />;
  return <span className={`sp-avatar sp-avatar--${toneOf(name)}${sized}`} role="img" aria-label={name} title={name}>{initials(name)}</span>;
}
