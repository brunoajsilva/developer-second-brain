import { TextConverter } from '../TextConverter';
import { decodeText, encodeText } from './base64-text';

/** Text to base64 and back. Files belong to the Base64 viewer. */
export function Base64Text() {
  return (
    <TextConverter title="Base64 encode / decode" description="Turn text into base64 and back. It is read as UTF-8, so accents and emoji survive the round trip."
      format="Base64" encodePlaceholder="Type or paste the text to encode" decodePlaceholder="Paste base64, base64url or a data URI" option="URL-safe (- and _, no padding)"
      convert={(input, mode, urlSafe) => (mode === 'encode' ? encodeText(input, urlSafe) : decodeText(input))} />
  );
}
