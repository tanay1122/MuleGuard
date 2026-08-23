import { fmtCurrency } from "../utils/format.js";

export default function TransactionTable({ data, selectedId }) {
  if (!data || data.length === 0) {
    return (
      <div className="p-10 text-center">
        <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto text-slate-400 mb-3">—</div>
        <div className="text-sm font-medium text-slate-700">No transactions found</div>
        <div className="text-xs text-slate-500 mt-1">No transactions for this account in current view.</div>
      </div>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-slate-50/80 text-slate-500 text-xs uppercase tracking-widest border-b border-slate-200">
            <th className="px-4 py-3 text-left font-semibold">Time</th>
            <th className="px-3 py-3 text-left font-semibold">Direction</th>
            <th className="px-3 py-3 text-left font-semibold">Counterparty</th>
            <th className="px-3 py-3 text-right font-semibold">Amount</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white/50">
          {data.map((tx) => {
            const isOut = tx.from_account === selectedId;
            return (
              <tr key={tx.id} className="hover:bg-white transition">
                <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{new Date(tx.timestamp).toLocaleString()}</td>
                <td className="px-3 py-3">
                  <span className={`inline-flex px-2.5 py-1 rounded-full border text-xs font-medium ${isOut ? "border-orange-200 bg-orange-50 text-orange-700" : "border-emerald-200 bg-emerald-50 text-emerald-700"}`}>
                    {isOut ? "Outgoing" : "Incoming"}
                  </span>
                </td>
                <td className="px-3 py-3 font-mono font-medium text-slate-900">{isOut ? tx.to_account : tx.from_account}</td>
                <td className="px-3 py-3 text-right font-mono font-semibold text-slate-900">{fmtCurrency(tx.amount)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
