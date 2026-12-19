import React, { useEffect, useState } from 'react';
import {
  Calculator,
  ChevronRight,
  ExternalLink,
  Info,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatInr } from '../lib/format';
import type { InvestmentComparisonItem, InvestmentsResponse, ProjectionResponse } from '../types/finance';
import { Badge, DetailDrawer, DrawerSection, EmptyState, ExpandableSection, PageHeader } from './ui';

interface InvestmentsTabProps {
  householdId: string;
}

function shortText(text: string, maxLen = 78): string {
  const cleaned = (text || '').trim().replace(/\s+/g, ' ');
  const firstSentence = cleaned.split(/(?<=[.!?])\s+/)[0] || cleaned;
  if (firstSentence.length <= maxLen) return firstSentence;
  return `${firstSentence.slice(0, maxLen).trimEnd()}…`;
}

function getRiskTone(risk: string): 'emerald' | 'gold' | 'coral' | 'muted' {
  const norm = (risk || '').toLowerCase();
  if (norm.includes('low') && !norm.includes('moderate') && !norm.includes('high')) return 'emerald';
  if (norm.includes('moderate') || norm.includes('medium')) return 'gold';
  if (norm.includes('high') || norm.includes('volatil') || norm.includes('equity')) return 'coral';
  return 'muted';
}

function getRiskShort(risk: string): string {
  const norm = (risk || '').toLowerCase();
  if (norm.startsWith('very low')) return 'Very Low Risk';
  if (norm.startsWith('low to moderate') || norm.startsWith('low–moderate')) return 'Low–Moderate';
  if (norm.startsWith('low')) return 'Low Risk';
  if (norm.startsWith('moderate')) return 'Moderate Risk';
  if (norm.includes('high')) return 'Higher Risk';
  return shortText(risk, 22);
}

export const InvestmentsTab: React.FC<InvestmentsTabProps> = ({ householdId }) => {
  const [goalHorizon, setGoalHorizon] = useState('all');
  const [riskTolerance, setRiskTolerance] = useState('all');
  const [liquidityNeed, setLiquidityNeed] = useState('all');
  const [data, setData] = useState<InvestmentsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<InvestmentComparisonItem | null>(null);

  // Illustrative return calculator (uses backend deterministic projection engine)
  const [initialAmt, setInitialAmt] = useState('50000');
  const [monthlyAmt, setMonthlyAmt] = useState('5000');
  const [assumedReturn, setAssumedReturn] = useState('7.0');
  const [assumedInflation, setAssumedInflation] = useState('5.0');
  const [calcResult, setCalcResult] = useState<ProjectionResponse | null>(null);

  const loadComparisons = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getInvestments({
        goal_horizon: goalHorizon,
        risk_tolerance: riskTolerance,
        liquidity_need: liquidityNeed,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load investment comparisons.');
    } finally {
      setLoading(false);
    }
  };

  const runIllustrativeCalc = async () => {
    try {
      const res = await api.calculateProjections(householdId, {
        initial_savings: Number(initialAmt || 0),
        monthly_contribution: Number(monthlyAmt || 0),
        annual_contribution_step_up_pct: 0,
        assumed_annual_return_pct: Number(assumedReturn || 0),
        assumed_inflation_pct: Number(assumedInflation || 0),
      });
      setCalcResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to compute illustrative estimate.');
    }
  };

  useEffect(() => {
    loadComparisons();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goalHorizon, riskTolerance, liquidityNeed]);

  useEffect(() => {
    runIllustrativeCalc();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [householdId]);

  const hasFilters = goalHorizon !== 'all' || riskTolerance !== 'all' || liquidityNeed !== 'all';

  const resetFilters = () => {
    setGoalHorizon('all');
    setRiskTolerance('all');
    setLiquidityNeed('all');
  };

  const renderRow = (item: InvestmentComparisonItem, isMatched: boolean) => (
    <div
      key={item.id}
      className="flex flex-col justify-between gap-3 p-5 transition-colors hover:bg-white/[0.02] sm:flex-row sm:items-center"
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-[15px] font-semibold text-[#F1F3EF]">{item.category}</h4>
          <Badge tone={getRiskTone(item.risk_level)}>{getRiskShort(item.risk_level)}</Badge>
          {!isMatched && <Badge tone="muted">Alternative</Badge>}
        </div>
        <p className="text-xs leading-relaxed text-[#A5B1AB]">
          {shortText(item.typical_goals, 96)}
        </p>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-4 sm:gap-5">
        <div className="max-w-[240px] text-left sm:text-right">
          <p className="text-[10px] font-medium uppercase tracking-wider text-[#7A867F]">Horizon</p>
          <p className="text-xs font-medium text-[#F1F3EF]">{shortText(item.time_horizon, 44)}</p>
        </div>
        <button
          type="button"
          onClick={() => setSelectedItem(item)}
          className="btn-secondary inline-flex items-center gap-1 px-3.5 py-2 text-xs"
        >
          View details
          <ChevronRight className="h-3.5 w-3.5 text-[#7A867F]" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Investments"
        description="Compare general investment categories in India for educational planning."
        actions={
          <Badge tone="gold">
            <Info className="h-3 w-3" />
            Live rates not connected
          </Badge>
        }
      />

      {/* Compact Filter Bar */}
      <div className="card-surface flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-end">
        <div className="flex-1 sm:min-w-[180px]">
          <label className="mb-1 block text-[11px] font-medium text-[#A5B1AB]">Time Horizon</label>
          <select
            className="input-field text-xs"
            value={goalHorizon}
            onChange={(e) => setGoalHorizon(e.target.value)}
          >
            <option value="all">All Horizons</option>
            <option value="short">Short Term (&lt; 2 years)</option>
            <option value="medium">Medium Term (2–5 years)</option>
            <option value="long">Long Term (5+ years)</option>
          </select>
        </div>
        <div className="flex-1 sm:min-w-[180px]">
          <label className="mb-1 block text-[11px] font-medium text-[#A5B1AB]">Risk Level</label>
          <select
            className="input-field text-xs"
            value={riskTolerance}
            onChange={(e) => setRiskTolerance(e.target.value)}
          >
            <option value="all">All Risk Profiles</option>
            <option value="low">Low (Capital Preservation)</option>
            <option value="moderate">Moderate (Balanced)</option>
            <option value="high">Higher (Volatility)</option>
          </select>
        </div>
        <div className="flex-1 sm:min-w-[180px]">
          <label className="mb-1 block text-[11px] font-medium text-[#A5B1AB]">Liquidity Need</label>
          <select
            className="input-field text-xs"
            value={liquidityNeed}
            onChange={(e) => setLiquidityNeed(e.target.value)}
          >
            <option value="all">Any Liquidity</option>
            <option value="high">High (Quick Access)</option>
            <option value="medium">Medium</option>
            <option value="low">Low (Lock-in OK)</option>
          </select>
        </div>
        {hasFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="btn-secondary inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-[#E77F77]/40 bg-[#E77F77]/10 px-4 py-3 text-sm text-[#E77F77]">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="card-surface flex items-center justify-center gap-3 p-10 text-sm text-[#A5B1AB]">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#10B981]/30 border-t-[#10B981]" />
          Loading investment categories...
        </div>
      ) : (
        data && (
          <div className="space-y-6">
            {/* Primary Matching Categories */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#F1F3EF]">
                  Matching Categories ({data.matched_options.length})
                </h3>
                <span className="text-xs text-[#7A867F]">Select any option for full details</span>
              </div>

              {data.matched_options.length === 0 ? (
                <div className="card-surface p-6">
                  <EmptyState
                    title="No exact match for all filters"
                    description="Broaden one filter or review the alternatives below."
                    action={
                      <button type="button" onClick={resetFilters} className="btn-secondary px-4 py-1.5 text-xs">
                        Clear Filters
                      </button>
                    }
                  />
                </div>
              ) : (
                <div className="card-surface divide-y divide-white/[0.06]">
                  {data.matched_options.map((item) => renderRow(item, true))}
                </div>
              )}
            </section>

            {/* Alternatives & Trade-offs */}
            {data.alternative_options_and_tradeoffs.length > 0 && (
              <section className="space-y-3">
                <h3 className="text-base font-semibold text-[#F1F3EF]">
                  Other Categories &amp; Trade-offs ({data.alternative_options_and_tradeoffs.length})
                </h3>
                <div className="card-surface divide-y divide-white/[0.06]">
                  {data.alternative_options_and_tradeoffs.map((item) => renderRow(item, false))}
                </div>
              </section>
            )}

            {/* Compounding Calculator (collapsible to keep main screen light) */}
            <ExpandableSection
              title="Illustrative Compounding Calculator"
              subtitle="Estimate 1-year and 10-year outcomes using your own assumptions"
              rightSlot={<Calculator className="h-4 w-4 text-[#46C98A]" />}
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Starting Amount (INR)</label>
                  <input
                    type="number"
                    min="0"
                    className="input-field text-xs tabular-nums"
                    value={initialAmt}
                    onChange={(e) => setInitialAmt(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Monthly Addition (INR)</label>
                  <input
                    type="number"
                    min="0"
                    className="input-field text-xs tabular-nums"
                    value={monthlyAmt}
                    onChange={(e) => setMonthlyAmt(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Assumed Return (% p.a.)</label>
                  <input
                    type="number"
                    min="0"
                    max="30"
                    step="0.5"
                    className="input-field text-xs tabular-nums"
                    value={assumedReturn}
                    onChange={(e) => setAssumedReturn(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Assumed Inflation (% p.a.)</label>
                  <input
                    type="number"
                    min="0"
                    max="25"
                    step="0.5"
                    className="input-field text-xs tabular-nums"
                    value={assumedInflation}
                    onChange={(e) => setAssumedInflation(e.target.value)}
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={runIllustrativeCalc}
                    className="btn-primary w-full py-2 text-xs"
                  >
                    Calculate
                  </button>
                </div>
              </div>

              {calcResult && (
                <div className="mt-4 space-y-3 rounded-xl border border-white/[0.08] bg-[#101815] p-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wider text-[#7A867F]">
                        1-Year Scenario (Estimated)
                      </p>
                      <p className="mt-1 text-xl font-semibold tabular-nums text-[#46C98A]">
                        {formatInr(calcResult.one_year.estimated_nominal_value)}
                      </p>
                      <p className="mt-0.5 text-xs text-[#A5B1AB]">
                        Contributed {formatInr(calcResult.one_year.total_contributed)} · Real{' '}
                        {formatInr(calcResult.one_year.estimated_real_value)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wider text-[#7A867F]">
                        10-Year Scenario (Estimated)
                      </p>
                      <p className="mt-1 text-xl font-semibold tabular-nums text-[#46C98A]">
                        {formatInr(calcResult.ten_year.estimated_nominal_value)}
                      </p>
                      <p className="mt-0.5 text-xs text-[#A5B1AB]">
                        Contributed {formatInr(calcResult.ten_year.total_contributed)} · Real{' '}
                        {formatInr(calcResult.ten_year.estimated_real_value)}
                      </p>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#7A867F]">
                    {calcResult.label}. Formula:{' '}
                    <code className="rounded bg-[#0A0F0D] px-1.5 py-0.5 text-[#A5B1AB]">
                      {calcResult.formula}
                    </code>
                  </p>
                </div>
              )}
            </ExpandableSection>

            {/* Risk Disclosures & Official SEBI Guidance */}
            <ExpandableSection
              title="Risk Disclosures & SEBI Guidance"
              subtitle="Live data limits, bond risk notice, and official investor links"
              rightSlot={<ShieldAlert className="h-4 w-4 text-[#D7B56D]" />}
            >
              <div className="space-y-4 text-xs leading-relaxed text-[#A5B1AB]">
                <div>
                  <p className="font-semibold text-[#F1F3EF]">Live market data status</p>
                  <p className="mt-1">
                    {data.live_market_data_banner ||
                      'Live interest rates, bond yields, and NAVs are not connected; no invented rates or product ratings are displayed.'}
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-[#F1F3EF]">Bond &amp; fixed-income risk disclosure</p>
                  <p className="mt-1">{data.bond_risk_disclosure}</p>
                </div>
                <div>
                  <p className="font-semibold text-[#F1F3EF]">SEBI investor education</p>
                  <p className="mt-1">{data.sebi_guidance.summary}</p>
                  <div className="mt-2.5 flex flex-wrap gap-4">
                    <a
                      href="https://investor.sebi.gov.in/investment-thingsbeforeinv.html"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#46C98A] hover:underline"
                    >
                      Factors to consider before investing <ExternalLink className="h-3 w-3" />
                    </a>
                    <a
                      href="https://investor.sebi.gov.in/investment_advisor.html"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#46C98A] hover:underline"
                    >
                      SEBI Registered Investment Advisers <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </div>
            </ExpandableSection>
          </div>
        )
      )}

      {/* Investment Category Detail Drawer */}
      <DetailDrawer
        open={Boolean(selectedItem)}
        title={selectedItem?.category || ''}
        subtitle="Educational category overview (not personalized advice)"
        badge={
          selectedItem ? (
            <div className="flex flex-wrap gap-2">
              <Badge tone={getRiskTone(selectedItem.risk_level)}>
                {getRiskShort(selectedItem.risk_level)}
              </Badge>
              <Badge tone={selectedItem.matches_filters ? 'emerald' : 'muted'}>
                {selectedItem.matches_filters ? 'Matches filters' : 'Alternative'}
              </Badge>
            </div>
          ) : undefined
        }
        onClose={() => setSelectedItem(null)}
      >
        {selectedItem && (
          <>
            <DrawerSection title="Overview & best suited for">
              <p>{selectedItem.typical_goals}</p>
              <p className="mt-2 text-xs text-[#46C98A]">{selectedItem.match_explanation}</p>
            </DrawerSection>
            <DrawerSection title="Risk profile">{selectedItem.risk_level}</DrawerSection>
            <DrawerSection title="Liquidity">{selectedItem.liquidity}</DrawerSection>
            <DrawerSection title="Time horizon">{selectedItem.time_horizon}</DrawerSection>
            <DrawerSection title="Costs & taxes">{selectedItem.costs}</DrawerSection>
            <DrawerSection title="Trade-offs & limitations">{selectedItem.trade_offs}</DrawerSection>
            <DrawerSection title="Rate or yield status">
              <p className="text-xs text-[#D7B56D]/90">
                Source not connected — {selectedItem.live_rate_note}
              </p>
            </DrawerSection>
            <DrawerSection title="Official source">
              <a
                href={selectedItem.source_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[#46C98A] hover:underline"
              >
                {selectedItem.source_title} <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <p className="mt-1 text-xs text-[#7A867F]">Last checked: {selectedItem.last_checked_at}</p>
            </DrawerSection>
          </>
        )}
      </DetailDrawer>
    </div>
  );
};
