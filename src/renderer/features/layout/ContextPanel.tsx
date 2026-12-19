import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useWorkspace } from '../../app/workspace';

/** The open place in the sidebar's context panel, and whose content goes there. */
export interface PanelSlot {
  id: string;
  element: HTMLElement;
}

/** Marks where a screen's own list appears inside the context panel. */
export function ContextPanelSlot({ id, onSlot }: { id: string; onSlot: (update: (current: PanelSlot | null) => PanelSlot | null) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = ref.current!;
    onSlot(() => ({ id, element }));
    return () => onSlot((current) => (current?.element === element ? null : current));
  }, [id, onSlot]);
  return <div ref={ref} className="panel-slot" />;
}

/**
 * Renders a screen's list (people, logins, pages) in the sidebar while its state stays in the screen.
 * Shows nothing while the panel is collapsed or belongs to another screen.
 */
export function InContextPanel({ id, children }: { id: string; children: ReactNode }) {
  const { panelSlot } = useWorkspace();
  return panelSlot?.id === id ? createPortal(children, panelSlot.element) : null;
}
