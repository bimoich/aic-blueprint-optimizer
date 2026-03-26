import { useCallback, useRef, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  BackgroundVariant,
  type OnConnect,
  type Node,
  type Edge,
  type Connection,
  useNodesState,
  useEdgesState,
  useReactFlow,
} from '@xyflow/react';
import { Sparkles, RotateCcw } from 'lucide-react';
import '@xyflow/react/dist/style.css';

import BuildingNode, { GRID_PX, type BuildingNodeData } from './nodes/BuildingNode';
import BeltEdge from './edges/BeltEdge';
import { 
  autoLayout, 
  routeEdges, 
  getUnwalkableCells, 
  getDepotInfo,
  calculateFootprint
} from '../utils/optimizer';
import { 
  STRUCTURE_DEFS, 
  isWithinPylonZone, 
  type StructureKind, 
  type Rotation 
} from '../types/structures';

// ── Node / edge type registries ────────────────────────────────────────────
const nodeTypes = { building: BuildingNode };
const edgeTypes = { belt: BeltEdge };

// ── Snap to grid ───────────────────────────────────────────────────────────
const SNAP: [number, number] = [GRID_PX, GRID_PX];

// ── Initial nodes state ────────────────────────────────────────────────────
const initialNodes: Node[] = [];



// ── Power-zone computation (for drag/drop) ─────────────────────────────────
function applyPowerCheck(nodes: Node[]): Node[] {
  const pylons = nodes.filter(
    (n) => (n.data as unknown as BuildingNodeData).kind === 'ElectricPylon',
  );

  return nodes.map((node) => {
    const nodeData = node.data as unknown as BuildingNodeData;
    const def = STRUCTURE_DEFS[nodeData.kind];

    // If it doesn't need power, it's never "out of range"
    if (!def.needsPower) {
      if (nodeData.outOfRange === false) return node;
      return { ...node, data: { ...node.data, outOfRange: false } };
    }

    const isPowered = pylons.some(p => {
      const pGridPos = { x: p.position.x / GRID_PX, y: p.position.y / GRID_PX };
      return isWithinPylonZone(
        {
          id: node.id,
          kind: nodeData.kind,
          position: { x: node.position.x / GRID_PX, y: node.position.y / GRID_PX },
          rotation: nodeData.rotation,
        },
        pGridPos,
      );
    });

    const outOfRange = !isPowered;

    if (nodeData.outOfRange === outOfRange) return node;
    return { ...node, data: { ...node.data, outOfRange } };
  });
}

// ── Canvas component ───────────────────────────────────────────────────────
export default function FactoryCanvas() {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const [allowExceedWidth, setAllowExceedWidth] = useState(false);
  const [footprint, setFootprint] = useState<{ width: number; height: number } | null>(null);
  const { screenToFlowPosition, fitView } = useReactFlow();

  // ── Belt connection ──────────────────────────────────────────────────────
  const onConnect: OnConnect = useCallback(
    (params) =>
      setEdges((eds) =>
        addEdge(
          {
            ...params,
            type: 'belt',
          },
          eds,
        ),
      ),
    [setEdges],
  );

  const isValidConnection = useCallback((edge: Edge | Connection) => {
    const srcOk = edge.sourceHandle?.startsWith('output-') ?? false;
    const tgtOk = edge.targetHandle?.startsWith('input-') ?? false;
    return srcOk && tgtOk;
  }, []);

  // ── Main Layout Function ──────────────────────────────────────────────────
  const handleAutoLayout = useCallback(() => {
    // We pass snapshots of current nodes/edges to the solver
    const result = autoLayout(nodes, edges, GRID_PX, allowExceedWidth);
    
    setNodes((currentNodes) => {
      const resultGroup = new Map(result.nodes.map(n => [n.id, n]));
      
      const updatedNodes = currentNodes.map((n) => {
        const nr = resultGroup.get(n.id);
        if (!nr) return n;
        resultGroup.delete(n.id);
        return {
          ...n,
          position: { x: nr.x, y: nr.y },
          data: { ...n.data, rotation: nr.rotation, outOfRange: nr.outOfRange }
        };
      });

      const newSpawnedNodes: Node[] = Array.from(resultGroup.values()).map(rn => {
        const def = STRUCTURE_DEFS['ElectricPylon'];
        return {
          id: rn.id,
          type: 'building',
          position: { x: rn.x, y: rn.y },
          data: {
             kind: 'ElectricPylon',
             rotation: 0,
             label: def.label,
             outOfRange: false
          } satisfies BuildingNodeData
        };
      });

      return [...updatedNodes, ...newSpawnedNodes];
    });

    setEdges((currentEdges) =>
      currentEdges.map((e) => {
        const bp = result.beltPaths.find((p) => p.id === e.id);
        if (bp) {
          return {
            ...e,
            sourceHandle: bp.sourceHandle || e.sourceHandle,
            targetHandle: bp.targetHandle || e.targetHandle,
            data: { ...e.data, pathData: bp.pathData },
          };
        }
        return e;
      }),
    );
    setFootprint(result.footprint);
    setTimeout(() => fitView({ duration: 800, padding: 0.4 }), 50);
  }, [nodes, edges, setNodes, setEdges, fitView, allowExceedWidth]);

  const handleClear = useCallback(() => {
    setNodes(initialNodes);
    setEdges([]);
    setFootprint(null);
  }, [setNodes, setEdges]);

  // ── Handlers (drag stop / drop) ──────────────────────────────────────────
  const onNodeDragStop = useCallback(
    (_evt: React.MouseEvent, _node: Node) => {
      // 1. Functional update to ensure we have the absolute latest set of ALL nodes for power
      setNodes((current) => {
        const poweredNodes = applyPowerCheck(current);
        
        // 2. Perform mass updates (Footprint) based on the latest positions
        const footprintData = calculateFootprint(poweredNodes.map(n => ({
          kind: (n.data as any).kind,
          x: n.position.x,
          y: n.position.y,
          rotation: (n.data as any).rotation || 0
        })), GRID_PX);
        setFootprint({ width: footprintData.width, height: footprintData.height });

        return poweredNodes;
      });

      // 3. Re-route ALL edges dynamically
      setEdges((currentEdges) => {
        // We need the latest nodes to calculate unwalkable cells
        // Since setNodes is async, we might want to pass the updated nodes or rely on the fact that 
        // they will be updated in the next render. However, for immediate feedback, 
        // we can calculate the latest state here or use the 'nodes' from the component scope 
        // if we are sure they are fresh enough. 
        // Actually, 'nodes' in the component scope might be stale.
        // Let's use a functional update for setEdges but refer to nodes as they are.
        
        const placedBuildings = nodes.map(n => ({
          id: n.id,
          x: Math.round(n.position.x / GRID_PX),
          y: Math.round(n.position.y / GRID_PX),
          rotation: (n.data as any).rotation as Rotation,
          kind: (n.data as any).kind as StructureKind
        }));
        const pylons = nodes
          .filter(n => (n.data as any).kind === 'ElectricPylon')
          .map(n => ({ x: Math.round(n.position.x / GRID_PX), y: Math.round(n.position.y / GRID_PX) }));

        const { unwalkableCells, buildingNeighbors } = getUnwalkableCells(placedBuildings, pylons);
        const depotInfo = getDepotInfo(nodes, GRID_PX);
        
        const newPathData = routeEdges(
          currentEdges,
          placedBuildings,
          unwalkableCells,
          buildingNeighbors,
          GRID_PX,
          64, 32, // worldSize, worldOffset (defaults from optimizer)
          depotInfo.isHorizontalDepot,
          depotInfo.minDepotY,
          depotInfo.minDepotX,
          depotInfo.depotMaxX,
          depotInfo.depotMaxY
        );

        return currentEdges.map(e => {
          const p = newPathData.find(np => np.id === e.id);
          if (p) {
            return {
              ...e,
              sourceHandle: p.sourceHandle,
              targetHandle: p.targetHandle,
              data: { ...e.data, pathData: p.pathData }
            };
          }
          return e;
        });
      });
    },
    [setNodes, setEdges, nodes]
  );

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();

      const kind = e.dataTransfer.getData('application/xyflow-building') as StructureKind;
      if (!kind || !STRUCTURE_DEFS[kind]) return;

      const def = STRUCTURE_DEFS[kind];
      const position = screenToFlowPosition({ x: e.clientX, y: e.clientY });

      const snappedX = Math.round(position.x / GRID_PX) * GRID_PX;
      const snappedY = Math.round(position.y / GRID_PX) * GRID_PX;

      const newNode: Node = {
        id: `${kind}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        type: 'building',
        position: { x: snappedX, y: snappedY },
        data: {
          kind,
          rotation: 0,
          label: def.label,
          outOfRange: false,
        } satisfies BuildingNodeData,
      };

      setNodes((nds) => applyPowerCheck([...nds, newNode]));
    },
    [screenToFlowPosition, setNodes],
  );

  return (
    <div
      ref={reactFlowWrapper}
      style={{ flex: 1, height: '100%', position: 'relative' }}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeDragStop={onNodeDragStop}
        onDrop={onDrop}
        onDragOver={onDragOver}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        isValidConnection={isValidConnection}
        snapToGrid
        snapGrid={SNAP}
        fitView
        fitViewOptions={{ padding: 0.3 }}
        minZoom={0.15}
        maxZoom={2}
        connectionLineStyle={{ stroke: '#f97316', strokeWidth: 2, strokeDasharray: '6 3' }}
        style={{ background: '#0d0e18' }}
      >
        {/* Blueprint grid lines (every 64px = 1 unit) */}
        <Background
          id="blueprint"
          variant={BackgroundVariant.Lines}
          gap={GRID_PX}
          lineWidth={1}
          color="#1e2035"
        />

        {/* Minimap */}
        <MiniMap
          nodeColor={(node) => {
            const data = node.data as unknown as BuildingNodeData;
            if (data?.outOfRange) return '#ef4444';
            const MINIMAP_COLORS: Record<string, string> = {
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
            return MINIMAP_COLORS[data?.kind] ?? '#6b7280';
          }}
          style={{
            background: '#13141f',
            border: '1px solid #1e2030',
            borderRadius: 8,
          }}
          maskColor="#0d0e1888"
        />

        {/* Controls */}
        <Controls
          style={{
            background: '#13141f',
            border: '1px solid #1e2030',
            borderRadius: 8,
          }}
        />
      </ReactFlow>

      {/* Control Buttons (Floating UI) */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          right: 12,
          display: 'flex',
          gap: 12,
          alignItems: 'center',
          zIndex: 10
        }}
      >
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#94a3b8', fontSize: 13, cursor: 'pointer' }}>
          <input 
            type="checkbox" 
            checked={allowExceedWidth}
            onChange={(e) => setAllowExceedWidth(e.target.checked)}
            style={{ accentColor: '#7c3aed', width: 16, height: 16, cursor: 'pointer' }}
          />
          Allow Exceed Width
        </label>

        <button
          onClick={handleAutoLayout}
          style={{
            background: 'linear-gradient(135deg, #aa3bff 0%, #7c3aed 100%)',
            color: '#fff',
            border: 'none',
            borderRadius: 8,
            padding: '8px 14px',
            fontSize: 12,
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(124, 58, 237, 0.4)',
            transition: 'transform 0.15s'
          }}
          onMouseDown={(e) => e.currentTarget.style.transform = 'scale(0.95)'}
          onMouseUp={(e) => e.currentTarget.style.transform = 'scale(1)'}
        >
          <Sparkles size={14} />
          GENERATE
        </button>

        <button
          onClick={handleClear}
          title="Clear all units"
          style={{
            background: '#13141f',
            color: '#ef4444',
            border: '1px solid #ef444433',
            borderRadius: 8,
            padding: '8px',
            cursor: 'pointer',
            transition: 'background 0.2s'
          }}
          onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#2a1a2e'}
          onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
        >
          <RotateCcw size={16} />
        </button>

        {footprint && (
          <div style={{
            background: 'rgba(19, 20, 31, 0.8)',
            backdropFilter: 'blur(4px)',
            border: '1px solid rgba(124, 58, 237, 0.3)',
            borderRadius: 8,
            padding: '8px 12px',
            color: '#c084fc',
            fontSize: 12,
            fontWeight: 800,
            fontFamily: 'monospace',
            boxShadow: '0 4px 12px rgba(0,0,0,0.2)'
          }}>
            FOOTPRINT: {footprint.width} x {footprint.height}
          </div>
        )}
      </div>

      {/* Legend */}
      <div
        style={{
          position: 'absolute',
          bottom: 12,
          left: 12,
          background: '#13141fcc',
          backdropFilter: 'blur(8px)',
          border: '1px solid #1e2030',
          borderRadius: 8,
          padding: '8px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: 5,
          zIndex: 5,
          pointerEvents: 'none',
        }}
      >
        <LegendRow color="#3b82f6" label="Input port — drag to connect" />
        <LegendRow color="#f97316" label="Output port — drag to start belt" />
        <LegendRow color="#ef4444" label="Out of Pylon power range" />
      </div>

      {/* Drop hint */}
      {nodes.length === 0 && (
        <div
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            pointerEvents: 'none',
            textAlign: 'center',
            color: '#2d3048',
          }}
        >
          <p style={{ margin: 0, fontSize: 13, fontWeight: 500 }}>
            drag a structure here to begin
          </p>
        </div>
      )}
    </div>
  );
}

function LegendRow({ color, label }: { color: string; label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
      <div style={{ width: 8, height: 8, borderRadius: '50%', background: color, flexShrink: 0 }} />
      <span style={{ fontSize: 10, color: '#6b7280' }}>{label}</span>
    </div>
  );
}
