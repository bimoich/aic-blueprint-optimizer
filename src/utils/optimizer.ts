// Custom A* logic is now built-in to handle path penalties correctly
import { 
  STRUCTURE_DEFS, 
  type StructureKind, 
  type Rotation, 
  type Direction,
  isWithinPylonZone
} from '../types/structures';
import { 
  findAStarPath, 
  getEdgeKey 
} from './pathfinding';


/**
 * Result of the layout optimization
 */
export interface LayoutResult {
  nodes: { id: string; x: number; y: number; rotation: Rotation; outOfRange?: boolean }[];
  beltPaths: { id: string; pathData: string; sourceHandle?: string; targetHandle?: string }[];
  footprint: { width: number; height: number };
}

/**
 * Building info for the packer
 */
interface Building {
  id: string;
  kind: StructureKind;
  width: number;
  height: number;
  area: number;
  rotation: Rotation;
}

/**
 * Helper to get dimensions after rotation
 */
export function getDisplayDims(kind: StructureKind, rotation: Rotation) {
  const def = STRUCTURE_DEFS[kind];
  if (!def) return { w: 0, h: 0 };
  const isRotated = rotation === 1 || rotation === 3;
  return {
    w: isRotated ? def.rows : def.cols,
    h: isRotated ? def.cols : def.rows
  };
}

/**
 * Calculate the total footprint of a set of nodes
 */
export function calculateFootprint(
  nodes: { x: number; y: number; rotation: Rotation; kind: StructureKind }[],
  gridSize: number = 64
) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  nodes.forEach(n => {
    const { w, h } = getDisplayDims(n.kind, n.rotation);
    const gx = Math.round(n.x / gridSize);
    const gy = Math.round(n.y / gridSize);
    if (gx < minX) minX = gx;
    if (gy < minY) minY = gy;
    if (gx + w > maxX) maxX = gx + w;
    if (gy + h > maxY) maxY = gy + h;
  });

  if (minX === Infinity) return { width: 0, height: 0, minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return { 
    width: maxX - minX, 
    height: maxY - minY,
    minX, minY, maxX, maxY
  };
}

/**
 * main optimization function
 */
export function autoLayout(
  nodes: any[], 
  edges: any[], 
  gridSize: number = 64,
  allowExceedWidth: boolean = false
): LayoutResult {
  const worldSize = 64; 
  const worldOffset = 32; 

  const fixedNodes = nodes.filter(n => n.data.kind === 'ElectricPylon' || n.data.kind === 'DepotUnloader');
  
  let pylons = fixedNodes
    .filter(n => n.data.kind === 'ElectricPylon')
    .map(n => ({
      id: n.id,
      x: Math.round(n.position.x / gridSize),
      y: Math.round(n.position.y / gridSize)
    }));

  const { isHorizontalDepot, minDepotY, minDepotX, depotMaxX, depotMaxY, depotCenter } = getDepotInfo(fixedNodes, gridSize);

  if (pylons.length === 0) {
    pylons = [{ id: 'pylon-auto-1', x: depotCenter.x, y: isHorizontalDepot ? depotMaxY + 2 : depotCenter.y }];
  }
  
  const buildingsToPlace: Building[] = nodes
    .filter(n => n.data.kind !== 'ElectricPylon' && n.data.kind !== 'DepotUnloader')
    .map(n => {
      const def = STRUCTURE_DEFS[n.data.kind as StructureKind];
      const connCount = edges.filter((e: any) => e.source === n.id || e.target === n.id).length;
      return {
        id: n.id,
        kind: n.data.kind as StructureKind,
        width: def.cols,
        height: def.rows,
        area: def.cols * def.rows,
        rotation: 0 as Rotation,
        connCount
      };
    })
    .sort((a, b) => (b.connCount * 100 + b.area) - (a.connCount * 100 + a.area));

  const placedBuildings: { id: string; x: number; y: number; rotation: Rotation; kind: StructureKind }[] = [];
  
  // Anchor Depots mapping
  const unloaderExactCoords = new Map<string, { x: number; y: number }>();
  fixedNodes.filter(n => n.data.kind === 'DepotUnloader').forEach(n => {
    unloaderExactCoords.set(n.id, { x: n.position.x, y: n.position.y });
    placedBuildings.push({
      id: n.id,
      x: Math.round(n.position.x / gridSize),
      y: Math.round(n.position.y / gridSize),
      rotation: (n.data.rotation as Rotation) || 0,
      kind: n.data.kind as StructureKind
    });
  });

  const resultPylons = [...pylons];
  const buildingsQueue = [...buildingsToPlace];
  const occupiedTiles = new Set<string>();
  const globalPorts = new Set<string>();

  function isBlocked(x: number, y: number) {
    return occupiedTiles.has(`${x},${y}`) || globalPorts.has(`${x},${y}`);
  }

  // Pre-mark pylons and fixed buildings
  resultPylons.forEach(p => {
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        occupiedTiles.add(`${p.x + c},${p.y + r}`);
      }
    }
  });

  placedBuildings.forEach(pb => {
    const { w, h } = getDisplayDims(pb.kind, pb.rotation);
    for (let r = 0; r < h; r++) {
      for (let c = 0; c < w; c++) {
        occupiedTiles.add(`${pb.x + c},${pb.y + r}`);
      }
    }
    const ports = [...getActualPorts(pb as any, 'input'), ...getActualPorts(pb as any, 'output')];
    ports.forEach(p => globalPorts.add(`${p.x},${p.y}`));
  });

  while (buildingsQueue.length > 0) {
    const b = buildingsQueue.shift()!;
    let bestSlot: { x: number; y: number; rot: Rotation; dist: number } | null = null;
    let bestUnpoweredSpot: { x: number; y: number; rot: Rotation; dist: number } | null = null;
    const rotations: Rotation[] = [0, 1, 2, 3];

    for (const rot of rotations) {
      const { w, h } = getDisplayDims(b.kind, rot);
      for (let gy = 0; gy < worldSize - h + 1; gy++) {
        for (let gx = 0; gx < worldSize - w + 1; gx++) {
          const rx = gx - worldOffset;
          const ry = gy - worldOffset;

          const fitW = w;
          const fitH = h;

          if (isHorizontalDepot && ry <= minDepotY) continue;

          if (!allowExceedWidth) {
            if (isHorizontalDepot) {
              if (rx < minDepotX || rx + fitW > depotMaxX) continue;
            } else {
              if (ry < minDepotY || ry + fitH > depotMaxY) continue;
            }
          }

          let canFit = true;
          for (let row = 0; row < h; row++) {
            for (let col = 0; col < fitW; col++) {
              if (rx + col < -worldOffset || rx + col >= worldSize - worldOffset || ry + row >= worldSize - worldOffset) {
                canFit = false;
                break;
              }
              if (isBlocked(rx + col, ry + row)) {
                canFit = false;
                break;
              }
            }
            if (!canFit) break;
          }

          if (canFit) {
             const newPorts = [...getActualPorts({ kind: b.kind, x: rx, y: ry, rotation: rot } as any, 'input'), ...getActualPorts({ kind: b.kind, x: rx, y: ry, rotation: rot } as any, 'output')];
             for (const p of newPorts) {
               if (isBlocked(p.x, p.y)) {
                 canFit = false;
                 break;
               }
             }
          }

          if (canFit) {
            const rxCenter = rx + w / 2;
            const ryCenter = ry + h / 2;
            const dx = rxCenter - depotCenter.x;
            const dy = ryCenter - depotCenter.y;
            const centerDist = dx*dx + dy*dy;

            let connCost = 0;
            let tooCloseToPort = false;
            const relatedEdges = edges.filter((e: any) => e.source === b.id || e.target === b.id);
            relatedEdges.forEach((e: any) => {
              const otherId = e.source === b.id ? e.target : e.source;
              const other = placedBuildings.find(pb => pb.id === otherId);
              if (other) {
                const bKind = e.source === b.id ? 'output' : 'input';
                const oKind = e.source === b.id ? 'input' : 'output';
                const bPorts = getActualPorts({ kind: b.kind, x: rx, y: ry, rotation: rot }, bKind);
                const oPorts = getActualPorts({ kind: other.kind, x: other.x, y: other.y, rotation: other.rotation }, oKind);
                
                let minPortDist = Infinity;
                for (const bp of bPorts) {
                  for (const op of oPorts) {
                    const pd = Math.abs(bp.x - op.x) + Math.abs(bp.y - op.y);
                    if (pd < minPortDist) minPortDist = pd;
                    if (pd < 2) tooCloseToPort = true; // Needs at least 1 tile gap (path length >= 3)
                  }
                }
                if (minPortDist !== Infinity) connCost += minPortDist;
              }
            });

            if (tooCloseToPort) continue; // Block configuration if ports are directly touching or same

            let rotationPenalty = 0;
            if (rot !== 0) rotationPenalty += 3000; // Restored higher penalty for any rotation
            // Higher penalty for StashProtocol rotation unless very beneficial
            if (b.kind === 'StashProtocol' && rot !== 0) rotationPenalty += 5000;

            let neighborsOccupied = 0; // Declare neighborsOccupied
            // Scan a 3-tile radius to encourage compaction and leave space for belts
            for (let row = -3; row <= h+2; row++) {
              for (let col = -3; col <= w+2; col++) {
                if (row < 0 || row >= h || col < 0 || col >= w) {
                  if (occupiedTiles.has(`${rx + col},${ry + row}`)) neighborsOccupied++;
                }
              }
            }
            const packingBonus = neighborsOccupied * 1200; // Even more aggressive packing
            
            // Heuristic for global compactness: prefer spots that don't increase the current bounding box
            let bboxPenalty = 0;
            if (placedBuildings.length > 0) {
              const currentBBox = calculateFootprint(placedBuildings.map(pb => ({ ...pb, x: pb.x * gridSize, y: pb.y * gridSize })), gridSize);
              // Distance to existing cluster center
              const clusterCx = (currentBBox.minX + currentBBox.maxX) / 2;
              const clusterCy = (currentBBox.minY + currentBBox.maxY) / 2;
              const distToCluster = Math.abs(rxCenter - clusterCx) + Math.abs(ryCenter - clusterCy);
              
              if (rx < currentBBox.minX) bboxPenalty += (currentBBox.minX - rx) * 2000;
              if (rx + w > currentBBox.maxX) bboxPenalty += (rx + w - currentBBox.maxX) * 2000;
              if (ry < currentBBox.minY) bboxPenalty += (currentBBox.minY - ry) * 2000;
              if (ry + h > currentBBox.maxY) bboxPenalty += (ry + h - currentBBox.maxY) * 8000; 
              
              bboxPenalty += distToCluster * 20;
            }

            const score = (connCost * 40) + (centerDist * 0.05) + (ry * 1000) - packingBonus + bboxPenalty + rotationPenalty;

            const isPowered = resultPylons.some(p => isWithinPylonZone({
               id: 'dummy', kind: b.kind, position: { x: rx, y: ry }, rotation: rot
            }, { x: p.x, y: p.y }));

            if (isPowered) {
              if (!bestSlot || score < bestSlot.dist) {
                bestSlot = { x: rx, y: ry, rot, dist: score };
              }
            } else {
              if (!bestUnpoweredSpot || score < bestUnpoweredSpot.dist) {
                bestUnpoweredSpot = { x: rx, y: ry, rot, dist: score };
              }
            }
          }
        }
      }
    }

    if (!bestSlot && bestUnpoweredSpot) {
      const { w, h } = getDisplayDims(b.kind, bestUnpoweredSpot.rot);
      
      // Search for a valid 2x2 spot for the pylon nearby
      let pylonSpot: { x: number; y: number } | null = null;
      
      // Search in expanding squares around the building
      for (let dist = 1; dist <= 6 && !pylonSpot; dist++) {
        for (let dy = -dist; dy <= h + dist - 2; dy++) {
          for (let dx = -dist; dx <= w + dist - 2; dx++) {
            // Only check the perimeter of the current 'dist'
            if (Math.abs(dx) < dist && Math.abs(dy) < dist && dx >= 0 && dy >= 0) continue; 

            const px = bestUnpoweredSpot.x + dx;
            const py = bestUnpoweredSpot.y + dy;
            
            // Bounds check
            if (px < -worldOffset || px >= worldSize - worldOffset - 1) continue;
            if (py < -worldOffset || py >= worldSize - worldOffset - 1) continue;

            // Check if 2x2 area is empty
            let canFitPylon = true;
            for (let pr = 0; pr < 2; pr++) {
              for (let pc = 0; pc < 2; pc++) {
                const tx = px + pc;
                const ty = py + pr;
                if (isBlocked(tx, ty)) {
                  canFitPylon = false;
                  break;
                }
                // Also check if pylon overlaps with the building itself
                if (tx >= bestUnpoweredSpot.x && tx < bestUnpoweredSpot.x + w &&
                    ty >= bestUnpoweredSpot.y && ty < bestUnpoweredSpot.y + h) {
                  canFitPylon = false;
                  break;
                }
              }
              if (!canFitPylon) break;
            }

            if (canFitPylon) {
              if (isWithinPylonZone({ kind: b.kind, position: { x: bestUnpoweredSpot.x, y: bestUnpoweredSpot.y }, rotation: bestUnpoweredSpot.rot, id: 'tmp' }, { x: px, y: py })) {
                pylonSpot = { x: px, y: py };
                break;
              }
            }
          }
        }
      }

      if (pylonSpot) {
        const newP = {
          id: `pylon-auto-${resultPylons.length + 1}`,
          x: pylonSpot.x,
          y: pylonSpot.y
        };
        resultPylons.push(newP);
        for (let r = 0; r < 2; r++) {
          for (let c = 0; c < 2; c++) {
            occupiedTiles.add(`${newP.x + c},${newP.y + r}`);
          }
        }
        bestSlot = bestUnpoweredSpot;
      }
    }

    if (bestSlot) {
      const { w, h } = getDisplayDims(b.kind, bestSlot.rot);
      for (let r = 0; r < h; r++) {
        for (let c = 0; c < w; c++) {
          occupiedTiles.add(`${bestSlot.x + c},${bestSlot.y + r}`);
        }
      }
      const ports = [...getActualPorts({ kind: b.kind, x: bestSlot.x, y: bestSlot.y, rotation: bestSlot.rot } as any, 'input'), ...getActualPorts({ kind: b.kind, x: bestSlot.x, y: bestSlot.y, rotation: bestSlot.rot } as any, 'output')];
      ports.forEach(p => globalPorts.add(`${p.x},${p.y}`));
      placedBuildings.push({ id: b.id, x: bestSlot.x, y: bestSlot.y, rotation: bestSlot.rot, kind: b.kind });
    }
  }


  // 4. Pathfind Belts
  const { unwalkableCells, buildingNeighbors } = getUnwalkableCells(placedBuildings, resultPylons);

  const routes = routeEdges(
    edges, 
    placedBuildings, 
    unwalkableCells, 
    buildingNeighbors, 
    gridSize, 
    worldSize, 
    worldOffset, 
    isHorizontalDepot, 
    minDepotY, 
    minDepotX, 
    depotMaxX, 
    depotMaxY
  );

  const resultNodes = placedBuildings.map(pb => {
    const def = STRUCTURE_DEFS[pb.kind];
    const isReady = !def.needsPower || resultPylons.some(p => isWithinPylonZone({
      id: pb.id, kind: pb.kind, position: { x: pb.x, y: pb.y }, rotation: pb.rotation
    }, { x: p.x, y: p.y }));

    const exactCoord = unloaderExactCoords.get(pb.id);
    return {
      id: pb.id,
      x: exactCoord ? exactCoord.x : pb.x * gridSize,
      y: exactCoord ? exactCoord.y : pb.y * gridSize,
      rotation: pb.rotation,
      outOfRange: !isReady
    };
  });

  resultPylons.forEach(p => {
    resultNodes.push({ id: p.id, x: p.x * gridSize, y: p.y * gridSize, rotation: 0, outOfRange: false });
  });

  const footprintResult = calculateFootprint(
    resultNodes.map(rn => ({
      kind: rn.id.includes('pylon') ? 'ElectricPylon' : placedBuildings.find(pb => pb.id === rn.id)!.kind,
      x: rn.x,
      y: rn.y,
      rotation: rn.rotation
    })),
    gridSize
  );

  return { nodes: resultNodes, beltPaths: routes, footprint: { width: footprintResult.width, height: footprintResult.height } };
}

/**
 * Helper to get sets of blocked/neighboring tiles for a set of buildings and pylons.
 */
export function getUnwalkableCells(
  placedBuildings: { x: number; y: number; rotation: Rotation; kind: StructureKind }[],
  pylons: { x: number; y: number }[]
) {
  const unwalkableCells = new Set<string>();
  const buildingNeighbors = new Set<string>();
  
  placedBuildings.forEach(pb => {
    const { w, h } = getDisplayDims(pb.kind, pb.rotation);
    for (let r = 0; r < h; r++) {
      for (let c = 0; c < w; c++) {
        const x = pb.x + c;
        const y = pb.y + r;
        unwalkableCells.add(`${x},${y}`);
        for (let dr = -1; dr <= 1; dr++) {
           for (let dc = -1; dc <= 1; dc++) {
              buildingNeighbors.add(`${x + dc},${y + dr}`);
           }
        }
      }
    }
  });
  pylons.forEach(p => {
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        const x = p.x + c;
        const y = p.y + r;
        unwalkableCells.add(`${x},${y}`);
        for (let dr = -1; dr <= 1; dr++) {
           for (let dc = -1; dc <= 1; dc++) {
              buildingNeighbors.add(`${x + dc},${y + dr}`);
           }
        }
      }
    }
  });
  return { unwalkableCells, buildingNeighbors };
}

/**
 * Get unloader/depot alignment info.
 */
export function getDepotInfo(fixedNodes: any[], gridSize: number) {
  let minDepotY = Infinity;
  let depotMaxY = -Infinity;
  let minDepotX = Infinity;
  let depotMaxX = -Infinity;
  let sumX = 0;
  let sumY = 0;
  let count = 0;
  
  fixedNodes.filter(n => n.data.kind === 'DepotUnloader').forEach(n => {
    const x = Math.round(n.position.x / gridSize);
    const y = Math.round(n.position.y / gridSize);
    sumX += x;
    sumY += y;
    count++;
    if (x < minDepotX) minDepotX = x;
    if (y < minDepotY) minDepotY = y;
    const { w, h } = getDisplayDims('DepotUnloader', (n.data.rotation as Rotation) || 0);
    if (y + h > depotMaxY) depotMaxY = y + h;
    if (x + w > depotMaxX) depotMaxX = x + w;
  });
  
  if (count === 0) {
    return { 
      isHorizontalDepot: true, 
      minDepotY: -32, 
      depotMaxY: 0, 
      minDepotX: -32, 
      depotMaxX: 32,
      depotCenter: { x: 0, y: 0 }
    };
  }

  const isHorizontalDepot = (depotMaxX - minDepotX) >= (depotMaxY - minDepotY);
  const depotCenter = { 
    x: Math.round(sumX / count), 
    y: Math.round(sumY / count) 
  };
  return { isHorizontalDepot, minDepotY, depotMaxY, minDepotX, depotMaxX, depotCenter };
}

/**
 * Common A* priority queue
 */

/**
 * Route multiple edges between placed buildings.
 */
export function routeEdges(
  edges: any[],
  placedBuildings: { id: string; x: number; y: number; rotation: Rotation; kind: StructureKind }[],
  unwalkableCells: Set<string>,
  buildingNeighbors: Set<string>,
  gridSize: number,
  worldSize: number,
  worldOffset: number,
  isHorizontalDepot: boolean,
  minDepotY: number,
  minDepotX: number,
  depotMaxX: number,
  depotMaxY: number
) {
  const beltPaths: { id: string; pathData: string; sourceHandle?: string; targetHandle?: string }[] = [];
  const usedEdgesGlobal = new Set<string>();
  const usedPorts = new Set<string>();
  const tileUsageMap = new Map<string, 'none' | 'horiz' | 'vert' | 'crossing' | 'turn'>();

  edges.forEach(edge => {
    const srcNode = placedBuildings.find(n => n.id === edge.source);
    const tgtNode = placedBuildings.find(n => n.id === edge.target);
    if (srcNode && tgtNode) {
      // Determine source and target handles if already assigned
      const assignedSrcIdx = edge.sourceHandle?.startsWith('output-') 
        ? parseInt(edge.sourceHandle.split('-')[1]) 
        : undefined;
      const assignedTgtIdx = edge.targetHandle?.startsWith('input-') 
        ? parseInt(edge.targetHandle.split('-')[1]) 
        : undefined;

      const srcPorts = getActualPorts({ kind: srcNode.kind, x: srcNode.x, y: srcNode.y, rotation: srcNode.rotation }, 'output')
        .filter(p => !usedPorts.has(`${p.x},${p.y}`))
        .filter(p => assignedSrcIdx === undefined || p.baseIdx === assignedSrcIdx);
        
      const tgtPorts = getActualPorts({ kind: tgtNode.kind, x: tgtNode.x, y: tgtNode.y, rotation: tgtNode.rotation }, 'input')
        .filter(p => !usedPorts.has(`${p.x},${p.y}`))
        .filter(p => assignedTgtIdx === undefined || p.baseIdx === assignedTgtIdx);
      
      const bestPath = findAStarPath(
        srcPorts, 
        tgtPorts, 
        unwalkableCells, 
        buildingNeighbors, 
        usedEdgesGlobal, 
        tileUsageMap,
        worldSize,
        worldOffset,
        isHorizontalDepot,
        minDepotY,
        minDepotX,
        depotMaxX,
        depotMaxY
      );

      if (bestPath.length > 0) {
        const usedSp = { x: bestPath[0][0], y: bestPath[0][1], faceDir: '' as Direction };
        const usedTp = { x: bestPath[bestPath.length-1][0], y: bestPath[bestPath.length-1][1], faceDir: '' as Direction };
        
        const actualSp = srcPorts.find(p => p.x === usedSp.x && p.y === usedSp.y);
        const actualTp = tgtPorts.find(p => p.x === usedTp.x && p.y === usedTp.y);
        if (actualSp) usedSp.faceDir = actualSp.faceDir;
        if (actualTp) usedTp.faceDir = actualTp.faceDir;

        usedPorts.add(`${usedSp.x},${usedSp.y}`);
        usedPorts.add(`${usedTp.x},${usedTp.y}`);

        bestPath.forEach((p, i) => {
          const nodeKey = `${p[0]},${p[1]}`;
          if (i > 0 && i < bestPath.length - 1) {
             const prev = bestPath[i-1];
             const next = bestPath[i+1];
             const entryDir = prev[0] === p[0] ? 'v' : 'h';
             const exitDir = next[0] === p[0] ? 'v' : 'h';
             const existing = tileUsageMap.get(nodeKey);
             if (entryDir !== exitDir) {
               tileUsageMap.set(nodeKey, 'turn');
             } else if (existing === 'horiz' || existing === 'vert') {
               tileUsageMap.set(nodeKey, 'crossing');
             } else {
               tileUsageMap.set(nodeKey, entryDir === 'v' ? 'vert' : 'horiz');
             }
          } else if (bestPath.length > 1) {
             const neighbor = i === 0 ? bestPath[1] : bestPath[i-1];
             const dir = neighbor[0] === p[0] ? 'vert' : 'horiz';
             const existing = tileUsageMap.get(nodeKey);
             if (!existing) tileUsageMap.set(nodeKey, dir);
             else if (existing !== dir) tileUsageMap.set(nodeKey, 'crossing');
          }

          if (i < bestPath.length - 1) {
            const next = bestPath[i+1];
            usedEdgesGlobal.add(getEdgeKey(p[0], p[1], next[0], next[1]));
          }
        });

        const getEdgePx = (port: typeof usedSp) => {
          const cx = port.x * gridSize + 32;
          const cy = port.y * gridSize + 32;
          switch (port.faceDir) {
            case 'top':    return { x: cx, y: cy + 32 };
            case 'bottom': return { x: cx, y: cy - 32 };
            case 'left':   return { x: cx + 32, y: cy };
            case 'right':  return { x: cx - 32, y: cy };
            default:       return { x: cx, y: cy };
          }
        };

        const srcPx = getEdgePx(usedSp);
        const tgtPx = getEdgePx(usedTp);
        let d = `M ${srcPx.x} ${srcPx.y} `;
        const pathCoords: {x: number, y: number}[] = [];
        bestPath.forEach((p) => {
          pathCoords.push({ x: p[0] * gridSize + 32, y: p[1] * gridSize + 32 });
        });
        pathCoords.forEach((p) => {
          d += `L ${p.x} ${p.y} `;
        });
        d += `L ${tgtPx.x} ${tgtPx.y}`;
        
        const srcHandle = `${actualSp?.kind || 'output'}-${actualSp?.baseIdx ?? 0}`;
        const tgtHandle = `${actualTp?.kind || 'input'}-${actualTp?.baseIdx ?? 0}`;

        beltPaths.push({ 
          id: edge.id, 
          pathData: d,
          sourceHandle: srcHandle,
          targetHandle: tgtHandle
        });
      }
    }
  });

  return beltPaths;
}



/**
 * Get all physical grid positions for ports of a specific kind (input/output) 
 * for a building in its current position and rotation.
 */
function getActualPorts(
  building: { x: number; y: number; rotation: Rotation; kind: StructureKind }, 
  kind: 'input' | 'output'
): { x: number; y: number; faceDir: Direction; baseIdx: number; kind: string }[] {
  const def = STRUCTURE_DEFS[building.kind];
  if (!def) return [];

  const { w, h } = getDisplayDims(building.kind, building.rotation);
  
  // Track how many ports we've seen on each face to distribute them correctly
  const faceCounts: Record<Direction, number> = { top: 0, right: 0, bottom: 0, left: 0 };
  const portsWithGpos: { x: number; y: number; faceDir: Direction; baseIdx: number; kind: string }[] = [];

  // Center of the building in its base state (unrotated)
  const baseCx = (def.cols - 1) / 2;
  const baseCy = (def.rows - 1) / 2;

  def.basePorts.forEach((p, pIdx) => {
    const portOnFaceIdx = faceCounts[p.face]++;
    if (p.kind !== kind) return;
    
    // 1. Determine local (px, py) in base state
    let px = 0;
    let py = 0;
    
    // For structures like unloaders that might have specific centering requirements
    // or multi-port structures that need spacing.
    // Fixed: Ensure offset is calculated relative to the face's length
    const faceLen = (p.face === 'top' || p.face === 'bottom') ? def.cols : def.rows;
    
    // If there's only one port on a long face, center it
    const totalPortsOnThisFace = def.basePorts.filter(bp => bp.face === p.face).length;
    let offsetIdx = portOnFaceIdx;
    
    if (totalPortsOnThisFace === 1 && faceLen > 1) {
      offsetIdx = Math.floor(faceLen / 2);
    }

    switch (p.face) {
      case 'top':    px = offsetIdx; py = -1; break;
      case 'bottom': px = offsetIdx; py = def.rows; break;
      case 'left':   px = -1; py = offsetIdx; break;
      case 'right':  px = def.cols; py = offsetIdx; break;
    }

    // 2. Rotate local (px, py) around base center
    let dx = px - baseCx;
    let dy = py - baseCy;

    for (let i = 0; i < building.rotation; i++) {
        const nextDx = -dy;
        const nextDy = dx;
        dx = nextDx;
        dy = nextDy;
    }

    // 3. New dimensions center
    const newCx = (w - 1) / 2;
    const newCy = (h - 1) / 2;

    const finalLx = Math.round(dx + newCx);
    const finalLy = Math.round(dy + newCy);

    // 4. Determine final face direction
    const CW: Direction[] = ['top', 'right', 'bottom', 'left'];
    const rotatedFace = CW[(CW.indexOf(p.face) + building.rotation) % 4];

    portsWithGpos.push({ 
      x: building.x + finalLx, 
      y: building.y + finalLy, 
      faceDir: rotatedFace,
      baseIdx: pIdx,
      kind: p.kind
    });
  });

  return portsWithGpos;
}
