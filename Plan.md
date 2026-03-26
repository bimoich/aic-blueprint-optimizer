# Project: Endfield AIC Layout Optimizer
**Goal:** A space-optimization web app for Arknights: Endfield factory layouts.

## 🏗️ Tech Stack
- **Framework:** Vite + React + TypeScript
- **State:** Redux Toolkit
- **Canvas:** @xyflow/react (React Flow)
- **Styling:** Tailwind CSS
- **Deployment:** Vercel

## 📐 Logic & Dimensions
1. **Grid:** 1x1 units.
2. **Electric Pylon (The Anchor):**
   - Footprint: 2x2.
   - Power Range: 12x12 square centered on the pylon.
   - Rule: Building must overlap $\ge 1$ tile of this zone.
3. **Structure Library:**
   - [3x3]: Fitting Unit, Moulding Unit, Smelter. (Opposite Ports: In/Out).
   - [4x6]: Packaging, Grinding, Filling. (Ports on the 6-unit sides).
   - [5x5]: Planter, Seed Picker. (Opposite Ports).
   - [1x3]: Depot Unloader. (Output only).
   - [3x3]: Stash Protocol. (Input only, Terminal Node).

## 🔌 Port & Rotation Rules
- **Direct Opposite:** If Input is Top, Output is Bottom (and vice versa).
- **Alignment:** The Optimizer must rotate buildings so an Output faces the Input of the next connected building to minimize belt length.

## 🚀 Optimization Goals (The 'GENERATE' Logic)
1. **Minimize Footprint:** Pack buildings as tightly as possible.
2. **Power Validation:** Ensure all buildings touch the 12x12 Pylon zone.
3. **Shortest Path:** Route 1x1 belts using A* pathfinding around building collisions.