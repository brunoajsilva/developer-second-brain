import type { ReactNode } from 'react';
import { TOOLS } from '../features/tools/registry';
import type { View } from './navigation';

/**
 * What can be turned on or off per vault, grouped like the sidebar's rail (AREA_GROUPS).
 * Ids are stored in each vault's _vault.md (hiddenFeatures), so never rename one.
 * Today is not listed: it is always shown.
 */
export type FeatureId = 'people' | 'time-off' | 'boards' | 'docs' | 'passwords' | `tool:${string}`;

export interface Feature {
  id: FeatureId;
  name: string;
  description: string;
  /** Icon is resolved by the screen that lists features, from the id (tools bring their own). */
  icon?: ReactNode;
}

export interface FeatureGroup {
  title: string;
  features: Feature[];
}

export const toolFeature = (toolId: string): FeatureId => `tool:${toolId}`;

export const FEATURE_GROUPS: FeatureGroup[] = [
  {
    title: 'Team',
    features: [
      { id: 'people', name: 'People Follow-up', description: '1:1s, feedback and reviews for each person.' },
      { id: 'time-off', name: 'Calendar', description: 'Vacation, sick days and who is out this week.' }
    ]
  },
  {
    title: 'Documentation',
    features: [
      { id: 'docs', name: 'Docs', description: 'Collections and pages written in Markdown.' },
      { id: 'boards', name: 'Boards and cards', description: 'Kanban boards, whiteboards, your cards on Today, and quick capture.' }
    ]
  },
  {
    title: 'Tools',
    features: [
      { id: 'passwords', name: 'Passwords', description: 'Shared logins for the team, kept as plain text in the vault (not encrypted).' },
      ...TOOLS.map((t): Feature => ({ id: toolFeature(t.id), name: t.name, description: t.description, icon: t.icon }))
    ]
  }
];

/** Answers "is this feature shown in the open vault?". */
export type FeatureCheck = (id: FeatureId) => boolean;

export function featureCheck(hidden: readonly string[] | undefined): FeatureCheck {
  const off = new Set(hidden ?? []);
  return (id) => !off.has(id);
}

/** Feature a screen belongs to; null for screens that are always available (Today, sync conflicts). */
export function featureOfView(view: View): FeatureId | null {
  switch (view.kind) {
    case 'people': return 'people';
    case 'time-off': return 'time-off';
    case 'board': return 'boards';
    case 'docs': return 'docs';
    case 'passwords': return 'passwords';
    case 'tool': return toolFeature(view.toolId);
    default: return null;
  }
}
