/** Where each kind of feedback belongs in a document made from the review template. */
const SECTION: Record<string, string> = { praise: '## What went well', improve: '## What to improve' };

/** Adds a bullet under the section for this kind, taking the place of its empty one; at the end when there is no such section. */
export function addBullet(text: string, kind: string, body: string): string {
  const bullet = `- ${body.trim().replace(/\n/g, '\n  ')}`;
  const lines = text.split('\n');
  const start = SECTION[kind] ? lines.indexOf(SECTION[kind]) : -1;
  if (start < 0) {
    const kept = text.trimEnd();
    return `${kept}${kept ? '\n' : ''}${bullet}\n`;
  }
  let end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  if (end < 0) end = lines.length;
  let last = end - 1;
  while (last > start && !lines[last].trim()) last--;
  if (lines[last].trim() === '-') lines.splice(last, 1, bullet);
  else lines.splice(last + 1, 0, ...(last === start ? ['', bullet] : [bullet]));
  return lines.join('\n');
}
