import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Handshake,
  Link2,
  Lock,
  MessageSquareText,
  Pencil,
  Plus,
  QrCode,
  Receipt,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Target,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useSplitMate } from '../context/SplitMateContext';
import { formatINR, formatShortDate, formatTimeAgo } from '../lib/analytics';
import {
  calculateGroupBalances,
  calculateMemberBreakdown,
  extractChatExpenseHint,
  simplifyGroupDebts,
} from '../lib/settlementEngine';
import { suggestCategoryFromText } from '../lib/smsParser';
import {
  EXPENSE_CATEGORIES,
  type Expense,
  type ExpenseCategory,
  type Group,
  type User,
} from '../types/models';
import type { ExpenseModalPreset } from './ExpenseModal';
import { UserAvatar } from './NavigationChrome';
import { UpiSettlementModal } from './UpiSettlementModal';

export type GroupSubTab = 'expenses' | 'chat' | 'settlements' | 'members';

interface GroupsViewProps {
  initialSubTab?: GroupSubTab;
  onOpenAddExpense: (preset?: ExpenseModalPreset) => void;
  onEditExpense: (expense: Expense) => void;
}

export const GroupsView: React.FC<GroupsViewProps> = ({
  initialSubTab = 'expenses',
  onOpenAddExpense,
  onEditExpense,
}) => {
  const {
    state,
    currentUser,
    selectedGroupId,
    setSelectedGroupId,
    canManageGroup,
    canVerifySettlement,
    createMemberUser,
    updateMember,
    createGroup,
    updateGroup,
    deleteGroup,
    addMemberToGroup,
    removeMemberFromGroup,
    joinGroupByCode,
    sendGroupMessage,
    recordSettlement,
    setSettlementStatus,
    deleteSettlement,
    getUserById,
    notify,
  } = useSplitMate();

  const [subTab, setSubTab] = useState<GroupSubTab>(initialSubTab);
  const detailPanelRef = useRef<HTMLElement | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Create group form + on-the-spot new member creator
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [newGroupCategory, setNewGroupCategory] = useState<Group['category']>('Trip');
  const [newGroupBudgetCap, setNewGroupBudgetCap] = useState('');
  const [newGroupMembers, setNewGroupMembers] = useState<string[]>([]);
  const [cgNewMemberName, setCgNewMemberName] = useState('');
  const [cgNewMemberUpi, setCgNewMemberUpi] = useState('');
  const [cgNewMemberContact, setCgNewMemberContact] = useState('');

  // Join group form
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);

  // Group expense search & filter
  const [expenseSearch, setExpenseSearch] = useState('');
  const [memberFilter, setMemberFilter] = useState<string>('all');

  // Inline budget cap editor
  const [editingBudgetCap, setEditingBudgetCap] = useState(false);
  const [budgetCapDraft, setBudgetCapDraft] = useState('');

  // Chat composer
  const [chatText, setChatText] = useState('');
  const [isCalloutMode, setIsCalloutMode] = useState(false);
  const [calloutAmount, setCalloutAmount] = useState('');
  const [calloutCategory, setCalloutCategory] = useState<ExpenseCategory>('Food & Dining');
  const [calloutAlsoSplit, setCalloutAlsoSplit] = useState(true);

  // Quick manual settlement form (Settled / Pending with note)
  const [quickSettleKey, setQuickSettleKey] = useState<string | null>(null);
  const [quickSettleNote, setQuickSettleNote] = useState('Paid via UPI');

  // Member add, inline member edit & group edit
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberContact, setNewMemberContact] = useState('');
  const [newMemberUpi, setNewMemberUpi] = useState('');
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editMemberName, setEditMemberName] = useState('');
  const [editMemberUpi, setEditMemberUpi] = useState('');
  const [editMemberPhone, setEditMemberPhone] = useState('');
  const [editingGroupSettings, setEditingGroupSettings] = useState(false);
  const [editGroupName, setEditGroupName] = useState('');
  const [editGroupDesc, setEditGroupDesc] = useState('');
  const [editGroupBudgetCap, setEditGroupBudgetCap] = useState('');

  // UPI Modal state
  const [upiModalTransfer, setUpiModalTransfer] = useState<{
    fromUser: User;
    toUser: User;
    amount: number;
  } | null>(null);

  const visibleGroups = useMemo(() => {
    if (!currentUser) return [];
    return state.groups.filter((g) => g.memberIds.includes(currentUser.id));
  }, [currentUser, state.groups]);

  const activeGroup = useMemo(() => {
    return (
      visibleGroups.find((g) => g.id === selectedGroupId) ??
      visibleGroups[0] ??
      null
    );
  }, [visibleGroups, selectedGroupId]);

  const groupExpenses = useMemo(() => {
    if (!activeGroup) return [];
    return state.expenses
      .filter((e) => e.scope === 'group' && e.groupId === activeGroup.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [activeGroup, state.expenses]);

  const filteredGroupExpenses = useMemo(() => {
    const q = expenseSearch.trim().toLowerCase();
    return groupExpenses.filter((exp) => {
      if (memberFilter !== 'all') {
        if (memberFilter.startsWith('paid:')) {
          const uid = memberFilter.slice(5);
          if (exp.paidByUserId !== uid) return false;
        } else if (memberFilter.startsWith('member:')) {
          const uid = memberFilter.slice(7);
          const involved =
            exp.paidByUserId === uid || exp.splits.some((s) => s.userId === uid);
          if (!involved) return false;
        }
      }
      if (!q) return true;
      const payer = getUserById(exp.paidByUserId)?.name.toLowerCase() ?? '';
      const tagText = (exp.tags ?? []).join(' ').toLowerCase();
      return (
        exp.title.toLowerCase().includes(q) ||
        exp.category.toLowerCase().includes(q) ||
        (exp.notes ?? '').toLowerCase().includes(q) ||
        payer.includes(q) ||
        tagText.includes(q) ||
        String(exp.amount).includes(q)
      );
    });
  }, [groupExpenses, expenseSearch, memberFilter, getUserById]);

  const groupSettlements = useMemo(() => {
    if (!activeGroup) return [];
    return state.settlements
      .filter((s) => s.groupId === activeGroup.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [activeGroup, state.settlements]);

  const balances = useMemo(() => {
    if (!activeGroup) return {};
    return calculateGroupBalances(activeGroup.memberIds, groupExpenses, groupSettlements);
  }, [activeGroup, groupExpenses, groupSettlements]);

  const memberBreakdowns = useMemo(() => {
    if (!activeGroup) return [];
    return calculateMemberBreakdown(activeGroup.memberIds, groupExpenses, groupSettlements);
  }, [activeGroup, groupExpenses, groupSettlements]);

  const suggestedTransfers = useMemo(() => simplifyGroupDebts(balances), [balances]);

  // Combined chronological timeline for Group Chat (messages + group expenses)
  const chatTimeline = useMemo(() => {
    if (!activeGroup) return [];
    const msgs = state.messages
      .filter((m) => m.groupId === activeGroup.id)
      .map((m) => ({
        type: 'message' as const,
        id: m.id,
        createdAt: m.createdAt,
        message: m,
      }));

    // Include expenses that were not already posted as linked chat callouts
    const linkedIds = new Set(
      msgs.map((m) => m.message.linkedExpenseId).filter(Boolean)
    );
    const expItems = groupExpenses
      .filter((e) => !linkedIds.has(e.id))
      .map((e) => ({
        type: 'expense' as const,
        id: `timeline-${e.id}`,
        createdAt: e.createdAt,
        expense: e,
      }));

    return [...msgs, ...expItems].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  }, [activeGroup, state.messages, groupExpenses]);

  const isAdminOfActiveGroup = canManageGroup(activeGroup ?? undefined);

  const handleCopyInvite = async () => {
    if (!activeGroup) return;
    const inviteUrl = `${window.location.origin}/?join=${activeGroup.joinCode}`;
    const text = `Join "${activeGroup.name}" on SplitMate! Code: ${activeGroup.joinCode} · ${inviteUrl}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard fallback handled visually
    }
    setCopiedCode(true);
    notify(`Copied invite link & code ${activeGroup.joinCode}`, 'success');
    window.setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCreateGroupAddMember = () => {
    if (!cgNewMemberName.trim()) return;
    const contact = cgNewMemberContact.trim();
    const isEmail = contact.includes('@');
    const res = createMemberUser({
      name: cgNewMemberName.trim(),
      upiId: cgNewMemberUpi.trim() || undefined,
      email: isEmail ? contact : undefined,
      phone: !isEmail && contact ? contact : undefined,
    });
    if (res.ok && res.user) {
      const uid = res.user.id;
      setNewGroupMembers((prev) => (prev.includes(uid) ? prev : [...prev, uid]));
      setCgNewMemberName('');
      setCgNewMemberUpi('');
      setCgNewMemberContact('');
    } else if (res.error) {
      notify(res.error, 'warning');
    }
  };

  const handleCreateGroupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const capNum = Number(newGroupBudgetCap);
    const res = createGroup({
      name: newGroupName,
      description: newGroupDesc,
      category: newGroupCategory,
      accentColor: 'indigo',
      memberIds: newGroupMembers,
      budgetCap: Number.isFinite(capNum) && capNum > 0 ? capNum : undefined,
    });
    if (res.ok) {
      setShowCreateModal(false);
      setNewGroupName('');
      setNewGroupDesc('');
      setNewGroupBudgetCap('');
      setNewGroupMembers([]);
      setCgNewMemberName('');
      setCgNewMemberUpi('');
      setCgNewMemberContact('');
    } else if (res.error) {
      notify(res.error, 'warning');
    }
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    const res = joinGroupByCode(joinCodeInput);
    if (!res.ok) {
      setJoinError(res.error ?? 'Invalid code.');
      return;
    }
    setJoinCodeInput('');
    setShowJoinModal(false);
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup || !chatText.trim()) return;
    const amt = Number(calloutAmount);
    sendGroupMessage({
      groupId: activeGroup.id,
      text: chatText,
      kind: isCalloutMode && amt > 0 ? 'expense_callout' : 'text',
      calloutAmount: isCalloutMode && amt > 0 ? amt : undefined,
      calloutCategory: isCalloutMode ? calloutCategory : undefined,
      alsoAddExpense: isCalloutMode && amt > 0 && calloutAlsoSplit,
    });
    setChatText('');
    setCalloutAmount('');
    setIsCalloutMode(false);
  };

  const handleAddMemberSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup) return;
    const contact = newMemberContact.trim();
    const isEmail = contact.includes('@');
    const res = addMemberToGroup(activeGroup.id, {
      name: newMemberName,
      email: isEmail ? contact : undefined,
      phone: !isEmail && contact ? contact : undefined,
      upiId: newMemberUpi,
    });
    if (res.ok) {
      setNewMemberName('');
      setNewMemberContact('');
      setNewMemberUpi('');
    } else if (res.error) {
      notify(res.error, 'warning');
    }
  };

  const startEditMember = (member: User) => {
    setEditingMemberId(member.id);
    setEditMemberName(member.name);
    setEditMemberUpi(member.upiId);
    setEditMemberPhone(member.phone ?? '');
  };

  const handleSaveMemberEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMemberId) return;
    const res = updateMember(editingMemberId, {
      name: editMemberName,
      upiId: editMemberUpi,
      phone: editMemberPhone,
    });
    if (res.ok) {
      setEditingMemberId(null);
    } else if (res.error) {
      notify(res.error, 'warning');
    }
  };

  const startEditGroup = () => {
    if (!activeGroup) return;
    setEditGroupName(activeGroup.name);
    setEditGroupDesc(activeGroup.description);
    setEditGroupBudgetCap(activeGroup.budgetCap ? String(activeGroup.budgetCap) : '');
    setEditingGroupSettings(true);
  };

  const handleSaveGroupSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup) return;
    const capNum = Number(editGroupBudgetCap);
    const res = updateGroup(activeGroup.id, {
      name: editGroupName.trim() || activeGroup.name,
      description: editGroupDesc.trim(),
      budgetCap: Number.isFinite(capNum) && capNum > 0 ? Math.round(capNum) : undefined,
    });
    if (res.ok) setEditingGroupSettings(false);
  };

  const handleSaveInlineBudgetCap = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup) return;
    const capNum = Number(budgetCapDraft);
    const res = updateGroup(activeGroup.id, {
      budgetCap: Number.isFinite(capNum) && capNum > 0 ? Math.round(capNum) : undefined,
    });
    if (res.ok) setEditingBudgetCap(false);
  };

  if (!currentUser) return null;

  const totalGroupSpend = groupExpenses.reduce((acc, e) => acc + e.amount, 0);
  const nonMembers = activeGroup
    ? state.users.filter((u) => !activeGroup.memberIds.includes(u.id))
    : [];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-white">Groups &amp; Trip Chat</h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Split bills, coordinate in group chat, and settle balances over UPI
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setJoinError(null);
              setShowJoinModal(true);
            }}
            className="glass-interactive min-h-[44px] px-3.5 rounded-xl text-sm font-medium text-slate-100 flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Link2 className="h-4 w-4 text-emerald-300" />
            <span>Join via Code</span>
          </button>

          <button
            type="button"
            disabled={!canManageGroup()}
            onClick={() => setShowCreateModal(true)}
            title={
              canManageGroup()
                ? 'Create a new group'
                : 'Group Admin role required to create groups'
            }
            className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed text-sm font-semibold text-white flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            {canManageGroup() ? <Plus className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
            <span>New Group</span>
          </button>
        </div>
      </div>

      {/* Role notice for non-admin members */}
      {!canManageGroup() && (
        <div className="rounded-2xl bg-indigo-500/12 border border-indigo-400/25 px-4 py-3 text-xs text-indigo-200 flex items-center gap-2.5">
          <Lock className="h-4 w-4 shrink-0 text-indigo-300" />
          <span>
            Signed in as <strong>Member</strong> — you can add expenses, chat, parse SMS, join groups, and settle your own dues. Group creation, member management, and settlement verification require <strong>Group Admin</strong> access.
          </span>
        </div>
      )}

      {/* Main Split Layout: Group Selector + Active Group Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Group Directory */}
        <section aria-label="Your groups" className="lg:col-span-4 space-y-3">
          {visibleGroups.length === 0 ? (
            <div className="glass-panel rounded-2xl p-6 text-center space-y-3">
              <p className="text-sm text-slate-300">You are not in any group yet.</p>
              <button
                type="button"
                onClick={() => setShowJoinModal(true)}
                className="min-h-[44px] px-4 rounded-xl bg-indigo-500 text-white text-sm font-medium cursor-pointer"
              >
                Join with Invite Code
              </button>
            </div>
          ) : (
            visibleGroups.map((group) => {
              const gExp = state.expenses.filter((e) => e.scope === 'group' && e.groupId === group.id);
              const gSet = state.settlements.filter((s) => s.groupId === group.id);
              const gBal = calculateGroupBalances(group.memberIds, gExp, gSet)[currentUser.id] ?? 0;
              const isSelected = activeGroup?.id === group.id;

              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => {
                    setSelectedGroupId(group.id);
                    if (window.innerWidth < 1024) {
                      window.setTimeout(() => {
                        detailPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 40);
                    }
                  }}
                  aria-pressed={isSelected}
                  className={`w-full text-left rounded-2xl p-4 transition-all cursor-pointer ${
                    isSelected
                      ? 'glass-panel border-indigo-400/60 bg-indigo-500/15'
                      : 'glass-panel hover:border-white/30'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-display text-base font-semibold text-white truncate">
                        {group.name}
                      </h2>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {group.category} · {group.memberIds.length} members ·{' '}
                        <span className="font-mono-num text-slate-300">{group.joinCode}</span>
                      </p>
                    </div>
                    <span
                      className={`text-xs font-mono-num font-semibold shrink-0 ${
                        gBal > 0.01
                          ? 'text-emerald-300'
                          : gBal < -0.01
                            ? 'text-rose-300'
                            : 'text-slate-400'
                      }`}
                    >
                      {Math.abs(gBal) < 0.01 ? 'Settled' : formatINR(gBal, true)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300/80 line-clamp-2 mt-2">
                    {group.description}
                  </p>
                </button>
              );
            })
          )}
        </section>

        {/* Right Active Group Workspace */}
        {activeGroup && (
          <section
            ref={detailPanelRef}
            className="lg:col-span-8 glass-panel rounded-3xl p-5 sm:p-6 space-y-5 scroll-mt-16"
          >
            {/* Group Header */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-white/12">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span>{activeGroup.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeGroup.memberIds.length} members</span>
                  <span aria-hidden="true">·</span>
                  <span>Total {formatINR(totalGroupSpend)}</span>
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                  {activeGroup.name}
                </h2>
                <p className="text-xs sm:text-sm text-slate-300">{activeGroup.description}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="glass-interactive min-h-[42px] px-3 rounded-xl text-xs font-medium text-slate-100 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  {copiedCode ? (
                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-indigo-300" />
                  )}
                  <span className="font-mono-num">{activeGroup.joinCode}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenAddExpense({ scope: 'group', groupId: activeGroup.id })}
                  className="min-h-[42px] px-3.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>Split Expense</span>
                </button>
              </div>
            </div>

            {/* Optional Trip / Group Budget Cap Progress Bar */}
            {(activeGroup.budgetCap && activeGroup.budgetCap > 0) || editingBudgetCap ? (
              <div className="rounded-2xl bg-white/[0.045] border border-white/12 p-4 space-y-2.5">
                {editingBudgetCap ? (
                  <form
                    onSubmit={handleSaveInlineBudgetCap}
                    className="flex flex-wrap items-center gap-2"
                  >
                    <label htmlFor="inline-budget-cap" className="text-xs font-medium text-slate-300">
                      Trip / Group Budget Cap (₹ INR)
                    </label>
                    <input
                      id="inline-budget-cap"
                      type="number"
                      min="0"
                      step="500"
                      value={budgetCapDraft}
                      onChange={(e) => setBudgetCapDraft(e.target.value)}
                      placeholder="e.g. 40000 (blank to remove)"
                      className="glass-input flex-1 min-w-[160px] min-h-[38px] rounded-xl px-3 text-xs font-mono-num"
                    />
                    <button
                      type="submit"
                      className="min-h-[38px] px-3.5 rounded-xl bg-indigo-500 text-xs font-semibold text-white cursor-pointer"
                    >
                      Save Cap
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingBudgetCap(false)}
                      className="glass-interactive min-h-[38px] px-3 rounded-xl text-xs text-slate-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  (() => {
                    const cap = activeGroup.budgetCap ?? 0;
                    const pct = cap > 0 ? Math.min(100, Math.round((totalGroupSpend / cap) * 100)) : 0;
                    const remaining = cap - totalGroupSpend;
                    const overBudget = remaining < 0;
                    return (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-200 flex items-center gap-1.5">
                            <Target className="h-3.5 w-3.5 text-emerald-300" />
                            <span>
                              Trip Budget Cap · Spent{' '}
                              <strong className="font-mono-num text-white">
                                {formatINR(totalGroupSpend)}
                              </strong>{' '}
                              of <span className="font-mono-num">{formatINR(cap)}</span> ({pct}%)
                            </span>
                          </span>
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-mono-num font-semibold ${
                                overBudget ? 'text-rose-300' : 'text-emerald-300'
                              }`}
                            >
                              {overBudget
                                ? `Over by ${formatINR(Math.abs(remaining))}`
                                : `${formatINR(remaining)} remaining`}
                            </span>
                            {isAdminOfActiveGroup && (
                              <button
                                type="button"
                                onClick={() => {
                                  setBudgetCapDraft(String(cap));
                                  setEditingBudgetCap(true);
                                }}
                                aria-label="Edit group budget cap"
                                className="text-slate-400 hover:text-white p-1 cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="h-2 w-full rounded-full bg-white/[0.08] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              overBudget
                                ? 'bg-gradient-to-r from-rose-500 to-amber-400'
                                : pct >= 80
                                  ? 'bg-gradient-to-r from-amber-400 to-orange-400'
                                  : 'bg-gradient-to-r from-emerald-400 via-teal-400 to-indigo-400'
                            }`}
                            style={{ width: `${Math.max(totalGroupSpend > 0 ? 3 : 0, pct)}%` }}
                          />
                        </div>
                      </>
                    );
                  })()
                )}
              </div>
            ) : (
              isAdminOfActiveGroup && (
                <div className="flex justify-end -mt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setBudgetCapDraft('');
                      setEditingBudgetCap(true);
                    }}
                    className="text-xs font-medium text-indigo-300 hover:text-indigo-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Target className="h-3.5 w-3.5" />
                    <span>+ Set Trip / Group Budget Cap</span>
                  </button>
                </div>
              )
            )}

            {/* Sub-tabs */}
            <div
              className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-white/[0.06] border border-white/12"
              role="tablist"
              aria-label="Group sections"
            >
              {(
                [
                  { id: 'expenses', label: 'Expenses', icon: Receipt },
                  { id: 'chat', label: 'Trip Chat', icon: MessageSquareText },
                  { id: 'settlements', label: 'Settle Up', icon: Handshake },
                  { id: 'members', label: 'Members', icon: Users },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = subTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSubTab(tab.id)}
                    className={`min-h-[44px] rounded-lg px-1.5 sm:px-2 py-1 sm:py-0 text-[11px] sm:text-sm font-medium flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      active ? 'bg-indigo-500 text-white shadow-sm' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate max-w-full">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* TAB 1: EXPENSES */}
            {subTab === 'expenses' && (
              <div className="space-y-4">
                {/* Group Expense Search & Member/Payer Filter */}
                {groupExpenses.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-7 relative">
                      <Search
                        className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={expenseSearch}
                        onChange={(e) => setExpenseSearch(e.target.value)}
                        placeholder={`Search ${activeGroup.name} expenses, tags, or notes...`}
                        aria-label="Search group expenses"
                        className="glass-input w-full min-h-[42px] rounded-xl pl-9 pr-3 text-xs sm:text-sm"
                      />
                    </div>
                    <div className="sm:col-span-5 flex items-center gap-2">
                      <select
                        value={memberFilter}
                        onChange={(e) => setMemberFilter(e.target.value)}
                        aria-label="Filter expenses by member or payer"
                        className="glass-input flex-1 min-w-0 min-h-[42px] rounded-xl px-3 text-xs sm:text-sm"
                      >
                        <option value="all" className="bg-slate-900 text-white">
                          All Members &amp; Payers
                        </option>
                        <optgroup label="Paid By" className="bg-slate-900 text-slate-300">
                          {activeGroup.memberIds.map((uid) => {
                            const u = getUserById(uid);
                            return (
                              <option key={`paid-${uid}`} value={`paid:${uid}`} className="bg-slate-900 text-white">
                                Paid by {u?.name ?? uid}
                              </option>
                            );
                          })}
                        </optgroup>
                        <optgroup label="Includes Member" className="bg-slate-900 text-slate-300">
                          {activeGroup.memberIds.map((uid) => {
                            const u = getUserById(uid);
                            return (
                              <option key={`mem-${uid}`} value={`member:${uid}`} className="bg-slate-900 text-white">
                                Involves {u?.name ?? uid}
                              </option>
                            );
                          })}
                        </optgroup>
                      </select>
                      {(expenseSearch || memberFilter !== 'all') && (
                        <button
                          type="button"
                          onClick={() => {
                            setExpenseSearch('');
                            setMemberFilter('all');
                          }}
                          className="glass-interactive min-h-[42px] px-3 rounded-xl text-xs text-slate-200 cursor-pointer shrink-0"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {groupExpenses.length === 0 ? (
                  <div className="py-10 text-center space-y-3">
                    <p className="text-sm text-slate-300">No group expenses yet.</p>
                    <button
                      type="button"
                      onClick={() => onOpenAddExpense({ scope: 'group', groupId: activeGroup.id })}
                      className="min-h-[44px] px-4 rounded-xl bg-indigo-500 text-white text-sm font-semibold cursor-pointer"
                    >
                      Add First Group Expense
                    </button>
                  </div>
                ) : filteredGroupExpenses.length === 0 ? (
                  <div className="py-8 text-center space-y-2">
                    <p className="text-sm text-slate-300">No expenses match your search or member filter.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setExpenseSearch('');
                        setMemberFilter('all');
                      }}
                      className="text-xs font-medium text-indigo-300 hover:text-indigo-200 cursor-pointer"
                    >
                      Reset filters
                    </button>
                  </div>
                ) : (
                  <ul className="divide-y divide-white/10">
                    {filteredGroupExpenses.map((exp) => {
                      const payer = getUserById(exp.paidByUserId);
                      const myShare = exp.splits.find((s) => s.userId === currentUser.id)?.amount ?? 0;

                      return (
                        <li key={exp.id}>
                          <button
                            type="button"
                            onClick={() => onEditExpense(exp)}
                            className="w-full py-3.5 px-2 -mx-2 rounded-xl hover:bg-white/[0.045] transition-colors flex items-center justify-between gap-4 text-left cursor-pointer min-h-[60px]"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <p className="text-sm font-semibold text-white truncate">{exp.title}</p>
                                {exp.tags && exp.tags.length > 0 && (
                                  <span className="text-[11px] font-medium text-emerald-300">
                                    {exp.tags.map((t) => `#${t}`).join(' ')}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-400 flex flex-wrap items-center gap-x-1.5">
                                <span>{exp.category}</span>
                                <span aria-hidden="true">·</span>
                                <span>Paid by {payer?.name ?? 'Member'}</span>
                                <span aria-hidden="true">·</span>
                                <span className="capitalize">{exp.splitType} split ({exp.splits.length})</span>
                                <span aria-hidden="true">·</span>
                                <span>{formatShortDate(exp.date)}</span>
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-sm font-bold text-white font-mono-num">
                                {formatINR(exp.amount)}
                              </p>
                              <p className="text-[11px] text-indigo-300 font-mono-num">
                                Your share {formatINR(myShare)}
                              </p>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {/* Member Split Breakdown Summary inside Expenses */}
                {memberBreakdowns.length > 0 && (
                  <div className="pt-4 mt-2 border-t border-white/12 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-sm font-semibold text-white">
                          Member Split Breakdown
                        </h3>
                        <p className="text-xs text-slate-400">
                          Who paid what vs each member’s allocated share
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSubTab('settlements')}
                        className="text-xs font-medium text-indigo-300 hover:text-indigo-200 cursor-pointer whitespace-nowrap"
                      >
                        Settle balances →
                      </button>
                    </div>

                    <div className="rounded-2xl bg-white/[0.04] border border-white/12 overflow-hidden">
                      <div className="hidden sm:grid grid-cols-12 gap-2 px-4 py-2.5 text-[11px] font-medium text-slate-400 border-b border-white/10">
                        <span className="col-span-4">Member</span>
                        <span className="col-span-3 text-right">Paid by Member</span>
                        <span className="col-span-2 text-right">Member’s Share</span>
                        <span className="col-span-3 text-right">Net Position</span>
                      </div>
                      <ul className="divide-y divide-white/10">
                        {memberBreakdowns.map((row) => {
                          const member = getUserById(row.userId);
                          if (!member) return null;
                          const isOwed = row.netPosition > 0.01;
                          const owes = row.netPosition < -0.01;
                          return (
                            <li
                              key={row.userId}
                              className="px-4 py-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                            >
                              <div className="sm:col-span-4 flex items-center gap-2.5 min-w-0">
                                <UserAvatar
                                  name={member.name}
                                  color={member.avatarColor}
                                  initials={member.avatarInitials}
                                  size="xs"
                                />
                                <span className="text-sm font-medium text-white truncate">
                                  {member.name}
                                  {member.id === currentUser.id ? ' (You)' : ''}
                                </span>
                              </div>
                              <div className="sm:col-span-3 flex sm:block items-center justify-between text-xs sm:text-right">
                                <span className="sm:hidden text-slate-400">Paid</span>
                                <span className="font-mono-num text-slate-200 font-medium">
                                  {formatINR(row.totalPaid)}
                                </span>
                              </div>
                              <div className="sm:col-span-2 flex sm:block items-center justify-between text-xs sm:text-right">
                                <span className="sm:hidden text-slate-400">Share</span>
                                <span className="font-mono-num text-slate-300">
                                  {formatINR(row.totalShare)}
                                </span>
                              </div>
                              <div className="sm:col-span-3 flex sm:block items-center justify-between text-xs sm:text-right">
                                <span className="sm:hidden text-slate-400">Net Position</span>
                                <span
                                  className={`font-mono-num font-semibold ${
                                    isOwed
                                      ? 'text-emerald-300'
                                      : owes
                                        ? 'text-rose-300'
                                        : 'text-slate-400'
                                  }`}
                                >
                                  {isOwed
                                    ? `Owed ${formatINR(row.netPosition)}`
                                    : owes
                                      ? `Owes ${formatINR(Math.abs(row.netPosition))}`
                                      : 'Settled'}
                                </span>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: GROUP CHAT / TRIP MESSAGES */}
            {subTab === 'chat' && (
              <div className="space-y-4">
                <div className="max-h-[400px] overflow-y-auto space-y-3 pr-1">
                  {chatTimeline.length === 0 ? (
                    <p className="text-sm text-slate-400 text-center py-8">
                      Start the conversation or share an expense callout with the group.
                    </p>
                  ) : (
                    chatTimeline.map((entry) => {
                      if (entry.type === 'expense') {
                        const payer = getUserById(entry.expense.paidByUserId);
                        return (
                          <div
                            key={entry.id}
                            className="rounded-2xl bg-indigo-500/12 border border-indigo-400/25 px-4 py-3 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-xs text-indigo-200 font-medium">
                                Expense logged · {payer?.name ?? 'Member'} · {entry.expense.category}
                              </p>
                              <p className="text-sm font-semibold text-white truncate">
                                {entry.expense.title}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-sm font-bold text-white font-mono-num">
                                {formatINR(entry.expense.amount)}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {formatTimeAgo(entry.createdAt)}
                              </p>
                            </div>
                          </div>
                        );
                      }

                      const msg = entry.message;
                      const sender = getUserById(msg.senderId);
                      const isMine = msg.senderId === currentUser.id;

                      if (msg.kind === 'system') {
                        return (
                          <div key={msg.id} className="text-center py-1">
                            <p className="text-xs text-slate-400">
                              {msg.text} · {formatTimeAgo(msg.createdAt)}
                            </p>
                          </div>
                        );
                      }

                      const chatExpenseHint =
                        !msg.linkedExpenseId
                          ? msg.calloutAmount && msg.calloutAmount > 0
                            ? {
                                amount: msg.calloutAmount,
                                title: msg.text.trim() || 'Group expense',
                              }
                            : extractChatExpenseHint(msg.text)
                          : null;

                      return (
                        <div
                          key={msg.id}
                          className={`flex items-start gap-2.5 ${isMine ? 'flex-row-reverse' : ''}`}
                        >
                          {sender && (
                            <UserAvatar
                              name={sender.name}
                              color={sender.avatarColor}
                              initials={sender.avatarInitials}
                              size="xs"
                            />
                          )}
                          <div
                            className={`max-w-[84%] rounded-2xl px-4 py-3 space-y-2 ${
                              isMine
                                ? 'bg-indigo-500/28 border border-indigo-400/35 text-white'
                                : 'bg-white/[0.07] border border-white/15 text-slate-100'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3 text-[11px] text-slate-300">
                              <span className="font-semibold text-white">
                                {isMine ? 'You' : sender?.name ?? 'Member'}
                              </span>
                              <span>{formatTimeAgo(msg.createdAt)}</span>
                            </div>

                            {msg.kind === 'expense_callout' && msg.calloutAmount && (
                              <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/30 px-3 py-2 flex items-center justify-between gap-3">
                                <span className="text-xs text-emerald-200 font-medium">
                                  Expense Callout · {msg.calloutCategory ?? 'Group'}
                                </span>
                                <span className="text-sm font-bold text-emerald-300 font-mono-num">
                                  {formatINR(msg.calloutAmount)}
                                </span>
                              </div>
                            )}

                            <p className="text-sm leading-relaxed">{msg.text}</p>

                            {chatExpenseHint && (
                              <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-white/12">
                                <span className="text-[11px] text-emerald-200/90 font-mono-num">
                                  Detected {formatINR(chatExpenseHint.amount)} · {chatExpenseHint.title}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenAddExpense({
                                      scope: 'group',
                                      groupId: activeGroup.id,
                                      amount: chatExpenseHint.amount,
                                      title: chatExpenseHint.title,
                                      paidByUserId: msg.senderId,
                                      category:
                                        msg.calloutCategory ??
                                        suggestCategoryFromText(
                                          msg.text,
                                          state.preferences.customSmsRules
                                        ),
                                      notes: `From ${activeGroup.name} chat`,
                                    })
                                  }
                                  className="min-h-[34px] px-3 rounded-xl bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  <span>Add to Split</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Chat Composer */}
                <form
                  onSubmit={handleSendChat}
                  className="pt-3 border-t border-white/12 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setIsCalloutMode((v) => !v)}
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                        isCalloutMode
                          ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200'
                          : 'glass-interactive text-slate-300'
                      }`}
                    >
                      {isCalloutMode ? 'Expense Callout Enabled' : '+ Quick Expense Callout'}
                    </button>
                    {isCalloutMode && (
                      <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={calloutAlsoSplit}
                          onChange={(e) => setCalloutAlsoSplit(e.target.checked)}
                          className="accent-emerald-400"
                        />
                        <span>Also split equally in group</span>
                      </label>
                    )}
                  </div>

                  {isCalloutMode && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="number"
                        step="0.01"
                        min="1"
                        value={calloutAmount}
                        onChange={(e) => setCalloutAmount(e.target.value)}
                        placeholder="Callout amount (₹ INR)"
                        aria-label="Expense callout amount"
                        className="glass-input min-h-[42px] rounded-xl px-3 text-sm font-mono-num"
                      />
                      <select
                        value={calloutCategory}
                        onChange={(e) => setCalloutCategory(e.target.value as ExpenseCategory)}
                        aria-label="Expense callout category"
                        className="glass-input min-h-[42px] rounded-xl px-3 text-sm"
                      >
                        {EXPENSE_CATEGORIES.map((c) => (
                          <option key={c} value={c} className="bg-slate-900 text-white">
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder={
                        isCalloutMode
                          ? 'Describe the shared expense (e.g. Petrol refill for scooters)'
                          : `Message ${activeGroup.name}... (or type "Paid ₹900 for snacks")`
                      }
                      aria-label="Group message"
                      className="glass-input flex-1 min-h-[44px] rounded-xl px-3.5 text-sm"
                    />
                    <button
                      type="submit"
                      aria-label="Send message"
                      className="min-h-[44px] px-4 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Send className="h-4 w-4" />
                      <span className="hidden sm:inline">Send</span>
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* TAB 3: AUTOMATIC SIMPLIFIED SETTLEMENT ENGINE */}
            {subTab === 'settlements' && (
              <div className="space-y-6">
                {/* Per-Member Split Breakdown */}
                <div className="space-y-3">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-white">
                      Member Split Breakdown
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Total paid vs allocated share and net position for every member in {activeGroup.name}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-white/[0.045] border border-white/12 overflow-hidden">
                    <div className="hidden sm:grid grid-cols-12 gap-2 px-4 py-2.5 text-[11px] font-medium text-slate-400 border-b border-white/10">
                      <span className="col-span-4">Member</span>
                      <span className="col-span-3 text-right">Paid by Member</span>
                      <span className="col-span-2 text-right">Member’s Share</span>
                      <span className="col-span-3 text-right">Net Position</span>
                    </div>
                    <ul className="divide-y divide-white/10">
                      {memberBreakdowns.map((row) => {
                        const member = getUserById(row.userId);
                        if (!member) return null;
                        const isOwed = row.netPosition > 0.01;
                        const owes = row.netPosition < -0.01;
                        return (
                          <li
                            key={row.userId}
                            className="px-4 py-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                          >
                            <div className="sm:col-span-4 flex items-center gap-2.5 min-w-0">
                              <UserAvatar
                                name={member.name}
                                color={member.avatarColor}
                                initials={member.avatarInitials}
                                size="xs"
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-white truncate">
                                  {member.name}
                                  {member.id === currentUser.id ? ' (You)' : ''}
                                </p>
                                {(row.settledOut > 0 || row.settledIn > 0) && (
                                  <p className="text-[11px] text-slate-400 font-mono-num">
                                    {row.settledOut > 0 ? `Settled out ${formatINR(row.settledOut)}` : ''}
                                    {row.settledOut > 0 && row.settledIn > 0 ? ' · ' : ''}
                                    {row.settledIn > 0 ? `Received ${formatINR(row.settledIn)}` : ''}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="sm:col-span-3 flex sm:block items-center justify-between text-xs sm:text-right">
                              <span className="sm:hidden text-slate-400">Paid by Member</span>
                              <span className="font-mono-num text-white font-semibold">
                                {formatINR(row.totalPaid)}
                              </span>
                            </div>
                            <div className="sm:col-span-2 flex sm:block items-center justify-between text-xs sm:text-right">
                              <span className="sm:hidden text-slate-400">Member’s Share</span>
                              <span className="font-mono-num text-slate-300">
                                {formatINR(row.totalShare)}
                              </span>
                            </div>
                            <div className="sm:col-span-3 flex sm:block items-center justify-between text-xs sm:text-right">
                              <span className="sm:hidden text-slate-400">Net Position</span>
                              <span
                                className={`font-mono-num font-semibold ${
                                  isOwed
                                    ? 'text-emerald-300'
                                    : owes
                                      ? 'text-rose-300'
                                      : 'text-slate-400'
                                }`}
                              >
                                {isOwed
                                  ? `Owed ${formatINR(row.netPosition)}`
                                  : owes
                                    ? `Owes ${formatINR(Math.abs(row.netPosition))}`
                                    : 'Settled (₹0)'}
                              </span>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>

                <div className="pt-4 border-t border-white/12 space-y-3">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-white">
                      Simplified Net Transfers
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Who pays whom how much — minimum UPI transfers for {activeGroup.name}
                    </p>
                  </div>

                  {suggestedTransfers.length === 0 ? (
                    <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/35 p-5 text-center space-y-1.5">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/25 border border-emerald-300/40 text-xs font-bold text-emerald-200">
                        <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                        <span>All Settled!</span>
                      </div>
                      <p className="text-xs text-slate-300">
                        Every member’s net balance in {activeGroup.name} is ₹0.
                      </p>
                    </div>
                  ) : (
                    <ul className="divide-y divide-white/10">
                      {suggestedTransfers.map((tr, idx) => {
                        const fromU = getUserById(tr.fromUserId);
                        const toU = getUserById(tr.toUserId);
                        if (!fromU || !toU) return null;

                        const transferKey = `${tr.fromUserId}-${tr.toUserId}-${idx}`;
                        const isQuickOpen = quickSettleKey === transferKey;
                        const canSettleThis =
                          isAdminOfActiveGroup || tr.fromUserId === currentUser.id;

                        return (
                          <li key={transferKey} className="py-3.5 space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="flex items-center gap-3 min-w-0">
                                <UserAvatar
                                  name={fromU.name}
                                  color={fromU.avatarColor}
                                  initials={fromU.avatarInitials}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-white">
                                    {fromU.id === currentUser.id ? 'You' : fromU.name}{' '}
                                    <span className="text-slate-400 font-normal">pays</span>{' '}
                                    {toU.id === currentUser.id ? 'You' : toU.name}
                                  </p>
                                  <p className="text-xs text-slate-400 font-mono-num truncate">
                                    UPI: {toU.upiId}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 shrink-0">
                                <span className="text-base font-bold text-amber-300 font-mono-num mr-1">
                                  {formatINR(tr.amount)}
                                </span>
                                <button
                                  type="button"
                                  disabled={!canSettleThis}
                                  onClick={() => {
                                    setQuickSettleKey(isQuickOpen ? null : transferKey);
                                    setQuickSettleNote('Paid via UPI / Cash');
                                  }}
                                  className="glass-interactive min-h-[40px] px-3 rounded-xl disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium text-slate-100 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                                >
                                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                                  <span>Mark Paid</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={!canSettleThis}
                                  onClick={() =>
                                    setUpiModalTransfer({
                                      fromUser: fromU,
                                      toUser: toU,
                                      amount: tr.amount,
                                    })
                                  }
                                  title={
                                    canSettleThis
                                      ? 'Open One-Tap UPI payment'
                                      : 'Members can only settle their own dues'
                                  }
                                  className="min-h-[40px] px-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-slate-950 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                                >
                                  <QrCode className="h-4 w-4" />
                                  <span>Pay via UPI</span>
                                </button>
                              </div>
                            </div>

                            {isQuickOpen && (
                              <div className="rounded-2xl bg-white/[0.045] border border-white/12 p-3 flex flex-col sm:flex-row sm:items-center gap-2">
                                <input
                                  type="text"
                                  value={quickSettleNote}
                                  onChange={(e) => setQuickSettleNote(e.target.value)}
                                  placeholder="Optional note (e.g. Paid via UPI / Cash)"
                                  aria-label="Settlement note"
                                  className="glass-input flex-1 min-h-[38px] rounded-xl px-3 text-xs"
                                />
                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      recordSettlement({
                                        groupId: activeGroup.id,
                                        fromUserId: tr.fromUserId,
                                        toUserId: tr.toUserId,
                                        amount: tr.amount,
                                        note: quickSettleNote,
                                        status: 'pending_verification',
                                      });
                                      setQuickSettleKey(null);
                                    }}
                                    className="glass-interactive min-h-[38px] px-3 rounded-xl text-xs font-medium text-amber-200 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                  >
                                    <Clock className="h-3.5 w-3.5" />
                                    <span>Mark Pending</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      recordSettlement({
                                        groupId: activeGroup.id,
                                        fromUserId: tr.fromUserId,
                                        toUserId: tr.toUserId,
                                        amount: tr.amount,
                                        note: quickSettleNote,
                                        status: 'verified',
                                      });
                                      setQuickSettleKey(null);
                                    }}
                                    className="min-h-[38px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs font-semibold text-slate-950 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    <span>Mark Settled</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {/* Recorded Settlements Ledger */}
                <div className="pt-4 border-t border-white/12 space-y-3">
                  <h3 className="font-display text-sm font-semibold text-white">
                    Recorded Settlements ({groupSettlements.length})
                  </h3>

                  {groupSettlements.length === 0 ? (
                    <p className="text-xs text-slate-400">No settlements recorded yet.</p>
                  ) : (
                    <ul className="divide-y divide-white/10">
                      {groupSettlements.map((st) => {
                        const fromU = getUserById(st.fromUserId);
                        const toU = getUserById(st.toUserId);
                        const canVerify = canVerifySettlement(activeGroup.id);
                        const canUndo =
                          canVerify ||
                          st.fromUserId === currentUser.id ||
                          st.toUserId === currentUser.id;

                        return (
                          <li
                            key={st.id}
                            className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                          >
                            <div className="space-y-0.5 min-w-0">
                              <p className="text-sm font-medium text-white">
                                {fromU?.name ?? 'Member'} → {toU?.name ?? 'Member'} ·{' '}
                                <span className="font-mono-num text-emerald-300 font-semibold">
                                  {formatINR(st.amount)}
                                </span>
                              </p>
                              <p className="text-xs text-slate-400">
                                {st.status === 'verified' ? (
                                  <span className="text-emerald-300 font-medium">Settled</span>
                                ) : (
                                  <span className="text-amber-300 font-medium">Pending</span>
                                )}
                                {' · '}
                                {st.note || 'Paid via UPI'} · {formatTimeAgo(st.createdAt)}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
                              {st.status === 'pending_verification' ? (
                                <button
                                  type="button"
                                  disabled={!canVerify && st.toUserId !== currentUser.id}
                                  onClick={() => setSettlementStatus(st.id, 'verified')}
                                  className="min-h-[36px] px-3 rounded-xl glass-interactive disabled:opacity-45 disabled:cursor-not-allowed text-xs font-medium text-emerald-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
                                  <span>Mark Settled</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!canUndo}
                                  onClick={() => setSettlementStatus(st.id, 'pending_verification')}
                                  className="min-h-[36px] px-3 rounded-xl glass-interactive disabled:opacity-45 disabled:cursor-not-allowed text-xs font-medium text-amber-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                                >
                                  <Clock className="h-3.5 w-3.5 text-amber-300" />
                                  <span>Mark Pending</span>
                                </button>
                              )}

                              {canUndo && (
                                <button
                                  type="button"
                                  onClick={() => deleteSettlement(st.id)}
                                  aria-label={`Undo settlement of ${formatINR(st.amount)}`}
                                  className="min-h-[36px] px-2.5 rounded-xl bg-rose-500/12 hover:bg-rose-500/22 border border-rose-400/25 text-xs font-medium text-rose-200 flex items-center gap-1 whitespace-nowrap cursor-pointer"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  <span>Undo</span>
                                </button>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: MEMBERS, INVITES & GROUP SETTINGS */}
            {subTab === 'members' && (
              <div className="space-y-6">
                {/* Invite Box */}
                <div className="rounded-2xl bg-white/[0.05] border border-white/15 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-400">Group Invite Code &amp; Registration Link</p>
                    <p className="text-base font-mono-num font-bold text-white mt-0.5">
                      {activeGroup.joinCode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="glass-interactive min-h-[42px] px-4 rounded-xl text-xs font-semibold text-indigo-200 flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    <Copy className="h-4 w-4" />
                    <span>Copy Invite Link</span>
                  </button>
                </div>

                {/* Member List with Inline Name / UPI Editing */}
                <ul className="divide-y divide-white/10">
                  {activeGroup.memberIds.map((uid) => {
                    const m = getUserById(uid);
                    if (!m) return null;
                    const bal = balances[uid] ?? 0;
                    const isMemberAdmin = activeGroup.adminIds.includes(uid) || m.role === 'group_admin';
                    const canEditThisMember = isAdminOfActiveGroup || uid === currentUser.id;
                    const isEditingThis = editingMemberId === uid;

                    return (
                      <li key={uid} className="py-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <UserAvatar
                              name={m.name}
                              color={m.avatarColor}
                              initials={m.avatarInitials}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-white truncate">
                                {m.name} {uid === currentUser.id ? '(You)' : ''}
                                {m.isGuest ? ' · Guest' : ''}
                              </p>
                              <p className="text-xs text-slate-400 truncate">
                                {isMemberAdmin ? 'Group Admin' : 'Member'} ·{' '}
                                <span className="font-mono-num">{m.upiId}</span>
                                {m.phone ? ` · ${m.phone}` : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`text-xs font-mono-num font-semibold mr-1 ${
                                bal > 0.01
                                  ? 'text-emerald-300'
                                  : bal < -0.01
                                    ? 'text-rose-300'
                                    : 'text-slate-400'
                              }`}
                            >
                              {Math.abs(bal) < 0.01 ? '₹0' : formatINR(bal, true)}
                            </span>

                            {canEditThisMember && (
                              <button
                                type="button"
                                onClick={() =>
                                  isEditingThis ? setEditingMemberId(null) : startEditMember(m)
                                }
                                aria-label={`Edit ${m.name}`}
                                title={`Edit ${m.name}'s name or UPI ID`}
                                className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-slate-400 hover:text-indigo-200 hover:bg-white/10 cursor-pointer"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                            )}

                            {uid !== currentUser.id && (
                              <button
                                type="button"
                                disabled={!isAdminOfActiveGroup}
                                onClick={() => removeMemberFromGroup(activeGroup.id, uid)}
                                aria-label={`Remove ${m.name} from ${activeGroup.name}`}
                                title={
                                  isAdminOfActiveGroup
                                    ? `Remove ${m.name}`
                                    : 'Only Group Admins can remove members'
                                }
                                className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        {isEditingThis && (
                          <form
                            onSubmit={handleSaveMemberEdit}
                            className="rounded-2xl bg-white/[0.045] border border-white/12 p-3 grid grid-cols-1 sm:grid-cols-12 gap-2"
                          >
                            <input
                              type="text"
                              required
                              value={editMemberName}
                              onChange={(e) => setEditMemberName(e.target.value)}
                              placeholder="Member name"
                              aria-label="Edit member name"
                              className="sm:col-span-4 glass-input min-h-[38px] rounded-xl px-3 text-xs"
                            />
                            <input
                              type="text"
                              value={editMemberUpi}
                              onChange={(e) => setEditMemberUpi(e.target.value)}
                              placeholder="UPI ID"
                              aria-label="Edit member UPI ID"
                              className="sm:col-span-4 glass-input min-h-[38px] rounded-xl px-3 text-xs font-mono-num"
                            />
                            <input
                              type="text"
                              value={editMemberPhone}
                              onChange={(e) => setEditMemberPhone(e.target.value)}
                              placeholder="Phone (optional)"
                              aria-label="Edit member phone"
                              className="sm:col-span-4 glass-input min-h-[38px] rounded-xl px-3 text-xs font-mono-num"
                            />
                            <div className="sm:col-span-12 flex justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => setEditingMemberId(null)}
                                className="glass-interactive min-h-[36px] px-3 rounded-xl text-xs text-slate-300 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                className="min-h-[36px] px-4 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold text-white cursor-pointer"
                              >
                                Save Member
                              </button>
                            </div>
                          </form>
                        )}
                      </li>
                    );
                  })}
                </ul>

                {/* Admin-only Add Member + Group Settings */}
                <div className="pt-4 border-t border-white/12 space-y-5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-semibold text-white flex items-center gap-2">
                      <UserPlus className="h-4 w-4 text-indigo-300" />
                      <span>Add Member</span>
                    </h3>
                    {!isAdminOfActiveGroup && (
                      <span className="text-xs text-slate-400 flex items-center gap-1">
                        <Lock className="h-3.5 w-3.5" /> Group Admin only
                      </span>
                    )}
                  </div>

                  {nonMembers.length > 0 && isAdminOfActiveGroup && (
                    <div className="flex flex-wrap gap-2">
                      {nonMembers.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() =>
                            addMemberToGroup(activeGroup.id, { existingUserId: u.id })
                          }
                          className="glass-interactive min-h-[38px] px-3 rounded-xl text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5 text-emerald-300" />
                          <span>Add {u.name}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  <form onSubmit={handleAddMemberSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      required
                      disabled={!isAdminOfActiveGroup}
                      value={newMemberName}
                      onChange={(e) => setNewMemberName(e.target.value)}
                      placeholder="Member name *"
                      aria-label="New member name"
                      className="glass-input min-h-[42px] rounded-xl px-3 text-sm disabled:opacity-45"
                    />
                    <input
                      type="text"
                      disabled={!isAdminOfActiveGroup}
                      value={newMemberUpi}
                      onChange={(e) => setNewMemberUpi(e.target.value)}
                      placeholder="UPI ID (optional)"
                      aria-label="New member UPI ID"
                      className="glass-input min-h-[42px] rounded-xl px-3 text-sm font-mono-num disabled:opacity-45"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        disabled={!isAdminOfActiveGroup}
                        value={newMemberContact}
                        onChange={(e) => setNewMemberContact(e.target.value)}
                        placeholder="Phone / Email (optional)"
                        aria-label="New member phone or email"
                        className="glass-input flex-1 min-w-0 min-h-[42px] rounded-xl px-3 text-sm disabled:opacity-45"
                      />
                      <button
                        type="submit"
                        disabled={!isAdminOfActiveGroup}
                        className="min-h-[42px] px-3.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-white shrink-0 cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </form>

                  {/* Group Settings Edit / Delete */}
                  <div className="pt-4 border-t border-white/10 space-y-3">
                    {editingGroupSettings ? (
                      <form onSubmit={handleSaveGroupSettings} className="space-y-3">
                        <input
                          type="text"
                          value={editGroupName}
                          onChange={(e) => setEditGroupName(e.target.value)}
                          className="glass-input w-full min-h-[42px] rounded-xl px-3 text-sm"
                          aria-label="Group name"
                        />
                        <input
                          type="text"
                          value={editGroupDesc}
                          onChange={(e) => setEditGroupDesc(e.target.value)}
                          className="glass-input w-full min-h-[42px] rounded-xl px-3 text-sm"
                          aria-label="Group description"
                        />
                        <input
                          type="number"
                          min="0"
                          step="500"
                          value={editGroupBudgetCap}
                          onChange={(e) => setEditGroupBudgetCap(e.target.value)}
                          placeholder="Optional Trip Budget Cap (₹ INR)"
                          className="glass-input w-full min-h-[42px] rounded-xl px-3 text-sm font-mono-num"
                          aria-label="Group budget cap"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            className="min-h-[40px] px-4 rounded-xl bg-indigo-500 text-xs font-semibold text-white cursor-pointer"
                          >
                            Save Group
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingGroupSettings(false)}
                            className="glass-interactive min-h-[40px] px-4 rounded-xl text-xs font-medium text-slate-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <button
                          type="button"
                          disabled={!isAdminOfActiveGroup}
                          onClick={startEditGroup}
                          className="glass-interactive min-h-[42px] px-3.5 rounded-xl disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit Group Settings</span>
                        </button>

                        <button
                          type="button"
                          disabled={!isAdminOfActiveGroup}
                          onClick={() => deleteGroup(activeGroup.id)}
                          className="min-h-[42px] px-3.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium text-rose-200 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete Group</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>
        )}
      </div>

      {/* Create Group Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-group-title"
        >
          <div className="glass-panel glass-chrome w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[92vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h2 id="create-group-title" className="font-display text-lg font-bold text-white flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-indigo-300" />
                <span>Create New Group</span>
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close create group dialog"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateGroupSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cg-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Group Name
                  </label>
                  <input
                    id="cg-name"
                    type="text"
                    required
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    placeholder="e.g. Coorg Coffee Trail"
                    className="glass-input w-full min-h-[44px] rounded-xl px-3.5 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="cg-cat" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Group Type
                  </label>
                  <select
                    id="cg-cat"
                    value={newGroupCategory}
                    onChange={(e) => setNewGroupCategory(e.target.value as Group['category'])}
                    className="glass-input w-full min-h-[44px] rounded-xl px-3 text-sm"
                  >
                    <option value="Trip" className="bg-slate-900 text-white">Trip</option>
                    <option value="Home" className="bg-slate-900 text-white">Home / Flatmates</option>
                    <option value="Event" className="bg-slate-900 text-white">Event / Fest</option>
                    <option value="Friends" className="bg-slate-900 text-white">Friends</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cg-desc" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Description
                  </label>
                  <input
                    id="cg-desc"
                    type="text"
                    value={newGroupDesc}
                    onChange={(e) => setNewGroupDesc(e.target.value)}
                    placeholder="Weekend homestay, fuel, cafes"
                    className="glass-input w-full min-h-[44px] rounded-xl px-3.5 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="cg-budget" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Trip Budget Cap (₹ Optional)
                  </label>
                  <input
                    id="cg-budget"
                    type="number"
                    min="0"
                    step="500"
                    value={newGroupBudgetCap}
                    onChange={(e) => setNewGroupBudgetCap(e.target.value)}
                    placeholder="e.g. 25000"
                    className="glass-input w-full min-h-[44px] rounded-xl px-3.5 text-sm font-mono-num"
                  />
                </div>
              </div>

              {/* Select Existing Members + Add New Member on the Spot */}
              <div className="space-y-2.5">
                <span className="block text-xs font-medium text-slate-300">
                  Include Members ({newGroupMembers.length + 1} including you)
                </span>
                <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-0.5">
                  {state.users
                    .filter((u) => u.id !== currentUser.id)
                    .map((u) => {
                      const checked = newGroupMembers.includes(u.id);
                      return (
                        <label
                          key={u.id}
                          className="flex items-center gap-2 text-xs text-slate-200 p-2 rounded-xl bg-white/[0.05] border border-white/12 cursor-pointer min-h-[40px]"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setNewGroupMembers((prev) =>
                                prev.includes(u.id)
                                  ? prev.filter((id) => id !== u.id)
                                  : [...prev, u.id]
                              )
                            }
                            className="accent-indigo-500"
                          />
                          <span className="truncate">{u.name}</span>
                        </label>
                      );
                    })}
                </div>

                {/* Add New Member On The Spot */}
                <div className="rounded-2xl bg-white/[0.045] border border-white/12 p-3 space-y-2">
                  <p className="text-xs font-medium text-emerald-300 flex items-center gap-1.5">
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Add New Member on the Spot</span>
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={cgNewMemberName}
                      onChange={(e) => setCgNewMemberName(e.target.value)}
                      placeholder="New member name *"
                      aria-label="Create group new member name"
                      className="glass-input min-h-[38px] rounded-xl px-3 text-xs"
                    />
                    <input
                      type="text"
                      value={cgNewMemberUpi}
                      onChange={(e) => setCgNewMemberUpi(e.target.value)}
                      placeholder="UPI ID (optional)"
                      aria-label="Create group new member UPI"
                      className="glass-input min-h-[38px] rounded-xl px-3 text-xs font-mono-num"
                    />
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={cgNewMemberContact}
                        onChange={(e) => setCgNewMemberContact(e.target.value)}
                        placeholder="Phone/Email"
                        aria-label="Create group new member contact"
                        className="glass-input flex-1 min-w-0 min-h-[38px] rounded-xl px-2.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleCreateGroupAddMember}
                        disabled={!cgNewMemberName.trim()}
                        className="min-h-[38px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-xs font-semibold text-slate-950 shrink-0 cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="glass-interactive min-h-[44px] px-4 rounded-xl text-sm text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-sm font-semibold text-white cursor-pointer"
                >
                  Create Group
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Join Group Modal */}
      {showJoinModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="join-group-title"
        >
          <div className="glass-panel glass-chrome w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 id="join-group-title" className="font-display text-lg font-bold text-white">
                Join Group via Invite Code
              </h2>
              <button
                type="button"
                onClick={() => setShowJoinModal(false)}
                aria-label="Close join group dialog"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleJoinSubmit} className="space-y-4">
              <div>
                <label htmlFor="join-code-input" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Invite Code or Link
                </label>
                <input
                  id="join-code-input"
                  type="text"
                  required
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value)}
                  placeholder="e.g. GOA26X, FLAT4B, or FEST26"
                  className="glass-input w-full min-h-[44px] rounded-xl px-3.5 text-sm font-mono-num uppercase"
                />
              </div>

              {joinError && (
                <p role="alert" className="text-xs text-rose-300 bg-rose-500/15 border border-rose-400/30 rounded-xl px-3 py-2">
                  {joinError}
                </p>
              )}

              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowJoinModal(false)}
                  className="glass-interactive min-h-[44px] px-4 rounded-xl text-sm text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-sm font-semibold text-slate-950 cursor-pointer"
                >
                  Join Group
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* One-Tap UPI Settlement Modal */}
      {activeGroup && upiModalTransfer && (
        <UpiSettlementModal
          open={Boolean(upiModalTransfer)}
          onClose={() => setUpiModalTransfer(null)}
          group={activeGroup}
          fromUser={upiModalTransfer.fromUser}
          toUser={upiModalTransfer.toUser}
          amount={upiModalTransfer.amount}
          onConfirmPaid={(note) => {
            recordSettlement({
              groupId: activeGroup.id,
              fromUserId: upiModalTransfer.fromUser.id,
              toUserId: upiModalTransfer.toUser.id,
              amount: upiModalTransfer.amount,
              note,
            });
          }}
        />
      )}
    </div>
  );
};
