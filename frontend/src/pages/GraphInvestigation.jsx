import { useEffect, useState, useRef, useMemo, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import { getGraph, traceMoney } from "../api/graph.js";
import { getAccount } from "../api/accounts.js";
import GraphView from "../components/GraphView.jsx";
import { fmtCurrency } from "../utils/format.js";

function buildAutoChain(graph) {
  if (!graph || !graph.edges.length) return null;
  const root = graph.root;
  // adjacency directed
  const adj = new Map();
  for (const e of graph.edges) {
    if (!adj.has(e.source)) adj.set(e.source, []);
    adj.get(e.source).push(e);
  }
  // sort outgoing by first_seen chronologically then amount descending
  for (const [k, list] of adj) {
    list.sort((a, b) => {
      const ta = a.first_seen ? new Date(a.first_seen).getTime() : 0;
      const tb = b.first_seen ? new Date(b.first_seen).getTime() : 0;
      if (ta !== tb) return ta - tb;
      return (b.total_amount || 0) - (a.total_amount || 0);
    });
  }
  let cur = root;
  const visited = new Set([root]);
  const path = [root];
  const txs = [];
  let guard = 0;
  while (guard < 6) {
    const outs = (adj.get(cur) || []).filter(e => !visited.has(e.target));
    if (outs.length === 0) break;
    const next = outs[0];
    path.push(next.target);
    txs.push({
      id: `auto-${guard}-${next.source}-${next.target}`,
      from_account: next.source,
      to_account: next.target,
      amount: next.total_amount,
      timestamp: next.first_seen || next.last_seen || new Date().toISOString(),
      transaction_count: next.transaction_count,
      total_amount: next.total_amount,
    });
    visited.add(next.target);
    cur = next.target;
    guard++;
    if (txs.length >= 5) break;
  }
  if (txs.length === 0) return null;
  return {
    found: true,
    auto: true,
    path: path.map(id => ({ account_id: id })),
    transactions: txs,
    chainEdges: txs.map(t => `${t.from_account}->${t.to_account}`),
  };
}

export default function GraphInvestigation() {
  const { id } = useParams();
  const [depth, setDepth] = useState(1);
  const [mode, setMode] = useState("flow"); // flow is default
  const [graph, setGraph] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);
  const [from, setFrom] = useState(id || "");
  const [to, setTo] = useState("");
  const [trace, setTrace] = useState(null);
  const [tracing, setTracing] = useState(false);

  const [selectedEdge, setSelectedEdge] = useState(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState(null);
  const [selectedTxIdx, setSelectedTxIdx] = useState(null);

  const [highlightPath, setHighlightPath] = useState([]);
  const [animStep, setAnimStep] = useState(-1);
  const [isAnimating, setIsAnimating] = useState(false);
  const animTimerRef = useRef(null);
  const rfInstanceRef = useRef(null);

  const [accountRisk, setAccountRisk] = useState(null);

  useEffect(() => { setFrom(id); }, [id]);

  // fetch account risk for header
  useEffect(() => {
    let cancelled = false;
    if (!id) return;
    getAccount(id).then(res => {
      if (!cancelled) setAccountRisk(res.data);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true); setErr(null);
      try {
        const res = await getGraph(id, depth);
        if (!cancelled) setGraph(res.data);
      } catch (e) {
        if (cancelled) return;
        const msg = e.message === "Failed to fetch" ? "Unable to connect to MuleGuard API. Is the backend running on http://localhost:4000?" : e.message;
        setErr(msg);
      } finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [id, depth]);

  // reset selections on graph/mode change but keep trace highlight if any
  useEffect(() => {
    setSelectedEdge(null);
    setSelectedEdgeId(null);
    setSelectedTxIdx(null);
  }, [graph, mode]);

  // derived timeline data
  const timelineItems = useMemo(() => {
    if (trace?.found && trace.transactions?.length) {
      // sort chronologically
      const sorted = [...trace.transactions].sort((a,b) => new Date(a.timestamp) - new Date(b.timestamp));
      return sorted.map((tx, idx) => ({
        key: tx.id || `${tx.from_account}->${tx.to_account}-${idx}`,
        from: tx.from_account,
        to: tx.to_account,
        amount: tx.amount != null ? tx.amount : tx.total_amount,
        timestamp: tx.timestamp || tx.first_seen,
        raw: tx,
        edgeId: `${tx.from_account}->${tx.to_account}`,
        idx,
      }));
    }
    if (graph?.edges?.length) {
      // use collapsed edges sorted by first_seen chronological
      const sortedEdges = [...graph.edges].sort((a,b) => {
        const ta = a.first_seen ? new Date(a.first_seen).getTime() : 0;
        const tb = b.first_seen ? new Date(b.first_seen).getTime() : 0;
        return ta - tb;
      });
      // limit to first 12 for readability when no trace, but prioritize root-connected
      // keep root-connected first, then rest chronological
      // We'll just take sorted order, but highlight root-connected visually
      return sortedEdges.slice(0, 24).map((e, idx) => ({
        key: `${e.source}->${e.target}-${idx}`,
        from: e.source,
        to: e.target,
        amount: e.total_amount,
        timestamp: e.first_seen || e.last_seen,
        count: e.transaction_count,
        raw: e,
        edgeId: `${e.source}->${e.target}`,
        idx,
      }));
    }
    return [];
  }, [trace, graph]);

  // summary derived
  const summary = useMemo(() => {
    if (trace?.found && trace.transactions?.length) {
      const txs = [...trace.transactions].sort((a,b)=> new Date(a.timestamp)-new Date(b.timestamp));
      const initial = txs[0]?.amount ?? txs[0]?.total_amount;
      const final = txs[txs.length-1]?.amount ?? txs[txs.length-1]?.total_amount;
      return {
        initial,
        final,
        accounts: trace.path.length,
        transactions: txs.length,
        auto: !!trace.auto,
      };
    }
    if (graph) {
      // provide fallback summary from graph when no trace
      const rootOut = graph.edges.filter(e => e.source === graph.root);
      const totalOut = rootOut.reduce((s,e)=> s + (e.total_amount||0), 0);
      return {
        initial: null,
        final: null,
        accounts: graph.nodes.length,
        transactions: graph.edges.length,
        totalOut,
        directCount: rootOut.length,
      };
    }
    return null;
  }, [trace, graph]);

  const clearAnimation = useCallback(() => {
    if (animTimerRef.current) {
      clearInterval(animTimerRef.current);
      animTimerRef.current = null;
    }
    setIsAnimating(false);
    setAnimStep(-1);
  }, []);

  useEffect(() => {
    return () => { if (animTimerRef.current) clearInterval(animTimerRef.current); };
  }, []);

  const startAnimation = useCallback((traceData) => {
    clearAnimation();
    if (!traceData?.found || !traceData.transactions?.length) return;
    const txs = [...traceData.transactions].sort((a,b)=> new Date(a.timestamp)-new Date(b.timestamp));
    const pathIds = traceData.path.map(p=>p.account_id);
    // progressive highlight
    setIsAnimating(true);
    setAnimStep(0);
    // initial highlight: first edge nodes
    setHighlightPath(pathIds.slice(0,2));
    setSelectedEdgeId(`${txs[0].from_account}->${txs[0].to_account}`);
    setSelectedTxIdx(0);
    // set first edge detail
    // find corresponding graph edge for details if available
    if (graph) {
      const firstEdge = graph.edges.find(e => `${e.source}->${e.target}` === `${txs[0].from_account}->${txs[0].to_account}`);
      if (firstEdge) {
        setSelectedEdge(firstEdge);
      } else {
        setSelectedEdge(txs[0]);
      }
    }
    let step = 0;
    animTimerRef.current = setInterval(() => {
      step += 1;
      if (step >= txs.length) {
        // finished - keep full highlight
        setHighlightPath(pathIds);
        clearInterval(animTimerRef.current);
        animTimerRef.current = null;
        setIsAnimating(false);
        setAnimStep(txs.length - 1);
        return;
      }
      setAnimStep(step);
      const upto = pathIds.slice(0, step + 2); // nodes up to step+1 inclusive
      setHighlightPath(upto);
      const tx = txs[step];
      const eid = `${tx.from_account}->${tx.to_account}`;
      setSelectedEdgeId(eid);
      setSelectedTxIdx(step);
      if (graph) {
        const e = graph.edges.find(ed => `${ed.source}->${ed.target}` === eid);
        if (e) setSelectedEdge(e);
        else setSelectedEdge(tx);
      }
    }, 1100);
  }, [graph, clearAnimation]);

  const onTrace = async (e) => {
    if (e) e.preventDefault();
    // if animating, stop
    clearAnimation();
    setTrace(null);
    setHighlightPath([]);
    setSelectedEdge(null);
    setSelectedEdgeId(null);
    setSelectedTxIdx(null);
    // If To is provided, use backend trace
    if (to && to.trim()) {
      setTracing(true);
      try {
        const res = await traceMoney(from, to.trim(), 4);
        const data = res.data;
        setTrace(data);
        if (data.found) {
          // animate
          startAnimation(data);
        }
      } catch (e) {
        setTrace({ found: false, error: e.message });
      } finally { setTracing(false); }
    } else {
      // Auto trace: build chain from graph
      setTracing(true);
      try {
        const auto = buildAutoChain(graph);
        if (auto) {
          setTrace(auto);
          startAnimation(auto);
        } else {
          setTrace({ found: false, error: null, autoEmpty: true });
        }
      } finally { setTracing(false); }
    }
  };

  // when trace completes without auto animation (e.g., found but not started), ensure highlight
  useEffect(() => {
    if (trace?.found && !isAnimating && animStep === -1 && trace.transactions?.length) {
      const pathIds = trace.path.map(p=>p.account_id);
      setHighlightPath(pathIds);
    }
  }, [trace, isAnimating, animStep]);

  const handleNodeClick = (nid) => {
    setTo(nid);
  };

  const handleEdgeClick = (rfEdge) => {
    const data = rfEdge.data;
    const eid = `${rfEdge.source}->${rfEdge.target}`;
    setSelectedEdge(data);
    setSelectedEdgeId(eid);
    // sync timeline
    const idx = timelineItems.findIndex(it => it.edgeId === eid);
    if (idx !== -1) setSelectedTxIdx(idx);
    else setSelectedTxIdx(null);
  };

  const handleTimelineClick = (item) => {
    setSelectedEdgeId(item.edgeId);
    setSelectedTxIdx(item.idx);
    // find graph edge for details
    const found = graph?.edges.find(e => `${e.source}->${e.target}` === item.edgeId);
    if (found) setSelectedEdge(found);
    else setSelectedEdge(item.raw);
  };

  const handleFit = () => {
    rfInstanceRef.current?.fitView({ padding: 0.2, duration: 300 });
  };
  const handleReset = () => {
    clearAnimation();
    setTrace(null);
    setHighlightPath([]);
    setSelectedEdge(null);
    setSelectedEdgeId(null);
    setSelectedTxIdx(null);
    setTo("");
    // fit
    setTimeout(() => rfInstanceRef.current?.fitView({ padding: 0.2 }), 50);
  };

  const highlightForGraph = highlightPath;

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-[1600px] mx-auto">
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Link to="/" className="hover:text-slate-700">Dashboard</Link>
        <span className="text-slate-600">/</span>
        <Link to="/accounts" className="hover:text-slate-700">Risk Queue</Link>
        <span className="text-slate-600">/</span>
        <Link to={`/accounts/${id}`} className="hover:text-slate-700">Investigation {id}</Link>
        <span className="text-slate-600">/</span>
        <span className="text-slate-700">Graph</span>
      </div>

      {/* Header */}
      <div className="rounded-xl border border-slate-200 bg-white/75 backdrop-blur px-4 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <div className="text-[11px] tracking-[0.14em] uppercase font-semibold text-slate-500">Investigation · Graph Intelligence</div>
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700">Network Analysis</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-bold tracking-tight text-slate-900">Graph Investigation</h1>
            <span className="font-mono font-bold text-slate-900 bg-white border border-indigo-900/40 px-2.5 py-1 rounded-lg flex items-center gap-2 text-sm">
              <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
              {id}
              {accountRisk?.risk?.risk_level && (
                <span className={`ml-1 text-[10px] px-1.5 py-0.5 rounded font-bold tracking-widest border
                  ${accountRisk.risk.risk_level==='CRITICAL' ? 'bg-red-50 border-red-200 text-red-700' :
                    accountRisk.risk.risk_level==='HIGH' ? 'bg-orange-50 border-orange-200 text-orange-700' :
                    accountRisk.risk.risk_level==='MEDIUM' ? 'bg-amber-50 border-amber-200 text-amber-700' : 'bg-slate-100 border-slate-200 text-slate-700'}`}>
                  {accountRisk.risk.risk_level} · {accountRisk.risk.final_score?.toFixed(1)}
                </span>
              )}
            </span>
            <span className="text-xs text-slate-500 hidden sm:inline">Direction = <span className="text-slate-700 font-medium">money flow →</span> · edges = collapsed relationships</span>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link to={`/accounts/${id}`} className="text-sm px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 transition">← Account Detail</Link>
          <Link to="/accounts" className="hidden sm:inline-flex text-sm px-3 py-2 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 hover:bg-slate-50 transition">Risk Queue</Link>
        </div>
      </div>

      {/* Controls bar */}
      <div className="flex flex-col lg:flex-row gap-3 lg:items-center justify-between p-3 rounded-xl border border-slate-200 bg-white/75 backdrop-blur shadow-card">
        <div className="flex flex-wrap items-center gap-2">
          {/* Mode toggle */}
          <div className="flex rounded-lg overflow-hidden border border-slate-200">
            <button
              onClick={() => setMode("flow")}
              className={`px-4 py-1.5 text-sm font-medium transition ${mode==="flow" ? "bg-indigo-600 text-white" : "bg-white text-slate-500 hover:text-slate-800"}`}
            >
              MONEY FLOW
            </button>
            <button
              onClick={() => setMode("network")}
              className={`px-4 py-1.5 text-sm font-medium transition ${mode==="network" ? "bg-white text-white" : "bg-white text-slate-500 hover:text-slate-800"}`}
            >
              NETWORK
            </button>
          </div>
          <div className="h-6 w-px bg-slate-100 mx-1 hidden sm:block" />
          {/* Depth */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs tracking-widest uppercase text-slate-500 mr-1">Depth</span>
            {[
              { label: "1 HOP", val: 1 },
              { label: "2 HOPS", val: 2 },
              { label: "ALL", val: 3 },
            ].map(btn => (
              <button
                key={btn.val}
                onClick={() => setDepth(btn.val)}
                className={`px-3 py-1 text-xs font-medium rounded border transition ${depth===btn.val ? "bg-indigo-600 border-indigo-600 text-white" : "bg-white border-slate-200 text-slate-500 hover:text-slate-800"}`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {graph && (
            <span className="text-slate-500 px-2 py-1 rounded bg-white border border-slate-200">
              {graph.nodes.length} nodes · {graph.edges.length} edges
            </span>
          )}
          <div className="flex items-center gap-1.5 ml-1">
            <button onClick={handleFit} className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 transition">FIT</button>
            <button onClick={handleReset} className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 transition">RESET</button>
          </div>
          <div className="hidden md:flex items-center gap-2 ml-2 pl-3 border-l border-slate-200">
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-slate-500" /> LOW</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400" /> MED</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-orange-500" /> HIGH</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500" /> CRIT</span>
            <span className="ml-1 text-slate-500">→ money flow</span>
          </div>
        </div>
      </div>

      {/* Main grid: graph + side */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-4">
        {/* Graph area */}
        <div className="space-y-3 min-w-0">
          {loading ? (
            <div className="h-[560px] rounded-xl border border-slate-200 bg-white/60 backdrop-blur flex items-center justify-center">
              <div className="text-sm text-slate-500">Loading graph…</div>
            </div>
          ) : err ? (
            <div className="h-[560px] rounded-xl border border-slate-200 bg-white/60 backdrop-blur flex items-center justify-center">
              <div className="text-sm text-red-600 p-6 text-center">{err}</div>
            </div>
          ) : (
            <div className="relative">
              <GraphView
                graphData={graph}
                highlightPath={highlightForGraph}
                selectedEdgeId={selectedEdgeId}
                mode={mode}
                onNodeClick={handleNodeClick}
                onEdgeClick={handleEdgeClick}
                onInit={(inst) => { rfInstanceRef.current = inst; }}
              />
              {/* subtle hint overlay when flow mode */}
              {mode === "flow" && graph && graph.edges.length > 0 && !trace?.found && (
                <div className="absolute bottom-2 left-2 right-2 md:left-auto md:right-2 md:max-w-[360px] z-10 pointer-events-none">
                  <div className="text-[11px] leading-relaxed text-slate-500 bg-white/75 backdrop-blur/90 border border-slate-200 rounded-lg px-3 py-2 backdrop-blur">
                    <span className="text-slate-800 font-medium">Money Flow</span> — left to right = chronological. Arrows show direction, labels show amount. Click an edge for details or <span className="text-indigo-700">Trace Money</span> to animate.
                  </div>
                </div>
              )}
              {isAnimating && (
                <div className="absolute top-2 right-2 z-10">
                  <div className="text-xs px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 backdrop-blur flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> Tracing {animStep + 1}/{trace?.transactions?.length}
                  </div>
                </div>
              )}
            </div>
          )}
          {/* Legend below graph on mobile */}
          <div className="xl:hidden flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="w-2 h-2 rounded-full bg-slate-500" /> LOW
            <span className="w-2 h-2 rounded-full bg-amber-400" /> MEDIUM
            <span className="w-2 h-2 rounded-full bg-orange-500" /> HIGH
            <span className="w-2 h-2 rounded-full bg-red-500" /> CRITICAL
            <span className="ml-2 text-slate-500">Edges labeled with amount · arrows = direction</span>
          </div>
        </div>

        {/* Right rail */}
        <div className="space-y-3 xl:sticky xl:top-4 self-start max-h-[calc(100vh-2rem)] xl:overflow-y-auto pr-1 scrollbar-thin">
          {/* TRACE MONEY */}
          <div className="rounded-xl border border-slate-200 bg-white/75 backdrop-blur overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div className="text-sm font-semibold tracking-tight">Investigate Flow</div>
              {trace?.found && <span className="text-[11px] px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700">Path found</span>}
            </div>
            <div className="p-4 space-y-3">
              <button
                onClick={onTrace}
                disabled={tracing || !from}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg text-sm font-semibold tracking-wide transition shadow-lg shadow-indigo-900/20"
              >
                <span>▶</span> TRACE MONEY
              </button>
              <div className="text-[11px] text-slate-500 leading-relaxed">
                {to ? <>Will trace <span className="font-mono text-slate-700">{from}</span> → <span className="font-mono text-slate-700">{to}</span> via directed money flow.</> : <>No destination selected — will auto-discover the chronological outgoing chain from <span className="font-mono text-slate-700">{id}</span>. Click a node to set destination.</>}
              </div>
              <form onSubmit={onTrace} className="flex gap-2 items-end">
                <div className="flex-1 min-w-0">
                  <label className="text-[11px] tracking-widest uppercase text-slate-500">From</label>
                  <input value={from} onChange={e=>setFrom(e.target.value)} placeholder="M0021" className="block w-full mt-1 px-2 py-1.5 bg-white border border-slate-200 rounded text-xs font-mono focus:outline-none focus:border-indigo-600" />
                </div>
                <div className="pb-1.5 text-slate-500 text-sm">→</div>
                <div className="flex-1 min-w-0">
                  <label className="text-[11px] tracking-widest uppercase text-slate-500">To <span className="normal-case tracking-normal">(click node)</span></label>
                  <input value={to} onChange={e=>setTo(e.target.value)} placeholder="C0139" className="block w-full mt-1 px-2 py-1.5 bg-white border border-slate-200 rounded text-xs font-mono focus:outline-none focus:border-indigo-600" />
                </div>
              </form>
              <div className="flex gap-2">
                <button
                  onClick={onTrace}
                  disabled={tracing || !from}
                  className="flex-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-50 disabled:opacity-40 text-slate-800 rounded text-xs font-medium border border-slate-200 transition"
                >
                  {tracing ? "Tracing…" : to ? "Trace Path" : "Auto Trace"}
                </button>
                {trace && (
                  <button onClick={() => { clearAnimation(); setTrace(null); setHighlightPath([]); setSelectedEdge(null); setSelectedEdgeId(null); }} className="px-3 py-1.5 border border-slate-200 bg-white hover:bg-white/75 backdrop-blur text-slate-500 rounded text-xs">Clear</button>
                )}
              </div>

              {tracing && <div className="text-xs text-slate-500">Tracing directed money-flow…</div>}
              {trace && trace.found && (
                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <div className="text-xs font-medium text-emerald-700">
                    {trace.auto ? "Auto-discovered path" : "Path found"} — {trace.path.length} accounts · {trace.transactions.length} transactions
                    {isAnimating && <span className="ml-2 text-[11px] text-emerald-600">animating…</span>}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {trace.path.map((p,i) => {
                      const isActive = highlightPath.includes(p.account_id);
                      return (
                        <span key={p.account_id} className="flex items-center gap-1.5">
                          <Link to={`/accounts/${p.account_id}`} className={`px-2 py-1 rounded text-xs font-mono border transition ${isActive ? "bg-emerald-50 border-emerald-200 text-emerald-700" : p.account_id===id ? "bg-indigo-50 border-indigo-800 text-indigo-700" : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-50"}`}>{p.account_id}</Link>
                          {i < trace.path.length-1 && <span className={`text-xs ${isAnimating && animStep >= i ? "text-emerald-600" : "text-slate-600"}`}>→</span>}
                        </span>
                      );
                    })}
                  </div>
                  {trace.transactions.length <= 8 && (
                    <div className="space-y-1 max-h-[160px] overflow-y-auto pr-1">
                      {[...trace.transactions].sort((a,b)=> new Date(a.timestamp)-new Date(b.timestamp)).map((tx, idx) => {
                        const isActive = selectedTxIdx === idx || (isAnimating && animStep === idx);
                        return (
                          <div key={tx.id || idx} onClick={() => handleTimelineClick({ edgeId: `${tx.from_account}->${tx.to_account}`, idx, raw: tx })} className={`text-xs flex gap-2 px-2 py-1 rounded cursor-pointer border transition ${isActive ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "text-slate-700 border-transparent hover:bg-slate-100"}`}>
                            <span className="font-mono">{tx.from_account} → {tx.to_account}</span>
                            <span className="ml-auto font-medium">{fmtCurrency(tx.amount ?? tx.total_amount)}</span>
                            <span className="text-slate-500 hidden sm:inline">{new Date(tx.timestamp).toLocaleTimeString()}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
              {trace && !trace.found && !tracing && (
                <div className="text-xs px-2.5 py-2 rounded bg-amber-50 border border-amber-200 text-amber-700">
                  {trace.autoEmpty ? "No outgoing money-flow found from this account at current depth. Try increasing depth." : "No directed money-flow path found within depth. Try different destination or increase depth."}
                  {trace.error && <div className="mt-1 text-red-600">{trace.error}</div>}
                </div>
              )}
            </div>
          </div>

          {/* MONEY FLOW SUMMARY */}
          {summary && (
            <div className="rounded-xl border border-slate-200 bg-white/75 backdrop-blur overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 text-xs tracking-widest uppercase font-semibold text-slate-500">Money Flow Summary</div>
              <div className="p-4">
                {trace?.found ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg bg-white border border-slate-200 p-3">
                      <div className="text-[11px] tracking-widest uppercase text-slate-500">Initial Transfer</div>
                      <div className="text-sm font-semibold text-slate-900 mt-1">{summary.initial != null ? fmtCurrency(summary.initial) : "-"}</div>
                    </div>
                    <div className="rounded-lg bg-white border border-slate-200 p-3">
                      <div className="text-[11px] tracking-widest uppercase text-slate-500">Final Amount</div>
                      <div className="text-sm font-semibold text-slate-900 mt-1">{summary.final != null ? fmtCurrency(summary.final) : "-"}</div>
                    </div>
                    <div className="rounded-lg bg-white border border-slate-200 p-3">
                      <div className="text-[11px] tracking-widest uppercase text-slate-500">Accounts Traced</div>
                      <div className="text-sm font-semibold text-slate-900 mt-1">{summary.accounts}</div>
                    </div>
                    <div className="rounded-lg bg-white border border-slate-200 p-3">
                      <div className="text-[11px] tracking-widest uppercase text-slate-500">Transactions</div>
                      <div className="text-sm font-semibold text-slate-900 mt-1">{summary.transactions}</div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg bg-white border border-slate-200 p-3">
                      <div className="text-[11px] tracking-widest uppercase text-slate-500">Direct Counterparties</div>
                      <div className="text-sm font-semibold text-slate-900 mt-1">{summary.directCount ?? "-"}</div>
                    </div>
                    <div className="rounded-lg bg-white border border-slate-200 p-3">
                      <div className="text-[11px] tracking-widest uppercase text-slate-500">Total Outflow (1-hop)</div>
                      <div className="text-sm font-semibold text-slate-900 mt-1">{summary.totalOut != null ? fmtCurrency(summary.totalOut) : "-"}</div>
                    </div>
                    <div className="rounded-lg bg-white border border-slate-200 p-3">
                      <div className="text-[11px] tracking-widest uppercase text-slate-500">Accounts in View</div>
                      <div className="text-sm font-semibold text-slate-900 mt-1">{summary.accounts}</div>
                    </div>
                    <div className="rounded-lg bg-white border border-slate-200 p-3">
                      <div className="text-[11px] tracking-widest uppercase text-slate-500">Relationships</div>
                      <div className="text-sm font-semibold text-slate-900 mt-1">{summary.transactions}</div>
                    </div>
                  </div>
                )}
                <div className="text-[11px] text-slate-500 mt-3 leading-relaxed">
                  {trace?.found ? (trace.auto ? "Auto-discovered chronological outgoing chain." : "Derived from directed trace path, sorted chronologically.") : "Derived from current graph view. Use Trace Money to see sequential flow."}
                </div>
              </div>
            </div>
          )}

          {/* TRANSACTION TIMELINE */}
          <div className="rounded-xl border border-slate-200 bg-white/75 backdrop-blur overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs tracking-widest uppercase font-semibold text-slate-500">Transaction Timeline</span>
              <span className="text-[11px] text-slate-500">{timelineItems.length} {trace?.found ? "steps" : "edges"}</span>
            </div>
            <div className="max-h-[320px] overflow-y-auto divide-y divide-slate-800/50">
              {timelineItems.length === 0 ? (
                <div className="p-4 text-xs text-slate-500">No transactions to display.</div>
              ) : timelineItems.map((item) => {
                const isSelected = selectedTxIdx === item.idx || selectedEdgeId === item.edgeId && selectedTxIdx === item.idx;
                // also if animating, highlight anim step
                const isAnimActive = isAnimating && selectedTxIdx === item.idx;
                const isRootEdge = item.from === id || item.to === id;
                return (
                  <button
                    key={item.key}
                    onClick={() => handleTimelineClick(item)}
                    className={`w-full text-left px-4 py-2.5 flex flex-col gap-1 hover:bg-slate-100/50 transition border-l-2 ${isSelected || isAnimActive ? "bg-emerald-950/20 border-emerald-600" : isRootEdge ? "border-indigo-900/0 hover:border-slate-200" : "border-transparent"}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono text-slate-700 flex items-center gap-1.5">
                        <span className={`${isRootEdge ? "text-indigo-700" : "text-slate-500"}`}>{item.from}</span>
                        <span className="text-slate-600">→</span>
                        <span className="text-slate-700">{item.to}</span>
                        {item.count > 1 && <span className="text-[10px] ml-1 px-1 py-0 rounded bg-slate-100 border border-slate-200 text-slate-500">{item.count} tx</span>}
                      </span>
                      <span className={`text-xs font-semibold ${isSelected ? "text-emerald-700" : "text-slate-900"}`}>{fmtCurrency(item.amount)}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 flex items-center justify-between">
                      <span>{item.timestamp ? new Date(item.timestamp).toLocaleString() : "-"}</span>
                      {isRootEdge && <span className="text-[10px] px-1 py-0 rounded bg-indigo-50 border border-indigo-900/50 text-indigo-700">direct</span>}
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="px-3 py-2 bg-white border-t border-slate-200 text-[11px] text-slate-500">
              Click a transaction to highlight its edge · Click an edge to highlight timeline
            </div>
          </div>

          {/* TRANSACTION DETAILS */}
          <div className="rounded-xl border border-slate-200 bg-white/75 backdrop-blur overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 text-xs tracking-widest uppercase font-semibold text-slate-500">Transaction Details</div>
            <div className="p-4">
              {!selectedEdge ? (
                <div className="text-xs text-slate-500 leading-relaxed">Click an edge in the graph or a row in the timeline to see transaction details. Direction, amount and timestamp are shown from actual data.</div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-sm font-mono">
                    <span className="px-2 py-1 rounded bg-white border border-slate-200 text-slate-800">{selectedEdge.source || selectedEdge.from_account}</span>
                    <span className="text-slate-500">→</span>
                    <span className="px-2 py-1 rounded bg-white border border-slate-200 text-slate-800">{selectedEdge.target || selectedEdge.to_account}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {selectedEdge.id && (
                      <div className="rounded bg-white border border-slate-200 p-2.5">
                        <div className="text-[11px] tracking-widest uppercase text-slate-500">Transaction ID</div>
                        <div className="font-mono text-slate-800 mt-1 break-all">{selectedEdge.id}</div>
                      </div>
                    )}
                    <div className="rounded bg-white border border-slate-200 p-2.5">
                      <div className="text-[11px] tracking-widest uppercase text-slate-500">Amount</div>
                      <div className="text-sm font-semibold text-slate-900 mt-1">{fmtCurrency(selectedEdge.total_amount ?? selectedEdge.amount)}</div>
                      {selectedEdge.transaction_count > 1 && <div className="text-[11px] text-slate-500">{selectedEdge.transaction_count} transactions aggregated</div>}
                    </div>
                    <div className="rounded bg-white border border-slate-200 p-2.5">
                      <div className="text-[11px] tracking-widest uppercase text-slate-500">From</div>
                      <div className="font-mono text-slate-800 mt-1">{selectedEdge.source || selectedEdge.from_account}</div>
                    </div>
                    <div className="rounded bg-white border border-slate-200 p-2.5">
                      <div className="text-[11px] tracking-widest uppercase text-slate-500">To</div>
                      <div className="font-mono text-slate-800 mt-1">{selectedEdge.target || selectedEdge.to_account}</div>
                    </div>
                    {(selectedEdge.first_seen || selectedEdge.timestamp) && (
                      <div className="rounded bg-white border border-slate-200 p-2.5 col-span-2">
                        <div className="text-[11px] tracking-widest uppercase text-slate-500">{selectedEdge.transaction_count > 1 ? "First Seen" : "Timestamp"}</div>
                        <div className="text-xs text-slate-800 mt-1">{new Date(selectedEdge.first_seen || selectedEdge.timestamp).toLocaleString()}</div>
                        {selectedEdge.last_seen && selectedEdge.first_seen !== selectedEdge.last_seen && (
                          <div className="text-[11px] text-slate-500 mt-1">Last: {new Date(selectedEdge.last_seen).toLocaleString()}</div>
                        )}
                      </div>
                    )}
                    {selectedEdge.type && (
                      <div className="rounded bg-white border border-slate-200 p-2.5 col-span-2">
                        <div className="text-[11px] tracking-widest uppercase text-slate-500">Type</div>
                        <div className="text-xs text-slate-800 mt-1">{selectedEdge.type}</div>
                      </div>
                    )}
                    {!selectedEdge.id && !selectedEdge.type && selectedEdge.transaction_count && (
                      <div className="rounded bg-white border border-slate-200 p-2.5 col-span-2">
                        <div className="text-[11px] tracking-widest uppercase text-slate-500">Aggregated Relationship</div>
                        <div className="text-xs text-slate-700 mt-1">{selectedEdge.transaction_count} transaction{selectedEdge.transaction_count>1?"s":""} totaling {fmtCurrency(selectedEdge.total_amount)} between these accounts in current view.</div>
                      </div>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 leading-relaxed">
                    Only fields that exist in the underlying data are shown. Amounts and timestamps are never invented.
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Help / workflow hint */}
          <div className="rounded-xl border border-slate-200 bg-white/60 backdrop-blur p-4">
            <div className="text-xs font-semibold text-slate-700 mb-2">Investigation Workflow</div>
            <div className="text-[11px] leading-relaxed text-slate-500 space-y-1">
              <div className="flex gap-2"><span className="text-slate-500">1.</span> Suspicious account → risk score → why flagged</div>
              <div className="flex gap-2"><span className="text-slate-500">2.</span> <span className="text-indigo-700">Money Flow</span> shows direction & amount</div>
              <div className="flex gap-2"><span className="text-slate-500">3.</span> <span className="text-emerald-700">Trace Money</span> animates A → B → C → D</div>
              <div className="flex gap-2"><span className="text-slate-500">4.</span> Timeline ↔ graph stay synchronized</div>
              <div className="flex gap-2"><span className="text-slate-500">5.</span> Expand to <span className="text-slate-700">Network</span> for clusters & counterparties</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
