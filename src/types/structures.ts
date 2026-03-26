// ─── Directions ──────────────────────────────────────────────────────────────

export type Direction = 'top' | 'right' | 'bottom' | 'left';

/** Counter-clockwise opposite of each direction (port pairing rule). */
export const OPPOSITE: Record<Direction, Direction> = {
  top: 'bottom',
  bottom: 'top',
  left: 'right',
  right: 'left',
};

// ─── Port ────────────────────────────────────────────────────────────────────

export type PortKind = 'input' | 'output';

export interface Port {
  kind: PortKind;
  /** Which face of the building this port sits on.
   *  Rotated together with the building. */
  face: Direction;
}

// ─── Grid position ───────────────────────────────────────────────────────────

export interface GridPos {
  x: number; // column (0-indexed)
  y: number; // row    (0-indexed)
}

// ─── Structure kinds / footprints ────────────────────────────────────────────

/**
 * All structure types in the game.
 */
export type StructureKind =
  | 'ElectricPylon'
  | 'FittingUnit'
  | 'MouldingUnit'
  | 'RefiningUnit'
  | 'ShreddingUnit'
  | 'GearingUnit'
  | 'Packaging'
  | 'Grinding'
  | 'Filling'
  | 'PlantingUnit'
  | 'SeedPickingUnit'
  | 'DepotUnloader'
  | 'StashProtocol';

// ─── Static definition per kind ──────────────────────────────────────────────

export interface StructureDef {
  kind: StructureKind;
  /** Width in grid units (columns). */
  cols: number;
  /** Height in grid units (rows). */
  rows: number;
  /**
   * Base ports *before* rotation is applied.
   */
  basePorts: Port[];
  /** Does this structure need to be within a pylon zone to function? */
  needsPower: boolean;
  /** Human-readable label. */
  label: string;
}

/**
 * Helper to generate N ports on a face
 */
function repeatPorts(kind: PortKind, face: Direction, n: number): Port[] {
  return Array.from({ length: n }, () => ({ kind, face }));
}

/**
 * Canonical definitions for every structure type.
 */
export const STRUCTURE_DEFS: Record<StructureKind, StructureDef> = {
  ElectricPylon: {
    kind: 'ElectricPylon',
    cols: 2,
    rows: 2,
    basePorts: [],
    needsPower: false,
    label: 'Electric Pylon',
  },

  FittingUnit: {
    kind: 'FittingUnit',
    cols: 3,
    rows: 3,
    basePorts: [
      ...repeatPorts('input', 'top', 3),
      ...repeatPorts('output', 'bottom', 3),
    ],
    needsPower: true,
    label: 'Fitting Unit',
  },
  MouldingUnit: {
    kind: 'MouldingUnit',
    cols: 3,
    rows: 3,
    basePorts: [
      ...repeatPorts('input', 'top', 3),
      ...repeatPorts('output', 'bottom', 3),
    ],
    needsPower: true,
    label: 'Moulding Unit',
  },
  RefiningUnit: {
    kind: 'RefiningUnit',
    cols: 3,
    rows: 3,
    basePorts: [
      ...repeatPorts('input', 'top', 3),
      ...repeatPorts('output', 'bottom', 3),
    ],
    needsPower: true,
    label: 'Refining Unit',
  },
  ShreddingUnit: {
    kind: 'ShreddingUnit',
    cols: 3,
    rows: 3,
    basePorts: [
      ...repeatPorts('input', 'top', 3),
      ...repeatPorts('output', 'bottom', 3),
    ],
    needsPower: true,
    label: 'Shredding Unit',
  },

  GearingUnit: {
    kind: 'GearingUnit',
    cols: 6,
    rows: 4,
    basePorts: [
      ...repeatPorts('input', 'top', 6),
      ...repeatPorts('output', 'bottom', 6),
    ],
    needsPower: true,
    label: 'Gearing Unit',
  },

  Packaging: {
    kind: 'Packaging',
    cols: 4,
    rows: 6,
    basePorts: [
      ...repeatPorts('input', 'left', 6),
      ...repeatPorts('output', 'right', 6),
    ],
    needsPower: true,
    label: 'Packaging',
  },
  Grinding: {
    kind: 'Grinding',
    cols: 4,
    rows: 6,
    basePorts: [
      ...repeatPorts('input', 'left', 6),
      ...repeatPorts('output', 'right', 6),
    ],
    needsPower: true,
    label: 'Grinding',
  },
  Filling: {
    kind: 'Filling',
    cols: 4,
    rows: 6,
    basePorts: [
      ...repeatPorts('input', 'left', 6),
      ...repeatPorts('output', 'right', 6),
    ],
    needsPower: true,
    label: 'Filling',
  },

  PlantingUnit: {
    kind: 'PlantingUnit',
    cols: 5,
    rows: 5,
    basePorts: [
      ...repeatPorts('input', 'top', 5),
      ...repeatPorts('output', 'bottom', 5),
    ],
    needsPower: true,
    label: 'Planting Unit',
  },
  SeedPickingUnit: {
    kind: 'SeedPickingUnit',
    cols: 5,
    rows: 5,
    basePorts: [
      ...repeatPorts('input', 'top', 5),
      ...repeatPorts('output', 'bottom', 5),
    ],
    needsPower: true,
    label: 'Seed Picking Unit',
  },

  DepotUnloader: {
    kind: 'DepotUnloader',
    cols: 3,
    rows: 1,
    basePorts: [
      { kind: 'output', face: 'bottom' },
    ],
    needsPower: false,
    label: 'Depot Unloader',
  },

  StashProtocol: {
    kind: 'StashProtocol',
    cols: 3,
    rows: 3,
    basePorts: [
      ...repeatPorts('input', 'top', 3),
    ],
    needsPower: true,
    label: 'Stash Protocol',
  },
};

// ─── Rotation ────────────────────────────────────────────────────────────────

/** Clockwise rotation steps (0 = 0°, 1 = 90°, 2 = 180°, 3 = 270°). */
export type Rotation = 0 | 1 | 2 | 3;

/** Rotate a direction clockwise by `steps * 90°`. */
export function rotateDirection(dir: Direction, steps: Rotation): Direction {
  const CW: Direction[] = ['top', 'right', 'bottom', 'left'];
  const idx = (CW.indexOf(dir) + steps) % 4;
  return CW[idx];
}

/** Return the effective ports of a structure after rotation. */
export function getEffectivePorts(def: StructureDef, rotation: Rotation): Port[] {
  if (!def) return [];
  return def.basePorts.map((p) => ({
    ...p,
    face: rotateDirection(p.face, rotation),
  }));
}

// ─── Placed structure instance ───────────────────────────────────────────────

export interface PlacedStructure {
  id: string;
  kind: StructureKind;
  /** Top-left corner on the grid. */
  position: GridPos;
  rotation: Rotation;
}

// ─── Electric Pylon power zone ───────────────────────────────────────────────

/**
 * The pylon occupies a 2×2 footprint; its power zone is a 12×12 square
 * centred on the pylon's centre tile.
 */
export function pylonPowerZone(pylonPos: GridPos): { topLeft: GridPos; bottomRight: GridPos } {
  const cx = pylonPos.x + 1;
  const cy = pylonPos.y + 1;
  const half = 6;
  return {
    topLeft: { x: cx - half, y: cy - half },
    bottomRight: { x: cx + half - 1, y: cy + half - 1 },
  };
}

/**
 * Returns true if `structure` overlaps at least one tile of the pylon's
 * 12×12 power zone — satisfying Plan.md §Logic rule 2.
 */
export function isWithinPylonZone(
  structure: PlacedStructure,
  pylonPos: GridPos,
): boolean {
  const def = STRUCTURE_DEFS[structure.kind];
  if (!def) return false;
  const { topLeft, bottomRight } = pylonPowerZone(pylonPos);

  // Use rounded coordinates to avoid floating point precision issues from React Flow
  const sLeft = Math.round(structure.position.x);
  const sTop = Math.round(structure.position.y);
  const isRotated = structure.rotation === 1 || structure.rotation === 3;
  const sWidth = isRotated ? def.rows : def.cols;
  const sHeight = isRotated ? def.cols : def.rows;

  const sRight = sLeft + sWidth - 1;
  const sBottom = sTop + sHeight - 1;

  return (
    sLeft <= bottomRight.x &&
    sRight >= topLeft.x &&
    sTop <= bottomRight.y &&
    sBottom >= topLeft.y
  );
}
