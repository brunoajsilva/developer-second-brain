import { decodeHTML } from 'entities';

const RESERVED: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escapes what would be read as markup; with nonAscii, also writes accents and emoji as numeric references. */
export function encodeHtml(text: string, nonAscii = false): string {
  const escaped = text.replace(/[&<>"']/g, (c) => RESERVED[c]);
  return nonAscii ? escaped.replace(/[^\x00-\x7f]/gu, (c) => `&#x${c.codePointAt(0)!.toString(16).toUpperCase()};`) : escaped;
}

/** Named and numeric references back to characters, as a browser reads them. Tags stay as text. */
export const decodeHtml = (text: string): string => decodeHTML(text);
