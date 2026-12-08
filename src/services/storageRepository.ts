import { buildUpiDeepLink } from '../lib/settlementEngine';
import type { SplitMateState } from '../types/models';

const STORAGE_KEY = 'splitmate_app_state_v1';
const STATE_VERSION = 1;

/**
 * Clean repository abstraction layer.
 * Currently backed by localStorage; swap implementation to connect
 * Firebase Firestore, Supabase, or a Spring Boot REST API without touching UI code.
 */
export interface ISplitMateRepository {
  loadState(): SplitMateState;
  saveState(state: SplitMateState): void;
  resetState(): SplitMateState;
  clearSession(state: SplitMateState): SplitMateState;
}

export function createSeedState(): SplitMateState {
  const seedUpiLink1 = buildUpiDeepLink({
    upiId: 'aarav.mehta@okhdfcbank',
    payeeName: 'Aarav Mehta',
    amount: 2400,
    note: 'Goa Beach Escape Settlement',
  });

  const seedUpiLink2 = buildUpiDeepLink({
    upiId: 'ananya.iyer@okicici',
    payeeName: 'Ananya Iyer',
    amount: 1450,
    note: 'Indiranagar Flat 4B Utilities',
  });

  return {
    version: STATE_VERSION,
    currentUserId: null,
    preferences: {
      mobilePreviewMode: false,
      currency: 'INR',
      autoDetectSmsSimulation: true,
      monthlyBudgetThreshold: 20000,
      customSmsRules: [
        { id: 'rule-1', keyword: 'third wave', category: 'Food & Dining' },
        { id: 'rule-2', keyword: 'zostel', category: 'Travel & Stay' },
        { id: 'rule-3', keyword: 'act fiber', category: 'Bills & Utilities' },
      ],
    },
    users: [
      {
        id: 'u-admin',
        name: 'Aarav Mehta',
        email: 'aarav@splitmate.in',
        passwordHash: 'demo123',
        role: 'group_admin',
        upiId: 'aarav.mehta@okhdfcbank',
        phone: '+91 98450 11223',
        currency: 'INR',
        avatarColor: '#6366F1',
        createdAt: '2026-10-15T08:00:00.000Z',
      },
      {
        id: 'u-member',
        name: 'Ananya Iyer',
        email: 'ananya@splitmate.in',
        passwordHash: 'demo123',
        role: 'member',
        upiId: 'ananya.iyer@okicici',
        phone: '+91 98450 44556',
        currency: 'INR',
        avatarColor: '#10B981',
        createdAt: '2026-10-16T09:30:00.000Z',
      },
      {
        id: 'u-rohan',
        name: 'Rohan Kulkarni',
        email: 'rohan@splitmate.in',
        passwordHash: 'demo123',
        role: 'member',
        upiId: 'rohan.k@ybl',
        phone: '+91 99001 77889',
        currency: 'INR',
        avatarColor: '#F59E0B',
        createdAt: '2026-10-18T11:15:00.000Z',
      },
      {
        id: 'u-kabir',
        name: 'Kabir Nair',
        email: 'kabir@splitmate.in',
        passwordHash: 'demo123',
        role: 'member',
        upiId: 'kabir.nair@oksbi',
        phone: '+91 97412 33445',
        currency: 'INR',
        avatarColor: '#8B5CF6',
        createdAt: '2026-10-20T14:00:00.000Z',
      },
      {
        id: 'u-meera',
        name: 'Meera Joshi',
        email: 'meera@splitmate.in',
        passwordHash: 'demo123',
        role: 'member',
        upiId: 'meera.joshi@okaxis',
        phone: '+91 96112 99001',
        currency: 'INR',
        avatarColor: '#F43F5E',
        createdAt: '2026-10-22T16:45:00.000Z',
      },
    ],
    groups: [
      {
        id: 'g-goa',
        name: 'Goa Trip',
        description: '4-day North & South Goa coastal villa, scooters, and beach shack dinners.',
        category: 'Trip',
        joinCode: 'GOA26X',
        createdBy: 'u-admin',
        adminIds: ['u-admin'],
        memberIds: ['u-admin', 'u-member', 'u-rohan', 'u-kabir', 'u-meera'],
        accentColor: 'indigo',
        budgetCap: 40000,
        createdAt: '2026-11-20T10:00:00.000Z',
      },
      {
        id: 'g-flat',
        name: 'Flatmates',
        description: 'Indiranagar 3BHK monthly electricity, fiber broadband, cook, and groceries.',
        category: 'Home',
        joinCode: 'FLAT4B',
        createdBy: 'u-admin',
        adminIds: ['u-admin'],
        memberIds: ['u-admin', 'u-member', 'u-rohan'],
        accentColor: 'emerald',
        budgetCap: 20000,
        createdAt: '2026-11-01T07:30:00.000Z',
      },
      {
        id: 'g-fest',
        name: 'College Fest',
        description: 'Alumni reunion stage pass, acoustic jam night, and merch prints.',
        category: 'Event',
        joinCode: 'FEST26',
        createdBy: 'u-admin',
        adminIds: ['u-admin'],
        memberIds: ['u-admin', 'u-member', 'u-kabir', 'u-meera'],
        accentColor: 'amber',
        createdAt: '2026-11-25T13:15:00.000Z',
      },
    ],
    expenses: [
      {
        id: 'exp-1',
        title: 'Anjuna Pool Villa (3 Nights)',
        amount: 18000,
        category: 'Travel & Stay',
        paymentMode: 'UPI',
        date: '2026-12-03',
        createdAt: '2026-12-03T11:20:00.000Z',
        scope: 'group',
        groupId: 'g-goa',
        paidByUserId: 'u-admin',
        splitType: 'equal',
        splits: [
          { userId: 'u-admin', amount: 3600 },
          { userId: 'u-member', amount: 3600 },
          { userId: 'u-rohan', amount: 3600 },
          { userId: 'u-kabir', amount: 3600 },
          { userId: 'u-meera', amount: 3600 },
        ],
        tags: ['Stay'],
        notes: 'Booked directly with villa host, includes breakfast.',
        source: 'manual',
      },
      {
        id: 'exp-2',
        title: 'Thalassa Sunset Dinner & Drinks',
        amount: 7250,
        category: 'Food & Dining',
        paymentMode: 'Card',
        date: '2026-12-04',
        createdAt: '2026-12-04T21:45:00.000Z',
        scope: 'group',
        groupId: 'g-goa',
        paidByUserId: 'u-member',
        splitType: 'shares',
        splits: [
          { userId: 'u-admin', amount: 1450, shares: 1 },
          { userId: 'u-member', amount: 1450, shares: 1 },
          { userId: 'u-rohan', amount: 1450, shares: 1 },
          { userId: 'u-kabir', amount: 1450, shares: 1 },
          { userId: 'u-meera', amount: 1450, shares: 1 },
        ],
        notes: 'Seafront table near the deck.',
        source: 'manual',
      },
      {
        id: 'exp-3',
        title: '5 Activa Scooty Rentals + Fuel',
        amount: 3500,
        category: 'Travel & Stay',
        paymentMode: 'UPI',
        date: '2026-12-05',
        createdAt: '2026-12-05T09:15:00.000Z',
        scope: 'group',
        groupId: 'g-goa',
        paidByUserId: 'u-rohan',
        splitType: 'equal',
        splits: [
          { userId: 'u-admin', amount: 700 },
          { userId: 'u-member', amount: 700 },
          { userId: 'u-rohan', amount: 700 },
          { userId: 'u-kabir', amount: 700 },
          { userId: 'u-meera', amount: 700 },
        ],
        notes: 'Picked up near Vagator junction.',
        source: 'chat_callout',
      },
      {
        id: 'exp-4',
        title: 'BESCOM Electricity & ACT Fiber',
        amount: 4350,
        category: 'Bills & Utilities',
        paymentMode: 'Bank',
        date: '2026-12-02',
        createdAt: '2026-12-02T14:10:00.000Z',
        scope: 'group',
        groupId: 'g-flat',
        paidByUserId: 'u-member',
        splitType: 'equal',
        splits: [
          { userId: 'u-admin', amount: 1450 },
          { userId: 'u-member', amount: 1450 },
          { userId: 'u-rohan', amount: 1450 },
        ],
        notes: 'November billing cycle paid via NetBanking.',
        source: 'sms',
        smsRecordId: 'sms-rec-1',
      },
      {
        id: 'exp-5',
        title: 'BigBasket Weekly Groceries',
        amount: 2790,
        category: 'Food & Dining',
        paymentMode: 'UPI',
        date: '2026-12-06',
        createdAt: '2026-12-06T18:30:00.000Z',
        scope: 'group',
        groupId: 'g-flat',
        paidByUserId: 'u-admin',
        splitType: 'percentage',
        splits: [
          { userId: 'u-admin', amount: 1116, percentage: 40 },
          { userId: 'u-member', amount: 837, percentage: 30 },
          { userId: 'u-rohan', amount: 837, percentage: 30 },
        ],
        notes: 'Includes coffee beans and pantry stock.',
        source: 'manual',
      },
      {
        id: 'exp-6',
        title: 'Fest Stage Passes & Merch Hoodies',
        amount: 4800,
        category: 'Entertainment',
        paymentMode: 'Card',
        date: '2026-12-06',
        createdAt: '2026-12-06T15:00:00.000Z',
        scope: 'group',
        groupId: 'g-fest',
        paidByUserId: 'u-kabir',
        splitType: 'equal',
        splits: [
          { userId: 'u-admin', amount: 1200 },
          { userId: 'u-member', amount: 1200 },
          { userId: 'u-kabir', amount: 1200 },
          { userId: 'u-meera', amount: 1200 },
        ],
        notes: 'Early bird group bundle for 4.',
        source: 'manual',
      },
      {
        id: 'exp-7',
        title: 'Third Wave Coffee & Croissant',
        amount: 540,
        category: 'Food & Dining',
        paymentMode: 'UPI',
        date: '2026-12-07',
        createdAt: '2026-12-07T09:40:00.000Z',
        scope: 'personal',
        paidByUserId: 'u-admin',
        splitType: 'equal',
        splits: [{ userId: 'u-admin', amount: 540 }],
        notes: 'Morning work session at Indiranagar 12th Main.',
        source: 'sms',
        smsRecordId: 'sms-rec-2',
      },
      {
        id: 'exp-8',
        title: 'Decathlon Running Shoes',
        amount: 3499,
        category: 'Shopping',
        paymentMode: 'Card',
        date: '2026-12-05',
        createdAt: '2026-12-05T17:25:00.000Z',
        scope: 'personal',
        paidByUserId: 'u-admin',
        splitType: 'equal',
        splits: [{ userId: 'u-admin', amount: 3499 }],
        notes: 'Kalenji trail trainers.',
        source: 'manual',
      },
      {
        id: 'exp-9',
        title: 'BookMyShow IMAX Ticket',
        amount: 780,
        category: 'Entertainment',
        paymentMode: 'UPI',
        date: '2026-12-07',
        createdAt: '2026-12-07T19:10:00.000Z',
        scope: 'personal',
        paidByUserId: 'u-member',
        splitType: 'equal',
        splits: [{ userId: 'u-member', amount: 780 }],
        notes: 'Evening screening at Orion Mall.',
        source: 'manual',
      },
      {
        id: 'exp-10',
        title: 'Airport Uber Premier',
        amount: 1280,
        category: 'Travel & Stay',
        paymentMode: 'UPI',
        date: '2026-12-08',
        createdAt: '2026-12-08T06:20:00.000Z',
        scope: 'personal',
        paidByUserId: 'u-admin',
        splitType: 'equal',
        splits: [{ userId: 'u-admin', amount: 1280 }],
        notes: 'Kempegowda Terminal 2 pickup.',
        source: 'manual',
      },
    ],
    messages: [
      {
        id: 'msg-1',
        groupId: 'g-goa',
        senderId: 'u-admin',
        text: 'Villa check-in is confirmed for 2 PM! Paid the full 3-night deposit via UPI so we locked the early-bird rate.',
        createdAt: '2026-12-03T11:25:00.000Z',
        kind: 'text',
      },
      {
        id: 'msg-2',
        groupId: 'g-goa',
        senderId: 'u-member',
        text: 'Booked Thalassa table for sunset — added the dinner bill split for everyone.',
        createdAt: '2026-12-04T21:50:00.000Z',
        kind: 'expense_callout',
        calloutAmount: 7250,
        calloutCategory: 'Food & Dining',
        linkedExpenseId: 'exp-2',
      },
      {
        id: 'msg-3',
        groupId: 'g-goa',
        senderId: 'u-rohan',
        text: 'Grabbed all 5 scooters + topped up petrol at Vagator.',
        createdAt: '2026-12-05T09:18:00.000Z',
        kind: 'expense_callout',
        calloutAmount: 3500,
        calloutCategory: 'Travel & Stay',
        linkedExpenseId: 'exp-3',
      },
      {
        id: 'msg-4',
        groupId: 'g-goa',
        senderId: 'u-meera',
        text: 'This was the smoothest trip tally ever. Settling my share via UPI tonight!',
        createdAt: '2026-12-07T16:40:00.000Z',
        kind: 'text',
      },
      {
        id: 'msg-5',
        groupId: 'g-flat',
        senderId: 'u-member',
        text: 'Cleared BESCOM & ACT Fiber bills for November — auto-parsed from my bank SMS.',
        createdAt: '2026-12-02T14:12:00.000Z',
        kind: 'text',
      },
      {
        id: 'msg-6',
        groupId: 'g-fest',
        senderId: 'u-kabir',
        text: 'Collected all 4 alumni passes and hoodies from the campus counter.',
        createdAt: '2026-12-06T15:05:00.000Z',
        kind: 'text',
      },
    ],
    settlements: [
      {
        id: 'set-1',
        groupId: 'g-goa',
        fromUserId: 'u-kabir',
        toUserId: 'u-admin',
        amount: 2400,
        upiLink: seedUpiLink1,
        status: 'pending_verification',
        note: 'Partial UPI transfer for Goa villa share',
        createdAt: '2026-12-07T18:10:00.000Z',
      },
      {
        id: 'set-2',
        groupId: 'g-flat',
        fromUserId: 'u-rohan',
        toUserId: 'u-member',
        amount: 1450,
        upiLink: seedUpiLink2,
        status: 'verified',
        note: 'November electricity & broadband share',
        createdAt: '2026-12-05T12:00:00.000Z',
        verifiedByUserId: 'u-admin',
        verifiedAt: '2026-12-05T13:15:00.000Z',
      },
    ],
    smsRecords: [
      {
        id: 'sms-rec-1',
        rawSms:
          'Your Axis Bank A/c XX3190 has been debited with Rs. 4,350.00 on 02-12-2026 towards BESCOM ELECTRICITY & ACT FIBER via NetBanking Ref AXN8829104.',
        amount: 4350,
        merchant: 'Bescom Electricity & Act Fiber',
        paymentMode: 'Bank',
        date: '2026-12-02',
        suggestedCategory: 'Bills & Utilities',
        accountHint: 'XX3190',
        accountLabel: 'Acct XX3190',
        referenceId: 'AXN8829104',
        savedAsExpenseId: 'exp-4',
        scope: 'group',
        groupId: 'g-flat',
        detectedAt: '2026-12-02T14:09:00.000Z',
        detectedByUserId: 'u-member',
      },
      {
        id: 'sms-rec-2',
        rawSms:
          'Sent Rs.540.00 from HDFC Bank A/c XX4821 to THIRD WAVE COFFEE via UPI on 07-12-26. Ref No 634198204119.',
        amount: 540,
        merchant: 'Third Wave Coffee',
        paymentMode: 'UPI',
        date: '2026-12-07',
        suggestedCategory: 'Food & Dining',
        accountHint: 'XX4821',
        accountLabel: 'Acct XX4821',
        referenceId: '634198204119',
        savedAsExpenseId: 'exp-7',
        scope: 'personal',
        detectedAt: '2026-12-07T09:39:00.000Z',
        detectedByUserId: 'u-admin',
      },
    ],
    auditLogs: [
      {
        id: 'log-1',
        actorId: 'u-admin',
        action: 'GROUP_CREATED',
        targetType: 'group',
        summary: 'Created group "Goa Trip" with join code GOA26X',
        createdAt: '2026-11-20T10:00:00.000Z',
      },
      {
        id: 'log-2',
        actorId: 'u-member',
        action: 'SMS_PARSED',
        targetType: 'sms',
        summary: 'Parsed ₹4,350 bank alert for BESCOM & ACT Fiber into Flatmates',
        createdAt: '2026-12-02T14:10:00.000Z',
      },
      {
        id: 'log-3',
        actorId: 'u-admin',
        action: 'SETTLEMENT_VERIFIED',
        targetType: 'settlement',
        summary: 'Verified Rohan Kulkarni’s ₹1,450 UPI settlement in Flatmates',
        createdAt: '2026-12-05T13:15:00.000Z',
      },
    ],
  };
}

class LocalStorageSplitMateRepository implements ISplitMateRepository {
  loadState(): SplitMateState {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = createSeedState();
        this.saveState(seed);
        return seed;
      }
      const parsed = JSON.parse(raw) as Partial<SplitMateState>;
      if (!parsed || parsed.version !== STATE_VERSION || !Array.isArray(parsed.users)) {
        const seed = createSeedState();
        this.saveState(seed);
        return seed;
      }
      const seed = createSeedState();
      return {
        ...seed,
        ...parsed,
        preferences: {
          ...seed.preferences,
          ...(parsed.preferences ?? {}),
          mobilePreviewMode: Boolean(parsed.preferences?.mobilePreviewMode),
          currency: 'INR',
          customSmsRules: Array.isArray(parsed.preferences?.customSmsRules)
            ? parsed.preferences.customSmsRules
            : seed.preferences.customSmsRules,
        },
      };
    } catch {
      const seed = createSeedState();
      return seed;
    }
  }

  saveState(state: SplitMateState): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted iframe/private modes
    }
  }

  resetState(): SplitMateState {
    const fresh = createSeedState();
    this.saveState(fresh);
    return fresh;
  }

  clearSession(state: SplitMateState): SplitMateState {
    const next: SplitMateState = { ...state, currentUserId: null };
    this.saveState(next);
    return next;
  }
}

export const storageRepository: ISplitMateRepository = new LocalStorageSplitMateRepository();
