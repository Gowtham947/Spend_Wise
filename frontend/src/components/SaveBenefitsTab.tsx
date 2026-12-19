import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronRight,
  ExternalLink,
  PiggyBank,
  Search,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatInr } from '../lib/format';
import type { SaveAndBenefitsResponse } from '../types/finance';
import { Badge, DetailDrawer, DrawerSection, ExpandableSection, PageHeader } from './ui';

interface SaveBenefitsTabProps {
  householdId: string;
}

const MATCH_STATUS: Record<string, { label: string; tone: 'emerald' | 'gold' | 'muted' }> = {
  may_qualify: { label: 'May qualify', tone: 'emerald' },
  needs_more_details: { label: 'More info needed', tone: 'gold' },
  likely_does_not_match: { label: 'Check official criteria', tone: 'muted' },
};

function shortLine(text: string, maxLen = 115): string {
  const cleaned = (text || '').trim().replace(/\s+/g, ' ');
  const firstSentence = cleaned.split(/(?<=[.!?])\s+/)[0] || cleaned;
  if (firstSentence.length <= maxLen) return firstSentence;
  return `${firstSentence.slice(0, maxLen).trimEnd()}…`;
}

type DrawerContent =
  | {
      kind: 'suggestion';
      title: string;
      subtitle: string;
      whyRelevant: string;
      benefitOrCost: string;
      missingDetails?: string[];
      notice?: string;
      officialUrl: string;
      lastChecked: string;
      isSample?: boolean;
    }
  | {
      kind: 'product';
      item: SaveAndBenefitsResponse['savings_products_comparison'][number];
    }
  | {
      kind: 'scheme';
      item: SaveAndBenefitsResponse['schemes'][number];
    };

export const SaveBenefitsTab: React.FC<SaveBenefitsTabProps> = ({ householdId }) => {
  const [data, setData] = useState<SaveAndBenefitsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAllSuggestions, setShowAllSuggestions] = useState(false);
  const [drawer, setDrawer] = useState<DrawerContent | null>(null);
  const [filtersExpanded, setFiltersExpanded] = useState(false);

  // User-approved optional screening inputs
  const [annualIncome, setAnnualIncome] = useState('');
  const [stateName, setStateName] = useState('');
  const [hasGirlChild, setHasGirlChild] = useState<'unknown' | 'yes' | 'no'>('unknown');
  const [hasSenior, setHasSenior] = useState<'unknown' | 'yes' | 'no'>('unknown');
  const [hasRationCard, setHasRationCard] = useState<'unknown' | 'yes' | 'no'>('unknown');

  const fetchBenefits = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getSaveAndBenefits(householdId, {
        annual_household_income_inr: annualIncome ? Number(annualIncome) : undefined,
        state_name: stateName.trim() || undefined,
        has_girl_child_under_10: hasGirlChild === 'unknown' ? undefined : hasGirlChild === 'yes',
        has_senior_citizen_60_plus: hasSenior === 'unknown' ? undefined : hasSenior === 'yes',
        has_ration_or_bpl_card: hasRationCard === 'unknown' ? undefined : hasRationCard === 'yes',
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load Save & Benefits.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBenefits();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [householdId]);

  const combinedSuggestions = useMemo(() => {
    if (!data) return [];
    const flags = data.spending_review_flags.map((f) => ({
      id: `flag-${f.id}`,
      title: f.title,
      shortSummary: shortLine(f.why_relevant, 95),
      tag: 'Spending review' as const,
      isSample: f.is_sample,
      drawer: {
        kind: 'suggestion' as const,
        title: f.title,
        subtitle: 'Spending review prompt (not proof of waste)',
        whyRelevant: f.why_relevant,
        benefitOrCost: f.possible_benefit_or_cost,
        missingDetails: f.missing_details,
        notice: f.notice,
        officialUrl: f.official_source_url,
        lastChecked: f.last_checked_at,
        isSample: f.is_sample,
      },
    }));
    const strategies = data.general_savings_strategies.map((s) => ({
      id: `strat-${s.id}`,
      title: s.title,
      shortSummary: shortLine(s.why_relevant, 95),
      tag: 'Savings tip' as const,
      isSample: false,
      drawer: {
        kind: 'suggestion' as const,
        title: s.title,
        subtitle: 'General savings strategy',
        whyRelevant: s.why_relevant,
        benefitOrCost: s.possible_benefit_or_cost,
        officialUrl: s.official_source_url,
        lastChecked: s.last_checked_at,
      },
    }));
    return [...flags, ...strategies];
  }, [data]);

  const visibleSuggestions = showAllSuggestions
    ? combinedSuggestions
    : combinedSuggestions.slice(0, 3);

  if (loading && !data) {
    return (
      <div className="card-surface flex items-center justify-center gap-3 p-10 text-sm text-[#A5B1AB]">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#10B981]/30 border-t-[#10B981]" />
        Loading savings &amp; schemes...
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <PageHeader
        title="Save & Benefits"
        description="Priority saving ideas, account options, and government schemes in one view."
        actions={
          data?.household_monthly_savings_summary.is_sample ? (
            <Badge tone="gold">Sample Data</Badge>
          ) : undefined
        }
      />

      {error && (
        <div className="rounded-xl border border-[#E77F77]/40 bg-[#E77F77]/10 px-4 py-3 text-sm text-[#E77F77]">
          {error}
        </div>
      )}

      {data && (
        <>
          {/* A. Savings Overview — compact summary strip */}
          <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            <div className="card-surface p-4 sm:p-5">
              <p className="text-xs text-[#A5B1AB]">Confirmed Income</p>
              <p className="mt-1.5 text-xl font-semibold tabular-nums text-[#46C98A] sm:text-2xl">
                {formatInr(data.household_monthly_savings_summary.confirmed_income)}
              </p>
            </div>
            <div className="card-surface p-4 sm:p-5">
              <p className="text-xs text-[#A5B1AB]">Recorded Expenses</p>
              <p className="mt-1.5 text-xl font-semibold tabular-nums text-[#E77F77] sm:text-2xl">
                {formatInr(data.household_monthly_savings_summary.recorded_expenses)}
              </p>
            </div>
            <div className="card-surface p-4 sm:p-5">
              <p className="text-xs text-[#A5B1AB]">Monthly Commitments</p>
              <p className="mt-1.5 text-xl font-semibold tabular-nums text-[#F1F3EF] sm:text-2xl">
                {formatInr(data.household_monthly_savings_summary.total_commitments)}
              </p>
            </div>
            <div className="card-hero p-4 sm:p-5">
              <p className="text-xs text-[#A5B1AB]">Est. Monthly Surplus</p>
              <p
                className={`mt-1.5 text-xl font-semibold tabular-nums sm:text-2xl ${
                  data.household_monthly_savings_summary.estimated_monthly_surplus < 0
                    ? 'text-[#E77F77]'
                    : 'text-[#46C98A]'
                }`}
              >
                {formatInr(data.household_monthly_savings_summary.estimated_monthly_surplus)}
              </p>
            </div>
          </section>

          {/* B. Priority Savings Suggestions (max 3 initially) */}
          <section className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-semibold text-[#F1F3EF]">Priority Savings Suggestions</h3>
                <p className="text-xs text-[#7A867F]">
                  Short prompts based on your household records. Open any item for full context.
                </p>
              </div>
              {combinedSuggestions.length > 3 && (
                <button
                  type="button"
                  onClick={() => setShowAllSuggestions((v) => !v)}
                  className="text-xs font-medium text-[#D7B56D] hover:underline"
                >
                  {showAllSuggestions
                    ? 'Show top 3'
                    : `View all ${combinedSuggestions.length} suggestions`}
                </button>
              )}
            </div>

            {visibleSuggestions.length === 0 ? (
              <div className="card-surface p-6 text-sm text-[#A5B1AB]">
                No savings suggestions flagged right now.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
                {visibleSuggestions.map((item) => (
                  <div
                    key={item.id}
                    className="card-surface flex flex-col justify-between gap-4 p-5 transition-colors hover:border-white/[0.14]"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone={item.tag === 'Spending review' ? 'gold' : 'emerald'}>
                          {item.tag}
                        </Badge>
                      </div>
                      <h4 className="text-[15px] font-semibold leading-snug text-[#F1F3EF]">
                        {item.title}
                      </h4>
                      <p className="text-xs leading-relaxed text-[#A5B1AB]">{item.shortSummary}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDrawer(item.drawer)}
                      className="inline-flex w-fit items-center gap-1 text-xs font-medium text-[#46C98A] hover:underline"
                    >
                      View details <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* C. Savings Options (clean compact comparison list) */}
          <section className="space-y-3.5">
            <div className="flex items-center gap-2.5">
              <PiggyBank className="h-5 w-5 text-[#46C98A]" strokeWidth={1.75} />
              <div>
                <h3 className="text-lg font-semibold text-[#F1F3EF]">Savings Options</h3>
                <p className="text-xs text-[#7A867F]">
                  Compare everyday savings accounts and fixed-term deposits at a glance.
                </p>
              </div>
            </div>

            <div className="card-surface overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-[11px] font-medium uppercase tracking-wider text-[#7A867F]">
                      <th className="px-5 py-3.5">Option</th>
                      <th className="px-4 py-3.5">Best Suited For</th>
                      <th className="px-4 py-3.5">Access to Money</th>
                      <th className="px-5 py-3.5 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {data.savings_products_comparison.map((product) => (
                      <tr key={product.name} className="transition-colors hover:bg-white/[0.02]">
                        <td className="px-5 py-4 font-semibold text-[#F1F3EF] whitespace-nowrap">
                          {product.name}
                        </td>
                        <td className="px-4 py-4 text-xs text-[#A5B1AB]">
                          {shortLine(product.typical_use, 80)}
                        </td>
                        <td className="px-4 py-4 text-xs text-[#A5B1AB]">
                          {shortLine(product.liquidity, 72)}
                        </td>
                        <td className="px-5 py-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setDrawer({ kind: 'product', item: product })}
                            className="btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs"
                          >
                            View details
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <ExpandableSection
              title="How these options are compared"
              subtitle="Transparency notes and scoring formula"
            >
              <div className="space-y-2 text-xs leading-relaxed text-[#A5B1AB]">
                <p>{data.ranking_transparency.scope}</p>
                <p>
                  <span className="font-medium text-[#F1F3EF]">Formula:</span>{' '}
                  <code className="rounded bg-[#0A0F0D] px-1.5 py-0.5 text-[11px] text-[#46C98A]">
                    {data.ranking_transparency.formula}
                  </code>
                </p>
                <p className="text-[#7A867F]">{data.ranking_transparency.note}</p>
              </div>
            </ExpandableSection>
          </section>

          {/* D. Government Benefits */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#D7B56D]" strokeWidth={1.75} />
                <div>
                  <h3 className="text-lg font-semibold text-[#F1F3EF]">Government Benefits</h3>
                  <p className="text-xs text-[#7A867F]">
                    Preliminary screening only. Always verify official eligibility on government portals.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setFiltersExpanded((v) => !v)}
                className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#46C98A]" />
                {filtersExpanded ? 'Hide eligibility filters' : 'Refine eligibility'}
              </button>
            </div>

            {/* Compact Eligibility Filters */}
            {filtersExpanded && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  fetchBenefits();
                }}
                className="card-surface grid grid-cols-1 gap-3 p-5 sm:grid-cols-2 lg:grid-cols-6"
              >
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">State / UT</label>
                  <input
                    className="input-field text-xs"
                    placeholder="e.g. Karnataka"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Annual Income (INR)</label>
                  <input
                    type="number"
                    min="0"
                    className="input-field text-xs tabular-nums"
                    placeholder="Optional"
                    value={annualIncome}
                    onChange={(e) => setAnnualIncome(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Senior (60+)?</label>
                  <select
                    className="input-field text-xs"
                    value={hasSenior}
                    onChange={(e) => setHasSenior(e.target.value as 'unknown' | 'yes' | 'no')}
                  >
                    <option value="unknown">Use Profile</option>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Girl Child &lt; 10?</label>
                  <select
                    className="input-field text-xs"
                    value={hasGirlChild}
                    onChange={(e) => setHasGirlChild(e.target.value as 'unknown' | 'yes' | 'no')}
                  >
                    <option value="unknown">Unsure</option>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Ration / BPL Card?</label>
                  <select
                    className="input-field text-xs"
                    value={hasRationCard}
                    onChange={(e) => setHasRationCard(e.target.value as 'unknown' | 'yes' | 'no')}
                  >
                    <option value="unknown">Unsure</option>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    className="btn-primary inline-flex w-full items-center justify-center gap-1.5 py-2 text-xs"
                  >
                    <Search className="h-3.5 w-3.5" />
                    Update
                  </button>
                </div>
              </form>
            )}

            {/* Compact Schemes List */}
            <div className="card-surface divide-y divide-white/[0.06]">
              {data.schemes.map((scheme) => {
                const status = MATCH_STATUS[scheme.match_status] || MATCH_STATUS.needs_more_details;
                return (
                  <div
                    key={scheme.id}
                    className="flex flex-col justify-between gap-3 p-5 transition-colors hover:bg-white/[0.02] sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-semibold text-[#F1F3EF]">{scheme.title}</h4>
                        <Badge tone={status.tone}>{status.label}</Badge>
                      </div>
                      <p className="text-xs leading-relaxed text-[#A5B1AB]">
                        {shortLine(scheme.why_relevant, 110)}
                      </p>
                      <p className="text-[11px] text-[#7A867F]">{scheme.authority}</p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDrawer({ kind: 'scheme', item: scheme })}
                        className="btn-secondary inline-flex items-center gap-1 px-3.5 py-1.5 text-xs"
                      >
                        View details
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}

      {/* Details Drawer */}
      <DetailDrawer
        open={Boolean(drawer)}
        title={
          drawer?.kind === 'suggestion'
            ? drawer.title
            : drawer?.kind === 'product'
              ? drawer.item.name
              : drawer?.kind === 'scheme'
                ? drawer.item.title
                : ''
        }
        subtitle={
          drawer?.kind === 'suggestion'
            ? drawer.subtitle
            : drawer?.kind === 'product'
              ? 'Savings account & deposit comparison'
              : drawer?.kind === 'scheme'
                ? drawer.item.authority
                : undefined
        }
        badge={
          drawer?.kind === 'scheme' ? (
            <Badge tone={(MATCH_STATUS[drawer.item.match_status] || MATCH_STATUS.needs_more_details).tone}>
              {(MATCH_STATUS[drawer.item.match_status] || MATCH_STATUS.needs_more_details).label}
            </Badge>
          ) : drawer?.kind === 'product' ? (
            <Badge tone="emerald">Fit score: {drawer.item.weighted_fit_score} / 10</Badge>
          ) : drawer?.kind === 'suggestion' && drawer.isSample ? (
            <Badge tone="gold">Sample Context</Badge>
          ) : undefined
        }
        onClose={() => setDrawer(null)}
      >
        {drawer?.kind === 'suggestion' && (
          <>
            <DrawerSection title="Why this is relevant">{drawer.whyRelevant}</DrawerSection>
            <DrawerSection title="Possible benefit or trade-off">{drawer.benefitOrCost}</DrawerSection>
            {drawer.missingDetails && drawer.missingDetails.length > 0 && (
              <DrawerSection title="Details to double-check">
                <ul className="list-disc space-y-1 pl-4">
                  {drawer.missingDetails.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              </DrawerSection>
            )}
            {drawer.notice && <DrawerSection title="Important context">{drawer.notice}</DrawerSection>}
            <DrawerSection title="Official source">
              <a
                href={drawer.officialUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[#46C98A] hover:underline"
              >
                Open official source <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <p className="mt-1 text-xs text-[#7A867F]">Last checked: {drawer.lastChecked}</p>
            </DrawerSection>
          </>
        )}

        {drawer?.kind === 'product' && (
          <>
            <DrawerSection title="Best suited for">{drawer.item.typical_use}</DrawerSection>
            <DrawerSection title="Access to money (Liquidity)">{drawer.item.liquidity}</DrawerSection>
            <DrawerSection title="Rate status">{drawer.item.rate_status}</DrawerSection>
            <DrawerSection title="Risk & safeguards">{drawer.item.risk_and_safeguard}</DrawerSection>
            <DrawerSection title="Structure fit scores">
              <div className="space-y-1.5 text-xs">
                {Object.entries(drawer.item.factor_scores).map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between">
                    <span className="capitalize text-[#A5B1AB]">{k.replace(/_/g, ' ')}</span>
                    <span className="font-semibold tabular-nums text-[#F1F3EF]">{v} / 10</span>
                  </div>
                ))}
                <div className="flex items-center justify-between border-t border-white/[0.08] pt-2 font-semibold">
                  <span className="text-[#F1F3EF]">Weighted fit (structure only)</span>
                  <span className="tabular-nums text-[#46C98A]">{drawer.item.weighted_fit_score} / 10</span>
                </div>
              </div>
            </DrawerSection>
            <DrawerSection title="Official source">
              <a
                href={drawer.item.official_source_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[#46C98A] hover:underline"
              >
                View official portal <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <p className="mt-1 text-xs text-[#7A867F]">Last checked: {drawer.item.last_checked_at}</p>
            </DrawerSection>
          </>
        )}

        {drawer?.kind === 'scheme' && (
          <>
            <DrawerSection title="Purpose & relevance">{drawer.item.why_relevant}</DrawerSection>
            <DrawerSection title="Potential benefit & terms">
              {drawer.item.possible_benefit_or_cost}
            </DrawerSection>
            {drawer.item.missing_eligibility_details.length > 0 && (
              <DrawerSection title="Eligibility details to verify">
                <ul className="list-disc space-y-1 pl-4">
                  {drawer.item.missing_eligibility_details.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              </DrawerSection>
            )}
            <DrawerSection title="Official portal">
              <a
                href={drawer.item.official_source_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[#46C98A] hover:underline"
              >
                Verify on official portal <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <p className="mt-1 text-xs text-[#7A867F]">Last checked: {drawer.item.last_checked_at}</p>
            </DrawerSection>
            <DrawerSection title="Eligibility limitation">
              <p className="text-xs text-[#D7B56D]/90">{drawer.item.disclaimer}</p>
            </DrawerSection>
          </>
        )}
      </DetailDrawer>
    </div>
  );
};
