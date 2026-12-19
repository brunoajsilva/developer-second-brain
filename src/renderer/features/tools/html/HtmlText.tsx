import { TextConverter } from '../TextConverter';
import { decodeHtml, encodeHtml } from './html';

export function HtmlText() {
  return (
    <TextConverter title="HTML encode / decode" description="Escape text so it can sit inside HTML, or turn entities such as &amp;amp; and &amp;#233; back into characters."
      format="HTML" encodePlaceholder="Type or paste the text to escape" decodePlaceholder="Paste text with HTML entities" option="Also encode accents and emoji"
      convert={(input, mode, nonAscii) => (mode === 'encode' ? encodeHtml(input, nonAscii) : decodeHtml(input))} />
  );
}
