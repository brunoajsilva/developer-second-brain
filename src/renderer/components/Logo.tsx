import icon from '../../../build/icon.svg?raw';

/** Brand mark: the app icon itself, so the two cannot drift apart. */
const SOURCE = `data:image/svg+xml,${encodeURIComponent(icon)}`;

export function Logo({ size = 28, title }: { size?: number; title?: string }) {
  return <img src={SOURCE} width={size} height={size} alt={title ?? ''} style={{ flex: 'none' }} />;
}
