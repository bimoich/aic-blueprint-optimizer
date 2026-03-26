import React, { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import {
  STRUCTURE_DEFS,
  getEffectivePorts,
  type StructureKind,
  type Rotation
} from '../../types/structures';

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
  X,
  RotateCw
} from 'lucide-react';
import { useReactFlow } from '@xyflow/react';

// ── Constants ──────────────────────────────────────────────────────────────
export const GRID_PX = 64; 

const FACE_TO_POSITION: Record<string, Position> = {
  top: Position.Top,
  bottom: Position.Bottom,
  left: Position.Left,
  right: Position.Right,
};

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

// ── Colour palette ─────────────────────────────────────────────────────────
const KIND_COLORS: Record<string, { bg: string; border: string; text: string; glow: string }> = {
  ElectricPylon:   { bg: '#0b1626', border: '#3b82f6', text: '#93c5fd', glow: '#3b82f644' },
  FittingUnit:     { bg: '#0b1a0b', border: '#22c55e', text: '#86efac', glow: '#22c55e33' },
  MouldingUnit:    { bg: '#1a140b', border: '#f59e0b', text: '#fcd34d', glow: '#f59e0b33' },
  RefiningUnit:    { bg: '#1a0b0b', border: '#ef4444', text: '#fca5a5', glow: '#ef444433' },
  ShreddingUnit:   { bg: '#140b1a', border: '#8b5cf6', text: '#c4b5fd', glow: '#8b5cf633' },
  GearingUnit:     { bg: '#1a0b14', border: '#ec4899', text: '#f9a8d4', glow: '#ec489933' },
  StashProtocol:   { bg: '#110b26', border: '#7c3aed', text: '#c4b5fd', glow: '#7c3aed33' },
  Packaging:       { bg: '#0b1a1a', border: '#14b8a6', text: '#5eead4', glow: '#14b8a633' },
  Grinding:        { bg: '#0b0b1a', border: '#6366f1', text: '#a5b4fc', glow: '#6366f133' },
  Filling:         { bg: '#1a0b16', border: '#fb7185', text: '#fda4af', glow: '#fb718533' },
  PlantingUnit:    { bg: '#0b1a14', border: '#10b981', text: '#6ee7b7', glow: '#10b98133' },
  SeedPickingUnit: { bg: '#141a0b', border: '#84cc16', text: '#bef264', glow: '#84cc1633' },
  DepotUnloader:   { bg: '#1a100b', border: '#f97316', text: '#fdba74', glow: '#f9731633' },
};

// ── Node data shape ────────────────────────────────────────────────────────
export interface BuildingNodeData {
  kind: StructureKind;
  rotation: Rotation;
  label: string;
  outOfRange?: boolean;
}

// ── Component ──────────────────────────────────────────────────────────────
const BuildingNode = memo(({ id, data, selected }: NodeProps) => {
  const [hovered, setHovered] = React.useState(false);
  const { kind, rotation, label, outOfRange } = data as unknown as BuildingNodeData;
  const def = STRUCTURE_DEFS[kind];
  const ports = getEffectivePorts(def, rotation);
  const colors = KIND_COLORS[kind] ?? { bg: '#0f172a', border: '#64748b', text: '#f1f5f9', glow: '#64748b22' };
  const Icon = KIND_ICONS[kind] ?? Box;
  const { setNodes, setEdges, deleteElements } = useReactFlow();

  const isRotated90or270 = rotation === 1 || rotation === 3;
  const displayCols = isRotated90or270 ? def.rows : def.cols;
  const displayRows = isRotated90or270 ? def.cols : def.rows;
  const width  = displayCols * GRID_PX;
  const height = displayRows * GRID_PX;

  const borderColor = outOfRange ? '#ef4444' : selected ? '#fff' : colors.border;
  const accentColor = outOfRange ? '#ef4444' : colors.border;

  return (
    <div 
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{ position: 'relative', width, height }}
    >
      {kind === 'ElectricPylon' && (selected || hovered) && (
        <div 
          className="pylon-range-indicator"
          style={{
            position: 'absolute',
            top: -5 * GRID_PX,
            left: -5 * GRID_PX,
            width: 12 * GRID_PX,
            height: 12 * GRID_PX,
            backgroundColor: 'rgba(59, 130, 246, 0.03)',
            border: '2px dashed rgba(59, 130, 246, 0.25)',
            boxShadow: 'inset 0 0 50px rgba(59, 130, 246, 0.1)',
            borderRadius: 12,
            pointerEvents: 'none',
            zIndex: -1,
            animation: 'pylon-pulse 3s infinite ease-in-out'
          }} 
        />
      )}

      {/* Action Buttons */}
      <div style={{ position: 'absolute', top: -20, right: 0, display: 'flex', gap: 4, zIndex: 10 }}>
        {/* Rotate Button */}
        <button
          title="Rotate building"
          onClick={(e) => {
            e.stopPropagation();
            setNodes((nds) => nds.map(n => {
              if (n.id !== id) return n;
              const d = n.data as unknown as BuildingNodeData;
              // Clear paths for this node on rotate
              setEdges((eds) => eds.map(e => e.source === id || e.target === id 
                ? { ...e, data: { ...e.data, pathData: null } } 
                : e
              ));
              return { ...n, data: { ...d, rotation: ((d.rotation || 0) + 1) % 4 } as any };
            }));
          }}
          style={{
            width: 18,
            height: 18,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: `${colors.border}22`,
            border: `1px solid ${colors.border}44`,
            borderRadius: 3,
            color: colors.text,
            cursor: 'pointer',
            transition: 'all 0.15s',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = colors.border;
            e.currentTarget.style.color = colors.bg === '#1a0505' ? '#fff' : colors.bg;
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = `${colors.border}22`;
            e.currentTarget.style.color = colors.text;
          }}
        >
          <RotateCw size={10} strokeWidth={3} />
        </button>

        {/* Delete Button */}
        <button
          title="Remove building"
          onClick={(e) => {
            e.stopPropagation();
            deleteElements({ nodes: [{ id }] });
          }}
          style={{
            width: 18,
            height: 18,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#ef444422',
            border: '1px solid #ef444444',
            borderRadius: 3,
            color: '#ef4444',
            cursor: 'pointer',
            transition: 'all 0.15s',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = '#ef4444';
            e.currentTarget.style.color = '#fff';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = '#ef444422';
            e.currentTarget.style.color = '#ef4444';
          }}
        >
          <X size={12} strokeWidth={3} />
        </button>
      </div>

      <div
        style={{
          width: '100%',
          height: '100%',
          backgroundColor: outOfRange ? '#1a0505' : colors.bg,
          border: `1px solid ${borderColor}`,
          borderRadius: 4,
          boxShadow: selected ? `0 0 20px ${colors.glow}` : 'none',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
          cursor: 'grab',
          transition: 'all 0.15s cubic-bezier(0.4, 0, 0.2, 1)',
          overflow: 'hidden',
        }}
      >
      {/* Blueprint Scanline Overlay */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: `
            linear-gradient(to bottom, transparent 50%, rgba(255,255,255,0.02) 50%) 0 0 / 100% 4px,
            radial-gradient(circle at 50% 50%, ${colors.glow} 0%, transparent 100%)
          `,
          pointerEvents: 'none',
          opacity: 0.6,
        }}
      />

      {/* Grid Pattern */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: `
            linear-gradient(${accentColor}20 1px, transparent 1px),
            linear-gradient(90deg, ${accentColor}20 1px, transparent 1px)
          `,
          backgroundSize: `${GRID_PX}px ${GRID_PX}px`,
          pointerEvents: 'none',
        }}
      />

      {/* Corner Brackets */}
      <CornerBracket position="tl" color={accentColor} />
      <CornerBracket position="tr" color={accentColor} />
      <CornerBracket position="bl" color={accentColor} />
      <CornerBracket position="br" color={accentColor} />



      {/* Main Content Group */}
      <div 
        style={{ 
          display: 'flex', 
          flexDirection: 'column', 
          alignItems: 'center', 
          gap: 6, 
          zIndex: 1,
          transform: `rotate(${rotation * 90}deg)`,
          transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
        }}
      >
        <Icon 
          size={Math.min(32, (isRotated90or270 ? height : width) * 0.4)} 
          strokeWidth={1.5} 
          color={outOfRange ? '#ef4444' : colors.text} 
          style={{ filter: `drop-shadow(0 0 8px ${accentColor}66)` }}
        />
        <span
          style={{
            color: outOfRange ? '#ef4444' : colors.text,
            fontSize: Math.max(9, Math.min(12, ((isRotated90or270 ? height : width) / label.length) * 1.5)),
            fontWeight: 700,
            letterSpacing: '0.05em',
            textTransform: 'uppercase',
            textAlign: 'center',
            padding: '0 8px',
          }}
        >
          {label}
        </span>
      </div>

      {/* Status Warning */}
      {outOfRange && (
        <div
          style={{
            position: 'absolute',
            bottom: 6,
            left: '50%',
            transform: 'translateX(-50%)',
            background: '#ef4444',
            color: '#fff',
            fontSize: 8,
            fontWeight: 900,
            padding: '1px 6px',
            borderRadius: 2,
            whiteSpace: 'nowrap',
            boxShadow: '0 0 10px #ef444488',
            animation: 'pulse 2s infinite'
          }}
        >
          POWER_DISCONNECTED
        </div>
      )}

      {ports.map((port, baseIdx) => {
          const isInput = port.kind === 'input';
          const handleId = `${port.kind}-${baseIdx}`;
          const face = port.face;
          
          // To correctly position multiple ports on the same face, we need to know 
          // their index WITHIN that face after rotation
          const facePorts = ports.filter(p => p.face === face);
          const idxInFace = facePorts.indexOf(port);
          const totalInFace = facePorts.length;
          const offsetPct = ((idxInFace + 0.5) / totalInFace) * 100;

          const style: React.CSSProperties = {
            background: isInput ? '#3b82f6' : '#f97316',
            border: '2px solid #0f111a',
            width: 14,
            height: 14,
            borderRadius: '50%',
            zIndex: 20,
            cursor: 'crosshair',
          };

          const pos = FACE_TO_POSITION[face];

          // Explicitly clear default positioning and apply custom offsets to force correct handle location
          const handleStyle: React.CSSProperties = {
            ...style,
            top: 'auto',
            bottom: 'auto',
            left: 'auto',
            right: 'auto',
            transform: 'none',
          };

          if (face === 'top') {
            handleStyle.top = 0;
            handleStyle.left = `${offsetPct}%`;
            handleStyle.transform = 'translate(-50%, -50%)';
          } else if (face === 'bottom') {
            handleStyle.bottom = 0;
            handleStyle.left = `${offsetPct}%`;
            handleStyle.transform = 'translate(-50%, 50%)';
          } else if (face === 'left') {
            handleStyle.left = 0;
            handleStyle.top = `${offsetPct}%`;
            handleStyle.transform = 'translate(-50%, -50%)';
          } else if (face === 'right') {
            handleStyle.right = 0;
            handleStyle.top = `${offsetPct}%`;
            handleStyle.transform = 'translate(50%, -50%)';
          }

          return (
            <Handle
              key={handleId}
              id={handleId}
              type={isInput ? 'target' : 'source'}
              position={pos}
              style={handleStyle}
            />
          );
        })
      }
    </div>
    </div>
  );
});

BuildingNode.displayName = 'BuildingNode';

function CornerBracket({ position, color }: { position: 'tl' | 'tr' | 'bl' | 'br'; color: string }) {
  const isTop = position.startsWith('t');
  const isLeft = position.endsWith('l');
  
  return (
    <div
      style={{
        position: 'absolute',
        top: isTop ? -1 : 'auto',
        bottom: isTop ? 'auto' : -1,
        left: isLeft ? -1 : 'auto',
        right: isLeft ? 'auto' : -1,
        width: 8,
        height: 8,
        borderTop: isTop ? `2px solid ${color}` : 'none',
        borderBottom: isTop ? 'none' : `2px solid ${color}`,
        borderLeft: isLeft ? `2px solid ${color}` : 'none',
        borderRight: isLeft ? 'none' : `2px solid ${color}`,
        borderTopLeftRadius: position === 'tl' ? 4 : 0,
        borderTopRightRadius: position === 'tr' ? 4 : 0,
        borderBottomLeftRadius: position === 'bl' ? 4 : 0,
        borderBottomRightRadius: position === 'br' ? 4 : 0,
        pointerEvents: 'none',
      }}
    />
  );
}

export default BuildingNode;
