import ReactFlow, { Background, Controls, MarkerType, Handle, Position } from "reactflow";
import "reactflow/dist/style.css";
import { useMemo } from "react";

const riskFill = { LOW: "#334155", MEDIUM: "#f59e0b", HIGH: "#f97316", CRITICAL: "#ef4444" };
const riskBorder = { LOW: "border-slate-700", MEDIUM: "border-amber-900/50", HIGH: "border-orange-900/50", CRITICAL: "border-red-900/50" };

function RiskNode({ data }) {
  const isRoot = data.isRoot;
  const fill = riskFill[data.risk_level] || "#334155";
  const border = riskBorder[data.risk_level] || "border-slate-700";
  // Hierarchy: root dominant, direct counterparties secondary, others muted
  const sizeCls = isRoot ? "min-w-[140px] px-4 py-3 shadow-lg shadow-indigo-900/30 border-indigo-500 scale-[1.02]" : data.isDirect ? "min-w-[120px] px-3 py-2 border-slate-700" : "min-w-[100px] px-2.5 py-2 opacity-90 border-slate-800";
  const titleCls = isRoot ? "text-sm" : "text-xs";
  return (
    <div className={`rounded-xl bg-slate-900 border text-xs ${border} ${sizeCls} relative`}>
      {/* React Flow handles — invisible but required for edge rendering. Do NOT use display:none */}
      <Handle type="target" position={Position.Left} style={{ width: 6, height: 6, opacity: 0, background: "transparent", border: "none" }} isConnectable={false} />
      <Handle type="source" position={Position.Right} style={{ width: 6, height: 6, opacity: 0, background: "transparent", border: "none" }} isConnectable={false} />
      <div className={`font-mono font-bold flex items-center justify-between gap-2 ${titleCls}`}>
        <span className="flex items-center gap-1.5">
          {isRoot && <span className="text-[10px] leading-none">⚠</span>}
          {data.label}
        </span>
        {isRoot && <span className="text-[9px] bg-indigo-600 text-white px-1.5 py-0.5 rounded font-bold tracking-widest">INVESTIGATED</span>}
      </div>
      <div className="flex items-center gap-1.5 mt-1">
        <span className="w-2 h-2 rounded-full" style={{ background: fill }} />
        <span className="text-[11px] font-semibold">{data.risk_level || "UNKNOWN"}</span>
        <span className="text-[11px] text-slate-400">{data.final_score != null ? Number(data.final_score).toFixed(1) : "-"}</span>
      </div>
      {isRoot && data.risk_level && <div className="text-[10px] text-slate-500 mt-1">Risk {data.final_score?.toFixed(1)} / 100</div>}
    </div>
  );
}
const nodeTypes = { risk: RiskNode };

// Network mode: deterministic radial "account landscape" — no edges, root centered,
// others in concentric rings sorted by risk. Avoids the edge hairball.
function computeNetworkLayout(nodes, rootId) {
  const items = [...nodes].sort((a, b) => (b.final_score ?? -1) - (a.final_score ?? -1) || a.id.localeCompare(b.id));
  const pos = {};
  const root = items.find(n => n.id === rootId) || items[0];
  pos[root.id] = { x: 0, y: 0 };
  const others = items.filter(n => n.id !== root.id);
  let placed = 0;
  let ring = 1;
  while (placed < others.length) {
    const ringRadius = ring * 180;
    const capacity = ring * 12; // each ring holds more than the last
    const slice = others.slice(placed, placed + capacity);
    slice.forEach((n, k) => {
      const a = (k / capacity) * 2 * Math.PI + (ring % 2) * 0.35; // stagger alternate rings
      pos[n.id] = { x: Math.cos(a) * ringRadius, y: Math.sin(a) * ringRadius };
    });
    placed += slice.length;
    ring++;
  }
  return pos;
}

// Compute hierarchical layers for Money Flow: root at 0, outgoing +1, incoming -1, 2-hop ±2
function computeLayers(nodes, edges, rootId) {
  const adj = new Map();
  for (const e of edges) {
    if (!adj.has(e.source)) adj.set(e.source, []);
    if (!adj.has(e.target)) adj.set(e.target, []);
    adj.get(e.source).push({ neighbor: e.target, dir: 1 }); // outgoing
    adj.get(e.target).push({ neighbor: e.source, dir: -1 }); // incoming
  }
  const layer = new Map();
  layer.set(rootId, 0);
  const queue = [rootId];
  const visited = new Set([rootId]);
  while (queue.length) {
    const cur = queue.shift();
    const curLayer = layer.get(cur);
    for (const { neighbor, dir } of adj.get(cur) || []) {
      if (visited.has(neighbor)) continue;
      visited.add(neighbor);
      // If edge is outgoing from cur, neighbor is downstream (+1), else upstream (-1)
      // For Money Flow we want left→right: incoming left (negative), outgoing right (positive)
      layer.set(neighbor, curLayer + dir);
      queue.push(neighbor);
    }
  }
  // Any disconnected nodes (should not happen for depth-limited subgraph) put at layer 0
  for (const n of nodes) if (!layer.has(n.id)) layer.set(n.id, 0);
  return layer;
}

export default function GraphView({ graphData, onNodeClick, onEdgeClick, highlightPath, selectedEdgeId, mode = "flow", onInit }) {
  const { nodes, edges } = graphData || { nodes: [], edges: [] };
  const highlightSet = useMemo(() => new Set(highlightPath || []), [highlightPath]);

  const sortedNodes = useMemo(() => {
    return [...nodes].sort((a, b) => {
      const fa = a.final_score ?? -1, fb = b.final_score ?? -1;
      if (fb !== fa) return fb - fa;
      return a.id.localeCompare(b.id);
    });
  }, [nodes]);

  const { rfNodes, rfEdges } = useMemo(() => {
    if (!nodes.length) return { rfNodes: [], rfEdges: [] };

    let positioned = [];
    if (mode === "flow") {
      // Hierarchical left→right for Money Flow
      const layerMap = computeLayers(sortedNodes, edges, graphData.root);
      // Group by layer
      const byLayer = new Map();
      for (const n of sortedNodes) {
        const L = layerMap.get(n.id) ?? 0;
        if (!byLayer.has(L)) byLayer.set(L, []);
        byLayer.get(L).push(n);
      }
      const layers = [...byLayer.keys()].sort((a, b) => a - b);
      const layerX = new Map();
      const minLayer = Math.min(...layers);
      const maxLayer = Math.max(...layers);
      const span = maxLayer - minLayer || 1;
      // Map layer to x: spread across 800px, root (0) centered at 400
      for (const L of layers) {
        // Normalize: layer 0 → 400, -2 → 100, +2 → 700
        const x = 400 + (L * 220);
        layerX.set(L, x);
      }
      // For each layer, sort by final_score and distribute y
      let yOffset = 0;
      for (const L of layers) {
        const group = byLayer.get(L);
        group.sort((a, b) => (b.final_score ?? -1) - (a.final_score ?? -1) || a.id.localeCompare(b.id));
        const n = group.length;
        const startY = 300 - ((n - 1) * 90) / 2;
        group.forEach((node, idx) => {
          const isRoot = node.id === graphData.root;
          const isDirect = edges.some(e => (e.source === graphData.root && e.target === node.id) || (e.target === graphData.root && e.source === node.id));
          const isHighlighted = highlightSet.has(node.id);
          const x = layerX.get(L);
          const y = startY + idx * 90;
          positioned.push({
            id: node.id,
            type: "risk",
            position: { x, y },
            data: { label: node.id, risk_level: node.risk_level, final_score: node.final_score, isRoot, isDirect },
            style: isHighlighted ? { borderColor: "#22c55e", borderWidth: 2 } : undefined,
          });
        });
      }
    } else {
      // Network: clean radial "account landscape" — root centered, no edges.
      const netPos = computeNetworkLayout(sortedNodes, graphData.root);
      positioned = sortedNodes.map((n) => {
        const p = netPos[n.id] || { x: 0, y: 0 };
        const isRoot = n.id === graphData.root;
        const isHighlighted = highlightSet.has(n.id);
        return {
          id: n.id,
          type: "risk",
          position: p,
          data: { label: n.id, risk_level: n.risk_level, final_score: n.final_score, isRoot, isDirect: false },
          style: isHighlighted ? { borderColor: "#22c55e", borderWidth: 2 } : undefined,
        };
      });
    }

    // Network mode intentionally renders NO relationship edges (avoids the hairball).
    // Money Flow keeps the actual transaction edges.
    const rfEdges = mode === "flow"
      ? edges.map((e, i) => {
          const isHl = highlightSet.has(e.source) && highlightSet.has(e.target);
          const isSelected = selectedEdgeId === `${e.source}->${e.target}`;
          const label = e.transaction_count > 1 ? `₹${(e.total_amount/1000).toFixed(1)}K · ${e.transaction_count} tx` : `₹${Number(e.total_amount).toFixed(0)}`;
          const isFlowHl = isHl || isSelected;
          // Restraint accent: slate-400 default clearly visible on #020617, emerald for highlighted flow
          return {
            id: `e-${i}-${e.source}-${e.target}`,
            source: e.source,
            target: e.target,
            type: "smoothstep",
            label,
            labelStyle: { fontSize: 10, fill: isSelected ? "#22c55e" : "#cbd5e1", fontWeight: isSelected ? 700 : 500 },
            labelBgStyle: { fill: isSelected ? "#14532d" : "#0f172a", fillOpacity: 0.92 },
            labelBgPadding: [6, 4],
            labelBgBorderRadius: 4,
            markerEnd: { type: MarkerType.ArrowClosed, color: isFlowHl ? "#22c55e" : "#94a3b8", width: 14, height: 14 },
            style: { stroke: isFlowHl ? "#22c55e" : "#94a3b8", strokeWidth: isFlowHl ? 2.6 : 1.9, opacity: isFlowHl ? 1 : 0.95 },
            animated: isFlowHl, // subtle flow animation for highlighted path
            // wider hit area so edge is easily clickable even when thin
            interactionWidth: 14,
            data: e, // keep original for details panel
          };
        })
      : [];

    return { rfNodes: positioned, rfEdges };
  }, [sortedNodes, edges, graphData, highlightSet, selectedEdgeId, mode]);

  if (!nodes.length) return <div className="text-sm text-slate-500 p-6">No graph data.</div>;
  return (
    <div className="h-[520px] rounded-xl border border-slate-800 bg-[#020617] overflow-hidden relative">
      {/* Mode indicator */}
      <div className="absolute top-2 left-2 z-10 text-[10px] tracking-widest uppercase px-2 py-1 rounded bg-slate-900 border border-slate-800 text-slate-500">
        {mode === "flow" ? "Money Flow — chronological" : "Network — accounts"}
      </div>
      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        nodeTypes={nodeTypes}
        onNodeClick={(_, n) => onNodeClick && onNodeClick(n.id)}
        onEdgeClick={(_, e) => onEdgeClick && onEdgeClick(e)}
        onInit={onInit}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#1e293b" gap={16} />
        <Controls />
      </ReactFlow>
    </div>
  );
}
