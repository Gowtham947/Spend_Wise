import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileSpreadsheet, PenSquare, UploadCloud, X } from 'lucide-react';
import { api } from '../lib/api';
import type {
  AnalysisType,
  CsvUploadResponse,
  MainTab,
  PreprocessingReviewResponse,
  UnifiedAnalysisResponse,
} from '../types/finance';
import { Badge } from './ui';

interface CsvUploadModalProps {
  open: boolean;
  initialMode?: 'choose' | 'upload';
  householdId: string;
  onClose: () => void;
  onChooseManual: (tab: MainTab) => void;
  onApprovedAnalysis: (unified: UnifiedAnalysisResponse) => Promise<void>;
}

const CANONICAL_TARGETS: Array<{ value: string; label: string }> = [
  { value: '', label: 'Skip / Unmapped (leave missing)' },
  { value: 'record_id', label: 'record_id (Row ID)' },
  { value: 'household_id', label: 'household_id' },
  { value: 'member_id', label: 'member_id' },
  { value: 'month', label: 'month (YYYY-MM or Date)' },
  { value: 'age_group', label: 'age_group (child/adult/senior)' },
  { value: 'is_shared_in_household', label: 'is_shared_in_household (boolean)' },
  { value: 'monthly_income_inr', label: 'monthly_income_inr' },
  { value: 'monthly_expenses_inr', label: 'monthly_expenses_inr' },
  { value: 'essential_expenses_inr', label: 'essential_expenses_inr' },
  { value: 'discretionary_expenses_inr', label: 'discretionary_expenses_inr' },
  { value: 'savings_balance_inr', label: 'savings_balance_inr' },
  { value: 'has_loan', label: 'has_loan (boolean)' },
  { value: 'loan_status', label: 'loan_status' },
  { value: 'loan_type', label: 'loan_type' },
  { value: 'loan_outstanding_inr', label: 'loan_outstanding_inr' },
  { value: 'monthly_emi_inr', label: 'monthly_emi_inr' },
  { value: 'loan_interest_rate_pct', label: 'loan_interest_rate_pct' },
  { value: 'recurring_bills_inr', label: 'recurring_bills_inr' },
  { value: 'overdue_bills_inr', label: 'overdue_bills_inr' },
  { value: 'iou_lent_inr', label: 'iou_lent_inr' },
  { value: 'iou_borrowed_inr', label: 'iou_borrowed_inr' },
  { value: 'has_goal', label: 'has_goal (boolean)' },
  { value: 'goal_target_inr', label: 'goal_target_inr' },
  { value: 'goal_current_inr', label: 'goal_current_inr' },
  { value: 'goal_months_remaining', label: 'goal_months_remaining' },
];

export const CsvUploadModal: React.FC<CsvUploadModalProps> = ({
  open,
  initialMode = 'choose',
  householdId,
  onClose,
  onChooseManual,
  onApprovedAnalysis,
}) => {
  const [step, setStep] = useState<'choose' | 'upload' | 'map' | 'review'>(initialMode);
  const [analysisType, setAnalysisType] = useState<AnalysisType>('comprehensive');
  const [dragging, setDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadRes, setUploadRes] = useState<CsvUploadResponse | null>(null);
  const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});
  const [assumeShared, setAssumeShared] = useState(true);
  const [reviewRes, setReviewRes] = useState<PreprocessingReviewResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setStep(initialMode);
      setError(null);
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const resetWizard = (nextStep: 'choose' | 'upload' = 'choose') => {
    setStep(nextStep);
    setSelectedFile(null);
    setUploadRes(null);
    setColumnMapping({});
    setReviewRes(null);
    setError(null);
  };

  const handleFilePicked = (file: File | null) => {
    setError(null);
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setError('Please select a valid .csv file.');
      return;
    }
    if (file.size === 0) {
      setError('Selected CSV file is empty.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('CSV file exceeds the 10 MB size limit.');
      return;
    }
    setSelectedFile(file);
  };

  const handleUploadCsv = async () => {
    if (!selectedFile) {
      setError('Please choose a CSV file to upload.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.uploadCsv(householdId, selectedFile, analysisType);
      const initialMap: Record<string, string> = {};
      for (const s of res.mapping_suggestions) {
        if (s.suggested_target) {
          initialMap[s.csv_column] = s.suggested_target;
        }
      }
      setUploadRes(res);
      setColumnMapping(initialMap);
      setStep('map');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to inspect CSV file.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunPreprocessing = async () => {
    if (!uploadRes) return;
    setBusy(true);
    setError(null);
    try {
      const cleanedMap: Record<string, string | null> = {};
      for (const col of uploadRes.detected_columns) {
        cleanedMap[col] = columnMapping[col] || null;
      }
      const res = await api.preprocessCsv(householdId, uploadRes.session_id, {
        column_mapping: cleanedMap,
        analysis_type: analysisType,
        assume_shared_if_unmapped: assumeShared,
      });
      setReviewRes(res);
      setStep('review');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preprocessing failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmAndAnalyze = async () => {
    if (!reviewRes || !reviewRes.can_proceed) return;
    setBusy(true);
    setError(null);
    try {
      const unified = await api.approveCsvSession(
        householdId,
        reviewRes.session_id,
        true,
        reviewRes.forecasting_supported
      );
      await onApprovedAnalysis(unified);
      resetWizard('choose');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run unified analysis on cleaned dataset.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      onClick={() => {
        resetWizard('choose');
        onClose();
      }}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#151E1A] shadow-2xl"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-[#F1F3EF]">
              {step === 'choose'
                ? 'Add Financial Data'
                : step === 'upload'
                  ? 'Upload CSV Dataset'
                  : step === 'map'
                    ? 'Confirm Column Mapping'
                    : 'Review & Approve Dataset'}
            </h2>
            <p className="mt-0.5 text-xs text-[#A5B1AB]">
              Uploaded CSVs are validated and reviewed before entering calculations or AI tools.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              resetWizard('choose');
              onClose();
            }}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1B2721] text-[#A5B1AB] hover:text-[#F1F3EF]"
            aria-label="Close data input dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {error && (
            <div className="rounded-xl border border-[#E77F77]/40 bg-[#E77F77]/10 px-4 py-3 text-xs text-[#E77F77]">
              {error}
            </div>
          )}

          {step === 'choose' && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  onChooseManual('Money');
                  onClose();
                }}
                className="flex flex-col items-start gap-2.5 rounded-xl border border-white/[0.08] bg-[#101815] p-5 text-left transition-colors hover:border-[#10B981]/50"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1B2721] text-[#D7B56D]">
                  <PenSquare className="h-5 w-5" />
                </div>
                <h3 className="text-base font-semibold text-[#F1F3EF]">Manual Entry</h3>
                <p className="text-xs leading-relaxed text-[#A5B1AB]">
                  Add income, expenses, bills, loans, IOUs, and goals directly to your household ledger.
                </p>
                <span className="mt-1 text-xs font-medium text-[#46C98A]">Go to Money →</span>
              </button>

              <button
                type="button"
                onClick={() => setStep('upload')}
                className="flex flex-col items-start gap-2.5 rounded-xl border border-white/[0.08] bg-[#101815] p-5 text-left transition-colors hover:border-[#10B981]/50"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#214D36] text-[#46C98A]">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <h3 className="text-base font-semibold text-[#F1F3EF]">Upload CSV</h3>
                <p className="text-xs leading-relaxed text-[#A5B1AB]">
                  Import a CSV file, map columns, inspect data quality checks, and run analysis.
                </p>
                <span className="mt-1 text-xs font-medium text-[#46C98A]">Upload CSV →</span>
              </button>
            </div>
          )}

          {step === 'upload' && (
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#A5B1AB]">Analysis Purpose</label>
                <select
                  className="input-field max-w-md text-xs"
                  value={analysisType}
                  onChange={(e) => setAnalysisType(e.target.value as AnalysisType)}
                >
                  <option value="comprehensive">Comprehensive Analysis (Cashflow + Stability + Forecast)</option>
                  <option value="cashflow_and_stability">Cash Flow &amp; Financial Stability</option>
                  <option value="forecasting">Multi-Month Forecasting (requires 2+ months)</option>
                </select>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  const dropped = e.dataTransfer.files?.[0] || null;
                  handleFilePicked(dropped);
                }}
                className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-10 text-center transition-colors ${
                  dragging ? 'border-[#10B981] bg-[#214D36]/20' : 'border-white/[0.12] bg-[#101815]'
                }`}
              >
                <UploadCloud className="h-10 w-10 text-[#46C98A]" strokeWidth={1.5} />
                <p className="mt-3 text-sm font-medium text-[#F1F3EF]">
                  Drag &amp; drop your .csv file here
                </p>
                <p className="mt-1 text-xs text-[#7A867F]">
                  UTF-8 CSV, max 10 MB, max 25,000 rows
                </p>
                <label className="btn-secondary mt-4 cursor-pointer px-4 py-2 text-xs">
                  Choose CSV File
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={(e) => handleFilePicked(e.target.files?.[0] || null)}
                  />
                </label>
                {selectedFile && (
                  <p className="mt-3 text-xs font-medium text-[#46C98A]">
                    Selected: {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
                  </p>
                )}
              </div>

              <div className="flex justify-between">
                <button type="button" onClick={() => resetWizard('choose')} className="btn-secondary px-4 py-2 text-xs">
                  Back
                </button>
                <button
                  type="button"
                  disabled={!selectedFile || busy}
                  onClick={handleUploadCsv}
                  className="btn-primary px-5 py-2 text-xs"
                >
                  {busy ? 'Inspecting...' : 'Upload & Inspect Columns'}
                </button>
              </div>
            </div>
          )}

          {step === 'map' && uploadRes && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/[0.08] bg-[#101815] p-3.5 text-xs sm:grid-cols-4">
                <div>
                  <span className="text-[#7A867F]">File: </span>
                  <strong className="text-[#F1F3EF]">{uploadRes.filename}</strong>
                </div>
                <div>
                  <span className="text-[#7A867F]">Rows: </span>
                  <strong className="tabular-nums text-[#F1F3EF]">{uploadRes.row_count}</strong>
                </div>
                <div>
                  <span className="text-[#7A867F]">Columns: </span>
                  <strong className="tabular-nums text-[#F1F3EF]">{uploadRes.detected_columns.length}</strong>
                </div>
                <div>
                  <span className="text-[#7A867F]">Format: </span>
                  <strong className="text-[#46C98A]">
                    {uploadRes.is_spendwise_25_col_format ? '25-Col Match' : 'Custom'}
                  </strong>
                </div>
              </div>

              {uploadRes.ambiguous_columns.length > 0 && (
                <div className="rounded-xl border border-[#E77F77]/40 bg-[#E77F77]/10 p-3 text-xs text-[#E77F77]">
                  Ambiguous columns detected ({uploadRes.ambiguous_columns.join(', ')}). Confirm their target fields below.
                </div>
              )}

              <div className="max-h-60 overflow-y-auto rounded-xl border border-white/[0.08] bg-[#101815]">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[#1B2721] text-[#A5B1AB]">
                    <tr>
                      <th className="px-3 py-2 font-medium">CSV Header</th>
                      <th className="px-3 py-2 font-medium">Confidence</th>
                      <th className="px-3 py-2 font-medium">SpendWise Field</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {uploadRes.mapping_suggestions.map((m) => (
                      <tr key={m.csv_column}>
                        <td className="px-3 py-2 font-medium text-[#F1F3EF]">{m.csv_column}</td>
                        <td className="px-3 py-2">
                          <Badge
                            tone={
                              m.confidence === 'exact'
                                ? 'emerald'
                                : m.confidence === 'ambiguous'
                                  ? 'coral'
                                  : 'muted'
                            }
                          >
                            {m.confidence}
                          </Badge>
                        </td>
                        <td className="px-3 py-2">
                          <select
                            className="input-field py-1 text-xs"
                            value={columnMapping[m.csv_column] || ''}
                            onChange={(e) =>
                              setColumnMapping((prev) => ({
                                ...prev,
                                [m.csv_column]: e.target.value,
                              }))
                            }
                          >
                            {CANONICAL_TARGETS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#A5B1AB]">
                <input
                  type="checkbox"
                  checked={assumeShared}
                  onChange={(e) => setAssumeShared(e.target.checked)}
                />
                Treat uploaded rows as shared household records if `is_shared_in_household` is absent
              </label>

              {uploadRes.preview_rows.length > 0 && (
                <div className="max-h-40 overflow-auto rounded-xl border border-white/[0.08] bg-[#101815]">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-[#1B2721] text-[#A5B1AB]">
                      <tr>
                        {uploadRes.detected_columns.map((c) => (
                          <th key={c} className="whitespace-nowrap px-2.5 py-1.5 font-medium">
                            {c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05] text-[#A5B1AB]">
                      {uploadRes.preview_rows.map((r, i) => (
                        <tr key={i}>
                          {uploadRes.detected_columns.map((c) => (
                            <td key={c} className="whitespace-nowrap px-2.5 py-1">
                              {r[c] || '—'}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex justify-between">
                <button type="button" onClick={() => setStep('upload')} className="btn-secondary px-4 py-2 text-xs">
                  Back
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRunPreprocessing}
                  className="btn-primary px-5 py-2 text-xs"
                >
                  {busy ? 'Preprocessing...' : 'Preprocess Dataset'}
                </button>
              </div>
            </div>
          )}

          {step === 'review' && reviewRes && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-white/[0.08] bg-[#101815] p-3">
                  <p className="text-[11px] text-[#7A867F]">Uploaded</p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums text-[#F1F3EF]">
                    {reviewRes.row_reconciliation.input_rows}
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#101815] p-3">
                  <p className="text-[11px] text-[#7A867F]">Valid Clean</p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums text-[#46C98A]">
                    {reviewRes.row_reconciliation.valid_clean_rows}
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#101815] p-3">
                  <p className="text-[11px] text-[#7A867F]">Needs Review</p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums text-[#D7B56D]">
                    {reviewRes.row_reconciliation.needs_review_rows}
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#101815] p-3">
                  <p className="text-[11px] text-[#7A867F]">Quarantined</p>
                  <p
                    className={`mt-0.5 text-lg font-semibold tabular-nums ${
                      reviewRes.row_reconciliation.quarantined_rows > 0 ? 'text-[#E77F77]' : 'text-[#F1F3EF]'
                    }`}
                  >
                    {reviewRes.row_reconciliation.quarantined_rows}
                  </p>
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-white/[0.08] bg-[#101815] p-4 text-xs text-[#A5B1AB]">
                <div className="flex items-center gap-2 font-semibold text-[#F1F3EF]">
                  {reviewRes.can_proceed ? (
                    <CheckCircle2 className="h-4 w-4 text-[#46C98A]" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-[#E77F77]" />
                  )}
                  Quality Report ({reviewRes.processing_status})
                </div>
                <ul className="list-disc space-y-1 pl-5">
                  {reviewRes.quality_notices.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                  <li>
                    <strong className="text-[#F1F3EF]">Forecasting:</strong>{' '}
                    {reviewRes.forecasting_supported ? 'Supported' : 'Not Supported'} — {reviewRes.forecasting_reason}
                  </li>
                  <li>
                    <strong className="text-[#F1F3EF]">Fields:</strong>{' '}
                    {reviewRes.available_financial_fields.join(', ') || 'None'}
                  </li>
                </ul>
              </div>

              {reviewRes.proceed_blockers.length > 0 && (
                <div className="rounded-xl border border-[#E77F77]/40 bg-[#E77F77]/10 p-3 text-xs text-[#E77F77]">
                  <strong>Cannot proceed:</strong> {reviewRes.proceed_blockers.join(' ')}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-white/[0.08] bg-[#101815] p-3.5 text-xs">
                  <p className="mb-2 font-semibold text-[#F1F3EF]">Missing Values</p>
                  <div className="max-h-36 space-y-1 overflow-y-auto text-[#A5B1AB]">
                    {Object.entries(reviewRes.missing_values_by_column)
                      .filter(([, cnt]) => cnt > 0)
                      .map(([col, cnt]) => (
                        <div key={col} className="flex justify-between">
                          <span>{col}</span>
                          <strong className="tabular-nums text-[#F1F3EF]">{cnt}</strong>
                        </div>
                      ))}
                    {Object.values(reviewRes.missing_values_by_column).every((c) => c === 0) && (
                      <p className="text-[#7A867F]">Zero missing values detected.</p>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-white/[0.08] bg-[#101815] p-3.5 text-xs">
                  <p className="mb-2 font-semibold text-[#F1F3EF]">Validation &amp; Quarantine</p>
                  <div className="max-h-36 space-y-1 overflow-y-auto">
                    {Object.entries(reviewRes.validation_errors).map(([rule, cnt]) => (
                      <div key={rule} className="flex justify-between text-[#E77F77]">
                        <span>Error: {rule}</span>
                        <strong className="tabular-nums">{cnt}</strong>
                      </div>
                    ))}
                    {Object.entries(reviewRes.quarantine_reasons).map(([rule, cnt]) => (
                      <div key={rule} className="flex justify-between text-[#E77F77]">
                        <span>Quarantined: {rule}</span>
                        <strong className="tabular-nums">{cnt}</strong>
                      </div>
                    ))}
                    {Object.entries(reviewRes.validation_warnings).map(([rule, cnt]) => (
                      <div key={rule} className="flex justify-between text-[#D7B56D]">
                        <span>Warning: {rule}</span>
                        <strong className="tabular-nums">{cnt}</strong>
                      </div>
                    ))}
                    {Object.keys(reviewRes.validation_errors).length === 0 &&
                      Object.keys(reviewRes.quarantine_reasons).length === 0 &&
                      Object.keys(reviewRes.validation_warnings).length === 0 && (
                        <p className="text-[#46C98A]">Zero validation errors or conflicts.</p>
                      )}
                  </div>
                </div>
              </div>

              <div className="flex justify-between">
                <button type="button" onClick={() => setStep('map')} className="btn-secondary px-4 py-2 text-xs">
                  Adjust Mapping
                </button>
                <button
                  type="button"
                  disabled={!reviewRes.can_proceed || busy}
                  onClick={handleConfirmAndAnalyze}
                  className="btn-primary px-5 py-2 text-xs"
                >
                  {busy ? 'Running Analysis...' : 'Confirm & Run Analysis'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
