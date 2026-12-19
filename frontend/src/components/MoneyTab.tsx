import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDateShort, formatInr } from '../lib/format';
import type { Bill, HouseholdMember, Iou, Loan, Transaction } from '../types/finance';
import { ConfirmDialog } from './ConfirmDialog';
import { Badge, CategoryIcon, EmptyState, PageHeader, ProgressBar } from './ui';

interface MoneyTabProps {
  householdId: string;
  members: HouseholdMember[];
  transactions: Transaction[];
  bills: Bill[];
  loans: Loan[];
  ious: Iou[];
  onRefresh: () => Promise<void>;
}

type MoneySection = 'transactions' | 'bills' | 'loans' | 'ious';

const CATEGORIES = [
  'Salary',
  'Business / Freelance',
  'Housing & Rent',
  'Groceries',
  'Utilities',
  'Education',
  'Healthcare',
  'Transport & Fuel',
  'Dining & Subscriptions',
  'Insurance',
  'Other',
];

export const MoneyTab: React.FC<MoneyTabProps> = ({
  householdId,
  members,
  transactions,
  bills,
  loans,
  ious,
  onRefresh,
}) => {
  const [section, setSection] = useState<MoneySection>('transactions');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);

  // Filters & sorting
  const [filterType, setFilterType] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterMember, setFilterMember] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'>('date_desc');

  // Transaction Create/Edit form
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [txType, setTxType] = useState<'income' | 'expense'>('expense');
  const [txCategory, setTxCategory] = useState('Groceries');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [txMemberId, setTxMemberId] = useState<string>(members[0]?.id || '');
  const [txMode, setTxMode] = useState<Transaction['payment_mode']>('UPI');
  const [txDesc, setTxDesc] = useState('');
  const [txRecurring, setTxRecurring] = useState(false);
  const [txPrivate, setTxPrivate] = useState(false);

  // Bill Form
  const [billTitle, setBillTitle] = useState('');
  const [billCategory, setBillCategory] = useState('Utilities');
  const [billAmount, setBillAmount] = useState('');
  const [billDueDate, setBillDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [billFrequency, setBillFrequency] = useState<Bill['frequency']>('monthly');
  const [billAutopay, setBillAutopay] = useState(false);

  // Loan Form
  const [lenderName, setLenderName] = useState('');
  const [loanType, setLoanType] = useState('Home Loan');
  const [loanPrincipal, setLoanPrincipal] = useState('');
  const [loanOutstanding, setLoanOutstanding] = useState('');
  const [loanRate, setLoanRate] = useState('8.5');
  const [loanEmi, setLoanEmi] = useState('');
  const [loanTenure, setLoanTenure] = useState('60');

  // IOU Form
  const [iouCounterparty, setIouCounterparty] = useState('');
  const [iouDirection, setIouDirection] = useState<'lent' | 'borrowed'>('lent');
  const [iouAmount, setIouAmount] = useState('');
  const [iouDueDate, setIouDueDate] = useState('');
  const [iouMemberId, setIouMemberId] = useState<string>(members[0]?.id || '');
  const [iouNotes, setIouNotes] = useState('');

  const [pendingDelete, setPendingDelete] = useState<{ kind: MoneySection; id: string; label: string } | null>(null);

  // Summary totals derived directly from loaded shared transactions
  const ledgerSummary = useMemo(() => {
    let income = 0;
    let expenses = 0;
    const byCat = new Map<string, number>();

    for (const tx of transactions) {
      if (!tx.included_in_household_totals) continue;
      if (tx.type === 'income') {
        income += tx.amount;
      } else {
        expenses += tx.amount;
        byCat.set(tx.category, (byCat.get(tx.category) || 0) + tx.amount);
      }
    }

    const categories = Array.from(byCat.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        pct: expenses > 0 ? Math.round((amount / expenses) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    return { income, expenses, remaining: income - expenses, categories };
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    const list = transactions.filter((tx) => {
      if (filterType !== 'all' && tx.type !== filterType) return false;
      if (filterCategory !== 'all' && tx.category !== filterCategory) return false;
      if (filterMember !== 'all' && (tx.member_id || '') !== filterMember) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        if (!tx.description.toLowerCase().includes(q) && !tx.category.toLowerCase().includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'date_asc') return a.transaction_date.localeCompare(b.transaction_date);
      if (sortBy === 'amount_desc') return b.amount - a.amount;
      if (sortBy === 'amount_asc') return a.amount - b.amount;
      return b.transaction_date.localeCompare(a.transaction_date);
    });
  }, [transactions, filterType, filterCategory, filterMember, searchQuery, sortBy]);

  const resetTxForm = () => {
    setEditingTxId(null);
    setTxAmount('');
    setTxDesc('');
    setTxRecurring(false);
    setTxPrivate(false);
  };

  const startEditTx = (tx: Transaction) => {
    setEditingTxId(tx.id);
    setTxType(tx.type);
    setTxCategory(tx.category);
    setTxAmount(String(tx.amount));
    setTxDate(tx.transaction_date.slice(0, 10));
    setTxMemberId(tx.member_id || '');
    setTxMode(tx.payment_mode);
    setTxDesc(tx.description);
    setTxRecurring(tx.is_recurring);
    setTxPrivate(tx.is_private);
    setSection('transactions');
    setShowForm(true);
  };

  const handleSaveTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(txAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError('Please enter a valid positive amount.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const payload = {
        member_id: txMemberId || null,
        type: txType,
        category: txCategory,
        amount: amt,
        transaction_date: txDate,
        description: txDesc.trim(),
        payment_mode: txMode,
        is_recurring: txRecurring,
        is_private: txPrivate,
      };
      if (editingTxId) {
        await api.updateTransaction(householdId, editingTxId, payload);
      } else {
        await api.createTransaction(householdId, payload);
      }
      resetTxForm();
      setShowForm(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save transaction.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(billAmount);
    if (!billTitle.trim() || !Number.isFinite(amt) || amt <= 0) {
      setError('Enter a bill title and valid positive amount.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await api.createBill(householdId, {
        member_id: txMemberId || null,
        title: billTitle.trim(),
        category: billCategory,
        amount: amt,
        due_day: new Date(billDueDate).getDate() || 5,
        next_due_date: billDueDate,
        frequency: billFrequency,
        is_autopay: billAutopay,
        status: 'upcoming',
      });
      setBillTitle('');
      setBillAmount('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add bill.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = Number(loanPrincipal);
    const out = Number(loanOutstanding || loanPrincipal);
    const r = Number(loanRate);
    const emi = Number(loanEmi);
    const tenure = Number(loanTenure);
    if (!lenderName.trim() || p <= 0 || emi < 0 || tenure <= 0) {
      setError('Please enter valid loan details.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await api.createLoan(householdId, {
        member_id: txMemberId || null,
        lender_name: lenderName.trim(),
        loan_type: loanType,
        principal_amount: p,
        outstanding_principal: out,
        annual_interest_rate: r,
        emi_amount: emi,
        tenure_months: tenure,
        remaining_months: tenure,
        next_emi_date: new Date().toISOString().slice(0, 10),
        status: 'active',
      });
      setLenderName('');
      setLoanPrincipal('');
      setLoanOutstanding('');
      setLoanEmi('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add loan.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateIou = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(iouAmount);
    if (!iouCounterparty.trim() || amt <= 0) {
      setError('Enter counterparty name and a valid IOU amount.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await api.createIou(householdId, {
        from_member_id: iouMemberId || null,
        to_member_id: null,
        counterparty_name: iouCounterparty.trim(),
        direction: iouDirection,
        amount: amt,
        due_date: iouDueDate || null,
        notes: iouNotes.trim(),
      });
      setIouCounterparty('');
      setIouAmount('');
      setIouNotes('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add family IOU.');
    } finally {
      setBusy(false);
    }
  };

  const executeConfirmDelete = async () => {
    if (!pendingDelete) return;
    setBusy(true);
    setError(null);
    try {
      if (pendingDelete.kind === 'transactions') {
        await api.deleteTransaction(householdId, pendingDelete.id);
      } else if (pendingDelete.kind === 'bills') {
        await api.deleteBill(householdId, pendingDelete.id);
      } else if (pendingDelete.kind === 'loans') {
        await api.deleteLoan(householdId, pendingDelete.id);
      } else {
        await api.deleteIou(householdId, pendingDelete.id);
      }
      setPendingDelete(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Money"
        description="Track shared income, expenses, recurring bills, loans, and family IOUs."
        actions={
          section === 'transactions' ? (
            <button
              type="button"
              onClick={() => {
                if (showForm && !editingTxId) {
                  setShowForm(false);
                } else {
                  resetTxForm();
                  setShowForm(true);
                }
              }}
              className="btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs"
            >
              {showForm && !editingTxId ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {showForm && !editingTxId ? 'Close Form' : 'Add Transaction'}
            </button>
          ) : undefined
        }
      />

      {/* Compact Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="card-surface p-5">
          <p className="text-xs font-medium text-[#A5B1AB]">Shared Income</p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[#46C98A]">
            {formatInr(ledgerSummary.income)}
          </p>
        </div>
        <div className="card-surface p-5">
          <p className="text-xs font-medium text-[#A5B1AB]">Shared Expenses</p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[#E77F77]">
            {formatInr(ledgerSummary.expenses)}
          </p>
        </div>
        <div className="card-surface p-5">
          <p className="text-xs font-medium text-[#A5B1AB]">Net Balance</p>
          <p
            className={`mt-1.5 text-2xl font-semibold tabular-nums ${
              ledgerSummary.remaining < 0 ? 'text-[#E77F77]' : 'text-[#F1F3EF]'
            }`}
          >
            {formatInr(ledgerSummary.remaining)}
          </p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-white/[0.08] pb-3">
        {(
          [
            ['transactions', `Transactions (${transactions.length})`],
            ['bills', `Bills & Recurring (${bills.length})`],
            ['loans', `Loans & EMIs (${loans.length})`],
            ['ious', `Family IOUs (${ious.length})`],
          ] as const
        ).map(([key, label]) => {
          const active = section === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSection(key)}
              className={`rounded-xl px-4 py-2 text-xs font-medium transition-colors ${
                active
                  ? 'bg-[#214D36] text-[#F1F3EF]'
                  : 'text-[#A5B1AB] hover:bg-white/[0.04] hover:text-[#F1F3EF]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl border border-[#E77F77]/40 bg-[#E77F77]/10 px-4 py-3 text-sm text-[#E77F77]">
          {error}
        </div>
      )}

      {/* TRANSACTIONS */}
      {section === 'transactions' && (
        <div className="space-y-5">
          {/* Collapsible Add / Edit Transaction Form */}
          {showForm && (
            <form onSubmit={handleSaveTransaction} className="card-surface space-y-4 p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-[#F1F3EF]">
                  {editingTxId ? 'Edit Transaction' : 'Add Income or Expense'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    resetTxForm();
                    setShowForm(false);
                  }}
                  className="rounded-lg p-1.5 text-[#7A867F] hover:bg-white/[0.06] hover:text-[#F1F3EF]"
                  aria-label="Close transaction form"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#0A0F0D] p-1">
                {(['expense', 'income'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setTxType(t);
                      if (t === 'income') setTxCategory('Salary');
                    }}
                    className={`rounded-lg px-5 py-1.5 text-xs font-semibold capitalize transition-colors ${
                      txType === t
                        ? t === 'income'
                          ? 'bg-[#10B981]/20 text-[#46C98A]'
                          : 'bg-[#E77F77]/20 text-[#E77F77]'
                        : 'text-[#7A867F] hover:text-[#F1F3EF]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Category</label>
                  <select className="input-field" value={txCategory} onChange={(e) => setTxCategory(e.target.value)}>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Amount (INR)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    className="input-field tabular-nums"
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    placeholder="e.g. 2400"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Date</label>
                  <input type="date" required className="input-field" value={txDate} onChange={(e) => setTxDate(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Description</label>
                  <input
                    type="text"
                    className="input-field"
                    value={txDesc}
                    onChange={(e) => setTxDesc(e.target.value)}
                    placeholder="e.g. Weekly groceries"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Payment Mode</label>
                  <select
                    className="input-field"
                    value={txMode}
                    onChange={(e) => setTxMode(e.target.value as Transaction['payment_mode'])}
                  >
                    {['UPI', 'Bank Transfer', 'Cash', 'Debit Card', 'Credit Card', 'Auto-Debit', 'Other'].map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#A5B1AB]">Family Member</label>
                  <select className="input-field" value={txMemberId} onChange={(e) => setTxMemberId(e.target.value)}>
                    <option value="">Household Shared</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.relationship})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.06] pt-4">
                <div className="flex flex-wrap gap-5 text-xs text-[#A5B1AB]">
                  <label className="inline-flex items-center gap-2">
                    <input type="checkbox" checked={txRecurring} onChange={(e) => setTxRecurring(e.target.checked)} />
                    Recurring monthly
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input type="checkbox" checked={txPrivate} onChange={(e) => setTxPrivate(e.target.checked)} />
                    Keep private (exclude from shared totals)
                  </label>
                </div>
                <div className="flex gap-2">
                  {editingTxId && (
                    <button
                      type="button"
                      onClick={() => {
                        resetTxForm();
                        setShowForm(false);
                      }}
                      className="btn-secondary px-4 py-2 text-xs"
                    >
                      Cancel
                    </button>
                  )}
                  <button type="submit" disabled={busy} className="btn-primary px-5 py-2 text-xs">
                    {editingTxId ? 'Update Transaction' : 'Save Transaction'}
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="space-y-5">
            {/* Transaction History Table — Full Width so Amount & Actions never clip */}
            <div className="card-surface p-5 sm:p-6">
              {/* Filter Bar */}
              <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="relative flex-1 sm:min-w-[180px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7A867F]" />
                  <input
                    type="text"
                    placeholder="Search description or category..."
                    className="input-field pl-9 text-xs"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                  <select className="input-field text-xs sm:w-28" value={filterType} onChange={(e) => setFilterType(e.target.value)}>
                    <option value="all">All Types</option>
                    <option value="income">Income</option>
                    <option value="expense">Expense</option>
                  </select>
                  <select className="input-field text-xs sm:w-36" value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
                    <option value="all">All Categories</option>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <select className="input-field text-xs sm:w-32" value={filterMember} onChange={(e) => setFilterMember(e.target.value)}>
                    <option value="all">All Members</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                  <select
                    className="input-field text-xs sm:w-36"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                    aria-label="Sort transactions"
                  >
                    <option value="date_desc">Newest first</option>
                    <option value="date_asc">Oldest first</option>
                    <option value="amount_desc">Highest amount</option>
                    <option value="amount_asc">Lowest amount</option>
                  </select>
                </div>
              </div>

              {filteredTransactions.length === 0 ? (
                <EmptyState
                  title="No matching transactions"
                  description="Try adjusting your filters or record a new transaction."
                  action={
                    <button
                      type="button"
                      onClick={() => {
                        resetTxForm();
                        setShowForm(true);
                      }}
                      className="btn-primary px-4 py-2 text-xs"
                    >
                      Add Transaction
                    </button>
                  }
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[540px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-[11px] font-medium uppercase tracking-wider text-[#7A867F]">
                        <th className="py-2.5 pr-3">Transaction</th>
                        <th className="py-2.5 pr-3">Category</th>
                        <th className="py-2.5 pr-3">Date</th>
                        <th className="py-2.5 pr-3 text-right">Amount</th>
                        <th className="py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {filteredTransactions.map((tx) => (
                        <tr key={tx.id} className="transition-colors hover:bg-white/[0.02]">
                          <td className="py-3 pr-3">
                            <div className="flex items-center gap-3">
                              <CategoryIcon category={tx.category} type={tx.type} size="sm" />
                              <div className="min-w-0">
                                <p className="truncate font-medium text-[#F1F3EF]">
                                  {tx.description || tx.category}
                                </p>
                                <p className="text-[11px] text-[#7A867F]">
                                  {tx.payment_mode} · {tx.member_name || 'Shared'}
                                  {tx.is_private ? ' · Private' : ''}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 pr-3">
                            <Badge tone={tx.type === 'income' ? 'emerald' : 'muted'}>{tx.category}</Badge>
                          </td>
                          <td className="py-3 pr-3 text-xs text-[#A5B1AB] whitespace-nowrap">
                            {formatDateShort(tx.transaction_date)}
                          </td>
                          <td
                            className={`py-3 pr-3 text-right font-semibold tabular-nums whitespace-nowrap ${
                              tx.type === 'income' ? 'text-[#46C98A]' : 'text-[#E77F77]'
                            }`}
                          >
                            {tx.type === 'income' ? '+ ' : '- '}
                            {formatInr(tx.amount)}
                          </td>
                          <td className="py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => startEditTx(tx)}
                                className="rounded-lg p-1.5 text-[#A5B1AB] hover:bg-white/[0.06] hover:text-[#F1F3EF]"
                                aria-label={`Edit ${tx.description || tx.category}`}
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingDelete({
                                    kind: 'transactions',
                                    id: tx.id,
                                    label: tx.description || tx.category,
                                  })
                                }
                                className="rounded-lg p-1.5 text-[#7A867F] hover:bg-[#E77F77]/12 hover:text-[#E77F77]"
                                aria-label={`Delete ${tx.description || tx.category}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Spending Breakdown */}
            <div className="card-surface p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-[#F1F3EF]">Spending Breakdown</h3>
                <span className="text-xs text-[#7A867F] tabular-nums">{ledgerSummary.categories.length} categories</span>
              </div>
              {ledgerSummary.categories.length === 0 ? (
                <p className="text-xs text-[#A5B1AB]">Expense categories appear here as you add transactions.</p>
              ) : (
                <ul className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                  {ledgerSummary.categories.map((item) => (
                    <li key={item.category} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <CategoryIcon category={item.category} type="expense" size="sm" />
                          <span className="truncate text-xs font-medium text-[#F1F3EF]">{item.category}</span>
                        </div>
                        <div className="shrink-0 text-right">
                          <span className="text-xs font-semibold tabular-nums text-[#F1F3EF]">
                            {formatInr(item.amount)}
                          </span>
                          <span className="ml-1.5 text-[11px] tabular-nums text-[#7A867F]">{item.pct}%</span>
                        </div>
                      </div>
                      <ProgressBar value={item.pct} tone="coral" height="sm" />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* BILLS */}
      {section === 'bills' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <form onSubmit={handleCreateBill} className="card-surface space-y-3 p-5 sm:p-6">
            <h3 className="text-base font-semibold text-[#F1F3EF]">Add Recurring Bill</h3>
            <input
              type="text"
              required
              className="input-field"
              placeholder="Bill title (e.g. Broadband / Gas)"
              value={billTitle}
              onChange={(e) => setBillTitle(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                required
                min="1"
                className="input-field tabular-nums"
                placeholder="Amount (INR)"
                value={billAmount}
                onChange={(e) => setBillAmount(e.target.value)}
              />
              <select
                className="input-field"
                value={billFrequency}
                onChange={(e) => setBillFrequency(e.target.value as Bill['frequency'])}
              >
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="yearly">Yearly</option>
                <option value="one_time">One-time</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                className="input-field"
                placeholder="Category"
                value={billCategory}
                onChange={(e) => setBillCategory(e.target.value)}
              />
              <input
                type="date"
                required
                className="input-field"
                value={billDueDate}
                onChange={(e) => setBillDueDate(e.target.value)}
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[#A5B1AB]">
              <input type="checkbox" checked={billAutopay} onChange={(e) => setBillAutopay(e.target.checked)} />
              Auto-pay mandate enabled
            </label>
            <button type="submit" disabled={busy} className="btn-primary inline-flex w-full items-center justify-center gap-1.5 py-2.5 text-xs">
              <Plus className="h-3.5 w-3.5" />
              Add Bill
            </button>
          </form>

          <div className="card-surface p-5 sm:p-6 lg:col-span-2">
            <h3 className="mb-4 text-base font-semibold text-[#F1F3EF]">Household Bills &amp; Reminders</h3>
            {bills.length === 0 ? (
              <EmptyState title="No recurring bills" description="Add monthly bills like electricity, Wi-Fi, or rent to track due dates." />
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {bills.map((bill) => (
                  <li key={bill.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-1 last:pb-1">
                    <div className="flex min-w-0 items-center gap-3">
                      <CategoryIcon category={bill.category} type="expense" size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#F1F3EF]">{bill.title}</p>
                        <p className="text-xs text-[#7A867F]">
                          {bill.frequency} · Due {formatDateShort(bill.next_due_date)}
                          {bill.is_autopay ? ' · Auto-pay' : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-semibold tabular-nums text-[#F1F3EF]">{formatInr(bill.amount)}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.updateBill(householdId, bill.id, {
                            status: bill.status === 'paid' ? 'upcoming' : 'paid',
                          });
                          await onRefresh();
                        }}
                        className={`rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
                          bill.status === 'paid'
                            ? 'border-[#10B981]/40 bg-[#10B981]/15 text-[#46C98A]'
                            : bill.status === 'overdue'
                              ? 'border-[#E77F77]/40 bg-[#E77F77]/12 text-[#E77F77]'
                              : 'border-white/[0.1] bg-[#1B2721] text-[#F1F3EF] hover:border-[#10B981]/40'
                        }`}
                      >
                        {bill.status === 'paid' ? 'Paid' : bill.status === 'overdue' ? 'Overdue · Pay' : 'Mark Paid'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete({ kind: 'bills', id: bill.id, label: bill.title })}
                        className="rounded-lg p-1.5 text-[#7A867F] hover:bg-[#E77F77]/12 hover:text-[#E77F77]"
                        aria-label={`Delete ${bill.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* LOANS */}
      {section === 'loans' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <form onSubmit={handleCreateLoan} className="card-surface space-y-3 p-5 sm:p-6">
            <h3 className="text-base font-semibold text-[#F1F3EF]">Add Loan &amp; EMI</h3>
            <input
              type="text"
              required
              className="input-field"
              placeholder="Lender name"
              value={lenderName}
              onChange={(e) => setLenderName(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-3">
              <input type="text" className="input-field" placeholder="Loan type" value={loanType} onChange={(e) => setLoanType(e.target.value)} />
              <input type="number" step="0.01" required className="input-field tabular-nums" placeholder="Rate % p.a." value={loanRate} onChange={(e) => setLoanRate(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input type="number" required min="1" className="input-field tabular-nums" placeholder="Principal" value={loanPrincipal} onChange={(e) => setLoanPrincipal(e.target.value)} />
              <input type="number" min="0" className="input-field tabular-nums" placeholder="Outstanding" value={loanOutstanding} onChange={(e) => setLoanOutstanding(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input type="number" required min="0" className="input-field tabular-nums" placeholder="Monthly EMI" value={loanEmi} onChange={(e) => setLoanEmi(e.target.value)} />
              <input type="number" required min="1" className="input-field tabular-nums" placeholder="Tenure (mo)" value={loanTenure} onChange={(e) => setLoanTenure(e.target.value)} />
            </div>
            <button type="submit" disabled={busy} className="btn-primary w-full py-2.5 text-xs">
              Add Loan
            </button>
          </form>

          <div className="card-surface p-5 sm:p-6 lg:col-span-2">
            <h3 className="mb-4 text-base font-semibold text-[#F1F3EF]">Active &amp; Closed Loans</h3>
            {loans.length === 0 ? (
              <EmptyState title="No loans recorded" description="Track active EMIs and remaining principal balances here." />
            ) : (
              <div className="space-y-3">
                {loans.map((loan) => {
                  const repaidPct =
                    loan.principal_amount > 0
                      ? Math.max(0, Math.min(100, ((loan.principal_amount - loan.outstanding_principal) / loan.principal_amount) * 100))
                      : 0;
                  return (
                    <div key={loan.id} className="rounded-xl border border-white/[0.08] bg-[#101815] p-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-semibold text-[#F1F3EF]">
                              {loan.lender_name} · {loan.loan_type}
                            </h4>
                            <Badge tone={loan.status === 'active' ? 'gold' : 'emerald'}>
                              {loan.status === 'active' ? 'Active' : 'Closed'}
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-xs text-[#7A867F]">
                            {loan.annual_interest_rate}% p.a. · {loan.remaining_months}/{loan.tenure_months} months left
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-semibold tabular-nums text-[#F1F3EF]">
                            {formatInr(loan.emi_amount)}/mo
                          </p>
                          <p className="text-[11px] tabular-nums text-[#A5B1AB]">
                            Outstanding: {formatInr(loan.outstanding_principal)}
                          </p>
                        </div>
                      </div>
                      <ProgressBar value={repaidPct} tone="gold" height="sm" />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await api.updateLoan(householdId, loan.id, {
                              status: loan.status === 'active' ? 'closed' : 'active',
                            });
                            await onRefresh();
                          }}
                          className="btn-secondary px-3 py-1 text-xs"
                        >
                          {loan.status === 'active' ? 'Mark Closed' : 'Reopen'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete({ kind: 'loans', id: loan.id, label: loan.lender_name })}
                          className="rounded-lg px-2.5 py-1 text-xs font-medium text-[#E77F77] hover:bg-[#E77F77]/12"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* FAMILY IOUs */}
      {section === 'ious' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <form onSubmit={handleCreateIou} className="card-surface space-y-3 p-5 sm:p-6">
            <h3 className="text-base font-semibold text-[#F1F3EF]">Record Family IOU</h3>
            <div className="inline-flex w-full rounded-xl border border-white/[0.08] bg-[#0A0F0D] p-1">
              {(['lent', 'borrowed'] as const).map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => setIouDirection(dir)}
                  className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                    iouDirection === dir ? 'bg-[#214D36] text-[#F1F3EF]' : 'text-[#7A867F]'
                  }`}
                >
                  {dir === 'lent' ? 'We Lent' : 'We Borrowed'}
                </button>
              ))}
            </div>
            <select className="input-field" value={iouMemberId} onChange={(e) => setIouMemberId(e.target.value)}>
              <option value="">Household Member (Optional)</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
            <input
              type="text"
              required
              className="input-field"
              placeholder="Relative / Friend name"
              value={iouCounterparty}
              onChange={(e) => setIouCounterparty(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-3">
              <input type="number" required min="1" className="input-field tabular-nums" placeholder="Amount (INR)" value={iouAmount} onChange={(e) => setIouAmount(e.target.value)} />
              <input type="date" className="input-field" value={iouDueDate} onChange={(e) => setIouDueDate(e.target.value)} />
            </div>
            <input type="text" className="input-field" placeholder="Notes (optional)" value={iouNotes} onChange={(e) => setIouNotes(e.target.value)} />
            <button type="submit" disabled={busy} className="btn-primary w-full py-2.5 text-xs">
              Save Family IOU
            </button>
          </form>

          <div className="card-surface p-5 sm:p-6 lg:col-span-2">
            <h3 className="mb-4 text-base font-semibold text-[#F1F3EF]">Family IOUs Ledger</h3>
            {ious.length === 0 ? (
              <EmptyState title="No family IOUs" description="Keep track of informal money lent or borrowed within family and friends." />
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {ious.map((iou) => (
                  <li key={iou.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-1 last:pb-1">
                    <div>
                      <p className="text-sm font-medium text-[#F1F3EF]">
                        {iou.direction === 'lent' ? 'Lent to ' : 'Borrowed from '}
                        {iou.counterparty_name}
                      </p>
                      <p className="text-xs text-[#7A867F]">
                        {iou.due_date ? `Due ${formatDateShort(iou.due_date)}` : 'No due date'}
                        {iou.notes ? ` · ${iou.notes}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className={`text-sm font-semibold tabular-nums ${
                          iou.is_settled
                            ? 'text-[#7A867F] line-through'
                            : iou.direction === 'lent'
                              ? 'text-[#46C98A]'
                              : 'text-[#E77F77]'
                        }`}
                      >
                        {formatInr(iou.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.updateIou(householdId, iou.id, { is_settled: !iou.is_settled });
                          await onRefresh();
                        }}
                        className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-medium ${
                          iou.is_settled
                            ? 'border-[#10B981]/40 bg-[#10B981]/15 text-[#46C98A]'
                            : 'border-white/[0.1] bg-[#1B2721] text-[#F1F3EF]'
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {iou.is_settled ? 'Settled' : 'Mark Settled'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete({ kind: 'ious', id: iou.id, label: iou.counterparty_name })}
                        className="rounded-lg p-1.5 text-[#7A867F] hover:bg-[#E77F77]/12 hover:text-[#E77F77]"
                        aria-label={`Delete ${iou.counterparty_name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Confirm Deletion"
        message={
          pendingDelete
            ? `Are you sure you want to delete "${pendingDelete.label}"? This updates your household records immediately.`
            : ''
        }
        loading={busy}
        onConfirm={executeConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
};
