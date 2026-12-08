import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Tag, Trash2, UserPlus, X } from 'lucide-react';
import { useSplitMate } from '../context/SplitMateContext';
import { formatINR } from '../lib/analytics';
import { computeExpenseSplits, parseAmountInput } from '../lib/settlementEngine';
import {
  EXPENSE_CATEGORIES,
  QUICK_EXPENSE_TAGS,
  type Expense,
  type ExpenseCategory,
  type PaymentMode,
  type SplitType,
} from '../types/models';

export interface ExpenseModalPreset {
  scope?: 'personal' | 'group';
  groupId?: string;
  title?: string;
  amount?: number;
  category?: ExpenseCategory;
  paidByUserId?: string;
  notes?: string;
}

interface ExpenseModalProps {
  open: boolean;
  onClose: () => void;
  editingExpense?: Expense | null;
  preset?: ExpenseModalPreset;
}

const PAYMENT_MODES: PaymentMode[] = ['UPI', 'Card', 'Bank', 'Cash'];
const SPLIT_TYPES: Array<{ id: SplitType; label: string }> = [
  { id: 'equal', label: 'Equal' },
  { id: 'exact', label: 'Exact ₹' },
  { id: 'percentage', label: 'Percent %' },
  { id: 'shares', label: 'Shares' },
];

function buildEvenPercentages(memberIds: string[]): Record<string, string> {
  const result: Record<string, string> = {};
  if (memberIds.length === 0) return result;
  const baseTenths = Math.floor(1000 / memberIds.length);
  const remainderTenths = 1000 - baseTenths * memberIds.length;
  memberIds.forEach((id, idx) => {
    const tenths = baseTenths + (idx < remainderTenths ? 1 : 0);
    result[id] = (tenths / 10).toFixed(1);
  });
  return result;
}

export const ExpenseModal: React.FC<ExpenseModalProps> = ({
  open,
  onClose,
  editingExpense,
  preset,
}) => {
  const {
    state,
    currentUser,
    saveExpense,
    deleteExpense,
    addMemberToGroup,
    getUserById,
  } = useSplitMate();

  const userGroups = useMemo(
    () =>
      currentUser
        ? state.groups.filter((g) => g.memberIds.includes(currentUser.id))
        : [],
    [currentUser, state.groups]
  );

  const [title, setTitle] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Food & Dining');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('UPI');
  const [date, setDate] = useState('2026-12-08');
  const [scope, setScope] = useState<'personal' | 'group'>('group');
  const [groupId, setGroupId] = useState<string>('');
  const [paidByUserId, setPaidByUserId] = useState<string>('');
  const [splitType, setSplitType] = useState<SplitType>('equal');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [exactValues, setExactValues] = useState<Record<string, string>>({});
  const [percentValues, setPercentValues] = useState<Record<string, string>>({});
  const [shareValues, setShareValues] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  // Optional temporary / guest member toggle inside ExpenseModal
  const [showGuestForm, setShowGuestForm] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [guestUpi, setGuestUpi] = useState('');

  // Only reset form state when transitioning open: false -> true or switching edited expense
  const prevOpenRef = useRef(false);
  const prevEditIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open || !currentUser) {
      prevOpenRef.current = false;
      prevEditIdRef.current = null;
      return;
    }

    const editId = editingExpense?.id ?? null;
    if (prevOpenRef.current && prevEditIdRef.current === editId) {
      return;
    }
    prevOpenRef.current = true;
    prevEditIdRef.current = editId;

    setFormError(null);
    setShowGuestForm(false);
    setGuestName('');
    setGuestUpi('');

    if (editingExpense) {
      setTitle(editingExpense.title);
      setAmountStr(String(editingExpense.amount));
      setCategory(editingExpense.category);
      setPaymentMode(editingExpense.paymentMode);
      setDate(editingExpense.date);
      setScope(editingExpense.scope);
      const gid = editingExpense.groupId ?? userGroups[0]?.id ?? '';
      setGroupId(gid);
      setPaidByUserId(editingExpense.paidByUserId);
      setSplitType(editingExpense.splitType);
      setSelectedTags(editingExpense.tags ?? []);
      setNotes(editingExpense.notes ?? '');

      const ids = editingExpense.splits.map((s) => s.userId);
      setSelectedMemberIds(ids);

      const ex: Record<string, string> = {};
      const pc: Record<string, string> = buildEvenPercentages(ids);
      const sh: Record<string, string> = {};
      for (const sp of editingExpense.splits) {
        ex[sp.userId] = String(sp.amount);
        if (sp.percentage !== undefined) pc[sp.userId] = String(sp.percentage);
        sh[sp.userId] = sp.shares !== undefined ? String(sp.shares) : '1';
      }
      setExactValues(ex);
      setPercentValues(pc);
      setShareValues(sh);
      return;
    }

    const defaultScope = preset?.scope ?? (userGroups.length > 0 ? 'group' : 'personal');
    const defaultGid = preset?.groupId ?? userGroups[0]?.id ?? '';
    const defaultGroup = state.groups.find((g) => g.id === defaultGid);
    const members = defaultGroup?.memberIds ?? [currentUser.id];
    const defaultPayer =
      preset?.paidByUserId && members.includes(preset.paidByUserId)
        ? preset.paidByUserId
        : currentUser.id;

    setTitle(preset?.title ?? '');
    setAmountStr(
      preset?.amount !== undefined && preset.amount > 0 ? String(preset.amount) : ''
    );
    setCategory(preset?.category ?? 'Food & Dining');
    setPaymentMode('UPI');
    setDate(new Date().toISOString().slice(0, 10));
    setScope(defaultScope);
    setGroupId(defaultGid);
    setPaidByUserId(defaultPayer);
    setSplitType('equal');
    setSelectedTags([]);
    setNotes(preset?.notes ?? '');
    setSelectedMemberIds(members);

    const pc = buildEvenPercentages(members);
    const sh: Record<string, string> = {};
    const ex: Record<string, string> = {};
    for (const id of members) {
      sh[id] = '1';
      ex[id] = '';
    }
    setPercentValues(pc);
    setShareValues(sh);
    setExactValues(ex);
  }, [open, editingExpense, preset, currentUser, userGroups, state.groups]);

  const activeGroup = useMemo(
    () => state.groups.find((g) => g.id === groupId),
    [state.groups, groupId]
  );

  const amountNum = useMemo(() => parseAmountInput(amountStr), [amountStr]);

  const splitPreview = useMemo(() => {
    if (scope === 'personal' || !currentUser) {
      const valid = Number.isFinite(amountNum) && amountNum > 0;
      return {
        valid,
        splits: [{ userId: currentUser?.id ?? '', amount: valid ? amountNum : 0 }],
        error: valid ? undefined : 'Enter amount greater than ₹0.',
      };
    }

    return computeExpenseSplits(
      amountNum,
      splitType,
      selectedMemberIds.map((userId) => ({
        userId,
        exactAmount: parseAmountInput(exactValues[userId] ?? '0') || 0,
        percentage: parseAmountInput(percentValues[userId] ?? '0') || 0,
        shares: parseAmountInput(shareValues[userId] ?? '0') || 0,
      }))
    );
  }, [
    scope,
    currentUser,
    amountNum,
    splitType,
    selectedMemberIds,
    exactValues,
    percentValues,
    shareValues,
  ]);

  // Immediately clear form errors as soon as valid input is entered
  useEffect(() => {
    if (formError && Number.isFinite(amountNum) && amountNum > 0 && splitPreview.valid) {
      setFormError(null);
    }
  }, [formError, amountNum, splitPreview.valid]);

  const handleGroupChange = (nextGroupId: string) => {
    setGroupId(nextGroupId);
    setFormError(null);
    const g = state.groups.find((gr) => gr.id === nextGroupId);
    if (!g) return;
    setSelectedMemberIds(g.memberIds);
    if (!g.memberIds.includes(paidByUserId) && currentUser) {
      setPaidByUserId(currentUser.id);
    }
    setPercentValues(buildEvenPercentages(g.memberIds));
    const sh: Record<string, string> = {};
    const ex: Record<string, string> = {};
    for (const id of g.memberIds) {
      sh[id] = '1';
      ex[id] = '';
    }
    setShareValues(sh);
    setExactValues(ex);
  };

  const syncEvenSplitsForParticipants = (memberIds: string[], targetMode?: SplitType) => {
    const mode = targetMode ?? splitType;
    if (mode === 'percentage') {
      setPercentValues(buildEvenPercentages(memberIds));
    } else if (mode === 'exact' && Number.isFinite(amountNum) && amountNum > 0 && memberIds.length > 0) {
      const equal = computeExpenseSplits(
        amountNum,
        'equal',
        memberIds.map((userId) => ({ userId }))
      );
      const ex: Record<string, string> = {};
      for (const sp of equal.splits) {
        ex[sp.userId] = String(sp.amount);
      }
      setExactValues(ex);
    } else if (mode === 'shares') {
      const sh: Record<string, string> = {};
      for (const id of memberIds) {
        sh[id] = '1';
      }
      setShareValues(sh);
    }
  };

  const handleSwitchSplitType = (nextType: SplitType) => {
    setSplitType(nextType);
    setFormError(null);
    if (nextType === 'exact') {
      const hasAnyValue = selectedMemberIds.some(
        (id) => (parseAmountInput(exactValues[id] ?? '') || 0) > 0
      );
      if (!hasAnyValue && Number.isFinite(amountNum) && amountNum > 0) {
        syncEvenSplitsForParticipants(selectedMemberIds, 'exact');
      }
    } else if (nextType === 'percentage') {
      const pctSum = selectedMemberIds.reduce(
        (acc, id) => acc + (parseAmountInput(percentValues[id] ?? '0') || 0),
        0
      );
      if (Math.abs(pctSum - 100) > 0.1) {
        setPercentValues(buildEvenPercentages(selectedMemberIds));
      }
    }
  };

  const toggleParticipant = (userId: string) => {
    setFormError(null);
    setSelectedMemberIds((prev) => {
      const next = prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId];
      if (splitType === 'percentage' && next.length > 0) {
        setPercentValues(buildEvenPercentages(next));
      }
      if (!shareValues[userId]) {
        setShareValues((s) => ({ ...s, [userId]: '1' }));
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    if (!activeGroup) return;
    setFormError(null);
    setSelectedMemberIds(activeGroup.memberIds);
    if (splitType === 'percentage') {
      setPercentValues(buildEvenPercentages(activeGroup.memberIds));
    }
  };

  const handleClearAll = () => {
    setFormError(null);
    setSelectedMemberIds([]);
  };

  const toggleQuickTag = (label: string, mappedCategory: ExpenseCategory) => {
    setSelectedTags((prev) => {
      const exists = prev.includes(label);
      const next = exists ? prev.filter((t) => t !== label) : [...prev, label];
      if (!exists) {
        setCategory(mappedCategory);
      }
      return next;
    });
  };

  const handleAddGuestMember = () => {
    if (!activeGroup || !guestName.trim()) return;
    const res = addMemberToGroup(activeGroup.id, {
      name: guestName.trim(),
      upiId: guestUpi.trim() || undefined,
      isGuest: true,
    });
    if (res.ok && res.user) {
      const newId = res.user.id;
      setSelectedMemberIds((prev) => {
        const next = prev.includes(newId) ? prev : [...prev, newId];
        if (splitType === 'percentage') {
          setPercentValues(buildEvenPercentages(next));
        }
        return next;
      });
      setShareValues((prev) => ({ ...prev, [newId]: '1' }));
      setGuestName('');
      setGuestUpi('');
      setShowGuestForm(false);
    }
  };

  if (!open || !currentUser) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim()) {
      setFormError('Please enter a title for this expense.');
      return;
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setFormError('Total amount must be greater than ₹0.');
      return;
    }
    if (scope === 'group') {
      if (!groupId) {
        setFormError('Select a group or switch to Personal expense.');
        return;
      }
      if (!splitPreview.valid) {
        setFormError(splitPreview.error ?? 'Check split values.');
        return;
      }
    }

    const res = saveExpense({
      id: editingExpense?.id,
      title,
      amount: amountNum,
      category,
      paymentMode,
      date,
      scope,
      groupId: scope === 'group' ? groupId : undefined,
      paidByUserId: scope === 'group' ? paidByUserId : currentUser.id,
      splitType: scope === 'group' ? splitType : 'equal',
      splits: splitPreview.splits,
      tags: selectedTags,
      notes,
      source: editingExpense?.source ?? 'manual',
    });

    if (!res.ok) {
      setFormError(res.error ?? 'Could not save expense.');
      return;
    }
    onClose();
  };

  const hasPositiveAmount = Number.isFinite(amountNum) && amountNum > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expense-modal-title"
    >
      <div className="glass-panel glass-chrome w-full sm:max-w-xl rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[92vh] overflow-y-auto space-y-5">
        <div className="flex items-center justify-between gap-3">
          <h2 id="expense-modal-title" className="font-display text-lg font-bold text-white">
            {editingExpense ? 'Edit Expense' : 'Add Expense'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close expense dialog"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Personal vs Group segmented toggle */}
          <div className="grid grid-cols-2 p-1 rounded-xl bg-white/[0.06] border border-white/12">
            <button
              type="button"
              onClick={() => {
                setScope('personal');
                setFormError(null);
              }}
              className={`min-h-[40px] rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                scope === 'personal' ? 'bg-indigo-500 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Personal Expense
            </button>
            <button
              type="button"
              onClick={() => {
                setScope('group');
                setFormError(null);
              }}
              disabled={userGroups.length === 0}
              className={`min-h-[40px] rounded-lg text-sm font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                scope === 'group' ? 'bg-indigo-500 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Group Split
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div className="sm:col-span-7">
              <label htmlFor="exp-title" className="block text-xs font-medium text-slate-300 mb-1.5">
                Description / Merchant
              </label>
              <input
                id="exp-title"
                type="text"
                required
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="e.g. Beach shack dinner"
                className="glass-input w-full min-h-[44px] rounded-xl px-3.5 text-sm"
              />
            </div>

            <div className="sm:col-span-5">
              <label htmlFor="exp-amount" className="block text-xs font-medium text-slate-300 mb-1.5">
                Amount (₹ INR)
              </label>
              <input
                id="exp-amount"
                type="text"
                inputMode="decimal"
                required
                value={amountStr}
                onChange={(e) => {
                  const next = e.target.value;
                  setAmountStr(next);
                  if (formError) setFormError(null);
                }}
                placeholder="1500"
                className="glass-input w-full min-h-[44px] rounded-xl px-3.5 text-sm font-mono-num"
              />
            </div>
          </div>

          {/* Quick Trip Expense Tags */}
          <div className="space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
              <Tag className="h-3.5 w-3.5 text-indigo-300" />
              <span>Quick Tags</span>
            </span>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_EXPENSE_TAGS.map((tag) => {
                const active = selectedTags.includes(tag.label);
                return (
                  <button
                    key={tag.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleQuickTag(tag.label, tag.category)}
                    className={`min-h-[34px] px-3 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-indigo-500 text-white shadow-sm'
                        : 'glass-interactive text-slate-200'
                    }`}
                  >
                    {tag.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label htmlFor="exp-category" className="block text-xs font-medium text-slate-300 mb-1.5">
                Category
              </label>
              <select
                id="exp-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="glass-input w-full min-h-[44px] rounded-xl px-3 text-sm"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat} className="bg-slate-900 text-white">
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="exp-mode" className="block text-xs font-medium text-slate-300 mb-1.5">
                Payment Mode
              </label>
              <select
                id="exp-mode"
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                className="glass-input w-full min-h-[44px] rounded-xl px-3 text-sm"
              >
                {PAYMENT_MODES.map((m) => (
                  <option key={m} value={m} className="bg-slate-900 text-white">
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="exp-date" className="block text-xs font-medium text-slate-300 mb-1.5">
                Date
              </label>
              <input
                id="exp-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="glass-input w-full min-h-[44px] rounded-xl px-3 text-sm font-mono-num"
              />
            </div>
          </div>

          {scope === 'group' && activeGroup && (
            <div className="space-y-4 pt-3 border-t border-white/12">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="exp-group" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Group
                  </label>
                  <select
                    id="exp-group"
                    value={groupId}
                    onChange={(e) => handleGroupChange(e.target.value)}
                    className="glass-input w-full min-h-[44px] rounded-xl px-3 text-sm"
                  >
                    {userGroups.map((g) => (
                      <option key={g.id} value={g.id} className="bg-slate-900 text-white">
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="exp-payer" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Paid By
                  </label>
                  <select
                    id="exp-payer"
                    value={paidByUserId}
                    onChange={(e) => setPaidByUserId(e.target.value)}
                    className="glass-input w-full min-h-[44px] rounded-xl px-3 text-sm"
                  >
                    {activeGroup.memberIds.map((uid) => {
                      const u = getUserById(uid);
                      return (
                        <option key={uid} value={uid} className="bg-slate-900 text-white">
                          {u ? (u.id === currentUser.id ? `${u.name} (You)` : u.name) : uid}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {/* Split type segmented tabs */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-300">Split Method</span>
                  {(splitType === 'exact' || splitType === 'percentage') &&
                    hasPositiveAmount &&
                    selectedMemberIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => syncEvenSplitsForParticipants(selectedMemberIds)}
                        className="text-[11px] font-medium text-indigo-300 hover:text-indigo-200 cursor-pointer"
                      >
                        Auto-fill equal
                      </button>
                    )}
                </div>
                <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-white/[0.06] border border-white/12">
                  {SPLIT_TYPES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => handleSwitchSplitType(st.id)}
                      className={`min-h-[38px] rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        splitType === st.id
                          ? 'bg-indigo-500 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Participants split table with Select All / Clear All + Guest Toggle */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-300">
                    <span>Participants ({selectedMemberIds.length}/{activeGroup.memberIds.length})</span>
                    <button
                      type="button"
                      onClick={handleSelectAll}
                      className="text-[11px] text-indigo-300 hover:text-indigo-200 font-medium cursor-pointer"
                    >
                      Select All
                    </button>
                    <span className="text-slate-600">·</span>
                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="text-[11px] text-slate-400 hover:text-slate-200 font-medium cursor-pointer"
                    >
                      Clear All
                    </button>
                  </div>

                  {splitPreview.valid && hasPositiveAmount ? (
                    <span className="text-emerald-300 font-medium font-mono-num">
                      Balanced · {formatINR(amountNum)}
                    </span>
                  ) : (
                    <span className="text-amber-300">{splitPreview.error}</span>
                  )}
                </div>

                <div className="divide-y divide-white/10 rounded-2xl bg-white/[0.04] border border-white/12 px-3">
                  {activeGroup.memberIds.map((uid) => {
                    const member = getUserById(uid);
                    const checked = selectedMemberIds.includes(uid);
                    const computedShare =
                      splitPreview.splits.find((s) => s.userId === uid)?.amount ?? 0;

                    return (
                      <div
                        key={uid}
                        className="py-2.5 flex items-center justify-between gap-2.5 min-h-[48px]"
                      >
                        <label className="flex items-center gap-2.5 text-sm text-slate-100 cursor-pointer min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleParticipant(uid)}
                            className="h-4 w-4 rounded accent-indigo-500 shrink-0"
                          />
                          <span className="truncate">
                            {member?.name ?? uid}
                            {uid === currentUser.id ? ' (You)' : ''}
                            {member?.isGuest ? ' · Guest' : ''}
                          </span>
                        </label>

                        {!checked && (
                          <span className="text-xs font-mono-num text-slate-500 shrink-0">₹0</span>
                        )}

                        {checked && splitType === 'equal' && (
                          <span className="text-xs font-mono-num font-semibold text-emerald-300 shrink-0">
                            {hasPositiveAmount ? formatINR(computedShare) : '₹0'}
                          </span>
                        )}

                        {checked && splitType === 'exact' && (
                          <div className="flex items-center gap-2 shrink-0">
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label={`Exact amount for ${member?.name ?? uid}`}
                              value={exactValues[uid] ?? ''}
                              onChange={(e) => {
                                setExactValues((prev) => ({ ...prev, [uid]: e.target.value }));
                                if (formError) setFormError(null);
                              }}
                              placeholder="₹0"
                              className="glass-input w-24 min-h-[36px] rounded-lg px-2.5 text-xs font-mono-num text-right"
                            />
                            <span className="text-xs font-mono-num text-emerald-300 w-16 text-right">
                              {formatINR(computedShare)}
                            </span>
                          </div>
                        )}

                        {checked && splitType === 'percentage' && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label={`Percentage for ${member?.name ?? uid}`}
                              value={percentValues[uid] ?? ''}
                              onChange={(e) => {
                                setPercentValues((prev) => ({ ...prev, [uid]: e.target.value }));
                                if (formError) setFormError(null);
                              }}
                              className="glass-input w-16 min-h-[36px] rounded-lg px-2 text-xs font-mono-num text-right"
                            />
                            <span className="text-xs text-slate-400">%</span>
                            <span className="text-xs font-mono-num text-emerald-300 w-16 text-right">
                              {hasPositiveAmount ? formatINR(computedShare) : '₹0'}
                            </span>
                          </div>
                        )}

                        {checked && splitType === 'shares' && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label={`Shares for ${member?.name ?? uid}`}
                              value={shareValues[uid] ?? '1'}
                              onChange={(e) => {
                                setShareValues((prev) => ({ ...prev, [uid]: e.target.value }));
                                if (formError) setFormError(null);
                              }}
                              className="glass-input w-16 min-h-[36px] rounded-lg px-2 text-xs font-mono-num text-right"
                            />
                            <span className="text-xs font-mono-num text-emerald-300 w-16 text-right">
                              {hasPositiveAmount ? formatINR(computedShare) : '₹0'}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Optional Temporary / Guest Member Toggle */}
                <div>
                  <button
                    type="button"
                    onClick={() => setShowGuestForm((v) => !v)}
                    className="text-xs font-medium text-emerald-300 hover:text-emerald-200 flex items-center gap-1.5 cursor-pointer py-1"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>
                      {showGuestForm
                        ? 'Hide temporary / guest participant'
                        : '+ Add temporary / guest member to split'}
                    </span>
                  </button>

                  {showGuestForm && (
                    <div className="mt-2 p-3 rounded-2xl bg-white/[0.045] border border-white/12 grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder="Guest name (e.g. Vikram)"
                        aria-label="Guest member name"
                        className="sm:col-span-5 glass-input min-h-[38px] rounded-xl px-3 text-xs"
                      />
                      <input
                        type="text"
                        value={guestUpi}
                        onChange={(e) => setGuestUpi(e.target.value)}
                        placeholder="UPI ID (optional)"
                        aria-label="Guest member UPI ID"
                        className="sm:col-span-4 glass-input min-h-[38px] rounded-xl px-3 text-xs font-mono-num"
                      />
                      <button
                        type="button"
                        onClick={handleAddGuestMember}
                        disabled={!guestName.trim()}
                        className="sm:col-span-3 min-h-[38px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-xs font-semibold text-slate-950 cursor-pointer"
                      >
                        Add Guest
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="exp-notes" className="block text-xs font-medium text-slate-300 mb-1.5">
              Notes (Optional)
            </label>
            <input
              id="exp-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Receipt note, venue, or UPI ref"
              className="glass-input w-full min-h-[42px] rounded-xl px-3.5 text-sm"
            />
          </div>

          {formError && (
            <p role="alert" className="text-xs text-rose-300 bg-rose-500/15 border border-rose-400/30 rounded-xl px-3.5 py-2.5">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-between gap-3 pt-2">
            {editingExpense ? (
              <button
                type="button"
                onClick={() => {
                  deleteExpense(editingExpense.id);
                  onClose();
                }}
                className="min-h-[44px] px-3.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-200 text-sm font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                <span>Delete</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="glass-interactive min-h-[44px] px-4 rounded-xl text-sm font-medium text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 hover:brightness-110 text-sm font-semibold text-white cursor-pointer"
              >
                {editingExpense ? 'Save Changes' : 'Save Expense'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
