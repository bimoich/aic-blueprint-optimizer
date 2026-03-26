import { autoLayout } from '../src/utils/optimizer';
import { STRUCTURE_DEFS } from '../src/types/structures';

// Mock nodes and edges for testing
const nodes = [
  {
    id: 'unloader-1',
    position: { x: 0, y: 0 },
    data: { kind: 'DepotUnloader', rotation: 0 }
  },
  {
    id: 'fitting-1',
    position: { x: 0, y: 0 },
    data: { kind: 'FittingUnit', rotation: 0 }
  },
  {
    id: 'stash-1',
    position: { x: 0, y: 0 },
    data: { kind: 'StashProtocol', rotation: 0 }
  }
];

const edges = [
  { id: 'e1', source: 'unloader-1', target: 'fitting-1' },
  { id: 'e2', source: 'fitting-1', target: 'stash-1' }
];

console.log('Running autoLayout test...');
const result = autoLayout(nodes, edges, 64, false);

console.log('Layout Result:');
console.log('Nodes:', result.nodes.length);
console.log('Footprint:', result.footprint);
console.log('Belts:', result.beltPaths.length);

result.nodes.forEach(n => {
  console.log(`Node ${n.id}: (${n.x}, ${n.y}) rot: ${n.rotation} outOfRange: ${n.outOfRange}`);
});

result.beltPaths.forEach(b => {
  console.log(`Belt ${b.id}: ${b.sourceHandle} -> ${b.targetHandle}`);
});

if (result.nodes.length >= 3 && result.beltPaths.length === 2) {
  console.log('SUCCESS: Basic layout and routing completed.');
} else {
  console.error('FAILURE: Unexpected result counts.');
  process.exit(1);
}
