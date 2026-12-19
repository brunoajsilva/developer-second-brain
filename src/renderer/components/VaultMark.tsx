import type { VaultInfo } from '../../shared/types';
import { initials } from '../lib/format';
import { toneOf } from '../lib/tone';
import { LockIcon, SwitchIcon } from './Icons';

/** A vault's mark: square, so it never reads as a person (those are round). With `switcher` it carries a small badge that says it opens the vault menu. */
export function VaultMark({ vault, switcher }: { vault: Pick<VaultInfo, 'name' | 'personal'>; switcher?: boolean }) {
  return (
    <span className={'vault-mark sp-avatar sp-avatar--lg sp-avatar--' + toneOf(vault.name)} aria-hidden>
      {vault.personal ? <LockIcon size={16} /> : initials(vault.name || '?')}
      {switcher && <span className="vault-mark__badge"><SwitchIcon size={12} /></span>}
    </span>
  );
}
