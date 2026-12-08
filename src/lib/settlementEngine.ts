import type { Expense, ExpenseSplit, Settlement, SplitType } from '../types/models';

export interface SplitParticipantInput {
  userId: string;
  exactAmount?: number;
  percentage?: number;
  shares?: number;
}

export interface SplitComputationResult {
  splits: ExpenseSplit[];
  valid: boolean;
  error?: string;
}

export interface SuggestedTransfer {
  fromUserId: string;
  toUserId: string;
  amount: number;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Parses user-typed INR amounts safely (handles commas, ₹ symbol, Rs., whitespace).
 */
export function parseAmountInput(raw: string | number): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : NaN;
  }
  const cleaned = raw.replace(/[₹,\s]/g, '').replace(/^rs\.?/i, '').trim();
  if (!cleaned) return NaN;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : NaN;
}

/**
 * Computes exact per-user splits for Equal, Exact, Percentage, and Shares modes.
 * Distributes rounding remainders deterministically so sum(splits) === totalAmount.
 * Also returns live preview splits for Exact and Percentage while editing.
 */
export function computeExpenseSplits(
  totalAmount: number,
  splitType: SplitType,
  participants: SplitParticipantInput[]
): SplitComputationResult {
  const cleanTotal = Number.isFinite(totalAmount) ? roundCurrency(totalAmount) : NaN;
  if (!Number.isFinite(cleanTotal) || cleanTotal <= 0) {
    return { splits: [], valid: false, error: 'Total amount must be greater than ₹0.' };
  }
  if (participants.length === 0) {
    return { splits: [], valid: false, error: 'Select at least one participant.' };
  }

  if (splitType === 'equal') {
    const totalPaise = Math.round(cleanTotal * 100);
    const basePaise = Math.floor(totalPaise / participants.length);
    const remainder = totalPaise - basePaise * participants.length;

    const splits: ExpenseSplit[] = participants.map((p, idx) => ({
      userId: p.userId,
      amount: (basePaise + (idx < remainder ? 1 : 0)) / 100,
    }));
    return { splits, valid: true };
  }

  if (splitType === 'exact') {
    const splits: ExpenseSplit[] = participants.map((p) => {
      const val = Number(p.exactAmount ?? 0);
      return {
        userId: p.userId,
        amount: Number.isFinite(val) ? roundCurrency(val) : 0,
      };
    });
    const hasNegative = splits.some((s) => !Number.isFinite(s.amount) || s.amount < 0);
    if (hasNegative) {
      return { splits, valid: false, error: 'Exact amounts cannot be negative.' };
    }
    const sum = roundCurrency(splits.reduce((acc, s) => acc + s.amount, 0));
    const diff = roundCurrency(cleanTotal - sum);
    if (Math.abs(diff) > 0.01) {
      const direction = diff > 0 ? `₹${diff.toFixed(2)} remaining` : `₹${Math.abs(diff).toFixed(2)} over`;
      return {
        splits,
        valid: false,
        error: `Exact split mismatch (${direction}).`,
      };
    }
    return { splits, valid: true };
  }

  if (splitType === 'percentage') {
    const pcts = participants.map((p) => Number(p.percentage ?? 0));
    if (pcts.some((pct) => !Number.isFinite(pct) || pct < 0)) {
      return { splits: [], valid: false, error: 'Percentages cannot be negative.' };
    }
    const pctSum = roundCurrency(pcts.reduce((acc, v) => acc + v, 0));
    if (Math.abs(pctSum - 100) > 0.05) {
      // Return live calculated rupee preview for each participant even while adjusting %
      const previewSplits: ExpenseSplit[] = participants.map((p) => {
        const pct = Number(p.percentage ?? 0);
        return {
          userId: p.userId,
          amount: roundCurrency((cleanTotal * pct) / 100),
          percentage: roundCurrency(pct),
        };
      });
      return {
        splits: previewSplits,
        valid: false,
        error: `Percentages must add up to 100% (currently ${pctSum.toFixed(1)}%).`,
      };
    }

    const totalPaise = Math.round(cleanTotal * 100);
    const rawPaise = participants.map((p) => (totalPaise * Number(p.percentage ?? 0)) / 100);
    const floored = rawPaise.map((v) => Math.floor(v));
    let remainder = totalPaise - floored.reduce((a, b) => a + b, 0);

    // Largest remainder method for fair paise allocation
    const order = rawPaise
      .map((val, idx) => ({ idx, frac: val - floored[idx] }))
      .sort((a, b) => b.frac - a.frac);

    for (let i = 0; i < remainder; i++) {
      floored[order[i % order.length].idx] += 1;
    }

    const splits: ExpenseSplit[] = participants.map((p, idx) => ({
      userId: p.userId,
      amount: floored[idx] / 100,
      percentage: roundCurrency(Number(p.percentage ?? 0)),
    }));
    return { splits, valid: true };
  }

  // Shares split
  const shares = participants.map((p) => Number(p.shares ?? 0));
  if (shares.some((sh) => !Number.isFinite(sh) || sh < 0)) {
    return { splits: [], valid: false, error: 'Shares cannot be negative.' };
  }
  const totalShares = shares.reduce((acc, v) => acc + v, 0);
  if (totalShares <= 0) {
    return { splits: [], valid: false, error: 'Total shares must be greater than 0.' };
  }

  const totalPaise = Math.round(cleanTotal * 100);
  const rawPaise = shares.map((sh) => (totalPaise * sh) / totalShares);
  const floored = rawPaise.map((v) => Math.floor(v));
  const remainder = totalPaise - floored.reduce((a, b) => a + b, 0);

  const order = rawPaise
    .map((val, idx) => ({ idx, frac: val - floored[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < remainder; i++) {
    floored[order[i % order.length].idx] += 1;
  }

  const splits: ExpenseSplit[] = participants.map((p, idx) => ({
    userId: p.userId,
    amount: floored[idx] / 100,
    shares: Number(p.shares ?? 0),
  }));
  return { splits, valid: true };
}

/**
 * Calculates net balance for every member in a group.
 * Positive balance = member is owed money.
 * Negative balance = member owes money.
 */
export function calculateGroupBalances(
  memberIds: string[],
  groupExpenses: Expense[],
  groupSettlements: Settlement[]
): Record<string, number> {
  const balances: Record<string, number> = {};
  for (const id of memberIds) {
    balances[id] = 0;
  }

  for (const exp of groupExpenses) {
    if (exp.scope !== 'group') continue;
    balances[exp.paidByUserId] = roundCurrency((balances[exp.paidByUserId] ?? 0) + exp.amount);
    for (const split of exp.splits) {
      balances[split.userId] = roundCurrency((balances[split.userId] ?? 0) - split.amount);
    }
  }

  // Apply recorded settlements (both pending verification and verified reduce active debt so users don't double-pay)
  for (const st of groupSettlements) {
    balances[st.fromUserId] = roundCurrency((balances[st.fromUserId] ?? 0) + st.amount);
    balances[st.toUserId] = roundCurrency((balances[st.toUserId] ?? 0) - st.amount);
  }

  return balances;
}

export interface MemberSplitBreakdown {
  userId: string;
  totalPaid: number;
  totalShare: number;
  settledOut: number;
  settledIn: number;
  netPosition: number;
}

/**
 * Calculates per-member "Who Paid What" vs "Who Owes What Share" and resulting Net Position.
 */
export function calculateMemberBreakdown(
  memberIds: string[],
  groupExpenses: Expense[],
  groupSettlements: Settlement[]
): MemberSplitBreakdown[] {
  const paidMap: Record<string, number> = {};
  const shareMap: Record<string, number> = {};
  const settledOutMap: Record<string, number> = {};
  const settledInMap: Record<string, number> = {};

  for (const id of memberIds) {
    paidMap[id] = 0;
    shareMap[id] = 0;
    settledOutMap[id] = 0;
    settledInMap[id] = 0;
  }

  for (const exp of groupExpenses) {
    if (exp.scope !== 'group') continue;
    paidMap[exp.paidByUserId] = roundCurrency((paidMap[exp.paidByUserId] ?? 0) + exp.amount);
    for (const sp of exp.splits) {
      shareMap[sp.userId] = roundCurrency((shareMap[sp.userId] ?? 0) + sp.amount);
    }
  }

  for (const st of groupSettlements) {
    settledOutMap[st.fromUserId] = roundCurrency((settledOutMap[st.fromUserId] ?? 0) + st.amount);
    settledInMap[st.toUserId] = roundCurrency((settledInMap[st.toUserId] ?? 0) + st.amount);
  }

  return memberIds.map((userId) => {
    const totalPaid = roundCurrency(paidMap[userId] ?? 0);
    const totalShare = roundCurrency(shareMap[userId] ?? 0);
    const settledOut = roundCurrency(settledOutMap[userId] ?? 0);
    const settledIn = roundCurrency(settledInMap[userId] ?? 0);
    const netPosition = roundCurrency(totalPaid - totalShare + settledOut - settledIn);
    return {
      userId,
      totalPaid,
      totalShare,
      settledOut,
      settledIn,
      netPosition,
    };
  });
}

/**
 * Extracts an INR amount and clean description from casual group chat expense messages
 * such as "Paid ₹900 for snacks" or "Spent Rs. 1,250 on cab to Baga".
 */
export function extractChatExpenseHint(
  text: string
): { amount: number; title: string } | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const match =
    trimmed.match(/(?:₹|rs\.?|inr)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i) ??
    trimmed.match(/\b(?:paid|spent|billed|got|booked|cost)\s+([0-9][0-9,]*(?:\.[0-9]{1,2})?)\b/i);

  if (!match?.[1]) return null;
  const amount = roundCurrency(Number(match[1].replace(/,/g, '')));
  if (!Number.isFinite(amount) || amount <= 0) return null;

  // Try extracting phrase after "for" or "on", otherwise clean the sentence
  const forMatch = trimmed.match(/\b(?:for|on|towards|at)\s+([^.!?\n]{2,50})/i);
  let title = forMatch?.[1]?.trim() ?? '';
  if (!title) {
    title = trimmed
      .replace(/(?:paid|spent|billed|i\s+paid|we\s+paid)/gi, '')
      .replace(/(?:₹|rs\.?|inr)\s*[0-9][0-9,]*(?:\.[0-9]{1,2})?/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  if (!title) title = 'Group Expense';
  title = title.charAt(0).toUpperCase() + title.slice(1);

  return { amount, title: title.slice(0, 60) };
}

/**
 * Automatic Simplified Settlement Engine:
 * Given net balances per member, computes minimum net transfers ("Who pays whom how much")
 * using greedy matching of largest debtor with largest creditor.
 */
export function simplifyGroupDebts(balances: Record<string, number>): SuggestedTransfer[] {
  const debtors: Array<{ userId: string; amount: number }> = [];
  const creditors: Array<{ userId: string; amount: number }> = [];

  for (const [userId, rawBal] of Object.entries(balances)) {
    const bal = roundCurrency(rawBal);
    if (bal < -0.01) {
      debtors.push({ userId, amount: Math.abs(bal) });
    } else if (bal > 0.01) {
      creditors.push({ userId, amount: bal });
    }
  }

  debtors.sort((a, b) => b.amount - a.amount || a.userId.localeCompare(b.userId));
  creditors.sort((a, b) => b.amount - a.amount || a.userId.localeCompare(b.userId));

  const transfers: SuggestedTransfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const settleAmount = roundCurrency(Math.min(debtor.amount, creditor.amount));

    if (settleAmount >= 0.01) {
      transfers.push({
        fromUserId: debtor.userId,
        toUserId: creditor.userId,
        amount: settleAmount,
      });
    }

    debtor.amount = roundCurrency(debtor.amount - settleAmount);
    creditor.amount = roundCurrency(creditor.amount - settleAmount);

    if (debtor.amount < 0.01) i++;
    if (creditor.amount < 0.01) j++;
  }

  return transfers;
}

/**
 * Generates a standard NPCI UPI deep link:
 * upi://pay?pa=<upiId>&pn=<name>&am=<amount>&cu=INR&tn=<note>
 */
export function buildUpiDeepLink(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  note?: string;
}): string {
  const pa = encodeURIComponent(params.upiId.trim());
  const pn = encodeURIComponent(params.payeeName.trim());
  const am = roundCurrency(params.amount).toFixed(2);
  const tn = params.note ? `&tn=${encodeURIComponent(params.note.trim())}` : '';
  return `upi://pay?pa=${pa}&pn=${pn}&am=${am}&cu=INR${tn}`;
}

/**
 * Generates a deterministic 21x21 QR-like visual matrix (with standard 3 finder patterns)
 * from any string so the UPI preview modal renders a crisp, zero-dependency SVG QR preview.
 */
export function generateQrMatrix(payload: string, size = 21): boolean[][] {
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = isBorder || isCenter;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
  }

  // Deterministic hash stream from payload for data modules
  let seed = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    seed ^= payload.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }

  const isReserved = (r: number, c: number) => {
    const topLeft = r < 8 && c < 8;
    const topRight = r < 8 && c >= size - 8;
    const bottomLeft = r >= size - 8 && c < 8;
    const timing = r === 6 || c === 6;
    return topLeft || topRight || bottomLeft || timing;
  };

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (isReserved(r, c)) continue;
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      grid[r][c] = (seed & 1) === 1;
    }
  }

  return grid;
}
