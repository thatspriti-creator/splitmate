import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ScanText, Sparkles, X } from 'lucide-react';
import { useSplitMate } from '../context/SplitMateContext';
import { formatINR, formatShortDate, formatTimeAgo } from '../lib/analytics';
import { parseBankSms, SAMPLE_BANK_SMS } from '../lib/smsParser';
import { EXPENSE_CATEGORIES, type ExpenseCategory, type PaymentMode } from '../types/models';

interface SmsDetectorContentProps {
  compact?: boolean;
  onSaved?: () => void;
}

export const SmsDetectorContent: React.FC<SmsDetectorContentProps> = ({
  compact = false,
  onSaved,
}) => {
  const { state, currentUser, saveSmsDetectionAsExpense } = useSplitMate();

  const userGroups = useMemo(
    () =>
      currentUser
        ? state.groups.filter((g) => g.memberIds.includes(currentUser.id))
        : [],
    [currentUser, state.groups]
  );

  const [rawSms, setRawSms] = useState(SAMPLE_BANK_SMS[0].text);
  const [merchantOverride, setMerchantOverride] = useState('');
  const [amountOverride, setAmountOverride] = useState('');
  const [categoryOverride, setCategoryOverride] = useState<ExpenseCategory>('Food & Dining');
  const [modeOverride, setModeOverride] = useState<PaymentMode>('UPI');
  const [dateOverride, setDateOverride] = useState('2026-12-07');
  const [accountLabelOverride, setAccountLabelOverride] = useState('');
  const [scope, setScope] = useState<'personal' | 'group'>('personal');
  const [groupId, setGroupId] = useState<string>(userGroups[0]?.id ?? '');
  const [error, setError] = useState<string | null>(null);

  const parsed = useMemo(
    () => parseBankSms(rawSms, '2026-12-08', state.preferences.customSmsRules),
    [rawSms, state.preferences.customSmsRules]
  );

  useEffect(() => {
    setMerchantOverride(parsed.merchant);
    setAmountOverride(parsed.amount !== null ? String(parsed.amount) : '');
    setCategoryOverride(parsed.suggestedCategory);
    setModeOverride(parsed.paymentMode);
    setDateOverride(parsed.date);
    setAccountLabelOverride(parsed.accountLabel ?? '');
    setError(null);
  }, [parsed]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const amountNum = Number(amountOverride);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setError('Enter or detect a valid INR amount before saving.');
      return;
    }
    if (!merchantOverride.trim()) {
      setError('Enter a merchant or recipient name.');
      return;
    }
    if (scope === 'group' && !groupId) {
      setError('Select a group to split this transaction.');
      return;
    }

    const res = saveSmsDetectionAsExpense({
      rawSms,
      amount: amountNum,
      merchant: merchantOverride.trim(),
      paymentMode: modeOverride,
      date: dateOverride,
      category: categoryOverride,
      accountHint: parsed.accountHint,
      upiHandle: parsed.upiHandle,
      accountLabel: accountLabelOverride.trim() || parsed.accountLabel,
      referenceId: parsed.referenceId,
      scope,
      groupId: scope === 'group' ? groupId : undefined,
    });

    if (!res.ok) {
      setError(res.error ?? 'Could not save SMS transaction.');
      return;
    }

    onSaved?.();
  };

  return (
    <div className="space-y-6">
      {!compact && (
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h1 className="text-2xl font-display font-bold text-white">Smart Bank SMS Detector</h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
              Parse Indian bank, card, and UPI SMS alerts — including masked account &amp; UPI handles — and log in one tap
            </p>
          </div>
          {!state.preferences.autoDetectSmsSimulation && (
            <span className="text-xs text-amber-300">
              Auto-detect simulation paused in Settings · Manual paste active
            </span>
          )}
        </div>
      )}

      <div className={`grid grid-cols-1 ${compact ? '' : 'xl:grid-cols-12'} gap-6 items-start`}>
        {/* Left: Sample presets + Paste box */}
        <section className={`${compact ? '' : 'xl:col-span-6 glass-panel rounded-3xl p-5 sm:p-6'} space-y-4`}>
          <div className="space-y-2">
            <h2 className="font-display text-sm font-semibold text-white">
              1. Pick a Sample Bank / UPI SMS or Paste Alert
            </h2>
            <div className="flex flex-wrap gap-2">
              {SAMPLE_BANK_SMS.map((sample) => {
                const selected = rawSms.trim() === sample.text.trim();
                return (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => setRawSms(sample.text)}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      selected
                        ? 'bg-indigo-500 text-white shadow-sm'
                        : 'glass-interactive text-slate-200'
                    }`}
                  >
                    {sample.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sms-paste-box" className="block text-xs font-medium text-slate-300">
              Bank / UPI SMS Text
            </label>
            <textarea
              id="sms-paste-box"
              rows={4}
              value={rawSms}
              onChange={(e) => setRawSms(e.target.value)}
              placeholder="Paste any INR debit, UPI, credit card, or NetBanking SMS alert..."
              className="glass-input w-full rounded-2xl p-3.5 text-sm leading-relaxed font-mono-num"
            />
          </div>

          {!compact && state.smsRecords.length > 0 && (
            <div className="pt-4 border-t border-white/12 space-y-3">
              <h3 className="font-display text-sm font-semibold text-white">
                Recently Parsed SMS ({state.smsRecords.length})
              </h3>
              <ul className="divide-y divide-white/10">
                {state.smsRecords.slice(0, 5).map((rec) => (
                  <li key={rec.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">{rec.merchant}</p>
                      <p className="text-xs text-slate-400 truncate">
                        {rec.paymentMode}
                        {rec.accountLabel ? ` · ${rec.accountLabel}` : rec.accountHint ? ` · Acct ${rec.accountHint}` : ''}
                        {' · '}
                        {rec.suggestedCategory} · {rec.scope === 'group' ? 'Group' : 'Personal'} ·{' '}
                        {formatTimeAgo(rec.detectedAt)}
                      </p>
                    </div>
                    <span className="text-sm font-mono-num font-bold text-emerald-300 shrink-0">
                      {formatINR(rec.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Right: Auto-parsed structured preview & One-click Save */}
        <section className={`${compact ? '' : 'xl:col-span-6 glass-panel rounded-3xl p-5 sm:p-6'} space-y-4`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-white flex items-center gap-2">
              <ScanText className="h-4 w-4 text-emerald-300" />
              <span>2. Auto-Parsed Transaction Details</span>
            </h2>
            <span
              className={`text-xs font-medium ${
                parsed.confidence === 'high'
                  ? 'text-emerald-300'
                  : parsed.confidence === 'medium'
                    ? 'text-amber-300'
                    : 'text-rose-300'
              }`}
            >
              {parsed.confidence === 'high'
                ? 'High match'
                : parsed.confidence === 'medium'
                  ? 'Partial match'
                  : 'Check fields'}
            </span>
          </div>

          {/* Highlighted Parsed Summary Banner */}
          <div className="rounded-2xl bg-white/[0.06] border border-white/15 p-4 flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs text-slate-300 font-mono-num truncate">
                {modeOverride}
                {accountLabelOverride
                  ? ` · ${accountLabelOverride}`
                  : parsed.accountHint
                    ? ` · Acct ${parsed.accountHint}`
                    : ''}
              </p>
              <p className="text-base font-display font-bold text-white truncate">
                {merchantOverride || 'Unknown Merchant'}
              </p>
              <p className="text-xs text-indigo-300 truncate">
                {categoryOverride} · {formatShortDate(dateOverride)}
                {parsed.referenceId ? ` · Ref ${parsed.referenceId}` : ''}
              </p>
            </div>
            <p className="text-2xl font-display font-bold text-emerald-300 font-mono-num shrink-0">
              {Number(amountOverride) > 0 ? formatINR(Number(amountOverride)) : '₹0'}
            </p>
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="sms-amount" className="block text-xs font-medium text-slate-300 mb-1">
                  Amount (₹ INR)
                </label>
                <input
                  id="sms-amount"
                  type="number"
                  step="0.01"
                  required
                  value={amountOverride}
                  onChange={(e) => setAmountOverride(e.target.value)}
                  className="glass-input w-full min-h-[42px] rounded-xl px-3 text-sm font-mono-num"
                />
              </div>

              <div>
                <label htmlFor="sms-merchant" className="block text-xs font-medium text-slate-300 mb-1">
                  Merchant / Recipient
                </label>
                <input
                  id="sms-merchant"
                  type="text"
                  required
                  value={merchantOverride}
                  onChange={(e) => setMerchantOverride(e.target.value)}
                  className="glass-input w-full min-h-[42px] rounded-xl px-3 text-sm"
                />
              </div>

              <div>
                <label htmlFor="sms-mode" className="block text-xs font-medium text-slate-300 mb-1">
                  Payment Mode
                </label>
                <select
                  id="sms-mode"
                  value={modeOverride}
                  onChange={(e) => setModeOverride(e.target.value as PaymentMode)}
                  className="glass-input w-full min-h-[42px] rounded-xl px-3 text-sm"
                >
                  <option value="UPI" className="bg-slate-900 text-white">UPI</option>
                  <option value="Card" className="bg-slate-900 text-white">Card</option>
                  <option value="Bank" className="bg-slate-900 text-white">Bank</option>
                  <option value="Cash" className="bg-slate-900 text-white">Cash</option>
                </select>
              </div>

              <div>
                <label htmlFor="sms-date" className="block text-xs font-medium text-slate-300 mb-1">
                  Date
                </label>
                <input
                  id="sms-date"
                  type="date"
                  value={dateOverride}
                  onChange={(e) => setDateOverride(e.target.value)}
                  className="glass-input w-full min-h-[42px] rounded-xl px-3 text-sm font-mono-num"
                />
              </div>

              <div>
                <label htmlFor="sms-account-label" className="block text-xs font-medium text-slate-300 mb-1">
                  Account / Card / UPI Handle
                </label>
                <input
                  id="sms-account-label"
                  type="text"
                  value={accountLabelOverride}
                  onChange={(e) => setAccountLabelOverride(e.target.value)}
                  placeholder="e.g. Acct XX4821 · handle@okhdfcbank"
                  className="glass-input w-full min-h-[42px] rounded-xl px-3 text-sm font-mono-num"
                />
              </div>

              <div>
                <label htmlFor="sms-category" className="block text-xs font-medium text-slate-300 mb-1">
                  Suggested Category
                </label>
                <select
                  id="sms-category"
                  value={categoryOverride}
                  onChange={(e) => setCategoryOverride(e.target.value as ExpenseCategory)}
                  className="glass-input w-full min-h-[42px] rounded-xl px-3 text-sm"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c} className="bg-slate-900 text-white">
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Tag as Personal or Group Expense */}
            <div className="space-y-2.5 pt-2 border-t border-white/12">
              <span className="block text-xs font-medium text-slate-300">
                Save As Personal or Group Expense
              </span>
              <div className="grid grid-cols-2 p-1 rounded-xl bg-white/[0.06] border border-white/12">
                <button
                  type="button"
                  onClick={() => setScope('personal')}
                  className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                    scope === 'personal' ? 'bg-indigo-500 text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Personal Expense
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScope('group');
                    if (!groupId && userGroups[0]) setGroupId(userGroups[0].id);
                  }}
                  disabled={userGroups.length === 0}
                  className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                    scope === 'group' ? 'bg-indigo-500 text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Split in Group
                </button>
              </div>

              {scope === 'group' && (
                <div>
                  <label htmlFor="sms-group-select" className="block text-xs font-medium text-slate-300 mb-1">
                    Select Group (splits equally among members)
                  </label>
                  <select
                    id="sms-group-select"
                    value={groupId}
                    onChange={(e) => setGroupId(e.target.value)}
                    className="glass-input w-full min-h-[42px] rounded-xl px-3 text-sm"
                  >
                    {userGroups.map((g) => (
                      <option key={g.id} value={g.id} className="bg-slate-900 text-white">
                        {g.name} ({g.memberIds.length} members)
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {error && (
              <p role="alert" className="text-xs text-rose-300 bg-rose-500/15 border border-rose-400/30 rounded-xl px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 active:scale-[0.99] transition-all text-sm font-semibold text-slate-950 flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Save Detected Transaction</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};

export const SmsDetectorModal: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sms-modal-heading"
    >
      <div className="glass-panel glass-chrome w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[92vh] overflow-y-auto space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            <h2 id="sms-modal-heading" className="font-display text-lg font-bold text-white">
              Smart Bank SMS Detector
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close SMS detector dialog"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <SmsDetectorContent compact onSaved={onClose} />
      </div>
    </div>
  );
};
