import React, { useMemo } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Handshake,
  Layers,
  MessageSquareText,
  Plus,
  ScanText,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useSplitMate } from '../context/SplitMateContext';
import {
  computeDashboardMetrics,
  computeSmartInsights,
  formatINR,
  formatShortDate,
} from '../lib/analytics';
import type { Expense, ExpenseCategory } from '../types/models';
import { UserAvatar } from './NavigationChrome';

interface DashboardViewProps {
  onOpenAddExpense: (preset?: { scope?: 'personal' | 'group'; groupId?: string }) => void;
  onOpenSmsDetector: () => void;
  onJumpToGroupChat: () => void;
  onJumpToSettleUp: () => void;
  onEditExpense: (expense: Expense) => void;
}

const CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  'Food & Dining': 'from-amber-400 to-orange-500',
  'Travel & Stay': 'from-indigo-400 to-violet-500',
  'Bills & Utilities': 'from-emerald-400 to-teal-500',
  Shopping: 'from-rose-400 to-pink-500',
  Entertainment: 'from-fuchsia-400 to-purple-500',
  Others: 'from-sky-400 to-cyan-500',
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  onOpenAddExpense,
  onOpenSmsDetector,
  onJumpToGroupChat,
  onJumpToSettleUp,
  onEditExpense,
}) => {
  const { state, currentUser, setActiveTab, setSelectedGroupId, getUserById } = useSplitMate();

  const metrics = useMemo(() => {
    if (!currentUser) return null;
    return computeDashboardMetrics(
      currentUser.id,
      state.groups,
      state.expenses,
      state.settlements
    );
  }, [currentUser, state.groups, state.expenses, state.settlements]);

  const insights = useMemo(() => {
    if (!currentUser) return null;
    return computeSmartInsights(currentUser.id, state.groups, state.expenses);
  }, [currentUser, state.groups, state.expenses]);

  const userGroups = useMemo(
    () =>
      currentUser
        ? state.groups.filter((g) => g.memberIds.includes(currentUser.id))
        : [],
    [currentUser, state.groups]
  );

  const recentActivity = useMemo(() => {
    if (!currentUser) return [];
    const relevantExpenses = state.expenses.filter(
      (e) =>
        (e.scope === 'personal' && e.paidByUserId === currentUser.id) ||
        (e.scope === 'group' &&
          (e.paidByUserId === currentUser.id ||
            e.splits.some((s) => s.userId === currentUser.id)))
    );

    return relevantExpenses
      .slice()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 7);
  }, [currentUser, state.expenses]);

  if (!currentUser || !metrics) return null;

  const netPositive = metrics.netBalance >= 0;

  return (
    <div className="space-y-6">
      {/* Greeting & Quick Actions Row */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            aria-label="Open your profile"
            title="View & Edit Profile"
            className="hidden sm:flex rounded-full ring-2 ring-white/15 hover:ring-indigo-400/70 transition-all cursor-pointer shrink-0"
          >
            <UserAvatar
              name={currentUser.name}
              color={currentUser.avatarColor}
              initials={currentUser.avatarInitials}
              size="md"
            />
          </button>
          <div className="space-y-1 min-w-0">
            <p className="text-xs sm:text-sm text-slate-400 truncate">
              December 2026 · {currentUser.role === 'group_admin' ? 'Group Admin' : 'Member'} ·{' '}
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className="font-mono-num text-slate-300 hover:text-indigo-300 transition-colors cursor-pointer"
              >
                {currentUser.upiId}
              </button>
            </p>
            <h1 className="text-2xl sm:text-3xl font-display font-bold text-white truncate">
              Good to see you, {currentUser.name.split(' ')[0]}
            </h1>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenAddExpense()}
            className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 hover:brightness-110 active:scale-[0.98] transition-all text-sm font-semibold text-white flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/25 whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>Add Expense</span>
          </button>

          <button
            type="button"
            onClick={onOpenSmsDetector}
            className="glass-interactive min-h-[44px] px-3.5 rounded-xl text-sm font-medium text-slate-100 flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <ScanText className="h-4 w-4 text-emerald-300 shrink-0" />
            <span>Detect Bank SMS</span>
          </button>

          <button
            type="button"
            onClick={onJumpToGroupChat}
            className="glass-interactive min-h-[44px] px-3.5 rounded-xl text-sm font-medium text-slate-100 flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <MessageSquareText className="h-4 w-4 text-amber-300 shrink-0" />
            <span>Group Chat</span>
          </button>

          <button
            type="button"
            onClick={onJumpToSettleUp}
            className="glass-interactive min-h-[44px] px-3.5 rounded-xl text-sm font-medium text-slate-100 flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Handshake className="h-4 w-4 text-indigo-300 shrink-0" />
            <span>Settle Up</span>
          </button>
        </div>
      </section>

      {/* 4 Summary Glass KPI Cards */}
      <section aria-label="Financial summary" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <article className="glass-panel glass-tint-indigo rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Monthly Personal Spend</span>
            <Wallet className="h-4 w-4 text-indigo-300" aria-hidden="true" />
          </div>
          <p className="text-2xl sm:text-[28px] font-display font-bold text-white font-mono-num">
            {formatINR(metrics.monthlyPersonalSpend)}
          </p>
          {state.preferences.monthlyBudgetThreshold > 0 ? (
            <p
              className={`text-xs ${
                metrics.monthlyPersonalSpend >= state.preferences.monthlyBudgetThreshold
                  ? 'text-amber-300 font-medium'
                  : 'text-slate-400'
              }`}
            >
              {Math.round(
                (metrics.monthlyPersonalSpend / state.preferences.monthlyBudgetThreshold) * 100
              )}
              % of {formatINR(state.preferences.monthlyBudgetThreshold)} monthly budget
            </p>
          ) : (
            <p className="text-xs text-slate-400">Personal expenses + your group shares</p>
          )}
        </article>

        <article className="glass-panel glass-tint-emerald rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>You Are Owed (₹)</span>
            <ArrowDownLeft className="h-4 w-4 text-emerald-300" aria-hidden="true" />
          </div>
          <p className="text-2xl sm:text-[28px] font-display font-bold text-emerald-300 font-mono-num">
            {formatINR(metrics.youAreOwed)}
          </p>
          <p className="text-xs text-slate-400">
            Incoming across {userGroups.length} active groups
          </p>
        </article>

        <article className="glass-panel glass-tint-coral rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>You Owe (₹)</span>
            <ArrowUpRight className="h-4 w-4 text-rose-300" aria-hidden="true" />
          </div>
          <p className="text-2xl sm:text-[28px] font-display font-bold text-rose-300 font-mono-num">
            {formatINR(metrics.youOwe)}
          </p>
          <p className="text-xs text-slate-400">Ready for one-tap UPI settlement</p>
        </article>

        <article className="glass-panel glass-tint-amber rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Net Balance</span>
            <span className={`text-xs font-medium ${netPositive ? 'text-emerald-300' : 'text-rose-300'}`}>
              {netPositive ? 'Credit' : 'Payable'}
            </span>
          </div>
          <p
            className={`text-2xl sm:text-[28px] font-display font-bold font-mono-num ${
              netPositive ? 'text-white' : 'text-amber-200'
            }`}
          >
            {formatINR(metrics.netBalance, true)}
          </p>
          <p className="text-xs text-slate-400">
            {netPositive ? 'Friends owe you overall' : 'Settle via Groups tab'}
          </p>
        </article>
      </section>

      {/* Monthly & Category Smart Insights */}
      {insights && (
        <section
          aria-label="Monthly and category insights"
          className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Monthly &amp; Category Insights
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Quick snapshot of your top category, busiest group, and daily spending pace
              </p>
            </div>
            <span className="text-xs font-mono-num text-indigo-300">
              {insights.activeDaysCount}-day window
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div className="rounded-2xl bg-white/[0.045] border border-white/12 p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Top Spending Category</span>
                <TrendingUp className="h-4 w-4 text-amber-300" aria-hidden="true" />
              </div>
              <p className="font-display text-base font-bold text-white truncate">
                {insights.topCategory ? insights.topCategory.category : 'No spend yet'}
              </p>
              <p className="text-xs text-amber-300 font-mono-num">
                {insights.topCategory
                  ? `${formatINR(insights.topCategory.amount)} · ${insights.topCategory.percentage.toFixed(1)}% of spend`
                  : 'Log an expense to see trends'}
              </p>
            </div>

            <div className="rounded-2xl bg-white/[0.045] border border-white/12 p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Highest Group Spend</span>
                <Layers className="h-4 w-4 text-indigo-300" aria-hidden="true" />
              </div>
              <p className="font-display text-base font-bold text-white truncate">
                {insights.highestGroup ? insights.highestGroup.groupName : 'No group spend'}
              </p>
              <p className="text-xs text-indigo-300 font-mono-num">
                {insights.highestGroup
                  ? `${formatINR(insights.highestGroup.totalSpend)} · ${insights.highestGroup.expenseCount} expenses`
                  : 'Create or join a group'}
              </p>
            </div>

            <div className="rounded-2xl bg-white/[0.045] border border-white/12 p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Average Daily Spend</span>
                <CalendarDays className="h-4 w-4 text-emerald-300" aria-hidden="true" />
              </div>
              <p className="font-display text-base font-bold text-emerald-300 font-mono-num">
                {formatINR(insights.averageDailySpend)} / day
              </p>
              <p className="text-xs text-slate-400">
                Across {insights.activeDaysCount} tracked day{insights.activeDaysCount === 1 ? '' : 's'}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Main 2-column content grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Category Spending Breakdown */}
        <section className="xl:col-span-5 glass-panel rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Category Spending Breakdown
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Share of {formatINR(metrics.totalTrackedSpend)} total spend
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className="text-xs font-medium text-indigo-300 hover:text-indigo-200 flex items-center gap-1 whitespace-nowrap cursor-pointer min-h-[36px] px-2"
            >
              <span>Full ledger</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-4">
            {metrics.categoryTotals.map((item) => (
              <div key={item.category} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-slate-200 font-medium truncate">{item.category}</span>
                  <div className="flex items-center gap-2 shrink-0 text-xs font-mono-num">
                    <span className="text-slate-400">{item.percentage.toFixed(1)}%</span>
                    <span className="text-white font-semibold">{formatINR(item.amount)}</span>
                  </div>
                </div>
                <div className="h-2 w-full rounded-full bg-white/[0.07] overflow-hidden">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${CATEGORY_COLORS[item.category]} transition-all duration-300`}
                    style={{ width: `${Math.max(item.amount > 0 ? 4 : 0, Math.min(100, item.percentage))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Active Groups Snapshot */}
          <div className="pt-4 border-t border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-white">Your Active Groups</h3>
              <button
                type="button"
                onClick={() => setActiveTab('groups')}
                className="text-xs font-medium text-indigo-300 hover:text-indigo-200 cursor-pointer"
              >
                Open Groups
              </button>
            </div>
            <div className="divide-y divide-white/10">
              {userGroups.map((group) => (
                <button
                  key={group.id}
                  type="button"
                  aria-label={`Open ${group.name} group`}
                  onClick={() => {
                    setSelectedGroupId(group.id);
                    setActiveTab('groups');
                  }}
                  className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.04] rounded-lg px-2 -mx-2 transition-colors cursor-pointer min-h-[44px]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{group.name}</p>
                    <p className="text-xs text-slate-400 truncate">
                      {group.category} · {group.memberIds.length} members · Code{' '}
                      <span className="font-mono-num text-slate-300">{group.joinCode}</span>
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Recent Activity Feed */}
        <section className="xl:col-span-7 glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-white">Recent Activity</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Personal entries, group splits, and SMS-detected transactions
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className="text-xs font-medium text-indigo-300 hover:text-indigo-200 whitespace-nowrap cursor-pointer min-h-[36px] px-2"
            >
              View All
            </button>
          </div>

          {recentActivity.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-sm text-slate-300">No expenses logged yet.</p>
              <button
                type="button"
                onClick={() => onOpenAddExpense()}
                className="min-h-[44px] px-4 rounded-xl bg-indigo-500 text-white text-sm font-medium cursor-pointer"
              >
                Add First Expense
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-white/10">
              {recentActivity.map((exp) => {
                const payer = getUserById(exp.paidByUserId);
                const group = exp.groupId
                  ? state.groups.find((g) => g.id === exp.groupId)
                  : undefined;
                const mySplit = exp.splits.find((s) => s.userId === currentUser.id)?.amount ?? 0;

                return (
                  <li key={exp.id}>
                    <button
                      type="button"
                      onClick={() => onEditExpense(exp)}
                      className="w-full py-3.5 px-2 -mx-2 rounded-xl hover:bg-white/[0.045] transition-colors flex items-center justify-between gap-4 text-left cursor-pointer min-h-[56px]"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-semibold text-white truncate">{exp.title}</p>
                        <p className="text-xs text-slate-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span>{exp.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{group ? group.name : 'Personal'}</span>
                          <span aria-hidden="true">·</span>
                          <span>{exp.paymentMode}</span>
                          <span aria-hidden="true">·</span>
                          <span>Paid by {payer?.id === currentUser.id ? 'You' : payer?.name ?? 'Member'}</span>
                          {exp.source === 'sms' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-300">Bank SMS</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{formatShortDate(exp.date)}</span>
                        </p>
                      </div>

                      <div className="text-right shrink-0 space-y-0.5">
                        <p className="text-sm font-bold text-white font-mono-num">
                          {formatINR(exp.amount)}
                        </p>
                        {exp.scope === 'group' && (
                          <p className="text-[11px] text-slate-400 font-mono-num">
                            Your share {formatINR(mySplit)}
                          </p>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
