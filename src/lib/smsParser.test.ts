import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBankSms, SAMPLE_BANK_SMS } from './smsParser';
import { computeDashboardMetrics, exportExpensesToCsv, formatINR } from './analytics';
import type { Expense, Group, User } from '../types/models';

test('parses HDFC UPI food SMS accurately', () => {
  const parsed = parseBankSms(SAMPLE_BANK_SMS[0].text);
  assert.equal(parsed.amount, 648);
  assert.equal(parsed.merchant, 'Swiggy Instamart');
  assert.equal(parsed.paymentMode, 'UPI');
  assert.equal(parsed.date, '2026-12-07');
  assert.equal(parsed.suggestedCategory, 'Food & Dining');
  assert.equal(parsed.accountHint, 'XX4821');
  assert.equal(parsed.referenceId, '634198204112');
  assert.equal(parsed.confidence, 'high');
});

test('parses SBI compact date UPI travel SMS accurately', () => {
  const parsed = parseBankSms(SAMPLE_BANK_SMS[1].text);
  assert.equal(parsed.amount, 4200);
  assert.equal(parsed.merchant, 'Zostel Goa Stay');
  assert.equal(parsed.paymentMode, 'UPI');
  assert.equal(parsed.date, '2026-12-05');
  assert.equal(parsed.suggestedCategory, 'Travel & Stay');
  assert.equal(parsed.confidence, 'high');
});

test('parses ICICI Credit Card entertainment SMS accurately', () => {
  const parsed = parseBankSms(SAMPLE_BANK_SMS[2].text);
  assert.equal(parsed.amount, 1180);
  assert.equal(parsed.merchant, 'Bookmyshow Imax Bengaluru');
  assert.equal(parsed.paymentMode, 'Card');
  assert.equal(parsed.date, '2026-12-06');
  assert.equal(parsed.suggestedCategory, 'Entertainment');
  assert.equal(parsed.accountLabel, 'Card XX7712');
});

test('extracts masked UPI handle and honors custom SMS category rules', () => {
  const sms =
    'INR 850.00 debited from HDFC A/c XX4821 via UPI to blue.tokai@okhdfcbank on 08-12-2026 Ref 8923412.';
  const parsed = parseBankSms(sms, '2026-12-08', [
    { id: 'r1', keyword: 'blue.tokai', category: 'Food & Dining' },
  ]);
  assert.equal(parsed.amount, 850);
  assert.equal(parsed.upiHandle, 'blue.tokai@okhdfcbank');
  assert.equal(parsed.accountLabel, 'Acct XX4821 · blue.tokai@okhdfcbank');
  assert.equal(parsed.suggestedCategory, 'Food & Dining');
});

test('parses Axis Bank NetBanking utility bill SMS accurately', () => {
  const parsed = parseBankSms(SAMPLE_BANK_SMS[3].text);
  assert.equal(parsed.amount, 2340.5);
  assert.equal(parsed.merchant, 'Bescom Electricity Bill');
  assert.equal(parsed.paymentMode, 'Bank');
  assert.equal(parsed.date, '2026-12-04');
  assert.equal(parsed.suggestedCategory, 'Bills & Utilities');
  assert.equal(parsed.accountLabel, 'Acct XX3190');
});

test('computes Dashboard metrics and CSV export accurately', () => {
  const users: User[] = [
    {
      id: 'u1',
      name: 'Aarav',
      email: 'aarav@test.in',
      passwordHash: 'demo',
      role: 'group_admin',
      upiId: 'aarav@okhdfcbank',
      currency: 'INR',
      avatarColor: '#6366F1',
      createdAt: '2026-11-01T00:00:00Z',
    },
    {
      id: 'u2',
      name: 'Priya',
      email: 'priya@test.in',
      passwordHash: 'demo',
      role: 'member',
      upiId: 'priya@okicici',
      currency: 'INR',
      avatarColor: '#10B981',
      createdAt: '2026-11-01T00:00:00Z',
    },
  ];
  const groups: Group[] = [
    {
      id: 'g1',
      name: 'Goa Trip',
      description: 'Beach weekend',
      category: 'Trip',
      joinCode: 'GOA2026',
      createdBy: 'u1',
      adminIds: ['u1'],
      memberIds: ['u1', 'u2'],
      accentColor: 'indigo',
      createdAt: '2026-11-10T00:00:00Z',
    },
  ];
  const expenses: Expense[] = [
    {
      id: 'e1',
      title: 'Coffee',
      amount: 350,
      category: 'Food & Dining',
      paymentMode: 'UPI',
      date: '2026-12-01',
      createdAt: '2026-12-01T09:00:00Z',
      scope: 'personal',
      paidByUserId: 'u1',
      splitType: 'equal',
      splits: [{ userId: 'u1', amount: 350 }],
      source: 'manual',
    },
    {
      id: 'e2',
      title: 'Scooty Rental',
      amount: 1600,
      category: 'Travel & Stay',
      paymentMode: 'UPI',
      date: '2026-12-02',
      createdAt: '2026-12-02T11:00:00Z',
      scope: 'group',
      groupId: 'g1',
      paidByUserId: 'u1',
      splitType: 'equal',
      splits: [
        { userId: 'u1', amount: 800 },
        { userId: 'u2', amount: 800 },
      ],
      source: 'manual',
    },
  ];

  const metrics = computeDashboardMetrics('u1', groups, expenses, []);
  assert.equal(metrics.monthlyPersonalSpend, 1150);
  assert.equal(metrics.youAreOwed, 800);
  assert.equal(metrics.youOwe, 0);
  assert.equal(metrics.netBalance, 800);

  assert.equal(formatINR(12450), '₹12,450');
  const csv = exportExpensesToCsv(expenses, users, groups);
  assert.match(csv, /Date,Title,Scope,Group/);
  assert.match(csv, /Scooty Rental,group,Goa Trip/);
});
