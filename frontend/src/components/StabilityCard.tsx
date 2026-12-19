import React, { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { FinancialStabilityAssessment } from '../types/finance';
import { Badge, ProgressBar } from './ui';

interface StabilityCardProps {
  assessment: FinancialStabilityAssessment;
  defaultExpanded?: boolean;
}

export const StabilityCard: React.FC<StabilityCardProps> = ({
  assessment,
  defaultExpanded = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const statusMeta =
    assessment.status === 'strong'
      ? { label: 'Strong', tone: 'emerald' as const, bar: 'emerald' as const }
      : assessment.status === 'needs_attention'
        ? { label: 'Needs Attention', tone: 'coral' as const, bar: 'coral' as const }
        : assessment.status === 'moderate'
          ? { label: 'Moderate', tone: 'gold' as const, bar: 'gold' as const }
          : { label: 'Insufficient Data', tone: 'muted' as const, bar: 'gold' as const };

  const scoreValue =
    assessment.overall_score !== null && assessment.overall_score !== undefined
      ? assessment.overall_score
      : null;

  return (
    <div className="card-surface overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#214D36] text-[#46C98A]">
            <ShieldCheck className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-[#F1F3EF]">Financial Stability</h3>
              <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
            </div>
            <p className="text-xs text-[#A5B1AB]">
              Rule-based check across {assessment.indicators.length} key indicators ·{' '}
              {assessment.available_weight_coverage_pct}% metric coverage
            </p>
          </div>
        </div>

        <div className="flex items-center gap-5">
          <div className="text-right">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#7A867F]">Score</p>
            <p className="text-2xl font-semibold tabular-nums text-[#F1F3EF]">
              {scoreValue !== null ? `${scoreValue}` : '—'}
              {scoreValue !== null && (
                <span className="ml-0.5 text-sm font-normal text-[#7A867F]">/100</span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs"
          >
            {expanded ? 'Hide details' : 'View details'}
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Compact indicator summary bar */}
      <div className="border-t border-white/[0.06] px-5 pb-5 pt-4 sm:px-6">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {assessment.indicators.map((ind) => {
            const valTone =
              ind.status === 'healthy'
                ? 'text-[#46C98A]'
                : ind.status === 'needs_attention'
                  ? 'text-[#E77F77]'
                  : 'text-[#F1F3EF]';
            const barTone =
              ind.status === 'healthy'
                ? 'emerald'
                : ind.status === 'needs_attention'
                  ? 'coral'
                  : 'gold';
            const pct =
              ind.weighted_points !== null && ind.weighted_points !== undefined && ind.max_points > 0
                ? (ind.weighted_points / ind.max_points) * 100
                : 0;
            return (
              <div key={ind.key} className="flex flex-col justify-between gap-2">
                <div className="flex items-start justify-between gap-2 text-xs">
                  <span className="leading-snug text-[#A5B1AB]">{ind.label}</span>
                  <span className={`shrink-0 font-semibold tabular-nums ${valTone}`}>{ind.value_display}</span>
                </div>
                <ProgressBar value={pct} tone={barTone} height="sm" />
              </div>
            );
          })}
        </div>
      </div>

      {expanded && (
        <div className="space-y-4 border-t border-white/[0.08] bg-[#101815]/50 px-5 py-5 sm:px-6">
          <p className="text-xs leading-relaxed text-[#A5B1AB]">{assessment.scoring_rule}</p>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {assessment.indicators.map((ind) => (
              <div
                key={ind.key}
                className="rounded-xl border border-white/[0.07] bg-[#151E1A] p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#F1F3EF]">{ind.label}</span>
                  <span className="text-[#7A867F]">Weight {ind.weight}%</span>
                </div>
                <p className="mt-1 text-[#A5B1AB]">
                  Points:{' '}
                  <span className="font-medium text-[#F1F3EF] tabular-nums">
                    {ind.weighted_points !== null && ind.weighted_points !== undefined
                      ? `${ind.weighted_points} / ${ind.max_points}`
                      : 'Excluded (missing data)'}
                  </span>
                </p>
                <p className="mt-1 text-[11px] text-[#7A867F]">{ind.formula}</p>
              </div>
            ))}
          </div>

          {(assessment.positive_indicators.length > 0 || assessment.risks.length > 0) && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2 rounded-xl border border-[#10B981]/20 bg-[#10B981]/[0.05] p-4">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-[#46C98A]">
                  <CheckCircle2 className="h-4 w-4" />
                  Strengths
                </p>
                {assessment.positive_indicators.length === 0 ? (
                  <p className="text-xs text-[#A5B1AB]">No positive threshold metrics available yet.</p>
                ) : (
                  <ul className="space-y-1 text-xs text-[#A5B1AB]">
                    {assessment.positive_indicators.map((item, i) => (
                      <li key={i} className="leading-relaxed">• {item}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-2 rounded-xl border border-[#E77F77]/20 bg-[#E77F77]/[0.05] p-4">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-[#E77F77]">
                  <ShieldAlert className="h-4 w-4" />
                  Watch Areas
                </p>
                {assessment.risks.length === 0 ? (
                  <p className="text-xs text-[#A5B1AB]">No critical threshold risks flagged.</p>
                ) : (
                  <ul className="space-y-1 text-xs text-[#A5B1AB]">
                    {assessment.risks.map((item, i) => (
                      <li key={i} className="leading-relaxed">• {item}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          <p className="text-[11px] text-[#7A867F]">{assessment.disclaimer}</p>
        </div>
      )}
    </div>
  );
};
