import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Download,
  FileJson,
  Info,
  LogOut,
  Monitor,
  Plus,
  RotateCcw,
  ScanText,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { useSplitMate } from '../context/SplitMateContext';
import { exportExpensesToCsv, formatINR } from '../lib/analytics';
import { EXPENSE_CATEGORIES, type ExpenseCategory } from '../types/models';

export const SettingsView: React.FC = () => {
  const {
    state,
    currentUser,
    isGroupAdmin,
    setActiveTab,
    updateProfile,
    updatePreferences,
    addCustomSmsRule,
    deleteCustomSmsRule,
    loginAsDemo,
    logout,
    toggleMobilePreviewMode,
    resetDemoData,
    notify,
  } = useSplitMate();

  const [name, setName] = useState(currentUser?.name ?? '');
  const [upiId, setUpiId] = useState(currentUser?.upiId ?? '');
  const [phone, setPhone] = useState(currentUser?.phone ?? '');
  const [budgetStr, setBudgetStr] = useState(
    String(state.preferences.monthlyBudgetThreshold)
  );
  const [newRuleKeyword, setNewRuleKeyword] = useState('');
  const [newRuleCategory, setNewRuleCategory] =
    useState<ExpenseCategory>('Food & Dining');
  const [confirmReset, setConfirmReset] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUser) return;
    setName(currentUser.name);
    setUpiId(currentUser.upiId);
    setPhone(currentUser.phone ?? '');
  }, [currentUser]);

  useEffect(() => {
    setBudgetStr(String(state.preferences.monthlyBudgetThreshold));
  }, [state.preferences.monthlyBudgetThreshold]);

  // Extract unique detected masked accounts / cards / UPI labels from saved SMS detections
  const detectedAccountLabels = useMemo(() => {
    const map = new Map<string, { label: string; mode: string; count: number }>();
    for (const rec of state.smsRecords) {
      const label =
        rec.accountLabel ||
        (rec.accountHint ? `Acct ${rec.accountHint}` : rec.paymentMode);
      const existing = map.get(label);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(label, { label, mode: rec.paymentMode, count: 1 });
      }
    }
    return Array.from(map.values());
  }, [state.smsRecords]);

  if (!currentUser) return null;

  const handleProfileSave = (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    const res = updateProfile({ name, upiId, phone });
    if (!res.ok) {
      setProfileError(res.error ?? 'Please enter a valid name and UPI ID.');
    }
  };

  const handleBudgetSave = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(budgetStr);
    if (!Number.isFinite(num) || num < 500) {
      notify('Enter a monthly budget threshold of at least ₹500', 'warning');
      return;
    }
    updatePreferences({ monthlyBudgetThreshold: Math.round(num) });
    notify(`Monthly budget threshold set to ${formatINR(Math.round(num))}`, 'success');
  };

  const handleAddSmsRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRuleKeyword.trim()) return;
    addCustomSmsRule(newRuleKeyword, newRuleCategory);
    setNewRuleKeyword('');
  };

  const handleExportCsv = () => {
    const csv = exportExpensesToCsv(state.expenses, state.users, state.groups);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `splitmate-history-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('CSV history exported', 'success');
  };

  const handleExportJson = () => {
    const payload = {
      app: 'SplitMate',
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      currency: 'INR',
      groups: state.groups,
      expenses: state.expenses,
      settlements: state.settlements,
      messages: state.messages,
      smsRecords: state.smsRecords,
      preferences: state.preferences,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `splitmate-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('JSON backup exported', 'success');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-white">Settings &amp; About</h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
          Account &amp; authorization, Smart SMS rules, budget alerts, data export, and app overview
        </p>
      </div>

      {/* Section 1: About App */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/12">
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-emerald-400 flex items-center justify-center shadow-lg shadow-indigo-900/40 shrink-0">
              <Wallet className="h-6 w-6 text-white" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-bold text-white">About SplitMate</h2>
                <span className="text-xs font-mono-num text-emerald-300">v1.0.0</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300">
                Track Expenses. Split Bills. Stay Connected.
              </p>
            </div>
          </div>

          <div className="text-xs text-slate-300 sm:text-right space-y-0.5">
            <p className="font-medium text-white">Web SPA + Capacitor Android Ready</p>
            <p className="font-mono-num text-slate-400">com.splitmate.app · ₹ INR Default</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-white/[0.045] border border-white/12 p-4 space-y-1.5">
            <p className="text-xs font-semibold text-indigo-300 flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5" />
              <span>Project Summary</span>
            </p>
            <p className="text-xs text-slate-300 leading-relaxed">
              SplitMate combines personal expense tracking, multi-member bill splitting (Equal, Exact, Percentage, Shares), real-time group trip chat with chat-to-split logging, per-member split breakdowns, and one-tap UPI settlement in a Multi-Color Liquid Glass interface.
            </p>
          </div>

          <div className="rounded-2xl bg-white/[0.045] border border-white/12 p-4 space-y-1.5">
            <p className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
              <ScanText className="h-3.5 w-3.5" />
              <span>How Bank / UPI SMS Detection Works</span>
            </p>
            <p className="text-xs text-slate-300 leading-relaxed">
              <strong>Android APK (Capacitor):</strong> Reads incoming bank/UPI debit SMS alerts on-device with user permission to auto-extract amount, merchant, masked account/card/UPI handle, and category.{' '}
              <strong>Web Browser Demo:</strong> Uses one-tap realistic Indian bank SMS samples and a custom SMS paste box with the exact same local parsing engine—zero raw SMS text leaves your device.
            </p>
          </div>
        </div>
      </section>

      {/* Section 2: Account & Authorization */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-6 glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Account &amp; Authorization
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Profile details, UPI handle, role permissions, and demo account switching
              </p>
            </div>
            <span className="text-xs font-semibold text-indigo-200 flex items-center gap-1.5 shrink-0">
              {isGroupAdmin ? (
                <ShieldCheck className="h-4 w-4 text-indigo-300" />
              ) : (
                <UserCheck className="h-4 w-4 text-emerald-300" />
              )}
              <span>{isGroupAdmin ? 'Group Admin' : 'Member'}</span>
            </span>
          </div>

          <form onSubmit={handleProfileSave} className="space-y-3.5">
            <div>
              <label htmlFor="set-name" className="block text-xs font-medium text-slate-300 mb-1">
                Display Name
              </label>
              <input
                id="set-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="glass-input w-full min-h-[44px] rounded-xl px-3.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="set-upi" className="block text-xs font-medium text-slate-300 mb-1">
                  Default UPI ID (₹ INR)
                </label>
                <input
                  id="set-upi"
                  type="text"
                  required
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  className="glass-input w-full min-h-[44px] rounded-xl px-3.5 text-sm font-mono-num"
                />
              </div>

              <div>
                <label htmlFor="set-phone" className="block text-xs font-medium text-slate-300 mb-1">
                  Mobile Number
                </label>
                <input
                  id="set-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98450 00000"
                  className="glass-input w-full min-h-[44px] rounded-xl px-3.5 text-sm font-mono-num"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-400">Default Currency · ₹ INR</span>
                <button
                  type="button"
                  onClick={() => setActiveTab('profile')}
                  className="text-xs font-semibold text-indigo-300 hover:text-indigo-200 cursor-pointer"
                >
                  Open Full Profile →
                </button>
              </div>
              <button
                type="submit"
                className="min-h-[42px] px-5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-sm font-semibold text-white cursor-pointer"
              >
                Save Profile
              </button>
            </div>
            {profileError && (
              <p role="alert" className="text-xs text-rose-300 bg-rose-500/15 border border-rose-400/30 rounded-xl px-3 py-2">
                {profileError}
              </p>
            )}
          </form>

          <div className="pt-4 border-t border-white/12 space-y-3">
            <ul className="space-y-1.5 text-xs text-slate-300">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                <span>Add personal &amp; group expenses, parse Bank SMS, send chat messages</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isGroupAdmin ? 'text-emerald-300' : 'text-slate-500'
                  }`}
                />
                <span className={isGroupAdmin ? 'text-slate-200' : 'text-slate-500'}>
                  Create/edit/delete groups, manage members, and verify UPI settlements (Admin)
                </span>
              </li>
            </ul>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => loginAsDemo(isGroupAdmin ? 'member' : 'group_admin')}
                className="glass-interactive min-h-[42px] px-3.5 rounded-xl text-xs font-semibold text-white cursor-pointer"
              >
                Switch to {isGroupAdmin ? 'Demo Member' : 'Demo Group Admin'}
              </button>

              <button
                type="button"
                onClick={logout}
                className="glass-interactive min-h-[42px] px-3.5 rounded-xl text-xs font-semibold text-rose-200 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>

          {/* Adaptive Mobile / App View Toggle */}
          <div className="pt-4 border-t border-white/12 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">Adaptive Layout Mode</span>
              <span className="text-[11px] text-emerald-300">Capacitor Android Ready</span>
            </div>
            <div className="grid grid-cols-2 p-1 rounded-xl bg-white/[0.06] border border-white/12">
              <button
                type="button"
                onClick={() => toggleMobilePreviewMode(false)}
                className={`min-h-[40px] rounded-lg text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  !state.preferences.mobilePreviewMode
                    ? 'bg-indigo-500 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Monitor className="h-4 w-4" />
                <span>Desktop Web</span>
              </button>
              <button
                type="button"
                onClick={() => toggleMobilePreviewMode(true)}
                className={`min-h-[40px] rounded-lg text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  state.preferences.mobilePreviewMode
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Smartphone className="h-4 w-4" />
                <span>Mobile / App View</span>
              </button>
            </div>
          </div>
        </section>

        {/* Right Column: Section 3 (Smart SMS & Account Detection) + Section 4 (Data & Preferences) */}
        <div className="lg:col-span-6 space-y-6">
          {/* Section 3: Smart SMS & Account Detection */}
          <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  Smart SMS &amp; Account Detection
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Configure auto-detection simulation, custom keyword rules, and recognized accounts
                </p>
              </div>
              <ScanText className="h-5 w-5 text-emerald-300 shrink-0" />
            </div>

            {/* Auto-Detection Simulation Toggle */}
            <div className="rounded-2xl bg-white/[0.045] border border-white/12 p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-white">Auto-Detect SMS Simulation</p>
                <p className="text-xs text-slate-400">
                  Automatically classify incoming sample or pasted Indian bank / UPI SMS alerts
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={state.preferences.autoDetectSmsSimulation}
                onClick={() =>
                  updatePreferences({
                    autoDetectSmsSimulation: !state.preferences.autoDetectSmsSimulation,
                  })
                }
                className={`relative h-7 w-12 rounded-full transition-colors shrink-0 cursor-pointer ${
                  state.preferences.autoDetectSmsSimulation
                    ? 'bg-emerald-500'
                    : 'bg-white/20'
                }`}
              >
                <span
                  className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    state.preferences.autoDetectSmsSimulation
                      ? 'translate-x-6'
                      : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Custom Bank SMS Keyword Rules */}
            <div className="space-y-3">
              <p className="text-xs font-semibold text-slate-200">
                Custom Bank SMS Categorization Rules ({state.preferences.customSmsRules.length})
              </p>

              <form onSubmit={handleAddSmsRule} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={newRuleKeyword}
                  onChange={(e) => setNewRuleKeyword(e.target.value)}
                  placeholder="Keyword (e.g. Third Wave, Metro)"
                  aria-label="Custom SMS rule keyword"
                  className="sm:col-span-5 glass-input min-h-[40px] rounded-xl px-3 text-xs"
                />
                <select
                  value={newRuleCategory}
                  onChange={(e) => setNewRuleCategory(e.target.value as ExpenseCategory)}
                  aria-label="Custom SMS rule category"
                  className="sm:col-span-5 glass-input min-h-[40px] rounded-xl px-2.5 text-xs"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c} className="bg-slate-900 text-white">
                      {c}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="sm:col-span-2 min-h-[40px] px-3 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold text-white flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add</span>
                </button>
              </form>

              <ul className="divide-y divide-white/10 rounded-2xl bg-white/[0.035] border border-white/10 px-3">
                {state.preferences.customSmsRules.length === 0 ? (
                  <li className="py-3 text-xs text-slate-400">No custom rules yet.</li>
                ) : (
                  state.preferences.customSmsRules.map((rule) => (
                    <li
                      key={rule.id}
                      className="py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-mono-num text-white font-medium">
                          “{rule.keyword}”
                        </span>
                        <span className="text-slate-400"> → {rule.category}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteCustomSmsRule(rule.id)}
                        aria-label={`Delete SMS rule ${rule.keyword}`}
                        className="min-h-[32px] min-w-[32px] rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))
                )}
              </ul>
            </div>

            {/* Detected Account / Card / UPI Labels */}
            <div className="space-y-2 pt-2 border-t border-white/10">
              <p className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <CreditCard className="h-3.5 w-3.5 text-indigo-300" />
                <span>Detected Account, Card &amp; UPI Labels</span>
              </p>
              {detectedAccountLabels.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Parse a bank or UPI SMS to see detected masked account labels here.
                </p>
              ) : (
                <ul className="divide-y divide-white/10 rounded-2xl bg-white/[0.035] border border-white/10 px-3">
                  {detectedAccountLabels.map((item) => (
                    <li
                      key={item.label}
                      className="py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-mono-num text-slate-100 truncate">
                        {item.label}
                      </span>
                      <span className="text-slate-400 shrink-0">
                        {item.mode} · {item.count} alert{item.count > 1 ? 's' : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* Section 4: Data & Preferences */}
          <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  Data &amp; Preferences
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {state.expenses.length} expenses · {state.groups.length} groups ·{' '}
                  {state.messages.length} messages saved locally
                </p>
              </div>
              <SlidersHorizontal className="h-5 w-5 text-amber-300 shrink-0" />
            </div>

            <form onSubmit={handleBudgetSave} className="space-y-2">
              <label htmlFor="set-budget" className="block text-xs font-medium text-slate-300">
                Monthly Budget Alert Threshold (₹ INR)
              </label>
              <div className="flex items-center gap-2.5">
                <input
                  id="set-budget"
                  type="number"
                  min="500"
                  step="500"
                  value={budgetStr}
                  onChange={(e) => setBudgetStr(e.target.value)}
                  className="glass-input flex-1 min-h-[42px] rounded-xl px-3.5 text-sm font-mono-num"
                />
                <button
                  type="submit"
                  className="min-h-[42px] px-4 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold text-white cursor-pointer shrink-0"
                >
                  Update Budget
                </button>
              </div>
            </form>

            <div className="pt-3 border-t border-white/12 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="glass-interactive min-h-[42px] px-3.5 rounded-xl text-xs font-medium text-slate-100 flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-emerald-300" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="glass-interactive min-h-[42px] px-3.5 rounded-xl text-xs font-medium text-slate-100 flex items-center gap-1.5 cursor-pointer"
                >
                  <FileJson className="h-3.5 w-3.5 text-indigo-300" />
                  <span>Export JSON</span>
                </button>
              </div>

              {confirmReset ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="glass-interactive min-h-[40px] px-3 rounded-xl text-xs text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetDemoData();
                      setConfirmReset(false);
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-xs font-semibold text-white cursor-pointer"
                  >
                    Confirm Reset
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="glass-interactive min-h-[42px] px-3.5 rounded-xl text-xs font-medium text-rose-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Demo Data</span>
                </button>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
