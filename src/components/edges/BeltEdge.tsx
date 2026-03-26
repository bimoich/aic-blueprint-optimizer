import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  type EdgeProps,
} from '@xyflow/react';

/**
 * BeltEdge — styled animated conveyor belt connection.
 * Orange dashed stroke with a "Belt" label at the midpoint.
 */
export default function BeltEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  data,
}: EdgeProps) {
  const [defaultPath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 16,
  });

  // If we have custom path points from the optimizer, build a polyline path
  const customPath = data?.pathData ? (data.pathData as string) : null;
  const edgePath = customPath || defaultPath;

  const trackColor = selected ? '#fbbf24' : '#f97316';

  return (
    <>
      {/* Belt Track Base */}
      <BaseEdge
        id={`${id}-base`}
        path={edgePath}
        style={{
          stroke: '#1e293b',
          strokeWidth: 44,
          strokeOpacity: 0.8,
          fill: 'none',
        }}
      />

      {/* Track Border / Casing */}
      <BaseEdge
        id={`${id}-case`}
        path={edgePath}
        style={{
          stroke: `${trackColor}22`,
          strokeWidth: 46,
          fill: 'none',
        }}
      />

      {/* Moving Energy Line */}
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: trackColor,
          strokeWidth: 4,
          fill: 'none',
          strokeOpacity: 0.8,
          strokeDasharray: '40 80',
          animation: 'energy-pulse 1.5s linear infinite',
          filter: `drop-shadow(0 0 6px ${trackColor})`,
        }}
      />

      {/* Directional Arrows (Chevrons) */}
      <BaseEdge
        id={`${id}-arrows`}
        path={edgePath}
        style={{
          stroke: trackColor,
          strokeWidth: 12,
          fill: 'none',
          strokeDasharray: '2 18',
          strokeLinecap: 'butt',
          animation: 'belt-flow 0.8s linear infinite',
          strokeOpacity: 0.4,
        }}
      />

      <style>{`
        @keyframes belt-flow {
          from { stroke-dashoffset: 20; }
          to   { stroke-dashoffset: 0; }
        }
        @keyframes energy-pulse {
          0%   { stroke-opacity: 0.4; stroke-dashoffset: 120; }
          50%  { stroke-opacity: 0.9; }
          100% { stroke-opacity: 0.4; stroke-dashoffset: 0; }
        }
      `}</style>

      {/* Label */}
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: 'all',
            background: '#13141f',
            border: `1px solid ${trackColor}66`,
            borderRadius: 4,
            padding: '1px 5px',
            fontSize: 9,
            fontWeight: 700,
            color: trackColor,
            letterSpacing: '0.08em',
            userSelect: 'none',
          }}
          className="nodrag nopan"
        >
          BELT
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
