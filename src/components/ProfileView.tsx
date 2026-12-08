import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  LogOut,
  Mail,
  Pencil,
  Phone,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useSplitMate } from '../context/SplitMateContext';
import { computeDashboardMetrics, formatINR } from '../lib/analytics';
import {
  resolveAvatarInitials,
  validateProfileInput,
  type ProfileUpdateInput,
} from '../lib/profileValidation';
import { calculateGroupBalances, roundCurrency } from '../lib/settlementEngine';
import { AVATAR_ACCENT_OPTIONS, type UserRole } from '../types/models';
import { UserAvatar } from './NavigationChrome';

export const ProfileView: React.FC = () => {
  const {
    state,
    currentUser,
    isGroupAdmin,
    setActiveTab,
    setSelectedGroupId,
    updateProfile,
    loginAsDemo,
    registerUser,
    logout,
    notify,
  } = useSplitMate();

  // Edit profile form state
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editUpi, setEditUpi] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editBudget, setEditBudget] = useState('');
  const [editInitials, setEditInitials] = useState('');
  const [editColor, setEditColor] = useState('#6366F1');
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof ProfileUpdateInput, string>>
  >({});
  const [saveBanner, setSaveBanner] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);

  // Create new account inline state
  const [showCreateAccount, setShowCreateAccount] = useState(false);
  const [newAccName, setNewAccName] = useState('');
  const [newAccEmail, setNewAccEmail] = useState('');
  const [newAccPassword, setNewAccPassword] = useState('');
  const [newAccUpi, setNewAccUpi] = useState('');
  const [newAccPhone, setNewAccPhone] = useState('');
  const [newAccRole, setNewAccRole] = useState<UserRole>('member');
  const [createAccError, setCreateAccError] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUser) return;
    setEditName(currentUser.name);
    setEditUpi(currentUser.upiId);
    setEditEmail(currentUser.email);
    setEditPhone(currentUser.phone ?? '');
    setEditBudget(String(state.preferences.monthlyBudgetThreshold));
    setEditInitials(currentUser.avatarInitials ?? '');
    setEditColor(currentUser.avatarColor);
    setFieldErrors({});
  }, [currentUser, state.preferences.monthlyBudgetThreshold]);

  const metrics = useMemo(() => {
    if (!currentUser) return null;
    return computeDashboardMetrics(
      currentUser.id,
      state.groups,
      state.expenses,
      state.settlements
    );
  }, [currentUser, state.groups, state.expenses, state.settlements]);

  const activeGroupsSummary = useMemo(() => {
    if (!currentUser) return [];
    return state.groups
      .filter((g) => g.memberIds.includes(currentUser.id))
      .map((group) => {
        const gExpenses = state.expenses.filter(
          (e) => e.scope === 'group' && e.groupId === group.id
        );
        const gSettlements = state.settlements.filter((s) => s.groupId === group.id);
        const balances = calculateGroupBalances(group.memberIds, gExpenses, gSettlements);
        const myNet = roundCurrency(balances[currentUser.id] ?? 0);
        const totalSpend = roundCurrency(
          gExpenses.reduce((acc, e) => acc + e.amount, 0)
        );
        const isAdmin =
          currentUser.role === 'group_admin' || group.adminIds.includes(currentUser.id);
        return {
          group,
          myNet,
          totalSpend,
          expenseCount: gExpenses.length,
          isAdmin,
        };
      });
  }, [currentUser, state.groups, state.expenses, state.settlements]);

  if (!currentUser || !metrics) return null;

  const budgetLimit = state.preferences.monthlyBudgetThreshold;
  const budgetRatio =
    budgetLimit > 0 ? Math.round((metrics.monthlyPersonalSpend / budgetLimit) * 100) : 0;
  const budgetPctClamped = Math.min(100, Math.max(0, budgetRatio));
  const netPositive = metrics.netBalance >= 0;

  const demoAdminUser = state.users.find((u) => u.id === 'u-admin');
  const demoMemberUser = state.users.find((u) => u.id === 'u-member');

  const openEditMode = () => {
    setEditName(currentUser.name);
    setEditUpi(currentUser.upiId);
    setEditEmail(currentUser.email);
    setEditPhone(currentUser.phone ?? '');
    setEditBudget(String(state.preferences.monthlyBudgetThreshold));
    setEditInitials(currentUser.avatarInitials ?? '');
    setEditColor(currentUser.avatarColor);
    setFieldErrors({});
    setSaveBanner(null);
    setIsEditing(true);
  };

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(currentUser.upiId);
      setCopiedUpi(true);
      notify(`Copied ${currentUser.upiId}`, 'success');
      window.setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      notify(`UPI ID: ${currentUser.upiId}`, 'info');
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedBudget = Number(editBudget);
    const payload: ProfileUpdateInput = {
      name: editName,
      upiId: editUpi,
      email: editEmail,
      phone: editPhone,
      monthlyBudgetLimit: Number.isFinite(parsedBudget) ? parsedBudget : NaN,
      avatarColor: editColor,
      avatarInitials: editInitials,
    };

    const previewCheck = validateProfileInput(payload);
    if (!previewCheck.valid) {
      setFieldErrors(previewCheck.errors);
      return;
    }

    const res = updateProfile(payload);
    if (!res.ok) {
      setFieldErrors(res.errors ?? { name: res.error });
      return;
    }

    setFieldErrors({});
    setIsEditing(false);
    setSaveBanner(
      'Profile saved. Your updated name, avatar, and UPI ID are now live across groups, expenses, chat, and UPI settlements.'
    );
  };

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    setCreateAccError(null);
    const res = registerUser({
      name: newAccName,
      email: newAccEmail,
      password: newAccPassword,
      upiId: newAccUpi,
      phone: newAccPhone,
      role: newAccRole,
    });
    if (!res.ok) {
      setCreateAccError(res.error ?? 'Unable to create account.');
      return;
    }
    setShowCreateAccount(false);
    setNewAccName('');
    setNewAccEmail('');
    setNewAccPassword('');
    setNewAccUpi('');
    setNewAccPhone('');
  };

  const livePreviewInitials = resolveAvatarInitials(
    editName || currentUser.name,
    editInitials
  );

  const memberSince = new Date(currentUser.createdAt).toLocaleDateString('en-IN', {
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-white">Your Profile</h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Personal identity, UPI payout handle, budget preferences, and session controls
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {!isEditing ? (
            <button
              type="button"
              onClick={openEditMode}
              className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 hover:brightness-110 text-sm font-semibold text-white flex items-center gap-2 shadow-lg shadow-indigo-500/25 cursor-pointer whitespace-nowrap"
            >
              <Pencil className="h-4 w-4" />
              <span>Edit Profile</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setIsEditing(false);
                setFieldErrors({});
              }}
              className="glass-interactive min-h-[42px] px-4 rounded-xl text-sm font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <X className="h-4 w-4" />
              <span>Close Editor</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className="glass-interactive min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <SlidersHorizontal className="h-4 w-4 text-slate-300" />
            <span>Settings</span>
          </button>
        </div>
      </div>

      {/* Save Confirmation Banner */}
      {saveBanner && (
        <div
          role="status"
          className="rounded-2xl bg-emerald-500/15 border border-emerald-400/35 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-emerald-200"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0" />
            <span>{saveBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveBanner(null)}
            aria-label="Dismiss save confirmation"
            className="text-emerald-200/70 hover:text-white p-1 cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Hero Profile Card */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6 relative overflow-hidden">
        <div
          className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full blur-3xl opacity-25"
          style={{ backgroundColor: currentUser.avatarColor }}
          aria-hidden="true"
        />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5 pb-5 border-b border-white/12">
          <div className="flex items-center gap-4 min-w-0">
            <UserAvatar
              name={currentUser.name}
              color={currentUser.avatarColor}
              initials={currentUser.avatarInitials}
              size="lg"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl sm:text-2xl font-bold text-white truncate">
                  {currentUser.name}
                </h2>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                    isGroupAdmin
                      ? 'bg-indigo-500/20 border-indigo-400/35 text-indigo-200'
                      : 'bg-emerald-500/20 border-emerald-400/35 text-emerald-200'
                  }`}
                >
                  {isGroupAdmin ? (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  ) : (
                    <UserCheck className="h-3.5 w-3.5" />
                  )}
                  <span>{isGroupAdmin ? 'Group Admin' : 'Member'}</span>
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 truncate">
                Member since {memberSince} · Default Currency: ₹ INR (Indian Rupee)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="rounded-2xl bg-white/[0.06] border border-white/14 px-3.5 py-2 flex items-center gap-2.5">
              <CreditCard className="h-4 w-4 text-emerald-300 shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-slate-400">
                  Saved UPI ID
                </p>
                <p className="text-xs sm:text-sm font-mono-num font-semibold text-white truncate">
                  {currentUser.upiId}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyUpi}
                aria-label="Copy saved UPI ID"
                className="min-h-[32px] min-w-[32px] rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
              >
                {copiedUpi ? (
                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Profile Detail Grid */}
        <div className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-5">
          <div className="rounded-2xl bg-white/[0.045] border border-white/12 p-3.5 space-y-1">
            <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-indigo-300" />
              <span>Email Address</span>
            </p>
            <p className="text-xs sm:text-sm font-medium text-white truncate">
              {currentUser.email || 'Not provided'}
            </p>
          </div>

          <div className="rounded-2xl bg-white/[0.045] border border-white/12 p-3.5 space-y-1">
            <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-violet-300" />
              <span>Phone Number</span>
            </p>
            <p className="text-xs sm:text-sm font-mono-num font-medium text-white truncate">
              {currentUser.phone || 'Not added yet'}
            </p>
          </div>

          <div className="rounded-2xl bg-white/[0.045] border border-white/12 p-3.5 space-y-1">
            <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <Wallet className="h-3.5 w-3.5 text-amber-300" />
              <span>Default Currency</span>
            </p>
            <p className="text-xs sm:text-sm font-semibold text-white">
              ₹ INR · Indian Rupee
            </p>
          </div>

          <div className="rounded-2xl bg-white/[0.045] border border-white/12 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Monthly Budget Limit</span>
              <span
                className={`font-mono-num font-semibold ${
                  budgetRatio > 100
                    ? 'text-rose-300'
                    : budgetRatio >= 80
                      ? 'text-amber-300'
                      : 'text-emerald-300'
                }`}
              >
                {budgetRatio}%
              </span>
            </div>
            <p className="text-xs sm:text-sm font-mono-num font-semibold text-white">
              {formatINR(metrics.monthlyPersonalSpend)}{' '}
              <span className="text-slate-400 font-normal">/ {formatINR(budgetLimit)}</span>
            </p>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  budgetRatio > 100
                    ? 'bg-gradient-to-r from-rose-500 to-orange-400'
                    : 'bg-gradient-to-r from-emerald-400 via-indigo-400 to-violet-400'
                }`}
                style={{ width: `${budgetPctClamped}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Edit Profile Form Panel (Collapsible) */}
      {isEditing && (
        <section
          aria-label="Edit profile form"
          className="glass-panel glass-chrome rounded-3xl p-5 sm:p-6 space-y-5 border border-indigo-400/30"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/12">
            <div>
              <h2 className="font-display text-lg font-bold text-white">Edit Profile</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Changes propagate immediately across all groups, expenses, chat, UPI links, and history
              </p>
            </div>

            {/* Live Avatar Preview */}
            <div className="flex items-center gap-3 rounded-2xl bg-white/[0.05] border border-white/12 px-3.5 py-2 self-start sm:self-auto">
              <UserAvatar
                name={editName || currentUser.name}
                color={editColor}
                initials={livePreviewInitials}
                size="md"
              />
              <div>
                <p className="text-xs font-semibold text-white">
                  {editName.trim() || currentUser.name}
                </p>
                <p className="text-[11px] text-slate-400">Live Avatar Preview</p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4" noValidate>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="prof-name"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Full Name *
                </label>
                <input
                  id="prof-name"
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => {
                    setEditName(e.target.value);
                    if (fieldErrors.name) {
                      setFieldErrors((prev) => ({ ...prev, name: undefined }));
                    }
                  }}
                  placeholder="e.g. Aarav Mehta"
                  className="glass-input w-full min-h-[44px] rounded-xl px-3.5 text-sm"
                />
                {fieldErrors.name && (
                  <p role="alert" className="text-xs text-rose-300 mt-1">
                    {fieldErrors.name}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="prof-upi"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  UPI ID (for receiving settlements) *
                </label>
                <input
                  id="prof-upi"
                  type="text"
                  required
                  value={editUpi}
                  onChange={(e) => {
                    setEditUpi(e.target.value);
                    if (fieldErrors.upiId) {
                      setFieldErrors((prev) => ({ ...prev, upiId: undefined }));
                    }
                  }}
                  placeholder="name@okhdfcbank"
                  className="glass-input w-full min-h-[44px] rounded-xl px-3.5 text-sm font-mono-num"
                />
                {fieldErrors.upiId && (
                  <p role="alert" className="text-xs text-rose-300 mt-1">
                    {fieldErrors.upiId}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="prof-email"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Email Address
                </label>
                <input
                  id="prof-email"
                  type="email"
                  value={editEmail}
                  onChange={(e) => {
                    setEditEmail(e.target.value);
                    if (fieldErrors.email) {
                      setFieldErrors((prev) => ({ ...prev, email: undefined }));
                    }
                  }}
                  placeholder="you@splitmate.in"
                  className="glass-input w-full min-h-[44px] rounded-xl px-3.5 text-sm"
                />
                {fieldErrors.email && (
                  <p role="alert" className="text-xs text-rose-300 mt-1">
                    {fieldErrors.email}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="prof-phone"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Phone Number (Optional)
                </label>
                <input
                  id="prof-phone"
                  type="tel"
                  value={editPhone}
                  onChange={(e) => {
                    setEditPhone(e.target.value);
                    if (fieldErrors.phone) {
                      setFieldErrors((prev) => ({ ...prev, phone: undefined }));
                    }
                  }}
                  placeholder="+91 98450 00000"
                  className="glass-input w-full min-h-[44px] rounded-xl px-3.5 text-sm font-mono-num"
                />
                {fieldErrors.phone && (
                  <p role="alert" className="text-xs text-rose-300 mt-1">
                    {fieldErrors.phone}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="prof-budget"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Monthly Budget Limit (₹ INR)
                </label>
                <input
                  id="prof-budget"
                  type="number"
                  min="500"
                  step="500"
                  value={editBudget}
                  onChange={(e) => {
                    setEditBudget(e.target.value);
                    if (fieldErrors.monthlyBudgetLimit) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        monthlyBudgetLimit: undefined,
                      }));
                    }
                  }}
                  className="glass-input w-full min-h-[44px] rounded-xl px-3.5 text-sm font-mono-num"
                />
                {fieldErrors.monthlyBudgetLimit && (
                  <p role="alert" className="text-xs text-rose-300 mt-1">
                    {fieldErrors.monthlyBudgetLimit}
                  </p>
                )}
              </div>
            </div>

            {/* Avatar Customization */}
            <div className="rounded-2xl bg-white/[0.045] border border-white/12 p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                <div className="sm:col-span-4">
                  <label
                    htmlFor="prof-initials"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Avatar Initials (Optional, 1–2 chars)
                  </label>
                  <input
                    id="prof-initials"
                    type="text"
                    maxLength={2}
                    value={editInitials}
                    onChange={(e) =>
                      setEditInitials(
                        e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 2)
                      )
                    }
                    placeholder={resolveAvatarInitials(editName || currentUser.name)}
                    className="glass-input w-full min-h-[42px] rounded-xl px-3.5 text-sm font-display font-bold uppercase tracking-wider"
                  />
                </div>

                <div className="sm:col-span-8">
                  <span className="block text-xs font-medium text-slate-300 mb-2">
                    Avatar Accent Color
                  </span>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {AVATAR_ACCENT_OPTIONS.map((opt) => {
                      const selected =
                        editColor.toLowerCase() === opt.hex.toLowerCase();
                      return (
                        <button
                          key={opt.hex}
                          type="button"
                          onClick={() => setEditColor(opt.hex)}
                          aria-label={`Select ${opt.label} accent color`}
                          aria-pressed={selected}
                          title={opt.label}
                          className={`h-9 w-9 rounded-full flex items-center justify-center transition-transform cursor-pointer border-2 ${
                            selected
                              ? 'border-white scale-110 shadow-lg'
                              : 'border-white/25 hover:scale-105'
                          }`}
                          style={{ backgroundColor: opt.hex }}
                        >
                          {selected && <Check className="h-4 w-4 text-white" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setFieldErrors({});
                }}
                className="glass-interactive min-h-[44px] px-4 rounded-xl text-sm text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 hover:brightness-110 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 cursor-pointer"
              >
                Save Profile Changes
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Middle 2-Column Grid: Active Groups & Net Balance Overview + Account & Session Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Active Groups & Net Balance Overview */}
        <section className="lg:col-span-7 glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
                <Users className="h-4 w-4 text-indigo-300" />
                <span>Active Groups &amp; Net Balance</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Your live balance snapshot across {activeGroupsSummary.length} active{' '}
                {activeGroupsSummary.length === 1 ? 'group' : 'groups'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('groups')}
              className="text-xs font-medium text-indigo-300 hover:text-indigo-200 flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>All Groups</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* 3 Net Balance Mini-Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/25 p-3.5 space-y-1">
              <p className="text-[11px] text-emerald-200/80">You Are Owed</p>
              <p className="text-lg font-display font-bold font-mono-num text-emerald-300">
                {formatINR(metrics.youAreOwed)}
              </p>
            </div>

            <div className="rounded-2xl bg-rose-500/10 border border-rose-400/25 p-3.5 space-y-1">
              <p className="text-[11px] text-rose-200/80">You Owe</p>
              <p className="text-lg font-display font-bold font-mono-num text-rose-300">
                {formatINR(metrics.youOwe)}
              </p>
            </div>

            <div className="rounded-2xl bg-white/[0.06] border border-white/15 p-3.5 space-y-1">
              <p className="text-[11px] text-slate-300">Net Balance</p>
              <p
                className={`text-lg font-display font-bold font-mono-num ${
                  netPositive ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {netPositive ? '+' : '-'}
                {formatINR(Math.abs(metrics.netBalance))}
              </p>
            </div>
          </div>

          {/* Active Groups List */}
          <div className="space-y-2.5">
            {activeGroupsSummary.length === 0 ? (
              <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-5 text-center space-y-2">
                <p className="text-sm text-slate-300">You have not joined any groups yet.</p>
                <button
                  type="button"
                  onClick={() => setActiveTab('groups')}
                  className="text-xs font-semibold text-indigo-300 hover:text-indigo-200 cursor-pointer"
                >
                  Open Groups &amp; Join with Invite Code →
                </button>
              </div>
            ) : (
              activeGroupsSummary.map(({ group, myNet, totalSpend, expenseCount, isAdmin }) => (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => {
                    setSelectedGroupId(group.id);
                    setActiveTab('groups');
                  }}
                  className="w-full text-left rounded-2xl bg-white/[0.045] hover:bg-white/[0.08] border border-white/12 px-4 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-white truncate">
                        {group.name}
                      </p>
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/10 text-slate-300">
                        {isAdmin ? 'Admin' : 'Member'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {group.memberIds.length} members · {expenseCount} expenses · Total{' '}
                      <span className="font-mono-num text-slate-300">
                        {formatINR(totalSpend)}
                      </span>
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p
                      className={`text-xs sm:text-sm font-mono-num font-semibold ${
                        myNet > 0.01
                          ? 'text-emerald-300'
                          : myNet < -0.01
                            ? 'text-rose-300'
                            : 'text-slate-400'
                      }`}
                    >
                      {myNet > 0.01
                        ? `Owed ${formatINR(myNet)}`
                        : myNet < -0.01
                          ? `Owes ${formatINR(Math.abs(myNet))}`
                          : 'Settled'}
                    </p>
                    <p className="text-[11px] text-slate-400">Open group →</p>
                  </div>
                </button>
              ))
            )}
          </div>
        </section>

        {/* Right: Account & Session Controls */}
        <section className="lg:col-span-5 glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Account &amp; Session Controls
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Switch demo roles, register a new account, or sign out safely—your saved history stays persisted.
            </p>
          </div>

          {/* Switch Demo Account */}
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-slate-300">Switch Demo Account</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => loginAsDemo('group_admin', { keepTab: true })}
                className={`min-h-[54px] rounded-2xl px-3.5 py-2.5 text-left border transition-colors cursor-pointer ${
                  currentUser.id === 'u-admin'
                    ? 'bg-indigo-500/20 border-indigo-400/45 text-white'
                    : 'bg-white/[0.045] hover:bg-white/[0.08] border-white/12 text-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-indigo-300" />
                    <span>Group Admin</span>
                  </span>
                  {currentUser.id === 'u-admin' && (
                    <span className="text-[10px] font-semibold text-emerald-300">Active</span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 truncate mt-0.5">
                  {demoAdminUser?.name ?? 'Aarav Mehta'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => loginAsDemo('member', { keepTab: true })}
                className={`min-h-[54px] rounded-2xl px-3.5 py-2.5 text-left border transition-colors cursor-pointer ${
                  currentUser.id === 'u-member'
                    ? 'bg-emerald-500/20 border-emerald-400/45 text-white'
                    : 'bg-white/[0.045] hover:bg-white/[0.08] border-white/12 text-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5 text-emerald-300" />
                    <span>Member</span>
                  </span>
                  {currentUser.id === 'u-member' && (
                    <span className="text-[10px] font-semibold text-emerald-300">Active</span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 truncate mt-0.5">
                  {demoMemberUser?.name ?? 'Ananya Iyer'}
                </p>
              </button>
            </div>
          </div>

          {/* Create New Account */}
          <div className="pt-4 border-t border-white/12 space-y-3">
            <button
              type="button"
              onClick={() => {
                setShowCreateAccount((prev) => !prev);
                setCreateAccError(null);
              }}
              className="w-full glass-interactive min-h-[44px] rounded-xl px-4 text-xs sm:text-sm font-medium text-white flex items-center justify-between cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-emerald-300" />
                <span>Create New Account</span>
              </span>
              <span className="text-xs text-slate-400">
                {showCreateAccount ? 'Hide' : 'Expand'}
              </span>
            </button>

            {showCreateAccount && (
              <form
                onSubmit={handleCreateAccount}
                className="rounded-2xl bg-white/[0.045] border border-white/12 p-4 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    value={newAccName}
                    onChange={(e) => setNewAccName(e.target.value)}
                    placeholder="Full Name *"
                    aria-label="New account full name"
                    className="glass-input min-h-[40px] rounded-xl px-3 text-xs"
                  />
                  <input
                    type="email"
                    required
                    value={newAccEmail}
                    onChange={(e) => setNewAccEmail(e.target.value)}
                    placeholder="Email Address *"
                    aria-label="New account email"
                    className="glass-input min-h-[40px] rounded-xl px-3 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={newAccPassword}
                    onChange={(e) => setNewAccPassword(e.target.value)}
                    placeholder="Password (min 4 chars) *"
                    aria-label="New account password"
                    className="glass-input min-h-[40px] rounded-xl px-3 text-xs"
                  />
                  <input
                    type="text"
                    value={newAccUpi}
                    onChange={(e) => setNewAccUpi(e.target.value)}
                    placeholder="UPI ID (e.g. priya@okaxis)"
                    aria-label="New account UPI ID"
                    className="glass-input min-h-[40px] rounded-xl px-3 text-xs font-mono-num"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="tel"
                    value={newAccPhone}
                    onChange={(e) => setNewAccPhone(e.target.value)}
                    placeholder="Phone (optional)"
                    aria-label="New account phone"
                    className="glass-input min-h-[40px] rounded-xl px-3 text-xs font-mono-num"
                  />
                  <select
                    value={newAccRole}
                    onChange={(e) => setNewAccRole(e.target.value as UserRole)}
                    aria-label="New account role"
                    className="glass-input min-h-[40px] rounded-xl px-3 text-xs"
                  >
                    <option value="member" className="bg-slate-900 text-white">
                      Member
                    </option>
                    <option value="group_admin" className="bg-slate-900 text-white">
                      Group Admin
                    </option>
                  </select>
                </div>

                {createAccError && (
                  <p
                    role="alert"
                    className="text-xs text-rose-300 bg-rose-500/15 border border-rose-400/30 rounded-xl px-3 py-2"
                  >
                    {createAccError}
                  </p>
                )}

                <button
                  type="submit"
                  className="w-full min-h-[42px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs sm:text-sm font-semibold text-slate-950 cursor-pointer"
                >
                  Create &amp; Sign In
                </button>
              </form>
            )}
          </div>

          {/* Sign Out */}
          <div className="pt-4 border-t border-white/12 space-y-2.5">
            <button
              type="button"
              onClick={logout}
              className="w-full min-h-[44px] rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-sm font-semibold text-rose-200 flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
            <p className="text-[11px] text-slate-400 text-center">
              All groups, expenses, settlements, and SMS history stay safely saved unless you choose Reset Demo Data in Settings.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};
