import { describe, expect, it } from 'vitest';
import { decodeHtml, encodeHtml } from '../../src/renderer/features/tools/html/html';

describe('HTML tool', () => {
  it('escapes markup characters and leaves accents unless asked', () => {
    expect(encodeHtml(`<a href="x">Tom & Zé's</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;Tom &amp; Zé&#39;s&lt;/a&gt;');
    expect(encodeHtml('é👋', true)).toBe('&#xE9;&#x1F44B;');
  });

  it('decodes named and numeric references, keeping tags and spacing', () => {
    expect(decodeHtml('  &lt;p&gt;<b>caf&eacute; &#233; &#x1F44B; &nbsp;</b>\n')).toBe('  <p><b>café é 👋 \u00a0</b>\n');
    const text = `<p title='a&b'>"ok"</p>`;
    expect(decodeHtml(encodeHtml(text, true))).toBe(text);
  });
});
