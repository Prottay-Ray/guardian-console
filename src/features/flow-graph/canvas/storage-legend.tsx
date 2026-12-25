import { ShieldCheck } from 'lucide-react';
import type { FlowGraph } from '@/api/types';
import { STORAGE_LINES } from './connector-edge';

const LEGEND = [
  { key: 'CLIENT', label: 'Run in the cookie' },
  { key: 'SERVER', label: 'Run in Redis' },
  { key: 'NONE', label: 'Storage not set' },
] as const;

interface StorageLegendProps {
  graph: FlowGraph;
  /** Whether some stage has the sign for counting exactly once. */
  showsOnce: boolean;
}

export function StorageLegend({ graph, showsOnce }: StorageLegendProps) {
  const connected = new Set(graph.connectors.map((it) => it.fromStageKey));
  const used = new Set(
    graph.stages
      .filter((stage) => connected.has(stage.stageKey))
      .map((stage) => stage.contextStoragePolicy ?? 'NONE'),
  );
  return (
    <ul className="flex flex-col gap-x-4 gap-y-0.5 rounded-md border border-line bg-surface px-3 py-1.5 text-xs whitespace-nowrap text-muted shadow-raised sm:flex-row sm:flex-wrap">
      {LEGEND.filter((it) => used.has(it.key)).map((it) => (
        <li key={it.key} className="flex items-center gap-1.5">
          <svg width="22" height="4" aria-hidden>
            <line
              x1="0"
              x2="22"
              y1="2"
              y2="2"
              strokeWidth="2"
              style={{
                stroke: STORAGE_LINES[it.key].color,
                strokeDasharray: STORAGE_LINES[it.key].dash,
              }}
            />
          </svg>
          {it.label}
        </li>
      ))}
      {showsOnce && (
        <li className="flex items-center gap-1.5">
          <ShieldCheck className="size-3.5" aria-hidden />
          Counts exactly once
        </li>
      )}
    </ul>
  );
}
