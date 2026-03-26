declare module 'pathfinding' {
  export class Grid {
    constructor(width: number, height: number);
    setWalkableAt(x: number, y: number, walkable: boolean): void;
    isWalkableAt(x: number, y: number): boolean;
    clone(): Grid;
  }

  export class AStarFinder {
    constructor(opt?: any);
    findPath(startX: number, startY: number, endX: number, endY: number, grid: Grid): number[][];
  }

  export class JumpPointFinder {
     constructor(opt?: any);
     findPath(startX: number, startY: number, endX: number, endY: number, grid: Grid): number[][];
  }

  export const Heuristic: {
    manhattan: (dx: number, dy: number) => number;
  };

  const PF: {
    Grid: typeof Grid;
    AStarFinder: typeof AStarFinder;
    JumpPointFinder: typeof JumpPointFinder;
    Heuristic: typeof Heuristic;
  };

  export default PF;
}
