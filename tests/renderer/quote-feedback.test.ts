import { describe, expect, it } from 'vitest';
import { addBullet } from '../../src/renderer/features/people/quote';

const TEMPLATE = '## What went well\n\n- \n\n## What to improve\n\n- \n';

describe('quoting feedback into a review', () => {
  it('fills the empty bullet of its section, then adds below', () => {
    const once = addBullet(TEMPLATE, 'praise', 'Calm\nunder pressure');
    expect(once).toBe('## What went well\n\n- Calm\n  under pressure\n\n## What to improve\n\n- \n');
    expect(addBullet(once, 'praise', 'Clear')).toContain('  under pressure\n- Clear\n\n## What to improve');
    expect(addBullet(TEMPLATE, 'improve', 'Share early')).toContain('## What to improve\n\n- Share early\n');
  });

  it('goes to the end when there is no matching section', () => {
    expect(addBullet('Notes\n\n', 'note', 'Wants to lead')).toBe('Notes\n- Wants to lead\n');
    expect(addBullet('', 'praise', 'Kind')).toBe('- Kind\n');
  });
});
