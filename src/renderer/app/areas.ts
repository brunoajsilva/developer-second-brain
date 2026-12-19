import type { FeatureId } from './features';
import type { View } from './navigation';

/** The areas of the app: one entry each in the sidebar's rail. */
export type Area = 'today' | 'boards' | 'docs' | 'team' | 'passwords' | 'tools' | 'conflicts';

/** The rail's sections, in order; a thin line separates them. Sync conflicts only show up while there are any. */
export const AREA_GROUPS: readonly { label: string; areas: readonly Area[] }[] = [
  { label: 'Overview', areas: ['today'] },
  { label: 'Team', areas: ['team'] },
  { label: 'Documentation', areas: ['docs', 'boards'] },
  { label: 'Tools', areas: ['passwords', 'tools'] },
  { label: 'Sync', areas: ['conflicts'] }
];

/** Areas with several objects of one kind get a second menu next to the rail. The others use the full width. */
const WITH_PANEL: readonly Area[] = ['boards', 'docs', 'team', 'passwords', 'tools'];
export const hasPanel = (area: Area) => WITH_PANEL.includes(area);

export const areaOf = (view: View): Area => (
  view.kind === 'board' ? 'boards' : view.kind === 'tool' ? 'tools' : view.kind === 'people' || view.kind === 'time-off' ? 'team' : view.kind
);

/** Feature that turns an area on or off (tools are switched one by one; Team stays while either of its two screens is on). */
export const AREA_FEATURE: Partial<Record<Area, FeatureId>> = { boards: 'boards', docs: 'docs', passwords: 'passwords' };
