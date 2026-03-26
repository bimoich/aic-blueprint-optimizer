import { ReactFlowProvider } from '@xyflow/react';
import Sidebar from './components/Sidebar';
import FactoryCanvas from './components/FactoryCanvas';
import './index.css';

export default function App() {
  return (
    <ReactFlowProvider>
      <div
        style={{
          display: 'flex',
          height: '100svh',
          width: '100vw',
          overflow: 'hidden',
          fontFamily: 'Inter, system-ui, sans-serif',
          background: '#0f111a',
        }}
      >
        {/* Top bar */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 220,
            right: 0,
            height: 44,
            background: '#13141f',
            borderBottom: '1px solid #1e2030',
            display: 'flex',
            alignItems: 'center',
            paddingInline: 16,
            gap: 10,
            zIndex: 5,
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 700, color: '#e2e8f0', letterSpacing: '-0.02em' }}>
            ⚡ AIC Layout Optimizer
          </span>
          <span style={{ fontSize: 11, color: '#374151', marginLeft: 8 }}>
            Arknights: Endfield — Factory Planner
          </span>
        </div>

        {/* Sidebar */}
        <Sidebar />

        {/* Canvas — pushed down by topbar */}
        <div style={{ flex: 1, marginTop: 44, position: 'relative' }}>
          <FactoryCanvas />
        </div>
      </div>
    </ReactFlowProvider>
  );
}
