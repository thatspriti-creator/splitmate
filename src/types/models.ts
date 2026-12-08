export type UserRole = 'group_admin' | 'member';

export type ExpenseCategory =
  | 'Food & Dining'
  | 'Travel & Stay'
  | 'Bills & Utilities'
  | 'Shopping'
  | 'Entertainment'
  | 'Others';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Food & Dining',
  'Travel & Stay',
  'Bills & Utilities',
  'Shopping',
  'Entertainment',
  'Others',
];

export type PaymentMode = 'UPI' | 'Card' | 'Bank' | 'Cash';

export type SplitType = 'equal' | 'exact' | 'percentage' | 'shares';

export const QUICK_EXPENSE_TAGS: Array<{ label: string; category: ExpenseCategory }> = [
  { label: 'Food', category: 'Food & Dining' },
  { label: 'Cab/Fuel', category: 'Travel & Stay' },
  { label: 'Stay', category: 'Travel & Stay' },
  { label: 'Snacks', category: 'Food & Dining' },
  { label: 'Tickets', category: 'Entertainment' },
];

export type ActiveTab = 'dashboard' | 'groups' | 'sms' | 'history' | 'profile' | 'settings';

export const AVATAR_ACCENT_OPTIONS: Array<{ label: string; hex: string }> = [
  { label: 'Indigo', hex: '#6366F1' },
  { label: 'Electric Violet', hex: '#8B5CF6' },
  { label: 'Emerald Teal', hex: '#10B981' },
  { label: 'Warm Amber', hex: '#F59E0B' },
  { label: 'Coral Rose', hex: '#F43F5E' },
  { label: 'Ocean Sky', hex: '#0EA5E9' },
  { label: 'Magenta', hex: '#EC4899' },
  { label: 'Cyan Mint', hex: '#14B8A6' },
];

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  upiId: string;
  phone?: string;
  currency: 'INR';
  avatarColor: string;
  avatarInitials?: string;
  isGuest?: boolean;
  createdAt: string;
}

export interface Group {
  id: string;
  name: string;
  description: string;
  category: 'Trip' | 'Home' | 'Event' | 'Friends';
  joinCode: string;
  createdBy: string;
  adminIds: string[];
  memberIds: string[];
  accentColor: 'indigo' | 'emerald' | 'amber' | 'coral' | 'violet';
  budgetCap?: number;
  createdAt: string;
}

export interface ExpenseSplit {
  userId: string;
  amount: number; // Calculated INR amount owed by this user
  percentage?: number;
  shares?: number;
}

export interface Expense {
  id: string;
  title: string;
  amount: number;
  category: ExpenseCategory;
  paymentMode: PaymentMode;
  date: string; // ISO date string or YYYY-MM-DD
  createdAt: string;
  scope: 'personal' | 'group';
  groupId?: string;
  paidByUserId: string;
  splitType: SplitType;
  splits: ExpenseSplit[];
  tags?: string[];
  notes?: string;
  source: 'manual' | 'sms' | 'chat_callout';
  smsRecordId?: string;
}

export interface GroupMessage {
  id: string;
  groupId: string;
  senderId: string;
  text: string;
  createdAt: string;
  kind: 'text' | 'expense_callout' | 'system';
  calloutAmount?: number;
  calloutCategory?: ExpenseCategory;
  linkedExpenseId?: string;
}

export interface Settlement {
  id: string;
  groupId: string;
  fromUserId: string;
  toUserId: string;
  amount: number;
  upiLink: string;
  status: 'pending_verification' | 'verified';
  note?: string;
  createdAt: string;
  verifiedByUserId?: string;
  verifiedAt?: string;
}

export interface SmsDetectionRecord {
  id: string;
  rawSms: string;
  amount: number;
  merchant: string;
  paymentMode: PaymentMode;
  date: string;
  suggestedCategory: ExpenseCategory;
  accountHint?: string;
  upiHandle?: string;
  accountLabel?: string;
  referenceId?: string;
  savedAsExpenseId?: string;
  scope?: 'personal' | 'group';
  groupId?: string;
  detectedAt: string;
  detectedByUserId: string;
}

export interface CustomSmsRule {
  id: string;
  keyword: string;
  category: ExpenseCategory;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  action: string;
  targetType: 'auth' | 'group' | 'expense' | 'settlement' | 'sms' | 'chat';
  summary: string;
  createdAt: string;
}

export interface AppPreferences {
  mobilePreviewMode: boolean;
  currency: 'INR';
  autoDetectSmsSimulation: boolean;
  monthlyBudgetThreshold: number;
  customSmsRules: CustomSmsRule[];
}

export interface SplitMateState {
  version: number;
  users: User[];
  currentUserId: string | null;
  groups: Group[];
  expenses: Expense[];
  messages: GroupMessage[];
  settlements: Settlement[];
  smsRecords: SmsDetectionRecord[];
  auditLogs: AuditLogEntry[];
  preferences: AppPreferences;
}
