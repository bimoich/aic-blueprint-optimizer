/**
 * Common A* priority queue
 */
export class PriorityQueue<T> {
  private heap: { priority: number; value: T }[] = [];
  push(priority: number, value: T) {
    this.heap.push({ priority, value });
    this.bubbleUp();
  }
  pop(): T | undefined {
    if (this.isEmpty()) return undefined;
    const top = this.heap[0];
    const bottom = this.heap.pop();
    if (this.heap.length > 0 && bottom) {
      this.heap[0] = bottom;
      this.bubbleDown();
    }
    return top.value;
  }
  isEmpty() { return this.heap.length === 0; }
  private bubbleUp() {
    let index = this.heap.length - 1;
    while (index > 0) {
      let parent = Math.floor((index - 1) / 2);
      if (this.heap[parent].priority <= this.heap[index].priority) break;
      [this.heap[parent], this.heap[index]] = [this.heap[index], this.heap[parent]];
      index = parent;
    }
  }
  private bubbleDown() {
    let index = 0;
    while (true) {
      let left = 2 * index + 1;
      let right = 2 * index + 2;
      let smallest = index;
      if (left < this.heap.length && this.heap[left].priority < this.heap[smallest].priority) smallest = left;
      if (right < this.heap.length && this.heap[right].priority < this.heap[smallest].priority) smallest = right;
      if (smallest === index) break;
      [this.heap[smallest], this.heap[index]] = [this.heap[index], this.heap[smallest]];
      index = smallest;
    }
  }
}

export interface PathState {
  x: number;
  y: number;
  lastDir: number; // 0: none, 1: up, 2: right, 3: down, 4: left
}

export function getEdgeKey(x1: number, y1: number, x2: number, y2: number) {
  const minX = Math.min(x1, x2), minY = Math.min(y1, y2);
  const maxX = Math.max(x1, x2), maxY = Math.max(y1, y2);
  return `${minX},${minY}-${maxX},${maxY}`;
}

export interface PortInfo {
  x: number;
  y: number;
  baseIdx?: number;
}

export function findAStarPath(
  srcPorts: PortInfo[],
  tgtPorts: PortInfo[],
  unwalkableCells: Set<string>,
  buildingNeighbors: Set<string>,
  usedEdgesGlobal: Set<string>,
  tileUsageMap: Map<string, any>,
  worldSize: number,
  worldOffset: number,
  isHorizontalDepot: boolean,
  minDepotY: number,
  _minDepotX: number,
  _depotMaxX: number,
  _depotMaxY: number
): number[][] {
  if (srcPorts.length === 0 || tgtPorts.length === 0) return [];
  
  type PathStateExtended = PathState & { startIdx?: number };
  const open = new PriorityQueue<PathStateExtended>();
  const cameFrom = new Map<string, string>();
  const gScore = new Map<string, number>();

  const tgtSet = new Map<string, number>();
  tgtPorts.forEach(p => tgtSet.set(`${p.x},${p.y}`, p.baseIdx ?? -1));

  for (const sp of srcPorts) {
    const startState: PathStateExtended = { x: sp.x, y: sp.y, lastDir: 0, startIdx: sp.baseIdx };
    const startKey = `${sp.x},${sp.y},0`;
    gScore.set(startKey, 0);
    open.push(0, startState);
  }

  const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // 1: up, 2: right, 3: down, 4: left

  while (!open.isEmpty()) {
    const current = open.pop()!;
    const currKey = `${current.x},${current.y},${current.lastDir}`;

    if (tgtSet.has(`${current.x},${current.y}`)) {
      const path: number[][] = [];
      let cKey = currKey;
      while (cKey) {
        const [cx, cy] = cKey.split(',').map(Number);
        path.unshift([cx, cy]);
        const prevKey = cameFrom.get(cKey);
        if (!prevKey) break;
        cKey = prevKey;
      }
      return path;
    }

    const currentG = gScore.get(currKey)!;

    for (let i = 0; i < dirs.length; i++) {
      const dirIdx = i + 1;
      const nx = current.x + dirs[i][0];
      const ny = current.y + dirs[i][1];
      
      if (nx < -worldOffset || nx >= worldSize - worldOffset || ny < -worldOffset || ny >= worldSize - worldOffset) continue;
      if (isHorizontalDepot && ny <= minDepotY) continue;
      
      const isTgt = tgtSet.has(`${nx},${ny}`);
      const isSrc = srcPorts.some(p => p.x === nx && p.y === ny);

      if (unwalkableCells.has(`${nx},${ny}`) && !isTgt && !isSrc) {
        continue;
      }

      let penalty = 0;
      // Penalty for turning - prefer straight paths
      if (current.lastDir !== 0 && current.lastDir !== dirIdx) {
        penalty += 1500;
      }
      // Penalty for hugging buildings
      if (buildingNeighbors.has(`${nx},${ny}`)) {
        penalty += 100; 
      }

      const edgeKey = getEdgeKey(current.x, current.y, nx, ny);
      if (usedEdgesGlobal.has(edgeKey)) continue;

      const nodeKey = `${nx},${ny}`;
      const existingUsage = tileUsageMap.get(nodeKey) || 'none';
      const isMoveVert = nx === current.x;
      
      if (existingUsage !== 'none') {
        if (existingUsage === 'turn') continue; // Cannot cross turns for simplicity
        if (isMoveVert) {
          // If we are moving vertically and someone already uses this tile vertically -> Overlap!
          if (existingUsage === 'vert') penalty += 50000; 
          else penalty += 200; // Crossing (horiz) is okay
        } else {
          // If we are moving horizontally and someone already uses this tile horizontally -> Overlap!
          if (existingUsage === 'horiz') penalty += 50000;
          else penalty += 200; // Crossing (vert) is okay
        }
      }

      const nKey = `${nx},${ny},${dirIdx}`;
      const tentativeG = currentG + 1 + penalty;

      if (tentativeG < (gScore.get(nKey) ?? Infinity)) {
        cameFrom.set(nKey, currKey);
        gScore.set(nKey, tentativeG);
        
        let minH = Infinity;
        for (const tp of tgtPorts) {
          let d = Math.abs(nx - tp.x) + Math.abs(ny - tp.y);
          // Penalty if indices don't match (lanes are swapped)
          if (current.startIdx !== undefined && tp.baseIdx !== undefined && current.startIdx !== tp.baseIdx) {
            d += 5; // Slight penalty to favor aligned lanes
          }
          if (d < minH) minH = d;
        }
        let h = minH;
        // Tie-breaker: prefer going straight
        if (current.lastDir !== 0 && current.lastDir === dirIdx) h -= 0.1;
        open.push(tentativeG + h, { x: nx, y: ny, lastDir: dirIdx, startIdx: current.startIdx });
      }
    }
  }
  return [];
}
