import { AlertTriangle } from "lucide-react";
import { useState } from "react";

// Simplify technical reason to investigator-friendly label
function simplifyReason(text) {
  const t = text.toLowerCase();
  if (t.includes("counterparty network") && t.includes("43")) return { title: "Large counterparty network", detail: "43 unique counterparties detected" };
  if (t.includes("counterparty network")) {
    const m = text.match(/(\d+)\s+unique/);
    return { title: "Large counterparty network", detail: m ? `${m[1]} counterparties` : text };
  }
  if (t.includes("transaction count") && t.includes("44")) return { title: "High transaction activity", detail: "44 transactions detected" };
  if (t.includes("transaction count")) {
    const m = text.match(/(\d+)\s+transactions/);
    return { title: "High transaction activity", detail: m ? `${m[1]} transactions` : text };
  }
  if (t.includes("fan-in") || t.includes("unique incoming")) {
    const m = text.match(/(\d+)\s+unique incoming/);
    return { title: "High incoming network", detail: m ? `${m[1]} incoming counterparties` : "Multiple incoming counterparties" };
  }
  if (t.includes("fan-out") || t.includes("unique outgoing")) {
    const m = text.match(/(\d+)\s+unique outgoing/);
    return { title: "High outgoing network", detail: m ? `${m[1]} outgoing counterparties` : "Multiple outgoing counterparties" };
  }
  if (t.includes("chain")) return { title: "Rapid transaction chain", detail: "Possible layering pattern detected" };
  if (t.includes("cycle")) return { title: "Circular flow detected", detail: "Possible circular movement" };
  if (t.includes("centrality") || t.includes("betweenness")) return { title: "Central network position", detail: "Bridges multiple account groups" };
  if (t.includes("anomaly") || t.includes("ml")) return { title: "Unusual behavior", detail: "Statistically anomalous vs peers" };
  // fallback: truncate technical threshold part
  const short = text.split("(")[0].trim();
  if (short.length > 80) return { title: short.slice(0, 70) + "…", detail: text };
  return { title: short, detail: text.length > short.length ? text : "" };
}

export default function ExplanationPanel({ reasons }) {
  const [expanded, setExpanded] = useState(false);
  if (!reasons || reasons.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white/70 backdrop-blur p-6 text-center shadow-glass">
        <div className="text-sm font-medium text-slate-700">No specific signals flagged</div>
        <div className="text-xs text-slate-500 mt-1">Risk driven primarily by statistical anomaly.</div>
      </div>
    );
  }

  // Show 4 concise items initially
  const simplified = reasons.map(simplifyReason);
  const visible = expanded ? simplified : simplified.slice(0, 4);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white/75 backdrop-blur shadow-glass overflow-hidden">
      <div className="px-5 py-4 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Why this account is suspicious</h3>
          <p className="text-xs text-slate-500 mt-0.5">Key signals requiring review</p>
        </div>
        <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-600">{reasons.length} signals</span>
      </div>

      <div className="px-5 pb-4 space-y-3">
        {visible.map((r, i) => (
          <div key={i} className="flex gap-3">
            <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-medium text-slate-900 leading-tight">{r.title}</div>
              {r.detail && r.title !== r.detail && <div className="text-xs text-slate-500 mt-1 leading-relaxed">{r.detail}</div>}
            </div>
          </div>
        ))}
      </div>

      {simplified.length > 4 && (
        <div className="px-5 pb-4">
          <button onClick={() => setExpanded(!expanded)} className="text-xs font-medium text-indigo-600 hover:text-indigo-700">
            {expanded ? "Show less" : `View all signals (${simplified.length})`}
          </button>
        </div>
      )}

      {expanded && (
        <div className="mx-5 mb-4 rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1 max-h-48 overflow-y-auto">
          <div className="text-xs font-semibold text-slate-600 mb-2">Technical details</div>
          {reasons.map((r, i) => (
            <div key={i} className="text-xs text-slate-600 leading-relaxed">• {r}</div>
          ))}
        </div>
      )}
    </div>
  );
}
