import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Database, FileSpreadsheet, GitCompare, PlusCircle, Trash2 } from 'lucide-react';
import type { AnalysisSessionComparisonResponse, AnalysisSessionSummary } from '../types/finance';
import { formatInr } from '../lib/format';
import { ConfirmDialog } from './ConfirmDialog';
import { Badge } from './ui';

interface AnalysisSessionBarProps {
  sessions: AnalysisSessionSummary[];
  activeSession: AnalysisSessionSummary | null;
  onActivateSession: (sessionId: string) => Promise<void>;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onCompareSessions: (sessionIds: string[]) => Promise<AnalysisSessionComparisonResponse>;
  onOpenInputHub: () => void;
}

export const AnalysisSessionBar: React.FC<AnalysisSessionBarProps> = ({
  sessions,
  activeSession,
  onActivateSession,
  onDeleteSession,
  onCompareSessions,
  onOpenInputHub,
}) => {
  const [manageOpen, setManageOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AnalysisSessionSummary | null>(null);
  const [comparison, setComparison] = useState<AnalysisSessionComparisonResponse | null>(null);
  const [compareErr, setCompareErr] = useState<string | null>(null);

  const approvedSessions = sessions.filter(
    (s) => s.data_source === 'manual' || s.processing_status === 'approved_and_analyzed'
  );

  const handleCompareAll = async () => {
    setCompareErr(null);
    const ids = approvedSessions.slice(0, 4).map((s) => s.session_id);
    if (ids.length < 2) {
      setCompareErr('At least two approved sessions (Manual + uploaded CSV) are needed to compare.');
      return;
    }
    try {
      const res = await onCompareSessions(ids);
      setComparison(res);
    } catch (err) {
      setCompareErr(err instanceof Error ? err.message : 'Unable to compare sessions.');
    }
  };

  return (
    <div className="border-b border-white/[0.06] bg-[#101815]/60">
      <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#F1F3EF]">
            {activeSession?.data_source === 'csv_upload' ? (
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#46C98A]" />
            ) : (
              <Database className="h-3.5 w-3.5 text-[#46C98A]" />
            )}
            <span className="truncate max-w-[240px]">
              {activeSession?.session_name || 'Manual Household Ledger'}
            </span>
          </span>
          <Badge tone="muted">
            {activeSession?.data_source === 'csv_upload' ? 'CSV Upload' : 'Manual'}
          </Badge>
          {activeSession?.analysis_period && (
            <span className="hidden text-[11px] text-[#7A867F] sm:inline">
              {activeSession.analysis_period}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenInputHub}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-[#46C98A] transition-colors hover:bg-[#214D36]/60"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Add / Upload Data</span>
            <span className="sm:hidden">Upload</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setManageOpen((v) => !v);
              setComparison(null);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#151E1A] px-2.5 py-1 text-xs font-medium text-[#A5B1AB] transition-colors hover:text-[#F1F3EF]"
          >
            Datasets ({sessions.length})
            {manageOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
        </div>
      </div>

      {activeSession?.overlapping_period_warning && (
        <div className="border-t border-[#D7B56D]/20 bg-[#D7B56D]/[0.07] px-4 py-1.5 text-xs text-[#D7B56D] sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[1380px]">{activeSession.overlapping_period_warning}</div>
        </div>
      )}

      {manageOpen && (
        <div className="border-t border-white/[0.06] bg-[#0A0F0D] px-4 py-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[1380px] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#F1F3EF]">
                Analysis Sessions (manual entries and uploaded CSVs stay separate)
              </p>
              {approvedSessions.length >= 2 && (
                <button
                  type="button"
                  onClick={handleCompareAll}
                  className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                >
                  <GitCompare className="h-3.5 w-3.5 text-[#46C98A]" />
                  Compare Sessions
                </button>
              )}
            </div>

            {compareErr && <p className="text-xs text-[#E77F77]">{compareErr}</p>}

            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
              {sessions.map((s) => {
                const canActivate =
                  s.data_source === 'manual' || s.processing_status === 'approved_and_analyzed';
                return (
                  <div
                    key={s.session_id}
                    className={`rounded-xl border p-3.5 ${
                      s.is_active
                        ? 'border-[#10B981]/50 bg-[#151E1A]'
                        : 'border-white/[0.08] bg-[#151E1A]/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#F1F3EF]">
                          {s.session_name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#A5B1AB]">
                          {s.data_source === 'csv_upload' ? 'CSV Upload' : 'Manual Ledger'} ·{' '}
                          {s.analysis_period || 'All dates'}
                        </p>
                      </div>
                      {s.is_active && <Badge tone="emerald">Active</Badge>}
                    </div>

                    <div className="mt-3 flex items-center gap-2">
                      {!s.is_active && (
                        <button
                          type="button"
                          disabled={!canActivate || busyId === s.session_id}
                          onClick={async () => {
                            setBusyId(s.session_id);
                            try {
                              await onActivateSession(s.session_id);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="btn-secondary px-2.5 py-1 text-[11px]"
                        >
                          {canActivate ? 'Switch' : 'Pending Approval'}
                        </button>
                      )}
                      {s.data_source === 'csv_upload' && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(s)}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#E77F77] hover:bg-[#E77F77]/10"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {comparison && (
              <div className="card-surface space-y-2 p-4">
                <p className="text-xs font-semibold text-[#F1F3EF]">Session Comparison</p>
                <p className="text-[11px] text-[#A5B1AB]">{comparison.note}</p>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-[#7A867F]">
                        <th className="py-2 pr-3 font-medium">Session</th>
                        <th className="py-2 pr-3 font-medium">Source</th>
                        <th className="py-2 pr-3 font-medium">Period</th>
                        <th className="py-2 pr-3 text-right font-medium">Income</th>
                        <th className="py-2 pr-3 text-right font-medium">Expenses</th>
                        <th className="py-2 pr-3 text-right font-medium">Surplus</th>
                        <th className="py-2 text-right font-medium">Stability</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {comparison.compared_sessions.map((item) => (
                        <tr key={item.session_id}>
                          <td className="py-2 pr-3 font-medium text-[#F1F3EF]">{item.session_name}</td>
                          <td className="py-2 pr-3 text-[#A5B1AB]">{item.data_source}</td>
                          <td className="py-2 pr-3 text-[#A5B1AB]">{item.analysis_period || 'N/A'}</td>
                          <td className="py-2 pr-3 text-right tabular-nums text-[#46C98A]">
                            {item.monthly_income !== null && item.monthly_income !== undefined
                              ? formatInr(item.monthly_income)
                              : '—'}
                          </td>
                          <td className="py-2 pr-3 text-right tabular-nums text-[#E77F77]">
                            {item.monthly_expenses !== null && item.monthly_expenses !== undefined
                              ? formatInr(item.monthly_expenses)
                              : '—'}
                          </td>
                          <td className="py-2 pr-3 text-right tabular-nums text-[#F1F3EF]">
                            {item.monthly_surplus !== null && item.monthly_surplus !== undefined
                              ? formatInr(item.monthly_surplus)
                              : '—'}
                          </td>
                          <td className="py-2 text-right tabular-nums text-[#F1F3EF]">
                            {item.stability_score !== null && item.stability_score !== undefined
                              ? `${item.stability_score}/100`
                              : item.stability_status}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Uploaded Session?"
        message={`Delete "${deleteTarget?.session_name || ''}" and its preprocessed files? Manual household entries will not be affected.`}
        confirmLabel="Delete Session"
        loading={busyId === deleteTarget?.session_id}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setBusyId(deleteTarget.session_id);
          try {
            await onDeleteSession(deleteTarget.session_id);
            setDeleteTarget(null);
          } finally {
            setBusyId(null);
          }
        }}
      />
    </div>
  );
};
