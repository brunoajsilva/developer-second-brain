import { describe, expect, it } from 'vitest';
import { formatSvg, minifySvg, renderable, svgSize } from '../../src/renderer/features/tools/svg/svg';

const SOURCE = '<?xml version="1.0"?><!-- logo --><svg viewBox="0 0 24 12"><g><path   d="M0 0L1  1"\n fill="red" /></g><text x="1">  two  <tspan>spaces</tspan> </text></svg>';

describe('SVG tool', () => {
  it('indents by depth and leaves text and attribute values as written', () => {
    expect(formatSvg(SOURCE)).toBe([
      '<?xml version="1.0"?>', '<!-- logo -->', '<svg viewBox="0 0 24 12">', '  <g>', '    <path d="M0 0L1  1" fill="red"/>', '  </g>', '  <text x="1">  two  <tspan>spaces</tspan> </text>', '</svg>'
    ].join('\n'));
  });

  it('minifies without comments or space between elements', () => {
    expect(minifySvg(formatSvg(SOURCE))).toBe('<?xml version="1.0"?><svg viewBox="0 0 24 12"><g><path d="M0 0L1  1" fill="red"/></g><text x="1">  two  <tspan>spaces</tspan> </text></svg>');
  });

  it('reads the size from width and height, or from the viewBox', () => {
    expect(svgSize('<svg width="10px" height="20"/>')).toEqual({ width: 10, height: 20 });
    expect(svgSize('<svg width="48" viewBox="0 0 24 12"/>')).toEqual({ width: 48, height: 24 });
    expect(svgSize('<svg width="100%" viewBox="0,0,24,12"/>')).toEqual({ width: 24, height: 12 });
    expect(svgSize('<svg><rect width="5" height="5"/></svg>')).toBeNull();
  });

  it('adds the namespace and a size only to what is drawn', () => {
    expect(renderable('<svg viewBox="0 0 24 12" width="100%"><rect width="5"/></svg>'))
      .toBe('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="12" viewBox="0 0 24 12"><rect width="5"/></svg>');
  });
});
