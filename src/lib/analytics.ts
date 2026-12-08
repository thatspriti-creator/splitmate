import {
  EXPENSE_CATEGORIES,
  type Expense,
  type ExpenseCategory,
  type Group,
  type Settlement,
  type User,
} from '../types/models';
import { calculateGroupBalances, roundCurrency } from './settlementEngine';

export interface DashboardMetrics {
  monthlyPersonalSpend: number;
  youAreOwed: number;
  youOwe: number;
  netBalance: number;
  categoryTotals: Array<{
    category: ExpenseCategory;
    amount: number;
    percentage: number;
    count: number;
  }>;
  totalTrackedSpend: number;
}

export function formatINR(amount: number, showSign = false): string {
  const abs = Math.abs(roundCurrency(amount));
  const formatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(abs);

  if (showSign && amount > 0.005) return `+${formatted}`;
  if (amount < -0.005) return `-${formatted}`;
  return formatted;
}

export function formatShortDate(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatTimeAgo(isoTimestamp: string): string {
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return isoTimestamp;
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Computes Dashboard KPI metrics for the signed-in user across personal expenses and all groups.
 */
export function computeDashboardMetrics(
  userId: string,
  groups: Group[],
  expenses: Expense[],
  settlements: Settlement[]
): DashboardMetrics {
  // Personal share of spend (all personal expenses by user + user's split share of group expenses)
  let monthlyPersonalSpend = 0;
  const catMap = new Map<ExpenseCategory, { amount: number; count: number }>();
  for (const cat of EXPENSE_CATEGORIES) {
    catMap.set(cat, { amount: 0, count: 0 });
  }

  for (const exp of expenses) {
    if (exp.scope === 'personal' && exp.paidByUserId === userId) {
      monthlyPersonalSpend = roundCurrency(monthlyPersonalSpend + exp.amount);
      const entry = catMap.get(exp.category) ?? { amount: 0, count: 0 };
      entry.amount = roundCurrency(entry.amount + exp.amount);
      entry.count += 1;
      catMap.set(exp.category, entry);
    } else if (exp.scope === 'group') {
      const userSplit = exp.splits.find((s) => s.userId === userId);
      if (userSplit && userSplit.amount > 0) {
        monthlyPersonalSpend = roundCurrency(monthlyPersonalSpend + userSplit.amount);
        const entry = catMap.get(exp.category) ?? { amount: 0, count: 0 };
        entry.amount = roundCurrency(entry.amount + userSplit.amount);
        entry.count += 1;
        catMap.set(exp.category, entry);
      }
    }
  }

  // Owed / Owe across user's groups
  let youAreOwed = 0;
  let youOwe = 0;

  for (const group of groups) {
    if (!group.memberIds.includes(userId)) continue;
    const gExpenses = expenses.filter((e) => e.scope === 'group' && e.groupId === group.id);
    const gSettlements = settlements.filter((s) => s.groupId === group.id);
    const balances = calculateGroupBalances(group.memberIds, gExpenses, gSettlements);
    const userBal = roundCurrency(balances[userId] ?? 0);

    if (userBal > 0.01) {
      youAreOwed = roundCurrency(youAreOwed + userBal);
    } else if (userBal < -0.01) {
      youOwe = roundCurrency(youOwe + Math.abs(userBal));
    }
  }

  const netBalance = roundCurrency(youAreOwed - youOwe);

  const categoryTotals = EXPENSE_CATEGORIES.map((category) => {
    const data = catMap.get(category) ?? { amount: 0, count: 0 };
    const percentage =
      monthlyPersonalSpend > 0 ? Math.round((data.amount / monthlyPersonalSpend) * 1000) / 10 : 0;
    return {
      category,
      amount: data.amount,
      percentage,
      count: data.count,
    };
  }).sort((a, b) => b.amount - a.amount);

  return {
    monthlyPersonalSpend,
    youAreOwed,
    youOwe,
    netBalance,
    categoryTotals,
    totalTrackedSpend: monthlyPersonalSpend,
  };
}

export interface SmartInsights {
  topCategory: {
    category: ExpenseCategory;
    amount: number;
    percentage: number;
  } | null;
  highestGroup: {
    groupId: string;
    groupName: string;
    totalSpend: number;
    expenseCount: number;
  } | null;
  averageDailySpend: number;
  activeDaysCount: number;
}

/**
 * Computes Monthly & Category Smart Insights:
 * - Top spending category (by user's personal + group share)
 * - Highest group spend (total group expense volume across user's groups)
 * - Average daily spend (across span of tracked expense dates in current period)
 */
export function computeSmartInsights(
  userId: string,
  groups: Group[],
  expenses: Expense[]
): SmartInsights {
  const metrics = computeDashboardMetrics(userId, groups, expenses, []);
  const topCat = metrics.categoryTotals.find((c) => c.amount > 0) ?? null;

  const userGroups = groups.filter((g) => g.memberIds.includes(userId));
  let highestGroup: SmartInsights['highestGroup'] = null;
  for (const g of userGroups) {
    const gExps = expenses.filter((e) => e.scope === 'group' && e.groupId === g.id);
    const totalSpend = roundCurrency(gExps.reduce((acc, e) => acc + e.amount, 0));
    if (totalSpend > 0 && (!highestGroup || totalSpend > highestGroup.totalSpend)) {
      highestGroup = {
        groupId: g.id,
        groupName: g.name,
        totalSpend,
        expenseCount: gExps.length,
      };
    }
  }

  // Determine span of tracked days for the user's relevant expenses
  const relevantDates: number[] = [];
  for (const exp of expenses) {
    const relevant =
      (exp.scope === 'personal' && exp.paidByUserId === userId) ||
      (exp.scope === 'group' && exp.splits.some((s) => s.userId === userId && s.amount > 0));
    if (!relevant) continue;
    const t = Date.parse(exp.date);
    if (!Number.isNaN(t)) relevantDates.push(t);
  }

  let activeDaysCount = 1;
  if (relevantDates.length > 0) {
    const minDay = Math.min(...relevantDates);
    const maxDay = Math.max(...relevantDates);
    const spanDays = Math.floor((maxDay - minDay) / (1000 * 60 * 60 * 24)) + 1;
    activeDaysCount = Math.max(1, spanDays);
  }

  const averageDailySpend =
    metrics.monthlyPersonalSpend > 0
      ? roundCurrency(metrics.monthlyPersonalSpend / activeDaysCount)
      : 0;

  return {
    topCategory: topCat
      ? {
          category: topCat.category,
          amount: topCat.amount,
          percentage: topCat.percentage,
        }
      : null,
    highestGroup,
    averageDailySpend,
    activeDaysCount,
  };
}

function escapeCsvCell(value: string | number | undefined): string {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportExpensesToCsv(
  expenses: Expense[],
  users: User[],
  groups: Group[]
): string {
  const userById = new Map(users.map((u) => [u.id, u.name]));
  const groupById = new Map(groups.map((g) => [g.id, g.name]));

  const headers = [
    'Date',
    'Title',
    'Scope',
    'Group',
    'Category',
    'Amount (INR)',
    'Paid By',
    'Payment Mode',
    'Split Type',
    'Source',
    'Notes',
  ];

  const rows = expenses.map((e) => [
    e.date,
    e.title,
    e.scope,
    e.groupId ? groupById.get(e.groupId) ?? '' : 'Personal',
    e.category,
    e.amount.toFixed(2),
    userById.get(e.paidByUserId) ?? e.paidByUserId,
    e.paymentMode,
    e.splitType,
    e.source,
    e.notes ?? '',
  ]);

  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}
