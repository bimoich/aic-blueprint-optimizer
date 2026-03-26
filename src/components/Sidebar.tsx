import { 
  Zap, 
  Settings2, 
  Layers, 
  FlaskConical, 
  Box, 
  Workflow, 
  Pipette, 
  Sprout, 
  Pickaxe, 
  Warehouse, 
  Database,
  Cpu,
  GripVertical
} from 'lucide-react';
import { STRUCTURE_DEFS, type StructureKind } from '../types/structures';

// ── Icon mapping ───────────────────────────────────────────────────────────
const KIND_ICONS: Record<string, any> = {
  ElectricPylon:   Zap,
  FittingUnit:     Settings2,
  MouldingUnit:    Layers,
  RefiningUnit:    FlaskConical,
  ShreddingUnit:   Pickaxe,
  GearingUnit:     Workflow,
  Packaging:       Box,
  Grinding:        Cpu,
  Filling:         Pipette,
  PlantingUnit:    Sprout,
  SeedPickingUnit: Database,
  DepotUnloader:   Warehouse,
  StashProtocol:   Box,
};

// Ordered sections for the sidebar
const SECTIONS: { label: string; kinds: StructureKind[] }[] = [
  {
    label: 'Anchor',
    kinds: ['ElectricPylon'],
  },
  {
    label: '3 × 3 Units',
    kinds: ['FittingUnit', 'MouldingUnit', 'RefiningUnit', 'ShreddingUnit', 'StashProtocol'],
  },
  {
    label: '4 × 6 / 6 × 4 Units',
    kinds: ['Packaging', 'Grinding', 'Filling', 'GearingUnit'],
  },
  {
    label: '5 × 5 Units',
    kinds: ['PlantingUnit', 'SeedPickingUnit'],
  },
  {
    label: '3 × 1 Units',
    kinds: ['DepotUnloader'],
  },
];

const ACCENT: Record<string, string> = {
  ElectricPylon:   '#3b82f6',
  FittingUnit:     '#22c55e',
  MouldingUnit:    '#f59e0b',
  RefiningUnit:    '#ef4444',
  ShreddingUnit:   '#8b5cf6',
  GearingUnit:     '#ec4899',
  StashProtocol:   '#7c3aed',
  Packaging:       '#14b8a6',
  Grinding:        '#6366f1',
  Filling:         '#fb7185',
  PlantingUnit:    '#10b981',
  SeedPickingUnit: '#84cc16',
  DepotUnloader:   '#f97316',
};

interface SidebarProps {
  onDragStart?: (kind: StructureKind) => void;
}

export default function Sidebar({ onDragStart }: SidebarProps) {
  const handleDragStart = (e: React.DragEvent, kind: StructureKind) => {
    e.dataTransfer.setData('application/xyflow-building', kind);
    e.dataTransfer.effectAllowed = 'copy';
    onDragStart?.(kind);
  };

  return (
    <aside
      style={{
        width: 220,
        minWidth: 220,
        height: '100%',
        backgroundColor: '#13141f',
        borderRight: '1px solid #1e2030',
        display: 'flex',
        flexDirection: 'column',
        overflowY: 'auto',
        fontFamily: 'Inter, system-ui, sans-serif',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '16px 14px 12px',
          borderBottom: '1px solid #1e2030',
        }}
      >
        <p style={{ margin: 0, fontSize: 10, color: '#4b5563', letterSpacing: '0.12em', textTransform: 'uppercase', fontWeight: 600 }}>
          Structure Library
        </p>
        <h2 style={{ margin: '4px 0 0', fontSize: 15, fontWeight: 700, color: '#e2e8f0' }}>
          Buildings
        </h2>
      </div>

      {/* Legend */}
      <div style={{ padding: '8px 14px', borderBottom: '1px solid #1e2030', display: 'flex', gap: 12 }}>
        <LegendDot color="#3b82f6" label="Input" />
        <LegendDot color="#f97316" label="Output" />
      </div>

      {/* Sections */}
      <div style={{ flex: 1, padding: '8px 0' }}>
        {SECTIONS.map((section) => (
          <div key={section.label} style={{ marginBottom: 4 }}>
            <p
              style={{
                margin: 0,
                padding: '6px 14px 4px',
                fontSize: 10,
                color: '#6b7280',
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                fontWeight: 600,
              }}
            >
              {section.label}
            </p>
            {section.kinds.map((kind) => (
              <DraggableItem
                key={kind}
                kind={kind}
                accent={ACCENT[kind]}
                onDragStart={handleDragStart}
              />
            ))}
          </div>
        ))}
      </div>

      {/* Footer hint */}
      <div style={{ padding: '10px 14px', borderTop: '1px solid #1e2030' }}>
        <p style={{ margin: 0, fontSize: 10, color: '#374151', textAlign: 'center' }}>
          Drag buildings onto the canvas
        </p>
      </div>
    </aside>
  );
}

// ── Sub-components ──────────────────────────────────────────────────────────

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
      <div style={{ width: 8, height: 8, borderRadius: '50%', background: color, border: '1.5px solid #0f111a' }} />
      <span style={{ fontSize: 10, color: '#9ca3af' }}>{label}</span>
    </div>
  );
}

interface DraggableItemProps {
  kind: StructureKind;
  accent: string;
  onDragStart: (e: React.DragEvent, kind: StructureKind) => void;
}

function DraggableItem({ kind, accent, onDragStart }: DraggableItemProps) {
  const def = STRUCTURE_DEFS[kind];

  const inputPorts  = def.basePorts.filter((p) => p.kind === 'input').length;
  const outputPorts = def.basePorts.filter((p) => p.kind === 'output').length;

  const Icon = KIND_ICONS[kind] || Box;

  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, kind)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '7px 14px',
        cursor: 'grab',
        borderLeft: `3px solid transparent`,
        transition: 'background 0.1s, border-color 0.1s',
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLDivElement).style.background = `${accent}18`;
        (e.currentTarget as HTMLDivElement).style.borderLeftColor = accent;
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLDivElement).style.background = 'transparent';
        (e.currentTarget as HTMLDivElement).style.borderLeftColor = 'transparent';
      }}
    >
      {/* Icon unit */}
      <div
        style={{
          width: 32,
          height: 32,
          borderRadius: 8,
          backgroundColor: `${accent}15`,
          border: `1px solid ${accent}44`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          color: accent,
          boxShadow: `0 0 10px ${accent}22`,
        }}
      >
        <Icon size={16} strokeWidth={2} />
      </div>

      {/* Info */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: '#e2e8f0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {def.label}
        </p>
        <p style={{ margin: 0, fontSize: 10, color: '#6b7280', display: 'flex', gap: 6 }}>
          {inputPorts > 0 && (
            <span style={{ color: '#3b82f6' }}>↓{inputPorts} in</span>
          )}
          {outputPorts > 0 && (
            <span style={{ color: '#f97316' }}>↑{outputPorts} out</span>
          )}
          {inputPorts === 0 && outputPorts === 0 && (
            <span style={{ color: '#4b5563' }}>anchor</span>
          )}
        </p>
      </div>

      <GripVertical size={12} color="#374151" />
    </div>
  );
}
