import React, { useMemo, useState } from 'react';
import { Calculator, ChevronDown, ChevronUp, Edit3, Plus, Target, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatDateShort, formatInr } from '../lib/format';
import type { AffordabilityResponse, EmiResponse, Goal, HouseholdMember } from '../types/finance';
import { ConfirmDialog } from './ConfirmDialog';
import { Badge, CategoryIcon, EmptyState, ExpandableSection, PageHeader, ProgressBar } from './ui';

interface GoalsTabProps {
  householdId: string;
  goals: Goal[];
  members: HouseholdMember[];
  availableMonthlyBalance: number;
  onRefresh: () => Promise<void>;
}

export const GoalsTab: React.FC<GoalsTabProps> = ({
  householdId,
  goals,
  members,
  availableMonthlyBalance,
  onRefresh,
}) => {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showGoalForm, setShowGoalForm] = useState(false);
  const [expandedGoalId, setExpandedGoalId] = useState<string | null>(null);

  // Create / Edit Goal Form
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Emergency Fund');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('0');
  const [targetDate, setTargetDate] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 12);
    return d.toISOString().slice(0, 10);
  });
  const [priority, setPriority] = useState<Goal['priority']>('important');
  const [memberId, setMemberId] = useState<string>('');

  // Per-goal custom user contribution amount map
  const [contribInputs, setContribInputs] = useState<Record<string, string>>({});
  const [contribNotes, setContribNotes] = useState<Record<string, string>>({});

  // Goal delete confirmation
  const [goalToDelete, setGoalToDelete] = useState<Goal | null>(null);

  // Purchase Affordability & Save-First vs Loan/EMI Comparison
  const [itemName, setItemName] = useState('Family Refrigerator');
  const [purchasePrice, setPurchasePrice] = useState('45000');
  const [upfrontCash, setUpfrontCash] = useState('60000');
  const [bufferMonths, setBufferMonths] = useState('1');
  const [plannedGoalAlloc, setPlannedGoalAlloc] = useState('10000');
  const [loanRate, setLoanRate] = useState('13.5');
  const [loanTenure, setLoanTenure] = useState('12');
  const [affordabilityResult, setAffordabilityResult] = useState<AffordabilityResponse | null>(null);
  const [emiResult, setEmiResult] = useState<EmiResponse | null>(null);

  const totals = useMemo(() => {
    const saved = goals.reduce((acc, g) => acc + g.current_amount, 0);
    const target = goals.reduce((acc, g) => acc + g.target_amount, 0);
    const pct = target > 0 ? Math.round((saved / target) * 100) : 0;
    return { saved, target, pct };
  }, [goals]);

  const resetGoalForm = () => {
    setEditingGoalId(null);
    setTitle('');
    setTargetAmount('');
    setCurrentAmount('0');
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(targetAmount);
    const current = Number(currentAmount || 0);
    if (!title.trim() || !Number.isFinite(target) || target <= 0 || current < 0) {
      setError('Enter a valid goal title, positive target amount, and non-negative current savings.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const payload = {
        member_id: memberId || null,
        title: title.trim(),
        category,
        target_amount: target,
        current_amount: current,
        target_date: targetDate,
        priority,
      };
      if (editingGoalId) {
        await api.updateGoal(householdId, editingGoalId, payload);
      } else {
        await api.createGoal(householdId, payload);
      }
      resetGoalForm();
      setShowGoalForm(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save goal.');
    } finally {
      setBusy(false);
    }
  };

  const handleCustomContribution = async (goalId: string) => {
    const raw = contribInputs[goalId];
    const amt = Number(raw);
    if (!raw || !Number.isFinite(amt) || amt <= 0) {
      setError('Please enter a contribution amount greater than zero.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await api.addGoalContribution(householdId, goalId, {
        amount: amt,
        note: contribNotes[goalId]?.trim() || 'User contribution',
      });
      setContribInputs((prev) => ({ ...prev, [goalId]: '' }));
      setContribNotes((prev) => ({ ...prev, [goalId]: '' }));
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply contribution.');
    } finally {
      setBusy(false);
    }
  };

  const runAffordabilityAndEmi = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(purchasePrice);
    const cash = Number(upfrontCash);
    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(cash) || cash < 0) {
      setError('Enter a valid purchase price and available cash.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const [aff, emi] = await Promise.all([
        api.calculateAffordability(householdId, {
          item_name: itemName.trim() || 'Planned Purchase',
          purchase_price: price,
          upfront_cash_available: cash,
          safety_buffer_months: Number(bufferMonths || 1),
          planned_monthly_goal_contribution: Number(plannedGoalAlloc || 0),
          loan_annual_interest_rate: Number(loanRate || 0),
          loan_tenure_months: Number(loanTenure || 12),
        }),
        api.calculateEmi(householdId, {
          principal: price,
          annual_interest_rate: Number(loanRate || 0),
          tenure_months: Number(loanTenure || 12),
          monthly_saving_capacity: Math.max(1000, availableMonthlyBalance - Number(plannedGoalAlloc || 0)),
        }),
      ]);
      setAffordabilityResult(aff);
      setEmiResult(emi);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Calculation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Goals"
        description="Track savings targets, add contributions, and plan major purchases."
        actions={
          <button
            type="button"
            onClick={() => {
              if (showGoalForm && !editingGoalId) {
                setShowGoalForm(false);
              } else {
                resetGoalForm();
                setShowGoalForm(true);
              }
            }}
            className="btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs"
          >
            {showGoalForm && !editingGoalId ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {showGoalForm && !editingGoalId ? 'Close Form' : 'New Goal'}
          </button>
        }
      />

      {error && (
        <div className="rounded-xl border border-[#E77F77]/40 bg-[#E77F77]/10 px-4 py-3 text-sm text-[#E77F77]">
          {error}
        </div>
      )}

      {/* Overall Goals Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="card-surface p-5">
          <p className="text-xs font-medium text-[#A5B1AB]">Total Saved</p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[#46C98A]">
            {formatInr(totals.saved)}
          </p>
        </div>
        <div className="card-surface p-5">
          <p className="text-xs font-medium text-[#A5B1AB]">Combined Target</p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[#F1F3EF]">
            {formatInr(totals.target)}
          </p>
        </div>
        <div className="card-surface p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#A5B1AB]">
            <span>Overall Progress</span>
            <span className="tabular-nums text-[#F1F3EF]">{totals.pct}%</span>
          </div>
          <div className="mt-3">
            <ProgressBar value={totals.pct} />
          </div>
          <p className="mt-2 text-[11px] text-[#7A867F]">{goals.length} active goal(s)</p>
        </div>
      </div>

      {/* Create / Edit Goal Form */}
      {showGoalForm && (
        <form onSubmit={handleSaveGoal} className="card-surface space-y-4 p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-[#46C98A]" />
              <h3 className="text-base font-semibold text-[#F1F3EF]">
                {editingGoalId ? 'Edit Savings Goal' : 'Create Savings Goal'}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                resetGoalForm();
                setShowGoalForm(false);
              }}
              className="rounded-lg p-1.5 text-[#7A867F] hover:bg-white/[0.06] hover:text-[#F1F3EF]"
              aria-label="Close goal form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Goal Name</label>
              <input
                type="text"
                required
                className="input-field"
                placeholder="e.g. Emergency Fund"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Category</label>
              <select className="input-field" value={category} onChange={(e) => setCategory(e.target.value)}>
                {['Emergency Fund', 'Education', 'Healthcare', 'Home & Appliance', 'Festival & Travel', 'Retirement', 'Other'].map(
                  (c) => (
                    <option key={c} value={c}>{c}</option>
                  )
                )}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Priority</label>
              <select
                className="input-field"
                value={priority}
                onChange={(e) => setPriority(e.target.value as Goal['priority'])}
              >
                <option value="essential">Essential</option>
                <option value="important">Important</option>
                <option value="aspirational">Aspirational</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Target Amount (INR)</label>
              <input
                type="number"
                required
                min="1"
                className="input-field tabular-nums"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                placeholder="e.g. 200000"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Saved So Far (INR)</label>
              <input
                type="number"
                min="0"
                className="input-field tabular-nums"
                value={currentAmount}
                onChange={(e) => setCurrentAmount(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Target Date</label>
              <input
                type="date"
                required
                className="input-field"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Family Member</label>
              <select className="input-field" value={memberId} onChange={(e) => setMemberId(e.target.value)}>
                <option value="">Household Shared</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-white/[0.06] pt-4">
            <button
              type="button"
              onClick={() => {
                resetGoalForm();
                setShowGoalForm(false);
              }}
              className="btn-secondary px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button type="submit" disabled={busy} className="btn-primary px-5 py-2 text-xs">
              {editingGoalId ? 'Update Goal' : 'Create Goal'}
            </button>
          </div>
        </form>
      )}

      {/* Goals Grid */}
      {goals.length === 0 ? (
        <div className="card-surface p-6">
          <EmptyState
            icon={<Target className="h-5 w-5" />}
            title="No savings goals yet"
            description="Create an Emergency Fund, Education, or Travel goal to track your progress."
            action={
              <button
                type="button"
                onClick={() => {
                  resetGoalForm();
                  setShowGoalForm(true);
                }}
                className="btn-primary px-4 py-2 text-xs"
              >
                Create First Goal
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
          {goals.map((goal) => {
            const isOpen = expandedGoalId === goal.id;
            const isOverdue = goal.plan.status_label.includes('Overdue');
            return (
              <div key={goal.id} className="card-surface flex flex-col justify-between p-5 sm:p-6">
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <CategoryIcon category={goal.category} />
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-semibold text-[#F1F3EF]">{goal.title}</h3>
                        <p className="text-xs text-[#7A867F]">{goal.category}</p>
                      </div>
                    </div>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-[#46C98A]">
                      {goal.plan.progress_percent}%
                    </span>
                  </div>

                  <div className="space-y-2">
                    <ProgressBar value={goal.plan.progress_percent} tone={isOverdue ? 'coral' : 'emerald'} />
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-semibold tabular-nums text-[#F1F3EF]">
                        {formatInr(goal.current_amount)}
                        <span className="ml-1 font-normal text-[#7A867F]">saved</span>
                      </span>
                      <span className="tabular-nums text-[#A5B1AB]">
                        of {formatInr(goal.target_amount)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                  <span className="text-[11px] text-[#7A867F]">
                    {isOverdue ? (
                      <span className="text-[#E77F77]">{goal.plan.status_label}</span>
                    ) : (
                      `Target ${formatDateShort(goal.target_date)}`
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => setExpandedGoalId(isOpen ? null : goal.id)}
                    aria-expanded={isOpen}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-[#D7B56D] hover:bg-white/[0.04]"
                  >
                    {isOpen ? 'Hide details' : 'View details'}
                    {isOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                </div>

                {isOpen && (
                  <div className="mt-4 space-y-4 border-t border-white/[0.08] pt-4">
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <p className="text-[#7A867F]">Remaining</p>
                        <p className="mt-0.5 font-semibold tabular-nums text-[#F1F3EF]">
                          {formatInr(goal.plan.amount_remaining)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#7A867F]">Monthly needed</p>
                        <p className="mt-0.5 font-semibold tabular-nums text-[#F1F3EF]">
                          {formatInr(goal.plan.estimated_monthly_saving_needed)}/mo
                        </p>
                      </div>
                      <div>
                        <p className="text-[#7A867F]">Time left</p>
                        <p className="mt-0.5 font-medium text-[#A5B1AB]">
                          {goal.plan.months_remaining} month(s)
                        </p>
                      </div>
                      <div>
                        <p className="text-[#7A867F]">Priority</p>
                        <p className="mt-0.5 capitalize">
                          <Badge tone={goal.priority === 'essential' ? 'gold' : 'muted'}>
                            {goal.priority}
                          </Badge>
                        </p>
                      </div>
                    </div>

                    {/* Add Contribution */}
                    <div className="rounded-xl border border-white/[0.07] bg-[#101815] p-3.5 space-y-2.5">
                      <p className="text-xs font-medium text-[#F1F3EF]">Add contribution</p>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          type="number"
                          min="1"
                          step="1"
                          className="input-field text-xs tabular-nums sm:w-36"
                          placeholder="Amount (INR)"
                          value={contribInputs[goal.id] ?? ''}
                          onChange={(e) => setContribInputs((prev) => ({ ...prev, [goal.id]: e.target.value }))}
                          aria-label={`Custom contribution amount for ${goal.title}`}
                        />
                        <input
                          type="text"
                          className="input-field flex-1 text-xs"
                          placeholder="Note (optional)"
                          value={contribNotes[goal.id] ?? ''}
                          onChange={(e) => setContribNotes((prev) => ({ ...prev, [goal.id]: e.target.value }))}
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCustomContribution(goal.id)}
                          className="btn-primary shrink-0 px-3.5 py-2 text-xs"
                        >
                          Add
                        </button>
                      </div>
                      {goal.recent_contributions.length > 0 && (
                        <p className="text-[11px] text-[#7A867F]">
                          Latest: {formatInr(goal.recent_contributions[0].amount)} on{' '}
                          {formatDateShort(goal.recent_contributions[0].contribution_date)}
                          {goal.recent_contributions[0].note ? ` · ${goal.recent_contributions[0].note}` : ''}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingGoalId(goal.id);
                          setTitle(goal.title);
                          setCategory(goal.category);
                          setTargetAmount(String(goal.target_amount));
                          setCurrentAmount(String(goal.current_amount));
                          setTargetDate(goal.target_date.slice(0, 10));
                          setPriority(goal.priority);
                          setMemberId(goal.member_id || '');
                          setShowGoalForm(true);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setGoalToDelete(goal)}
                        className="btn-danger inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Affordability & Save-First vs EMI Calculator (collapsed by default to keep Goals clean) */}
      <ExpandableSection
        title="Purchase Affordability & EMI Calculator"
        subtitle={`Compare saving first vs. taking a loan (current surplus: ${formatInr(availableMonthlyBalance)}/mo)`}
        rightSlot={<Calculator className="h-4 w-4 text-[#D7B56D]" />}
      >
        <form onSubmit={runAffordabilityAndEmi} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Planned Purchase</label>
            <input className="input-field text-xs" value={itemName} onChange={(e) => setItemName(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Purchase Price (INR)</label>
            <input type="number" min="1" className="input-field text-xs tabular-nums" value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Available Cash Saved (INR)</label>
            <input type="number" min="0" className="input-field text-xs tabular-nums" value={upfrontCash} onChange={(e) => setUpfrontCash(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Safety Buffer (Months)</label>
            <input type="number" min="0" step="0.5" className="input-field text-xs tabular-nums" value={bufferMonths} onChange={(e) => setBufferMonths(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Monthly Goal Allocation (INR)</label>
            <input type="number" min="0" className="input-field text-xs tabular-nums" value={plannedGoalAlloc} onChange={(e) => setPlannedGoalAlloc(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Assumed Loan Rate (% p.a.)</label>
            <input type="number" min="0" step="0.1" className="input-field text-xs tabular-nums" value={loanRate} onChange={(e) => setLoanRate(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Loan Tenure (Months)</label>
            <input type="number" min="1" className="input-field text-xs tabular-nums" value={loanTenure} onChange={(e) => setLoanTenure(e.target.value)} />
          </div>
          <div className="flex items-end">
            <button type="submit" disabled={busy} className="btn-primary w-full py-2 text-xs">
              Compare Options
            </button>
          </div>
        </form>

        {affordabilityResult && emiResult && (
          <div className="mt-5 grid grid-cols-1 gap-4 border-t border-white/[0.08] pt-5 md:grid-cols-2">
            <div className="rounded-xl border border-white/[0.08] bg-[#101815] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-[#F1F3EF]">Save First / Buy Outright</h4>
                <Badge tone={affordabilityResult.can_afford_outright ? 'emerald' : 'gold'}>
                  {affordabilityResult.can_afford_outright ? 'Affordable' : 'Save First'}
                </Badge>
              </div>
              <p className="text-xs text-[#A5B1AB]">
                Usable cash after {bufferMonths} mo buffer ({formatInr(affordabilityResult.recommended_safety_buffer)}):{' '}
                <span className="font-semibold text-[#F1F3EF] tabular-nums">
                  {formatInr(affordabilityResult.usable_cash_after_buffer)}
                </span>
              </p>
              <p className="text-xs text-[#A5B1AB]">
                Shortfall:{' '}
                <span className="font-semibold text-[#F1F3EF] tabular-nums">
                  {formatInr(affordabilityResult.shortfall_if_outright)}
                </span>
                {affordabilityResult.months_to_save_first !== null && affordabilityResult.months_to_save_first !== undefined
                  ? ` · Est. ${affordabilityResult.months_to_save_first} mo to save`
                  : ' · Insufficient surplus'}
              </p>
              <p className="text-xs text-[#46C98A]">Total paid: {formatInr(affordabilityResult.purchase_price)} (₹0 interest)</p>
              <p className="text-[11px] text-[#7A867F]">{affordabilityResult.formula_breakdown}</p>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#101815] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-[#F1F3EF]">Loan / EMI</h4>
                <Badge tone="muted">Estimate</Badge>
              </div>
              <p className="text-xs text-[#A5B1AB]">
                Monthly EMI:{' '}
                <span className="font-semibold text-[#F1F3EF] tabular-nums">
                  {formatInr(emiResult.estimated_monthly_emi)}/mo
                </span>{' '}
                for {emiResult.tenure_months} months
              </p>
              <p className="text-xs text-[#A5B1AB]">
                Total repayment:{' '}
                <span className="font-semibold text-[#F1F3EF] tabular-nums">
                  {formatInr(emiResult.total_repayment)}
                </span>{' '}
                (<span className="text-[#E77F77] tabular-nums">{formatInr(emiResult.total_interest)} interest</span>)
              </p>
              <p className="text-xs text-[#A5B1AB]">
                Fits net surplus after goals:{' '}
                <span className="font-semibold text-[#F1F3EF]">
                  {affordabilityResult.emi_comparison.emi_fits_within_net_monthly_surplus ? 'Yes' : 'Tight cash flow'}
                </span>
              </p>
              <p className="text-[11px] text-[#7A867F]">Formula: {emiResult.formula}</p>
            </div>

            <p className="text-[11px] leading-relaxed text-[#7A867F] md:col-span-2">
              <strong className="text-[#A5B1AB]">Assumptions:</strong> {affordabilityResult.assumptions.join(' · ')}
            </p>
          </div>
        )}
      </ExpandableSection>

      <ConfirmDialog
        open={Boolean(goalToDelete)}
        title="Delete Savings Goal?"
        message={
          goalToDelete
            ? `Delete "${goalToDelete.title}"? Recorded contributions linked to this goal will also be removed.`
            : ''
        }
        loading={busy}
        onConfirm={async () => {
          if (!goalToDelete) return;
          setBusy(true);
          try {
            await api.deleteGoal(householdId, goalToDelete.id);
            setGoalToDelete(null);
            await onRefresh();
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setGoalToDelete(null)}
      />
    </div>
  );
};
