import { Base64Error, encodeBase64, parseBase64, toUrlSafe } from '../base64/base64';

/** Text → base64 of its UTF-8 bytes. */
export function encodeText(text: string, urlSafe = false): string {
  const encoded = encodeBase64(new TextEncoder().encode(text));
  return urlSafe ? toUrlSafe(encoded) : encoded;
}

/** Base64 → text. Throws Base64Error when the input is not base64, or what it holds is not UTF-8 text. */
export function decodeText(input: string): string {
  const { bytes } = parseBase64(input);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Base64Error('This decodes to binary data, not text. Open it in the Base64 viewer.');
  }
}
