import React, { useEffect, useState } from 'react';
import { ShieldAlert, RefreshCw } from 'lucide-react';
import { stationApi } from '../api/fuelflowApi';
import type { AuditLogApi } from '../api/types';

function formatChangeDetails(log: AuditLogApi): React.ReactNode {
  const prev =
    log.previousData && typeof log.previousData === 'object'
      ? (log.previousData as Record<string, unknown>)
      : null;
  const next =
    log.newData && typeof log.newData === 'object'
      ? (log.newData as Record<string, unknown>)
      : null;

  const prevAmt = prev?.totalAmount ?? prev?.amount;
  const nextAmt = next?.totalAmount ?? next?.amount;
  const reason = next?.reason ? String(next.reason) : null;

  if (prev && next && prevAmt !== undefined && nextAmt !== undefined) {
    return (
      <div className="space-y-1">
        <p className="font-bold text-[#052E23]">
          {log.actor.fullName} edited{' '}
          <span className="text-rose-600 line-through">PKR {Number(prevAmt).toLocaleString()}</span>
          {' → '}
          <span className="text-emerald-700">PKR {Number(nextAmt).toLocaleString()}</span>
        </p>
        {prev.litres !== undefined && next.litres !== undefined && prev.litres !== next.litres && (
          <p className="text-[11px] text-slate-600">
            Litres: {Number(prev.litres).toLocaleString()} L → {Number(next.litres).toLocaleString()} L
          </p>
        )}
        {reason && (
          <p className="text-[11px] text-slate-500 italic">Reason: &ldquo;{reason}&rdquo;</p>
        )}
      </div>
    );
  }

  if (reason) {
    return (
      <div className="space-y-1">
        {prevAmt !== undefined && (
          <p className="font-bold text-rose-700">Reversed amount: PKR {Number(prevAmt).toLocaleString()}</p>
        )}
        <p className="text-[11px] text-slate-600 italic">Reason: &ldquo;{reason}&rdquo;</p>
      </div>
    );
  }

  return (
    <span className="text-xs font-mono text-gray-600 break-all">
      {log.newData ? JSON.stringify(log.newData) : '—'}
    </span>
  );
}

export const AuditLogsView: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogApi[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await stationApi.getAuditLogs();
      setLogs(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load audit logs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLogs();
  }, []);

  return (
    <div className="space-y-8 animate-fadeIn">
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-emerald-900/10 flex justify-between items-center">
        <div>
          <h2 className="text-xl font-bold text-[#052E23] flex items-center">
            <ShieldAlert className="w-5 h-5 mr-2 text-emerald-700" /> Financial & Operational Audit Trail
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Complete record of edits, reversals, and station changes with user, reason, date, and time.
          </p>
        </div>
        <button
          onClick={() => void loadLogs()}
          className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-xs font-semibold">
          {error}
        </div>
      )}

      <div className="bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10">
        {loading ? (
          <p className="text-sm text-gray-500 py-8 text-center">Loading audit trail...</p>
        ) : logs.length === 0 ? (
          <p className="text-sm text-gray-500 py-8 text-center">No audit events recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-600">
              <thead className="bg-gray-50 text-xs font-bold uppercase text-gray-500 border-b border-gray-200">
                <tr>
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Record</th>
                  <th className="py-3 px-4">Changes & Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50 align-top">
                    <td className="py-3 px-4 text-xs font-mono text-gray-500 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-bold text-gray-900">{log.actor.fullName}</p>
                      <p className="text-xs text-gray-400 font-mono">@{log.actor.username}</p>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                          log.action.includes('EDITED')
                            ? 'bg-amber-100 text-amber-800'
                            : log.action.includes('VOIDED') || log.action.includes('REVERSED')
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-emerald-50 text-emerald-800'
                        }`}
                      >
                        {log.action.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-gray-700">
                      {log.entityType} ({log.entityId.slice(0, 10)})
                    </td>
                    <td className="py-3 px-4 max-w-md">{formatChangeDetails(log)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
