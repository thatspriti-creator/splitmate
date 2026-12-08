import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUpiDeepLink,
  calculateGroupBalances,
  calculateMemberBreakdown,
  computeExpenseSplits,
  extractChatExpenseHint,
  generateQrMatrix,
  parseAmountInput,
  simplifyGroupDebts,
} from './settlementEngine';
import { computeSmartInsights } from './analytics';
import type { Expense, Group, Settlement } from '../types/models';

test('equal split handles indivisible INR amounts with exact paise conservation', () => {
  const result = computeExpenseSplits(100, 'equal', [
    { userId: 'u1' },
    { userId: 'u2' },
    { userId: 'u3' },
  ]);

  assert.equal(result.valid, true);
  assert.equal(result.splits.length, 3);
  assert.equal(result.splits[0].amount, 33.34);
  assert.equal(result.splits[1].amount, 33.33);
  assert.equal(result.splits[2].amount, 33.33);
  const sum = result.splits.reduce((acc, s) => acc + s.amount, 0);
  assert.equal(Math.round(sum * 100), 10000);
});

test('exact split validates total match and rejects mismatches', () => {
  const invalid = computeExpenseSplits(1000, 'exact', [
    { userId: 'u1', exactAmount: 600 },
    { userId: 'u2', exactAmount: 350 },
  ]);
  assert.equal(invalid.valid, false);
  assert.match(invalid.error ?? '', /remaining/i);

  const valid = computeExpenseSplits(1000, 'exact', [
    { userId: 'u1', exactAmount: 650 },
    { userId: 'u2', exactAmount: 350 },
  ]);
  assert.equal(valid.valid, true);
  assert.equal(valid.splits[0].amount, 650);
  assert.equal(valid.splits[1].amount, 350);
});

test('percentage split validates 100% sum and computes exact amounts', () => {
  const invalid = computeExpenseSplits(2000, 'percentage', [
    { userId: 'u1', percentage: 60 },
    { userId: 'u2', percentage: 30 },
  ]);
  assert.equal(invalid.valid, false);

  const valid = computeExpenseSplits(2000, 'percentage', [
    { userId: 'u1', percentage: 60 },
    { userId: 'u2', percentage: 40 },
  ]);
  assert.equal(valid.valid, true);
  assert.equal(valid.splits[0].amount, 1200);
  assert.equal(valid.splits[1].amount, 800);
});

test('shares split distributes proportionally with rounding remainder', () => {
  const valid = computeExpenseSplits(500, 'shares', [
    { userId: 'u1', shares: 2 },
    { userId: 'u2', shares: 1 },
  ]);
  assert.equal(valid.valid, true);
  assert.equal(valid.splits[0].amount, 333.33);
  assert.equal(valid.splits[1].amount, 166.67);
});

test('simplified settlement engine computes minimum net transfers across multi-person expenses and settlements', () => {
  const expenses: Expense[] = [
    {
      id: 'e1',
      title: 'Villa Stay',
      amount: 9000,
      category: 'Travel & Stay',
      paymentMode: 'UPI',
      date: '2026-12-01',
      createdAt: '2026-12-01T10:00:00Z',
      scope: 'group',
      groupId: 'g1',
      paidByUserId: 'u1',
      splitType: 'equal',
      splits: [
        { userId: 'u1', amount: 3000 },
        { userId: 'u2', amount: 3000 },
        { userId: 'u3', amount: 3000 },
      ],
      source: 'manual',
    },
    {
      id: 'e2',
      title: 'Seafood Dinner',
      amount: 3000,
      category: 'Food & Dining',
      paymentMode: 'Card',
      date: '2026-12-02',
      createdAt: '2026-12-02T20:00:00Z',
      scope: 'group',
      groupId: 'g1',
      paidByUserId: 'u2',
      splitType: 'equal',
      splits: [
        { userId: 'u1', amount: 1000 },
        { userId: 'u2', amount: 1000 },
        { userId: 'u3', amount: 1000 },
      ],
      source: 'manual',
    },
  ];

  // Net balances: u1 = +5000, u2 = -1000, u3 = -4000
  const balances = calculateGroupBalances(['u1', 'u2', 'u3'], expenses, []);
  assert.equal(balances.u1, 5000);
  assert.equal(balances.u2, -1000);
  assert.equal(balances.u3, -4000);

  const breakdown = calculateMemberBreakdown(['u1', 'u2', 'u3'], expenses, []);
  assert.deepEqual(breakdown[0], {
    userId: 'u1',
    totalPaid: 9000,
    totalShare: 4000,
    settledOut: 0,
    settledIn: 0,
    netPosition: 5000,
  });
  assert.deepEqual(breakdown[2], {
    userId: 'u3',
    totalPaid: 0,
    totalShare: 4000,
    settledOut: 0,
    settledIn: 0,
    netPosition: -4000,
  });

  const transfers = simplifyGroupDebts(balances);
  assert.equal(transfers.length, 2);
  assert.deepEqual(transfers[0], { fromUserId: 'u3', toUserId: 'u1', amount: 4000 });
  assert.deepEqual(transfers[1], { fromUserId: 'u2', toUserId: 'u1', amount: 1000 });

  // After u3 settles 4000 with u1
  const settlements: Settlement[] = [
    {
      id: 's1',
      groupId: 'g1',
      fromUserId: 'u3',
      toUserId: 'u1',
      amount: 4000,
      upiLink: 'upi://pay?pa=u1@okaxis&pn=U1&am=4000.00&cu=INR',
      status: 'verified',
      createdAt: '2026-12-03T10:00:00Z',
    },
  ];
  const updatedBalances = calculateGroupBalances(['u1', 'u2', 'u3'], expenses, settlements);
  const updatedTransfers = simplifyGroupDebts(updatedBalances);
  assert.equal(updatedTransfers.length, 1);
  assert.deepEqual(updatedTransfers[0], { fromUserId: 'u2', toUserId: 'u1', amount: 1000 });
});

test('extractChatExpenseHint parses quick chat expense notes accurately', () => {
  assert.deepEqual(extractChatExpenseHint('Paid ₹900 for snacks'), {
    amount: 900,
    title: 'Snacks',
  });
  assert.deepEqual(extractChatExpenseHint('Spent Rs. 1,250 on cab to Baga beach'), {
    amount: 1250,
    title: 'Cab to Baga beach',
  });
  assert.equal(extractChatExpenseHint('See you all at 7 PM near the shack!'), null);
});

test('buildUpiDeepLink creates valid NPCI UPI URI and QR matrix has expected dimensions', () => {
  const link = buildUpiDeepLink({
    upiId: 'aarav.sharma@okhdfcbank',
    payeeName: 'Aarav Sharma',
    amount: 1450.5,
    note: 'Goa Trip Settlement',
  });
  assert.equal(
    link,
    'upi://pay?pa=aarav.sharma%40okhdfcbank&pn=Aarav%20Sharma&am=1450.50&cu=INR&tn=Goa%20Trip%20Settlement'
  );

  const qr = generateQrMatrix(link, 21);
  assert.equal(qr.length, 21);
  assert.equal(qr[0].length, 21);
  assert.equal(qr[0][0], true); // top-left finder border
});

test('parseAmountInput handles formatted INR strings and invalid inputs cleanly', () => {
  assert.equal(parseAmountInput('1500'), 1500);
  assert.equal(parseAmountInput('₹1,250.50'), 1250.5);
  assert.equal(parseAmountInput('Rs. 900'), 900);
  assert.equal(parseAmountInput('  450.75  '), 450.75);
  assert.equal(Number.isNaN(parseAmountInput('')), true);
  assert.equal(Number.isNaN(parseAmountInput('abc')), true);
});

test('percentage split returns live rupee preview shares even while totals are being adjusted', () => {
  const preview = computeExpenseSplits(2000, 'percentage', [
    { userId: 'u1', percentage: 60 },
    { userId: 'u2', percentage: 25 },
  ]);
  assert.equal(preview.valid, false);
  assert.equal(preview.splits.length, 2);
  assert.equal(preview.splits[0].amount, 1200);
  assert.equal(preview.splits[1].amount, 500);
});

test('computeSmartInsights calculates top category, highest group spend, and average daily spend', () => {
  const groups: Group[] = [
    {
      id: 'g1',
      name: 'Goa Trip',
      description: 'Beach trip',
      category: 'Trip',
      joinCode: 'GOA123',
      createdBy: 'u1',
      adminIds: ['u1'],
      memberIds: ['u1', 'u2'],
      accentColor: 'violet',
      createdAt: '2026-12-01T00:00:00Z',
    },
    {
      id: 'g2',
      name: 'Flatmates',
      description: 'Apartment',
      category: 'Home',
      joinCode: 'FLAT12',
      createdBy: 'u1',
      adminIds: ['u1'],
      memberIds: ['u1', 'u2'],
      accentColor: 'emerald',
      createdAt: '2026-12-01T00:00:00Z',
    },
  ];
  const expenses: Expense[] = [
    {
      id: 'e1',
      title: 'Hotel',
      amount: 6000,
      category: 'Travel & Stay',
      paymentMode: 'UPI',
      date: '2026-12-01',
      createdAt: '2026-12-01T10:00:00Z',
      scope: 'group',
      groupId: 'g1',
      paidByUserId: 'u1',
      splitType: 'equal',
      splits: [
        { userId: 'u1', amount: 3000 },
        { userId: 'u2', amount: 3000 },
      ],
      source: 'manual',
    },
    {
      id: 'e2',
      title: 'Groceries',
      amount: 2000,
      category: 'Food & Dining',
      paymentMode: 'UPI',
      date: '2026-12-03',
      createdAt: '2026-12-03T10:00:00Z',
      scope: 'group',
      groupId: 'g2',
      paidByUserId: 'u1',
      splitType: 'equal',
      splits: [
        { userId: 'u1', amount: 1000 },
        { userId: 'u2', amount: 1000 },
      ],
      source: 'manual',
    },
  ];

  const insights = computeSmartInsights('u1', groups, expenses);
  assert.equal(insights.topCategory?.category, 'Travel & Stay');
  assert.equal(insights.topCategory?.amount, 3000);
  assert.equal(insights.highestGroup?.groupName, 'Goa Trip');
  assert.equal(insights.highestGroup?.totalSpend, 6000);
  assert.equal(insights.activeDaysCount, 3);
  assert.equal(insights.averageDailySpend, 1333.33);
});

