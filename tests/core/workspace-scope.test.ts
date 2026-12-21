import { describe, expect, it } from 'vitest';
import { groupByWorkspace } from '../../src/renderer/features/workspaces/scope';

describe('groupByWorkspace', () => {
  const groups = [
    { id: 'a', name: 'A', collections: ['Notes'], boards: ['x'], passwords: [] },
    { id: 'b', name: 'B', collections: [], boards: [], passwords: [] }
  ];
  const board = (ref: string) => ({ kind: 'boards' as const, ref });

  it('splits by workspace, leaves out empty ones and puts the rest last', () => {
    const parts = groupByWorkspace(groups, [board('y'), board('x'), { kind: 'collections' as const, ref: 'Notes' }]);
    expect(parts.map((p) => [p.group?.id ?? null, p.items.map((i) => i.ref)])).toEqual([['a', ['x', 'Notes']], [null, ['y']]]);
  });
});
