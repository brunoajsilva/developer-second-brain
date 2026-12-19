import { describe, expect, it } from 'vitest';
import { decodeText, encodeText } from '../../src/renderer/features/tools/base64-text/base64-text';

describe('Base64 text tool', () => {
  it('keeps accents and emoji through a round trip', () => {
    const text = 'Olá, coração 👋\n';
    expect(decodeText(encodeText(text))).toBe(text);
    expect(decodeText(encodeText(text, true))).toBe(text);
  });

  it('writes the URL-safe alphabet without padding', () => {
    expect(encodeText('>>>?')).toBe('Pj4+Pw==');
    expect(encodeText('>>>?', true)).toBe('Pj4-Pw');
  });

  it('refuses bytes that are not text', () => {
    expect(() => decodeText('/9j/4A==')).toThrow(/binary data/);
  });
});
