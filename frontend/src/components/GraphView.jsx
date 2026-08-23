import ReactFlow, { Background, Controls, MarkerType, Handle, Position } from "reactflow";
import "reactflow/dist/style.css";
import { useMemo } from "react";

const riskFill = { LOW: "#64748b", MEDIUM: "#f59e0b", HIGH: "#f97316", CRITICAL: "#ef4444" };
const riskBorderLight = { LOW: "border-slate-200", MEDIUM: "border-amber-200", HIGH: "border-orange-200", CRITICAL: "border-red-200" };
const riskBgLight = { LOW: "bg-slate-50", MEDIUM: "bg-amber-50", HIGH: "bg-orange-50", CRITICAL: "bg-red-50" };

function RiskNode({ data }) {
  const isRoot = data.isRoot;
  const fill = riskFill[data.risk_level] || "#64748b";
  const border = riskBorderLight[data.risk_level] || "border-slate-200";
  const bg = riskBgLight[data.risk_level] || "bg-white";
  const sizeCls = isRoot
    ? "min-w-[148px] px-4 py-3 shadow-md border-indigo-300 scale-[1.02]"
    : data.isDirect
      ? "min-w-[124px] px-3.5 py-2.5 shadow-sm"
      : "min-w-[108px] px-3 py-2.5";
  const titleCls = isRoot ? "text-sm" : "text-xs";
  return (
    <div className={`rounded-2xl border backdrop-blur text-xs ${border} ${bg} ${sizeCls} relative`}>
      <Handle type="target" position={Position.Left} style={{ width: 6, height: 6, opacity: 0, background: "transparent", border: "none" }} isConnectable={false} />
      <Handle type="source" position={Position.Right} style={{ width: 6, height: 6, opacity: 0, background: "transparent", border: "none" }} isConnectable={false} />
      <div className={`font-mono font-bold flex items-center justify-between gap-2 ${titleCls} text-slate-900`}>
        <span className="flex items-center gap-1.5">
          {isRoot && <span className="w-2 h-2 rounded-full bg-indigo-500" />}
          {data.label}
        </span>
        {isRoot && <span className="text-[9px] bg-indigo-600 text-white px-1.5 py-0.5 rounded-full font-bold tracking-widest">TARGET</span>}
      </div>
      <div className="flex items-center gap-1.5 mt-1.5">
        <span className="w-2 h-2 rounded-full" style={{ background: fill }} />
        <span className="text-[11px] font-bold tracking-widest text-slate-700">{data.risk_level || "UNKNOWN"}</span>
        <span className="text-[11px] text-slate-500 font-mono">{data.final_score != null ? Number(data.final_score).toFixed(1) : "-"}</span>
      </div>
    </div>
  );
}
const nodeTypes = { risk: RiskNode };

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
    const capacity = ring * 12;
    const slice = others.slice(placed, placed + capacity);
    slice.forEach((n, k) => {
      const a = (k / capacity) * 2 * Math.PI + (ring % 2) * 0.35;
      pos[n.id] = { x: Math.cos(a) * ringRadius, y: Math.sin(a) * ringRadius };
    });
    placed += slice.length;
    ring++;
  }
  return pos;
}

function computeLayers(nodes, edges, rootId) {
  const adj = new Map();
  for (const e of edges) {
    if (!adj.has(e.source)) adj.set(e.source, []);
    if (!adj.has(e.target)) adj.set(e.target, []);
    adj.get(e.source).push({ neighbor: e.target, dir: 1 });
    adj.get(e.target).push({ neighbor: e.source, dir: -1 });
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
      layer.set(neighbor, curLayer + dir);
      queue.push(neighbor);
    }
  }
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
      const layerMap = computeLayers(sortedNodes, edges, graphData.root);
      const byLayer = new Map();
      for (const n of sortedNodes) {
        const L = layerMap.get(n.id) ?? 0;
        if (!byLayer.has(L)) byLayer.set(L, []);
        byLayer.get(L).push(n);
      }
      const layers = [...byLayer.keys()].sort((a, b) => a - b);
      const layerX = new Map();
      for (const L of layers) {
        const x = 400 + (L * 220);
        layerX.set(L, x);
      }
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
            style: isHighlighted ? { borderColor: "#10b981", borderWidth: 2 } : undefined,
          });
        });
      }
    } else {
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
          style: isHighlighted ? { borderColor: "#10b981", borderWidth: 2 } : undefined,
        };
      });
    }

    const rfEdges = mode === "flow"
      ? edges.map((e, i) => {
          const isHl = highlightSet.has(e.source) && highlightSet.has(e.target);
          const isSelected = selectedEdgeId === `${e.source}->${e.target}`;
          const label = e.transaction_count > 1 ? `₹${(e.total_amount/1000).toFixed(1)}K · ${e.transaction_count} tx` : `₹${Number(e.total_amount).toFixed(0)}`;
          const isFlowHl = isHl || isSelected;
          return {
            id: `e-${i}-${e.source}-${e.target}`,
            source: e.source,
            target: e.target,
            type: "smoothstep",
            label,
            labelStyle: { fontSize: 10, fill: isSelected ? "#059669" : "#334155", fontWeight: isSelected ? 700 : 500 },
            labelBgStyle: { fill: isSelected ? "#ecfdf5" : "#ffffff", fillOpacity: 0.95 },
            labelBgPadding: [6, 4],
            labelBgBorderRadius: 6,
            markerEnd: { type: MarkerType.ArrowClosed, color: isFlowHl ? "#10b981" : "#94a3b8", width: 14, height: 14 },
            style: { stroke: isFlowHl ? "#10b981" : "#cbd5e1", strokeWidth: isFlowHl ? 2.6 : 1.6, opacity: isFlowHl ? 1 : 0.9 },
            animated: isFlowHl,
            interactionWidth: 14,
            data: e,
          };
        })
      : [];

    return { rfNodes: positioned, rfEdges };
  }, [sortedNodes, edges, graphData, highlightSet, selectedEdgeId, mode]);

  if (!nodes.length) return <div className="rounded-2xl border border-slate-200 bg-white/70 p-8 text-center text-sm text-slate-500">No graph data available for this account at current depth.</div>;
  return (
    <div className="h-[560px] rounded-2xl border border-slate-200 bg-white/60 backdrop-blur overflow-hidden relative shadow-glass">
      <div className="absolute top-3 left-3 z-10 flex items-center gap-2">
        <span className="text-[11px] tracking-wide font-semibold px-2.5 py-1 rounded-full bg-white border border-slate-200 text-slate-600 shadow-sm">
          {mode === "flow" ? "Money Flow" : "Network"}
        </span>
        {mode === "flow" && <span className="hidden sm:inline text-xs text-slate-500 bg-white/80 border border-slate-200 rounded-full px-2.5 py-1">left → right · edge = amount</span>}
      </div>
      <div className="absolute bottom-3 left-3 z-10 hidden lg:flex items-center gap-1.5 text-xs bg-white/85 border border-slate-200 rounded-xl px-3 py-1.5 backdrop-blur shadow-sm">
        <span className="w-2 h-2 rounded-full bg-slate-400" /> LOW
        <span className="w-2 h-2 rounded-full bg-amber-400 ml-1" /> MED
        <span className="w-2 h-2 rounded-full bg-orange-500 ml-1" /> HIGH
        <span className="w-2 h-2 rounded-full bg-red-500 ml-1" /> CRIT
      </div>
      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        nodeTypes={nodeTypes}
        onNodeClick={(_, n) => onNodeClick && onNodeClick(n.id)}
        onEdgeClick={(_, e) => onEdgeClick && onEdgeClick(e)}
        onInit={onInit}
        fitView
        fitViewOptions={{ padding: 0.22 }}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#e2e8f0" gap={16} />
        <Controls />
      </ReactFlow>
    </div>
  );
}
