import React, { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  FileSpreadsheet,
  MessageSquare,
  PlusCircle,
  ShieldCheck,
  Target,
  Trash2,
} from 'lucide-react';
import { formatDateShort, formatInr } from '../lib/format';
import type { HouseholdSummary, MainTab, Transaction, UnifiedAnalysisResponse } from '../types/finance';
import { ConfirmDialog } from './ConfirmDialog';
import { Badge, CategoryIcon, EmptyState, TOOLTIP_CONTENT_STYLE } from './ui';

interface HomeTabProps {
  displayName?: string;
  summary: HouseholdSummary | null;
  unifiedAnalysis: UnifiedAnalysisResponse | null;
  recentTransactions: Transaction[];
  onDeleteTransaction: (txId: string) => Promise<void>;
  onNavigate: (tab: MainTab) => void;
  onNavigateToForecast: () => void;
  onOpenChat: () => void;
  onOpenInputHub: (mode: 'choose' | 'upload') => void;
}

function getFirstName(displayName?: string, fallback?: string): string {
  const cleaned = (displayName || '')
    .replace(/\s*\(Demo\)$/i, '')
    .trim();
  if (cleaned && cleaned.toLowerCase() !== 'household' && cleaned.toLowerCase() !== 'profile') {
    return cleaned.split(/\s+/)[0];
  }
  const fb = (fallback || '').replace(/\s*\(Demo\)$/i, '').trim();
  return fb ? fb.split(/\s+/)[0] : 'there';
}

export const HomeTab: React.FC<HomeTabProps> = ({
  displayName,
  summary,
  unifiedAnalysis,
  recentTransactions,
  onDeleteTransaction,
  onNavigate,
  onNavigateToForecast,
  onOpenChat,
  onOpenInputHub,
}) => {
  const [txToDelete, setTxToDelete] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [chartMode, setChartMode] = useState<'expenses' | 'cashflow'>('expenses');

  const activeSummary = unifiedAnalysis?.summary_compatible || summary;

  const confirmDelete = async () => {
    if (!txToDelete) return;
    setDeleting(true);
    try {
      await onDeleteTransaction(txToDelete.id);
      setTxToDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  if (!activeSummary) {
    return (
      <div className="card-surface p-10 text-center text-sm text-[#A5B1AB]">
        Loading household summary...
      </div>
    );
  }

  const { cashflow, monthly_series } = activeSummary;
  const displayHouseholdName = activeSummary.household_name.replace(/\s*\(Demo\)$/i, '');
  const firstName = getFirstName(displayName, displayHouseholdName);
  const isCsvActive = unifiedAnalysis?.session.data_source === 'csv_upload';
  const hasAnyTransactions = isCsvActive ? monthly_series.length > 0 : recentTransactions.length > 0;
  const savingsRate =
    cashflow.confirmed_income > 0
      ? Math.round((cashflow.available_balance / cashflow.confirmed_income) * 100)
      : null;

  const quickActions = [
    {
      label: 'Add Entry',
      icon: PlusCircle,
      accent: 'text-[#46C98A]',
      onClick: () => onNavigate('Money'),
    },
    {
      label: 'Upload CSV',
      icon: FileSpreadsheet,
      accent: 'text-[#46C98A]',
      onClick: () => onOpenInputHub('upload'),
    },
    {
      label: 'Set Goal',
      icon: Target,
      accent: 'text-[#D7B56D]',
      onClick: () => onNavigate('Goals'),
    },
    {
      label: 'Ask AI',
      icon: MessageSquare,
      accent: 'text-[#46C98A]',
      onClick: onOpenChat,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div className="space-y-4">
        <div>
          <h2 className="text-[24px] font-semibold leading-tight tracking-tight text-[#F1F3EF] sm:text-[30px]">
            Shalom, Welcome Back, <span className="text-[#46C98A]">{firstName}</span>
          </h2>
          <p className="mt-1 text-sm text-[#A5B1AB]">
            Your household finances at a glance.
          </p>
        </div>

        {/* Horizontal Quick Actions (4 buttons) */}
        <div
          className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
          role="toolbar"
          aria-label="Quick actions"
        >
          {quickActions.map(({ label, icon: Icon, accent, onClick }) => (
            <button
              key={label}
              type="button"
              onClick={onClick}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-white/[0.08] bg-[#151E1A] px-4 py-2.5 text-xs font-medium text-[#F1F3EF] transition-colors hover:border-[#10B981]/45 hover:bg-[#1B2721]"
            >
              <Icon className={`h-4 w-4 ${accent}`} strokeWidth={1.75} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Standalone Chazon Section */}
      <section className="flex flex-col gap-3 border-y border-white/[0.07] py-6 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="text-[26px] font-bold leading-tight tracking-tight text-[#F1F3EF] sm:text-[32px] lg:text-[34px]">
          <span className="text-[#D7B56D]">Chazon</span>: Your Financial Vision
        </h3>
        <button
          type="button"
          onClick={onNavigateToForecast}
          className="btn-secondary inline-flex w-fit shrink-0 items-center gap-2 px-4 py-2 text-xs font-semibold text-[#D7B56D] hover:border-[#D7B56D]/40"
        >
          <span>Open Forecast</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </section>

      {/* Essential Financial Summary Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Hero Available Balance */}
        <div className="card-hero flex flex-col justify-between p-5 sm:p-6">
          <p className="text-xs font-medium text-[#A5B1AB]">Available Balance</p>
          <p
            className={`mt-2 text-3xl font-semibold tracking-tight tabular-nums ${
              cashflow.available_balance < 0 ? 'text-[#E77F77]' : 'text-[#F1F3EF]'
            }`}
          >
            {formatInr(cashflow.available_balance)}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {savingsRate !== null && (
              <Badge tone={savingsRate >= 0 ? 'emerald' : 'coral'}>
                {savingsRate >= 0 ? '↑' : '↓'} {Math.abs(savingsRate)}% surplus
              </Badge>
            )}
            <span className="text-[11px] text-[#7A867F]">After commitments</span>
          </div>
        </div>

        {/* Income */}
        <div className="card-surface flex flex-col justify-between p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[#A5B1AB]">Income</p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#10B981]/15 text-[#46C98A]">
              <ArrowDownLeft className="h-4 w-4" strokeWidth={2} />
            </div>
          </div>
          <p className="mt-3 text-2xl font-semibold tabular-nums text-[#F1F3EF]">
            {formatInr(cashflow.confirmed_income)}
          </p>
          <p className="mt-1 text-[11px] text-[#7A867F]">Confirmed shared income</p>
        </div>

        {/* Expenses */}
        <div className="card-surface flex flex-col justify-between p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[#A5B1AB]">Expenses</p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E77F77]/15 text-[#E77F77]">
              <ArrowUpRight className="h-4 w-4" strokeWidth={2} />
            </div>
          </div>
          <p className="mt-3 text-2xl font-semibold tabular-nums text-[#F1F3EF]">
            {formatInr(cashflow.recorded_expenses)}
          </p>
          <p className="mt-1 text-[11px] text-[#7A867F]">Recorded spending</p>
        </div>

        {/* Commitments */}
        <div className="card-surface flex flex-col justify-between p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[#A5B1AB]">Commitments</p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#D7B56D]/12 text-[#D7B56D]">
              <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
            </div>
          </div>
          <p className="mt-3 text-2xl font-semibold tabular-nums text-[#F1F3EF]">
            {formatInr(cashflow.total_commitments)}
          </p>
          <p className="mt-1 text-[11px] text-[#7A867F]">
            EMIs {formatInr(cashflow.monthly_loan_emis)} · Bills {formatInr(cashflow.upcoming_bill_commitments)}
          </p>
        </div>
      </div>

      {/* Main Spending / Cash Flow Chart */}
      <div className="card-surface p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#F1F3EF]">
              {chartMode === 'expenses' ? 'Spending Trend' : 'Income vs. Expenses'}
            </h3>
            <p className="text-xs text-[#7A867F]">
              {chartMode === 'expenses'
                ? 'Recorded monthly expenses over time'
                : 'Monthly income, expenses, and loan EMIs'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#0A0F0D] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setChartMode('expenses')}
                className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${
                  chartMode === 'expenses'
                    ? 'bg-[#1B2721] text-[#F1F3EF]'
                    : 'text-[#7A867F] hover:text-[#A5B1AB]'
                }`}
              >
                Trend
              </button>
              <button
                type="button"
                onClick={() => setChartMode('cashflow')}
                className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${
                  chartMode === 'cashflow'
                    ? 'bg-[#1B2721] text-[#F1F3EF]'
                    : 'text-[#7A867F] hover:text-[#A5B1AB]'
                }`}
              >
                Compare
              </button>
            </div>
            <button
              type="button"
              onClick={onNavigateToForecast}
              className="hidden items-center gap-1 text-xs font-medium text-[#D7B56D] hover:underline sm:inline-flex"
            >
              Open Forecast <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {!hasAnyTransactions ? (
          <EmptyState
            title="No transactions recorded yet"
            description="Add an income or expense entry in Money, or upload a CSV to visualize your trend."
            action={
              <button
                type="button"
                onClick={() => onNavigate('Money')}
                className="btn-primary px-4 py-2 text-xs"
              >
                Go to Money
              </button>
            }
          />
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === 'expenses' ? (
                <AreaChart data={monthly_series} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                  <defs>
                    <linearGradient id="swExpenseGlow" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#46C98A" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#46C98A" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="month" stroke="#7A867F" fontSize={12} tickLine={false} axisLine={false} minTickGap={8} />
                  <YAxis
                    stroke="#7A867F"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}K` : String(v))}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_CONTENT_STYLE}
                    formatter={(val: number) => [formatInr(val), 'Expenses']}
                  />
                  <Area
                    type="monotone"
                    dataKey="expenses"
                    stroke="#46C98A"
                    strokeWidth={2.5}
                    fill="url(#swExpenseGlow)"
                    dot={{ r: 3.5, fill: '#0A0F0D', stroke: '#46C98A', strokeWidth: 2 }}
                    activeDot={{ r: 5, fill: '#46C98A', stroke: '#0A0F0D', strokeWidth: 2 }}
                  />
                </AreaChart>
              ) : (
                <BarChart data={monthly_series} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="month" stroke="#7A867F" fontSize={12} tickLine={false} axisLine={false} minTickGap={8} />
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
              )}
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Recent Transactions / Monthly Dataset Summary */}
      {isCsvActive && unifiedAnalysis ? (
        <div className="card-surface p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#F1F3EF]">Monthly Dataset Summary</h3>
              <p className="text-xs text-[#7A867F]">{unifiedAnalysis.session.session_name}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('Insights')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#D7B56D] hover:underline"
            >
              View Insights <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] text-[#7A867F]">
                  <th className="py-2.5 pr-3 font-medium">Month</th>
                  <th className="py-2.5 pr-3 text-right font-medium">Income</th>
                  <th className="py-2.5 pr-3 text-right font-medium">Expenses</th>
                  <th className="py-2.5 pr-3 text-right font-medium">EMIs</th>
                  <th className="py-2.5 pr-3 text-right font-medium">Surplus</th>
                  <th className="py-2.5 text-right font-medium">Savings Bal.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {unifiedAnalysis.monthly_trends.map((m, idx) => {
                  const surplus = m.surplus !== null && m.surplus !== undefined ? Number(m.surplus) : null;
                  return (
                    <tr key={String(m.month || idx)} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 pr-3 font-medium text-[#F1F3EF]">{String(m.month)}</td>
                      <td className="py-2.5 pr-3 text-right tabular-nums text-[#46C98A]">
                        {formatInr(Number(m.income || 0))}
                      </td>
                      <td className="py-2.5 pr-3 text-right tabular-nums text-[#E77F77]">
                        {formatInr(Number(m.expenses || 0))}
                      </td>
                      <td className="py-2.5 pr-3 text-right tabular-nums text-[#A5B1AB]">
                        {formatInr(Number(m.repayments || 0))}
                      </td>
                      <td
                        className={`py-2.5 pr-3 text-right font-medium tabular-nums ${
                          surplus !== null && surplus < 0 ? 'text-[#E77F77]' : 'text-[#46C98A]'
                        }`}
                      >
                        {surplus !== null ? formatInr(surplus) : '—'}
                      </td>
                      <td className="py-2.5 text-right tabular-nums text-[#F1F3EF]">
                        {m.savings_balance !== null && m.savings_balance !== undefined
                          ? formatInr(Number(m.savings_balance))
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card-surface p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-[#F1F3EF]">Recent Transactions</h3>
            <button
              type="button"
              onClick={() => onNavigate('Money')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#D7B56D] hover:underline"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <EmptyState
              title="No transactions yet"
              description="Start by recording a salary, grocery spend, or utility bill."
            />
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {recentTransactions.slice(0, 6).map((tx) => (
                <li
                  key={tx.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <CategoryIcon category={tx.category} type={tx.type} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#F1F3EF]">
                        {tx.description || tx.category}
                      </p>
                      <p className="text-xs text-[#7A867F]">
                        {formatDateShort(tx.transaction_date)}
                        {tx.is_private ? ' · Private' : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <Badge
                      tone={tx.type === 'income' ? 'emerald' : 'muted'}
                      className="hidden sm:inline-flex"
                    >
                      {tx.category}
                    </Badge>
                    <span
                      className={`min-w-[82px] text-right text-sm font-semibold tabular-nums ${
                        tx.type === 'income' ? 'text-[#46C98A]' : 'text-[#E77F77]'
                      }`}
                    >
                      {tx.type === 'income' ? '+ ' : '- '}
                      {formatInr(tx.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setTxToDelete(tx)}
                      className="rounded-lg p-1.5 text-[#7A867F] transition-colors hover:bg-[#E77F77]/12 hover:text-[#E77F77]"
                      aria-label={`Delete ${tx.description || tx.category}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {activeSummary.private_entries_excluded_count > 0 && (
        <p className="text-xs text-[#7A867F]">
          {activeSummary.private_entries_excluded_count} private entry/entries excluded from shared household totals.
        </p>
      )}

      <ConfirmDialog
        open={Boolean(txToDelete)}
        title="Delete Transaction?"
        message={
          txToDelete
            ? `Delete "${txToDelete.description || txToDelete.category}" (${formatInr(
                txToDelete.amount
              )})? This refreshes all household totals and charts.`
            : ''
        }
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setTxToDelete(null)}
      />
    </div>
  );
};
