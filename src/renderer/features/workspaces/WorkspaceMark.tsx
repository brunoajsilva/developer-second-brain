import { WorkspacesIcon } from '../../components/Icons';
import { initials } from '../../lib/format';
import { toneOf } from '../../lib/tone';

/** A workspace's mark: square like a vault's, smaller; All has no tone, it is not one of them. */
export function WorkspaceMark({ name, small }: { name?: string; small?: boolean }) {
  return (
    <span className={'sp-avatar workspace-mark ' + (name ? 'sp-avatar--' + toneOf(name) : 'workspace-mark--all') + (small ? ' sp-avatar--sm' : '')} aria-hidden>
      {name ? initials(name) : <WorkspacesIcon size={small ? 12 : 16} />}
    </span>
  );
}
