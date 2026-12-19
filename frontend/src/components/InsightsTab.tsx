import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChevronDown, ChevronUp, Download, Info, TrendingUp } from 'lucide-react';
import { api } from '../lib/api';
import { formatInr } from '../lib/format';
import type {
  ForecastMetricBlock,
  Goal,
  HouseholdSummary,
  Loan,
  ProjectionResponse,
  UnifiedAnalysisResponse,
} from '../types/finance';
import { StabilityCard } from './StabilityCard';
import { Badge, ExpandableSection, PageHeader, SW_CHART_COLORS, TOOLTIP_CONTENT_STYLE } from './ui';

interface InsightsTabProps {
  householdId: string;
  summary: HouseholdSummary | null;
  unifiedAnalysis: UnifiedAnalysisResponse | null;
  goals: Goal[];
  loans: Loan[];
  onRunForecast: (horizonMonths: number) => Promise<void>;
  focusSection?: 'forecast' | null;
  onFocusSectionConsumed?: () => void;
}

type ForecastMetricView = 'all' | 'income' | 'expenses' | 'cashflow';

interface CombinedForecastPoint {
  month: string;
  phase: 'historical' | 'forecast';
  income_hist?: number | null;
  income_med?: number | null;
  income_p10?: number | null;
  income_p90?: number | null;
  income_band?: [number, number] | null;
  expense_hist?: number | null;
  expense_med?: number | null;
  expense_p10?: number | null;
  expense_p90?: number | null;
  expense_band?: [number, number] | null;
  cashflow_hist?: number | null;
  cashflow_med?: number | null;
  cashflow_p10?: number | null;
  cashflow_p90?: number | null;
  cashflow_band?: [number, number] | null;
}

function buildCombinedSeries(
  inc?: ForecastMetricBlock | null,
  exp?: ForecastMetricBlock | null,
  cf?: ForecastMetricBlock | null
): { points: CombinedForecastPoint[]; boundaryMonth: string | null } {
  const histMonths = inc?.historical.map((h) => h.month) || exp?.historical.map((h) => h.month) || cf?.historical.map((h) => h.month) || [];
  const fcMonths = inc?.forecast.map((f) => f.month) || exp?.forecast.map((f) => f.month) || cf?.forecast.map((f) => f.month) || [];
  if (histMonths.length === 0 && fcMonths.length === 0) {
    return { points: [], boundaryMonth: null };
  }

  const points: CombinedForecastPoint[] = [];

  histMonths.forEach((month, idx) => {
    const isLastHist = idx === histMonths.length - 1;
    const incVal = inc?.historical[idx]?.value ?? null;
    const expVal = exp?.historical[idx]?.value ?? null;
    const cfVal = cf?.historical[idx]?.value ?? null;
    points.push({
      month,
      phase: 'historical',
      income_hist: incVal,
      expense_hist: expVal,
      cashflow_hist: cfVal,
      // Anchor forecast lines cleanly onto the last historical observation so there is no gap
      ...(isLastHist
        ? {
            income_med: incVal,
            expense_med: expVal,
            cashflow_med: cfVal,
          }
        : {}),
    });
  });

  fcMonths.forEach((month, idx) => {
    const incPt = inc?.forecast[idx];
    const expPt = exp?.forecast[idx];
    const cfPt = cf?.forecast[idx];
    points.push({
      month,
      phase: 'forecast',
      income_med: incPt?.median ?? null,
      income_p10: incPt?.lower_p10 ?? null,
      income_p90: incPt?.upper_p90 ?? null,
      income_band: incPt ? [incPt.lower_p10, incPt.upper_p90] : null,
      expense_med: expPt?.median ?? null,
      expense_p10: expPt?.lower_p10 ?? null,
      expense_p90: expPt?.upper_p90 ?? null,
      expense_band: expPt ? [expPt.lower_p10, expPt.upper_p90] : null,
      cashflow_med: cfPt?.median ?? null,
      cashflow_p10: cfPt?.lower_p10 ?? null,
      cashflow_p90: cfPt?.upper_p90 ?? null,
      cashflow_band: cfPt ? [cfPt.lower_p10, cfPt.upper_p90] : null,
    });
  });

  return { points, boundaryMonth: histMonths.length > 0 ? histMonths[histMonths.length - 1] : null };
}

function getSeriesDomain(block?: ForecastMetricBlock | null): [number, number] | ['auto', 'auto'] {
  if (!block) return ['auto', 'auto'];
  const vals: number[] = [];
  for (const h of block.historical) vals.push(h.value);
  for (const f of block.forecast) {
    vals.push(f.lower_p10, f.median, f.upper_p90);
  }
  if (vals.length === 0) return ['auto', 'auto'];
  const minVal = Math.min(...vals);
  const maxVal = Math.max(...vals);
  const span = Math.max(maxVal - minVal, Math.abs(maxVal) * 0.04, 100);
  const pad = span * 0.14;
  return [Math.floor(minVal - pad), Math.ceil(maxVal + pad)];
}

function getStabilityNote(block?: ForecastMetricBlock | null, label = ''): string | null {
  if (!block || block.historical.length < 2 || block.forecast.length < 2) return null;
  const histVals = block.historical.map((h) => h.value);
  const mean = histVals.reduce((a, b) => a + b, 0) / histVals.length;
  const std = Math.sqrt(histVals.reduce((a, b) => a + (b - mean) ** 2, 0) / histVals.length);
  const cv = mean !== 0 ? (std / Math.abs(mean)) * 100 : 0;
  const fcMedians = block.forecast.map((f) => f.median);
  const fcSpread = Math.max(...fcMedians) - Math.min(...fcMedians);
  const firstBand = block.forecast[0].upper_p90 - block.forecast[0].lower_p10;
  const lastBand = block.forecast[block.forecast.length - 1].upper_p90 - block.forecast[block.forecast.length - 1].lower_p10;
  if (cv < 8 && Math.abs(mean) > 0 && fcSpread / Math.abs(mean) < 0.05) {
    return `${label} history is steady (CV ${cv.toFixed(1)}%), so Chronos-Bolt predicts a stable median (${formatInr(Math.min(...fcMedians))}–${formatInr(Math.max(...fcMedians))}) while the p10–p90 band widens from ${formatInr(firstBand)} to ${formatInr(lastBand)}.`;
  }
  return null;
}

export const InsightsTab: React.FC<InsightsTabProps> = ({
  householdId,
  summary,
  unifiedAnalysis,
  goals,
  loans,
  onRunForecast,
  focusSection,
  onFocusSectionConsumed,
}) => {
  const forecastSectionRef = useRef<HTMLDivElement>(null);
  const [highlightForecast, setHighlightForecast] = useState(false);

  const [forecastBusy, setForecastBusy] = useState(false);
  const [forecastHorizon, setForecastHorizon] = useState(12);
  const [forecastMetricView, setForecastMetricView] = useState<ForecastMetricView>('all');
  const [forecastErr, setForecastErr] = useState<string | null>(null);
  const [initialSavings, setInitialSavings] = useState('250000');
  const [monthlyContribution, setMonthlyContribution] = useState('20000');
  const [stepUpPct, setStepUpPct] = useState('5');
  const [returnPct, setReturnPct] = useState('7.5');
  const [inflationPct, setInflationPct] = useState('5.0');
  const [projection, setProjection] = useState<ProjectionResponse | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [expandedResilience, setExpandedResilience] = useState<string | null>(null);

  const runProjection = async () => {
    const res = await api.calculateProjections(householdId, {
      initial_savings: Number(initialSavings || 0),
      monthly_contribution: Number(monthlyContribution || 0),
      annual_contribution_step_up_pct: Number(stepUpPct || 0),
      assumed_annual_return_pct: Number(returnPct || 0),
      assumed_inflation_pct: Number(inflationPct || 0),
    });
    setProjection(res);
  };

  const activeSummary = unifiedAnalysis?.summary_compatible || summary;

  useEffect(() => {
    if (activeSummary) {
      const savedTotal = activeSummary.goals_overview.total_saved || 0;
      const surplus = Math.max(5000, activeSummary.cashflow.available_balance || 0);
      setInitialSavings(String(Math.round(savedTotal)));
      setMonthlyContribution(String(Math.round(surplus)));
    }
  }, [activeSummary?.household_id, unifiedAnalysis?.session.session_id]);

  useEffect(() => {
    runProjection();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [householdId]);

  useEffect(() => {
    if (focusSection !== 'forecast') return;
    const timer = window.setTimeout(() => {
      forecastSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setHighlightForecast(true);
      onFocusSectionConsumed?.();
    }, 60);
    const clearRing = window.setTimeout(() => setHighlightForecast(false), 1800);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(clearRing);
    };
  }, [focusSection, onFocusSectionConsumed, activeSummary?.household_id]);

  const handleRunForecast = async () => {
    setForecastBusy(true);
    setForecastErr(null);
    try {
      await onRunForecast(forecastHorizon);
    } catch (err) {
      setForecastErr(err instanceof Error ? err.message : 'Unable to run Chronos-Bolt forecast.');
    } finally {
      setForecastBusy(false);
    }
  };

  const handleDownloadReport = async () => {
    setDownloading(true);
    setDownloadError(null);
    try {
      const blob = await api.downloadReport(householdId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `spendwise-household-report-${householdId.slice(0, 8)}.md`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Unable to download household report.');
    } finally {
      setDownloading(false);
    }
  };

  const forecastData = unifiedAnalysis?.forecast;
  const { points: combinedForecast, boundaryMonth } = useMemo(
    () =>
      buildCombinedSeries(
        forecastData?.income_forecast,
        forecastData?.expense_forecast,
        forecastData?.cashflow_forecast
      ),
    [forecastData]
  );

  const activeMetricBlock =
    forecastMetricView === 'income'
      ? forecastData?.income_forecast
      : forecastMetricView === 'expenses'
        ? forecastData?.expense_forecast
        : forecastMetricView === 'cashflow'
          ? forecastData?.cashflow_forecast
          : null;

  const yDomain = useMemo(
    () => (activeMetricBlock ? getSeriesDomain(activeMetricBlock) : (['auto', 'auto'] as ['auto', 'auto'])),
    [activeMetricBlock]
  );

  const stabilityExplanation = useMemo(() => {
    if (!forecastData || forecastData.status !== 'ok') return null;
    if (forecastMetricView === 'income') return getStabilityNote(forecastData.income_forecast, 'Income');
    if (forecastMetricView === 'expenses') return getStabilityNote(forecastData.expense_forecast, 'Expense');
    if (forecastMetricView === 'cashflow') return getStabilityNote(forecastData.cashflow_forecast, 'Net cash flow');
    return (
      getStabilityNote(forecastData.income_forecast, 'Income') ||
      getStabilityNote(forecastData.expense_forecast, 'Expense')
    );
  }, [forecastData, forecastMetricView]);

  if (!activeSummary) {
    return (
      <div className="card-surface p-8 text-center text-sm text-[#A5B1AB]">
        Loading household insights...
      </div>
    );
  }

  const totalDebtOutstanding =
    unifiedAnalysis?.session.data_source === 'csv_upload'
      ? Number(unifiedAnalysis.loan_analysis.total_outstanding_principal || 0)
      : loans.filter((l) => l.status === 'active').reduce((acc, l) => acc + l.outstanding_principal, 0);

  const renderForecastTooltip = ({ active, payload, label }: { active?: boolean; payload?: Array<{ payload?: CombinedForecastPoint }>; label?: string | number }) => {
    const row = payload?.[0]?.payload;
    if (!active || !row) return null;
    const isHist = row.phase === 'historical';
    return (
      <div className="space-y-1.5 rounded-xl border border-white/[0.12] bg-[#1B2721] px-3.5 py-2.5 text-xs shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-1">
          <span className="font-semibold text-[#F1F3EF]">{label}</span>
          <span className={`text-[10px] font-medium uppercase tracking-wider ${isHist ? 'text-[#A5B1AB]' : 'text-[#D7B56D]'}`}>
            {isHist ? 'Historical' : 'Forecast'}
          </span>
        </div>

        {(forecastMetricView === 'all' || forecastMetricView === 'income') && (
          <div className="space-y-0.5">
            <div className="flex items-center justify-between gap-4">
              <span className="text-[#46C98A]">Income</span>
              <span className="font-semibold tabular-nums text-[#F1F3EF]">
                {formatInr(isHist ? (row.income_hist ?? 0) : (row.income_med ?? 0))}
              </span>
            </div>
            {!isHist && row.income_p10 !== undefined && row.income_p10 !== null && row.income_p90 !== null && (
              <p className="text-[10px] tabular-nums text-[#7A867F]">
                p10–p90: {formatInr(row.income_p10)} to {formatInr(row.income_p90!)}
              </p>
            )}
          </div>
        )}

        {(forecastMetricView === 'all' || forecastMetricView === 'expenses') && (
          <div className="space-y-0.5">
            <div className="flex items-center justify-between gap-4">
              <span className="text-[#E77F77]">Expenses</span>
              <span className="font-semibold tabular-nums text-[#F1F3EF]">
                {formatInr(isHist ? (row.expense_hist ?? 0) : (row.expense_med ?? 0))}
              </span>
            </div>
            {!isHist && row.expense_p10 !== undefined && row.expense_p10 !== null && row.expense_p90 !== null && (
              <p className="text-[10px] tabular-nums text-[#7A867F]">
                p10–p90: {formatInr(row.expense_p10)} to {formatInr(row.expense_p90!)}
              </p>
            )}
          </div>
        )}

        {(forecastMetricView === 'all' || forecastMetricView === 'cashflow') && (
          <div className="space-y-0.5">
            <div className="flex items-center justify-between gap-4">
              <span className="text-[#D7B56D]">Net Cash Flow</span>
              <span className="font-semibold tabular-nums text-[#F1F3EF]">
                {formatInr(isHist ? (row.cashflow_hist ?? 0) : (row.cashflow_med ?? 0))}
              </span>
            </div>
            {!isHist && row.cashflow_p10 !== undefined && row.cashflow_p10 !== null && row.cashflow_p90 !== null && (
              <p className="text-[10px] tabular-nums text-[#7A867F]">
                p10–p90: {formatInr(row.cashflow_p10)} to {formatInr(row.cashflow_p90!)}
              </p>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Insights"
        description={`Key metrics, stability checks, and projections for ${
          unifiedAnalysis?.session.session_name || activeSummary.household_name
        }.`}
        actions={
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadReport}
            className="btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            {downloading ? 'Preparing...' : 'Download Report'}
          </button>
        }
      />

      {downloadError && (
        <div className="rounded-xl border border-[#E77F77]/40 bg-[#E77F77]/10 px-4 py-3 text-sm text-[#E77F77]">
          {downloadError}
        </div>
      )}

      {/* Prioritised Metrics Strip */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="card-hero p-5">
          <p className="text-xs text-[#A5B1AB]">Annualized Net Surplus</p>
          <p
            className={`mt-1.5 text-2xl font-semibold tabular-nums ${
              activeSummary.cashflow.available_balance < 0 ? 'text-[#E77F77]' : 'text-[#46C98A]'
            }`}
          >
            {formatInr(activeSummary.cashflow.available_balance * 12)}
            <span className="ml-1 text-xs font-normal text-[#7A867F]">/ yr</span>
          </p>
          <p className="mt-1 text-[11px] text-[#7A867F]">
            12 × current monthly surplus ({formatInr(activeSummary.cashflow.available_balance)})
          </p>
        </div>

        <div className="card-surface p-5">
          <p className="text-xs text-[#A5B1AB]">Active Debt Outstanding</p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[#F1F3EF]">
            {formatInr(totalDebtOutstanding)}
          </p>
          <p className="mt-1 text-[11px] text-[#7A867F]">
            Monthly EMIs: {formatInr(activeSummary.cashflow.monthly_loan_emis)}
            {unifiedAnalysis?.session.data_source !== 'csv_upload'
              ? ` · ${loans.filter((l) => l.status === 'active').length} active loan(s)`
              : ''}
          </p>
        </div>

        <div className="card-surface p-5">
          <p className="text-xs text-[#A5B1AB]">Goal Progress Total</p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[#46C98A]">
            {activeSummary.goals_overview.overall_progress_percent}%
          </p>
          <p className="mt-1 text-[11px] text-[#7A867F]">
            {formatInr(activeSummary.goals_overview.total_saved)} of{' '}
            {formatInr(activeSummary.goals_overview.total_target)} ·{' '}
            {unifiedAnalysis?.session.data_source === 'csv_upload'
              ? activeSummary.goals_overview.total_goals
              : goals.length}{' '}
            goal(s)
          </p>
        </div>
      </div>

      {/* Stability Assessment */}
      {unifiedAnalysis && <StabilityCard assessment={unifiedAnalysis.stability_assessment} />}

      {/* Resilience Indicators (compact rows with expandable analysis) */}
      <div className="card-surface divide-y divide-white/[0.06]">
        <div className="px-5 py-4 sm:px-6">
          <h3 className="text-base font-semibold text-[#F1F3EF]">Financial Resilience Checks</h3>
          <p className="text-xs text-[#7A867F]">Calculated ratios with formulas available on expand.</p>
        </div>
        {activeSummary.resilience_indicators.map((ind) => {
          const isOpen = expandedResilience === ind.name;
          const tone =
            ind.status === 'healthy'
              ? 'emerald'
              : ind.status === 'needs_attention'
                ? 'coral'
                : 'gold';
          return (
            <div key={ind.name} className="px-5 py-3.5 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-medium text-[#F1F3EF]">{ind.name}</p>
                <div className="flex items-center gap-3">
                  <Badge tone={tone}>{ind.value_display}</Badge>
                  <button
                    type="button"
                    onClick={() => setExpandedResilience(isOpen ? null : ind.name)}
                    aria-expanded={isOpen}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#D7B56D] hover:underline"
                  >
                    {isOpen ? 'Hide' : 'View analysis'}
                    {isOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
              {isOpen && (
                <div className="mt-2.5 space-y-1 rounded-xl bg-[#101815] p-3 text-xs text-[#A5B1AB]">
                  <p>
                    <strong className="text-[#F1F3EF]">Formula:</strong> {ind.formula}
                  </p>
                  <p className="text-[#7A867F]">
                    <strong className="text-[#A5B1AB]">Caveat:</strong> {ind.caveat}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="card-surface p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#F1F3EF]">Income vs. Expenses &amp; EMIs</h3>
            <span className="text-xs text-[#7A867F]">Monthly</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activeSummary.monthly_series} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="month" stroke="#7A867F" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis
                  stroke="#7A867F"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}K` : String(v))}
                />
                <Tooltip contentStyle={TOOLTIP_CONTENT_STYLE} formatter={(val: number) => formatInr(val)} />
                <Bar dataKey="income" name="Income" fill="#10B981" radius={[5, 5, 0, 0]} maxBarSize={28} />
                <Bar dataKey="expenses" name="Expenses" fill="#E77F77" radius={[5, 5, 0, 0]} maxBarSize={28} />
                <Bar dataKey="repayments" name="Loan EMIs" fill="#D7B56D" radius={[5, 5, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card-surface p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#F1F3EF]">Spending by Category</h3>
            <span className="text-xs text-[#7A867F]">Shared</span>
          </div>
          {activeSummary.category_spending.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-[#7A867F]">
              No category expenses recorded yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={activeSummary.category_spending}
                      dataKey="amount"
                      nameKey="category"
                      innerRadius={52}
                      outerRadius={84}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {activeSummary.category_spending.map((entry, idx) => (
                        <Cell key={entry.category} fill={SW_CHART_COLORS[idx % SW_CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={TOOLTIP_CONTENT_STYLE} formatter={(val: number) => formatInr(val)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-2.5 text-xs">
                {activeSummary.category_spending.slice(0, 6).map((c, idx) => (
                  <li key={c.category} className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: SW_CHART_COLORS[idx % SW_CHART_COLORS.length] }}
                      />
                      <span className="truncate text-[#A5B1AB]">{c.category}</span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-[#F1F3EF]">
                      {formatInr(c.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Chronos-Bolt Statistical Forecast */}
      {unifiedAnalysis && (
        <div
          id="statistical-forecast"
          ref={forecastSectionRef}
          className={`card-surface scroll-mt-24 space-y-4 p-5 transition-all duration-300 sm:p-6 ${
            highlightForecast ? 'ring-2 ring-[#46C98A]/70' : ''
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#46C98A]" />
                <h3 className="text-base font-semibold text-[#F1F3EF]">
                  Statistical Forecast (Chronos-Bolt)
                </h3>
                {forecastData?.status === 'ok' && (
                  <Badge tone="emerald">
                    {forecastData.horizon_months}m horizon
                  </Badge>
                )}
              </div>
              <p className="text-xs text-[#A5B1AB]">{unifiedAnalysis.forecast_readiness.reason}</p>
            </div>

            <div className="flex items-center gap-2">
              <select
                className="input-field w-32 py-1.5 text-xs"
                value={forecastHorizon}
                onChange={(e) => setForecastHorizon(Number(e.target.value))}
                disabled={!unifiedAnalysis.forecast_readiness.supported || forecastBusy}
                aria-label="Forecast horizon"
              >
                <option value={3}>3 Months</option>
                <option value={6}>6 Months</option>
                <option value={12}>12 Months</option>
                <option value={24}>24 Months</option>
              </select>
              <button
                type="button"
                disabled={!unifiedAnalysis.forecast_readiness.supported || forecastBusy}
                onClick={handleRunForecast}
                className="btn-primary px-4 py-1.5 text-xs whitespace-nowrap"
              >
                {forecastBusy ? 'Running...' : 'Generate Forecast'}
              </button>
            </div>
          </div>

          {forecastErr && (
            <div className="rounded-xl border border-[#E77F77]/40 bg-[#E77F77]/10 p-3 text-xs text-[#E77F77]">
              {forecastErr}
            </div>
          )}

          {forecastData && forecastData.status === 'ok' && combinedForecast.length > 0 && (
            <div className="space-y-4">
              {/* Metric Filter Tabs + Legend */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex flex-wrap rounded-xl border border-white/[0.08] bg-[#0A0F0D] p-1 text-xs">
                  {(
                    [
                      ['all', 'All Metrics'],
                      ['income', 'Income (p10–p90)'],
                      ['expenses', 'Expenses (p10–p90)'],
                      ['cashflow', 'Net Cash Flow (p10–p90)'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setForecastMetricView(key)}
                      className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${
                        forecastMetricView === key
                          ? 'bg-[#1B2721] text-[#F1F3EF]'
                          : 'text-[#7A867F] hover:text-[#A5B1AB]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#A5B1AB]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-4 bg-[#A5B1AB]" /> Historical
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-4 border-t-2 border-dashed border-[#46C98A]" /> Forecast p50
                  </span>
                  {forecastMetricView !== 'all' && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-4 rounded-sm bg-[#46C98A]/20" /> p10–p90 range
                    </span>
                  )}
                </div>
              </div>

              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={combinedForecast} margin={{ top: 12, right: 16, left: -4, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.06)" />
                    <XAxis
                      dataKey="month"
                      stroke="#7A867F"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      minTickGap={14}
                    />
                    <YAxis
                      stroke="#7A867F"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      domain={yDomain}
                      tickFormatter={(v) =>
                        Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(Math.abs(v) < 10000 ? 1 : 0)}K` : String(v)
                      }
                    />
                    <Tooltip content={renderForecastTooltip} />
                    {boundaryMonth && (
                      <ReferenceLine
                        x={boundaryMonth}
                        stroke="#D7B56D"
                        strokeDasharray="3 3"
                        strokeOpacity={0.75}
                        label={{
                          value: 'Forecast →',
                          position: 'insideTopRight',
                          fill: '#D7B56D',
                          fontSize: 10,
                        }}
                      />
                    )}

                    {/* Uncertainty Bands (visible on focused metric view) */}
                    {forecastMetricView === 'income' && (
                      <Area
                        type="monotone"
                        dataKey="income_band"
                        fill="#10B981"
                        fillOpacity={0.16}
                        stroke="none"
                        isAnimationActive={false}
                      />
                    )}
                    {forecastMetricView === 'expenses' && (
                      <Area
                        type="monotone"
                        dataKey="expense_band"
                        fill="#E77F77"
                        fillOpacity={0.18}
                        stroke="none"
                        isAnimationActive={false}
                      />
                    )}
                    {forecastMetricView === 'cashflow' && (
                      <Area
                        type="monotone"
                        dataKey="cashflow_band"
                        fill="#D7B56D"
                        fillOpacity={0.18}
                        stroke="none"
                        isAnimationActive={false}
                      />
                    )}

                    {/* Historical lines (solid) */}
                    {(forecastMetricView === 'all' || forecastMetricView === 'income') && (
                      <Line
                        type="monotone"
                        dataKey="income_hist"
                        name="Historical Income"
                        stroke="#46C98A"
                        strokeWidth={2.25}
                        dot={{ r: 2.5, fill: '#46C98A', strokeWidth: 0 }}
                        connectNulls={false}
                      />
                    )}
                    {(forecastMetricView === 'all' || forecastMetricView === 'expenses') && (
                      <Line
                        type="monotone"
                        dataKey="expense_hist"
                        name="Historical Expenses"
                        stroke="#E77F77"
                        strokeWidth={2.25}
                        dot={{ r: 2.5, fill: '#E77F77', strokeWidth: 0 }}
                        connectNulls={false}
                      />
                    )}
                    {(forecastMetricView === 'all' || forecastMetricView === 'cashflow') && (
                      <Line
                        type="monotone"
                        dataKey="cashflow_hist"
                        name="Historical Cash Flow"
                        stroke="#D7B56D"
                        strokeWidth={2}
                        dot={{ r: 2.5, fill: '#D7B56D', strokeWidth: 0 }}
                        connectNulls={false}
                      />
                    )}

                    {/* Forecast median lines (dashed) */}
                    {(forecastMetricView === 'all' || forecastMetricView === 'income') && (
                      <Line
                        type="monotone"
                        dataKey="income_med"
                        name="Forecast Income (p50)"
                        stroke="#46C98A"
                        strokeWidth={2.25}
                        strokeDasharray="5 4"
                        dot={{ r: 2.5, fill: '#0A0F0D', stroke: '#46C98A', strokeWidth: 1.5 }}
                        connectNulls={false}
                      />
                    )}
                    {(forecastMetricView === 'all' || forecastMetricView === 'expenses') && (
                      <Line
                        type="monotone"
                        dataKey="expense_med"
                        name="Forecast Expenses (p50)"
                        stroke="#E77F77"
                        strokeWidth={2.25}
                        strokeDasharray="5 4"
                        dot={{ r: 2.5, fill: '#0A0F0D', stroke: '#E77F77', strokeWidth: 1.5 }}
                        connectNulls={false}
                      />
                    )}
                    {(forecastMetricView === 'all' || forecastMetricView === 'cashflow') && (
                      <Line
                        type="monotone"
                        dataKey="cashflow_med"
                        name="Forecast Cash Flow (p50)"
                        stroke="#D7B56D"
                        strokeWidth={2}
                        strokeDasharray="5 4"
                        dot={{ r: 2.5, fill: '#0A0F0D', stroke: '#D7B56D', strokeWidth: 1.5 }}
                        connectNulls={false}
                      />
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2 rounded-xl border border-white/[0.07] bg-[#101815] p-3.5 text-xs text-[#A5B1AB]">
                <p className="text-[#F1F3EF]">{forecastData.trend_summary}</p>
                {stabilityExplanation && (
                  <p className="flex items-start gap-2 text-[#D7B56D]/90">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{stabilityExplanation}</span>
                  </p>
                )}
                <p className="text-[11px] text-[#7A867F]">{forecastData.disclaimer}</p>
              </div>
            </div>
          )}

          {forecastData && forecastData.status !== 'ok' && (
            <div className="rounded-xl border border-white/[0.08] bg-[#101815] p-3 text-xs text-[#A5B1AB]">
              <strong className="text-[#F1F3EF]">{forecastData.status}:</strong> {forecastData.trend_summary}
            </div>
          )}

          {!forecastData && (
            <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#101815]/60 p-6 text-center text-xs text-[#A5B1AB]">
              Select a horizon (3, 6, 12, or 24 months) and click <strong className="text-[#F1F3EF]">Generate Forecast</strong> to run Chronos-Bolt inference on your active dataset.
            </div>
          )}
        </div>
      )}

      {/* 1-Yr & 10-Yr Projections */}
      <ExpandableSection
        title="1-Year & 10-Year Savings Scenarios"
        subtitle="Editable assumptions — estimates only, never guarantees"
        defaultOpen
        rightSlot={<Badge tone="muted">Estimated</Badge>}
      >
        <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Initial Savings</label>
            <input type="number" min="0" className="input-field text-xs tabular-nums" value={initialSavings} onChange={(e) => setInitialSavings(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Monthly Saving</label>
            <input type="number" min="0" className="input-field text-xs tabular-nums" value={monthlyContribution} onChange={(e) => setMonthlyContribution(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Step-up (%)</label>
            <input type="number" min="0" max="50" className="input-field text-xs tabular-nums" value={stepUpPct} onChange={(e) => setStepUpPct(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Return (%)</label>
            <input type="number" min="0" max="30" step="0.5" className="input-field text-xs tabular-nums" value={returnPct} onChange={(e) => setReturnPct(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Inflation (%)</label>
            <input type="number" min="0" max="25" step="0.5" className="input-field text-xs tabular-nums" value={inflationPct} onChange={(e) => setInflationPct(e.target.value)} />
          </div>
          <div className="flex items-end">
            <button type="button" onClick={runProjection} className="btn-primary w-full py-2 text-xs">
              Update
            </button>
          </div>
        </div>

        {projection && (
          <div className="mt-5 space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-white/[0.08] bg-[#101815] p-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#7A867F]">1-Year Scenario</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-[#46C98A]">
                  {formatInr(projection.one_year.estimated_nominal_value)}
                </p>
                <p className="mt-1 text-xs text-[#A5B1AB]">
                  Contributed {formatInr(projection.one_year.total_contributed)} · Real{' '}
                  {formatInr(projection.one_year.estimated_real_value)}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-[#101815] p-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#7A867F]">10-Year Scenario</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-[#46C98A]">
                  {formatInr(projection.ten_year.estimated_nominal_value)}
                </p>
                <p className="mt-1 text-xs text-[#A5B1AB]">
                  Contributed {formatInr(projection.ten_year.total_contributed)} · Real{' '}
                  {formatInr(projection.ten_year.estimated_real_value)}
                </p>
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={projection.yearly_series} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="year" tickFormatter={(y) => `Yr ${y}`} stroke="#7A867F" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis
                    stroke="#7A867F"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => (v >= 100000 ? `${(v / 100000).toFixed(1)}L` : v >= 1000 ? `${Math.round(v / 1000)}K` : String(v))}
                  />
                  <Tooltip contentStyle={TOOLTIP_CONTENT_STYLE} formatter={(val: number) => formatInr(val)} labelFormatter={(y) => `Year ${y}`} />
                  <Line type="monotone" dataKey="estimated_nominal_value" name="Nominal Value" stroke="#46C98A" strokeWidth={2.5} dot={false} />
                  <Line type="monotone" dataKey="estimated_real_value" name="Inflation-Adjusted" stroke="#D7B56D" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="total_contributed" name="Contributed" stroke="#7A867F" strokeDasharray="4 4" strokeWidth={1.75} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </ExpandableSection>

      {/* Provenance note (quiet footer) */}
      <p className="text-[11px] leading-relaxed text-[#7A867F]">
        {unifiedAnalysis?.value_provenance_note || activeSummary.value_labels_note}
      </p>
    </div>
  );
};
