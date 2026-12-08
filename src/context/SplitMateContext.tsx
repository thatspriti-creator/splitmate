import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { validateProfileInput, type ProfileUpdateInput } from '../lib/profileValidation';
import { buildUpiDeepLink, computeExpenseSplits } from '../lib/settlementEngine';
import { storageRepository } from '../services/storageRepository';
import type {
  ActiveTab,
  AppPreferences,
  AuditLogEntry,
  CustomSmsRule,
  Expense,
  ExpenseCategory,
  ExpenseSplit,
  Group,
  GroupMessage,
  PaymentMode,
  Settlement,
  SmsDetectionRecord,
  SplitMateState,
  SplitType,
  User,
  UserRole,
} from '../types/models';

export interface ToastNotice {
  id: string;
  title: string;
  tone: 'success' | 'info' | 'warning' | 'error';
}

interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  upiId: string;
  phone?: string;
  role: UserRole;
}

interface SaveExpensePayload {
  id?: string;
  title: string;
  amount: number;
  category: ExpenseCategory;
  paymentMode: PaymentMode;
  date: string;
  scope: 'personal' | 'group';
  groupId?: string;
  paidByUserId: string;
  splitType: SplitType;
  splits: ExpenseSplit[];
  tags?: string[];
  notes?: string;
  source?: 'manual' | 'sms' | 'chat_callout';
  smsRecordId?: string;
}

interface CreateGroupPayload {
  name: string;
  description: string;
  category: Group['category'];
  accentColor: Group['accentColor'];
  memberIds: string[];
  budgetCap?: number;
}

interface SplitMateContextValue {
  state: SplitMateState;
  currentUser: User | null;
  isGroupAdmin: boolean;
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  selectedGroupId: string | null;
  setSelectedGroupId: (id: string | null) => void;
  toasts: ToastNotice[];
  notify: (title: string, tone?: ToastNotice['tone']) => void;
  dismissToast: (id: string) => void;
  // Permissions
  canManageGroup: (group?: Group) => boolean;
  canVerifySettlement: (groupId: string) => boolean;
  // Auth & Members
  loginWithEmail: (email: string, password: string) => { ok: boolean; error?: string };
  loginAsDemo: (role: UserRole, options?: { keepTab?: boolean }) => void;
  registerUser: (payload: RegisterPayload) => { ok: boolean; error?: string };
  logout: () => void;
  updateProfile: (updates: ProfileUpdateInput) => {
    ok: boolean;
    error?: string;
    errors?: Partial<Record<keyof ProfileUpdateInput, string>>;
  };
  createMemberUser: (input: {
    name: string;
    upiId?: string;
    phone?: string;
    email?: string;
    isGuest?: boolean;
  }) => { ok: boolean; user?: User; error?: string };
  updateMember: (
    userId: string,
    updates: { name: string; upiId?: string; phone?: string; email?: string }
  ) => { ok: boolean; error?: string };
  // Groups
  createGroup: (payload: CreateGroupPayload) => { ok: boolean; group?: Group; error?: string };
  updateGroup: (
    groupId: string,
    updates: Partial<Pick<Group, 'name' | 'description' | 'category' | 'accentColor' | 'budgetCap'>>
  ) => { ok: boolean; error?: string };
  deleteGroup: (groupId: string) => { ok: boolean; error?: string };
  addMemberToGroup: (
    groupId: string,
    memberInput: {
      existingUserId?: string;
      name?: string;
      email?: string;
      phone?: string;
      upiId?: string;
      isGuest?: boolean;
    }
  ) => { ok: boolean; user?: User; error?: string };
  removeMemberFromGroup: (groupId: string, userId: string) => { ok: boolean; error?: string };
  joinGroupByCode: (code: string) => { ok: boolean; group?: Group; error?: string };
  // Expenses
  saveExpense: (payload: SaveExpensePayload) => { ok: boolean; expense?: Expense; error?: string };
  deleteExpense: (expenseId: string) => void;
  // Group Chat
  sendGroupMessage: (payload: {
    groupId: string;
    text: string;
    kind?: 'text' | 'expense_callout';
    calloutAmount?: number;
    calloutCategory?: ExpenseCategory;
    alsoAddExpense?: boolean;
  }) => void;
  deleteGroupMessage: (messageId: string) => void;
  // Settlements
  recordSettlement: (payload: {
    groupId: string;
    fromUserId: string;
    toUserId: string;
    amount: number;
    note?: string;
    status?: 'pending_verification' | 'verified';
  }) => Settlement;
  verifySettlement: (settlementId: string) => { ok: boolean; error?: string };
  setSettlementStatus: (
    settlementId: string,
    status: 'pending_verification' | 'verified'
  ) => { ok: boolean; error?: string };
  deleteSettlement: (settlementId: string) => void;
  // SMS Detection
  saveSmsDetectionAsExpense: (payload: {
    rawSms: string;
    amount: number;
    merchant: string;
    paymentMode: PaymentMode;
    date: string;
    category: ExpenseCategory;
    accountHint?: string;
    upiHandle?: string;
    accountLabel?: string;
    referenceId?: string;
    scope: 'personal' | 'group';
    groupId?: string;
  }) => { ok: boolean; error?: string };
  deleteSmsRecord: (smsRecordId: string) => void;
  // Preferences & Data
  toggleMobilePreviewMode: (value?: boolean) => void;
  updatePreferences: (updates: Partial<Pick<AppPreferences, 'autoDetectSmsSimulation' | 'monthlyBudgetThreshold'>>) => void;
  addCustomSmsRule: (keyword: string, category: ExpenseCategory) => void;
  deleteCustomSmsRule: (ruleId: string) => void;
  resetDemoData: () => void;
  getUserById: (userId: string) => User | undefined;
}

const SplitMateContext = createContext<SplitMateContextValue | null>(null);

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function generateJoinCode(name: string): string {
  const letters = name.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 4).padEnd(3, 'X');
  const suffix = Math.floor(100 + Math.random() * 900);
  return `${letters}${suffix}`;
}

export const SplitMateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<SplitMateState>(() => {
    const loaded = storageRepository.loadState();
    // Honor ?autostart=1 for automated testability while keeping Login screen default for users
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1' && !loaded.currentUserId) {
        const autoState: SplitMateState = { ...loaded, currentUserId: 'u-admin' };
        storageRepository.saveState(autoState);
        return autoState;
      }
    }
    return loaded;
  });

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(() => {
    return state.groups[0]?.id ?? null;
  });
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  useEffect(() => {
    storageRepository.saveState(state);
  }, [state]);

  const notify = useCallback((title: string, tone: ToastNotice['tone'] = 'info') => {
    const id = uid('toast');
    setToasts((prev) => [...prev.slice(-2), { id, title, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const currentUser = useMemo(
    () => state.users.find((u) => u.id === state.currentUserId) ?? null,
    [state.users, state.currentUserId]
  );

  const isGroupAdmin = currentUser?.role === 'group_admin';

  const getUserById = useCallback(
    (userId: string) => state.users.find((u) => u.id === userId),
    [state.users]
  );

  const canManageGroup = useCallback(
    (group?: Group) => {
      if (!currentUser) return false;
      if (currentUser.role === 'group_admin') return true;
      if (group && group.adminIds.includes(currentUser.id)) return true;
      return false;
    },
    [currentUser]
  );

  const canVerifySettlement = useCallback(
    (groupId: string) => {
      if (!currentUser) return false;
      const group = state.groups.find((g) => g.id === groupId);
      return currentUser.role === 'group_admin' || Boolean(group?.adminIds.includes(currentUser.id));
    },
    [currentUser, state.groups]
  );

  const appendAudit = (
    prev: SplitMateState,
    actorId: string,
    action: string,
    targetType: AuditLogEntry['targetType'],
    summary: string
  ): AuditLogEntry[] => [
    {
      id: uid('log'),
      actorId,
      action,
      targetType,
      summary,
      createdAt: new Date().toISOString(),
    },
    ...prev.auditLogs,
  ];

  const loginWithEmail = useCallback(
    (email: string, password: string) => {
      const normalized = email.trim().toLowerCase();
      const found = state.users.find(
        (u) => u.email.toLowerCase() === normalized && u.passwordHash === password
      );
      if (!found) {
        return { ok: false, error: 'Invalid email or password. Try Demo sign-in or demo123.' };
      }
      setState((prev) => ({
        ...prev,
        currentUserId: found.id,
        auditLogs: appendAudit(prev, found.id, 'SIGN_IN', 'auth', `${found.name} signed in`),
      }));
      notify(`Welcome back, ${found.name}`, 'success');
      return { ok: true };
    },
    [state.users, notify]
  );

  const loginAsDemo = useCallback(
    (role: UserRole, options?: { keepTab?: boolean }) => {
      const targetId = role === 'group_admin' ? 'u-admin' : 'u-member';
      const user = state.users.find((u) => u.id === targetId);
      if (!user) return;
      setState((prev) => ({
        ...prev,
        currentUserId: user.id,
        auditLogs: appendAudit(
          prev,
          user.id,
          'DEMO_SIGN_IN',
          'auth',
          `Signed in as ${role === 'group_admin' ? 'Group Admin' : 'Member'} (${user.name})`
        ),
      }));
      if (!options?.keepTab) {
        setActiveTab('dashboard');
      }
      notify(`Signed in as ${user.name} (${role === 'group_admin' ? 'Group Admin' : 'Member'})`, 'success');
    },
    [state.users, notify]
  );

  const registerUser = useCallback(
    (payload: RegisterPayload) => {
      const email = payload.email.trim().toLowerCase();
      if (!payload.name.trim() || !email || payload.password.length < 4) {
        return { ok: false, error: 'Please fill name, valid email, and a password (min 4 chars).' };
      }
      if (state.users.some((u) => u.email.toLowerCase() === email)) {
        return { ok: false, error: 'An account with this email already exists.' };
      }
      const colors = ['#6366F1', '#10B981', '#F59E0B', '#8B5CF6', '#F43F5E'];
      const newUser: User = {
        id: uid('u'),
        name: payload.name.trim(),
        email,
        passwordHash: payload.password,
        role: payload.role,
        upiId: payload.upiId.trim().toLowerCase() || `${email.split('@')[0]}@okaxis`,
        phone: payload.phone?.trim() || undefined,
        currency: 'INR',
        avatarColor: colors[state.users.length % colors.length],
        createdAt: new Date().toISOString(),
      };

      setState((prev) => ({
        ...prev,
        users: [...prev.users, newUser],
        currentUserId: newUser.id,
        auditLogs: appendAudit(
          prev,
          newUser.id,
          'SIGN_UP',
          'auth',
          `Registered new ${newUser.role === 'group_admin' ? 'Group Admin' : 'Member'} account`
        ),
      }));
      setActiveTab('dashboard');
      notify(`Account created for ${newUser.name}`, 'success');
      return { ok: true };
    },
    [state.users, notify]
  );

  const logout = useCallback(() => {
    setState((prev) => ({ ...prev, currentUserId: null }));
    setActiveTab('dashboard');
    notify('Signed out safely — your saved data remains intact', 'info');
  }, [notify]);

  const updateProfile = useCallback(
    (updates: ProfileUpdateInput) => {
      if (!currentUser) {
        return { ok: false, error: 'Sign in required to update your profile.' };
      }
      const validation = validateProfileInput(updates);
      if (!validation.valid) {
        return {
          ok: false,
          error: validation.error,
          errors: validation.errors,
        };
      }

      const nextEmail = validation.normalized.email ?? currentUser.email;
      const emailTaken = state.users.some(
        (u) => u.id !== currentUser.id && u.email.toLowerCase() === nextEmail.toLowerCase()
      );
      if (emailTaken) {
        return {
          ok: false,
          error: 'Another account already uses this email address.',
          errors: { email: 'Another account already uses this email address.' },
        };
      }

      const nextName = validation.normalized.name;
      const nextUpi = validation.normalized.upiId;
      const nextPhone = updates.phone !== undefined ? validation.normalized.phone : currentUser.phone;
      const nextColor = validation.normalized.avatarColor ?? currentUser.avatarColor;
      const nextInitials =
        updates.avatarInitials !== undefined
          ? validation.normalized.avatarInitials
          : currentUser.avatarInitials;

      setState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === currentUser.id
            ? {
                ...u,
                name: nextName,
                upiId: nextUpi,
                email: nextEmail,
                phone: nextPhone,
                avatarColor: nextColor,
                avatarInitials: nextInitials,
              }
            : u
        ),
        settlements: prev.settlements.map((st) => {
          if (st.toUserId !== currentUser.id) return st;
          const group = prev.groups.find((g) => g.id === st.groupId);
          return {
            ...st,
            upiLink: buildUpiDeepLink({
              upiId: nextUpi,
              payeeName: nextName,
              amount: st.amount,
              note: st.note || `SplitMate ${group?.name ?? 'Group'} Settlement`,
            }),
          };
        }),
        preferences:
          validation.normalized.monthlyBudgetLimit !== undefined
            ? {
                ...prev.preferences,
                monthlyBudgetThreshold: validation.normalized.monthlyBudgetLimit,
              }
            : prev.preferences,
        auditLogs: appendAudit(
          prev,
          currentUser.id,
          'PROFILE_UPDATED',
          'auth',
          `Updated profile (${nextName} · ${nextUpi})`
        ),
      }));
      notify('Profile saved & synced across all groups and settlements', 'success');
      return { ok: true };
    },
    [currentUser, state.users, notify]
  );

  const createMemberUser = useCallback(
    (input: {
      name: string;
      upiId?: string;
      phone?: string;
      email?: string;
      isGuest?: boolean;
    }) => {
      if (!currentUser) return { ok: false, error: 'Sign in required.' };
      const cleanName = input.name.trim();
      if (!cleanName) return { ok: false, error: 'Enter a member name.' };

      const slug = cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '.')
        .replace(/^\.|\.$/g, '') || 'member';
      const email =
        input.email?.trim().toLowerCase() ||
        `${slug}.${Math.floor(100 + Math.random() * 899)}@splitmate.in`;

      const existing = state.users.find(
        (u) =>
          (input.email && u.email.toLowerCase() === input.email.trim().toLowerCase()) ||
          u.name.toLowerCase() === cleanName.toLowerCase()
      );
      if (existing) {
        return { ok: true, user: existing };
      }

      const colors = ['#6366F1', '#10B981', '#F59E0B', '#8B5CF6', '#F43F5E', '#0EA5E9'];
      const newUser: User = {
        id: uid(input.isGuest ? 'guest' : 'u'),
        name: cleanName,
        email,
        passwordHash: 'demo123',
        role: 'member',
        upiId: input.upiId?.trim() || `${slug}@okaxis`,
        phone: input.phone?.trim() || undefined,
        currency: 'INR',
        avatarColor: colors[state.users.length % colors.length],
        isGuest: input.isGuest,
        createdAt: new Date().toISOString(),
      };

      setState((prev) => ({
        ...prev,
        users: [...prev.users, newUser],
        auditLogs: appendAudit(
          prev,
          currentUser.id,
          'MEMBER_CREATED',
          'group',
          `Added member "${newUser.name}"`
        ),
      }));
      notify(`Added ${newUser.name}`, 'success');
      return { ok: true, user: newUser };
    },
    [currentUser, state.users, notify]
  );

  const updateMember = useCallback(
    (
      userId: string,
      updates: { name: string; upiId?: string; phone?: string; email?: string }
    ) => {
      if (!currentUser) return { ok: false, error: 'Not signed in.' };
      const target = state.users.find((u) => u.id === userId);
      if (!target) return { ok: false, error: 'Member not found.' };
      if (userId !== currentUser.id && !canManageGroup()) {
        return { ok: false, error: 'Only Group Admins can edit other members.' };
      }
      const cleanName = updates.name.trim();
      if (!cleanName) return { ok: false, error: 'Member name cannot be empty.' };

      const nextUpi = updates.upiId !== undefined ? updates.upiId.trim() || target.upiId : target.upiId;
      setState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === userId
            ? {
                ...u,
                name: cleanName,
                upiId: nextUpi,
                phone: updates.phone !== undefined ? updates.phone.trim() || undefined : u.phone,
                email: updates.email !== undefined ? updates.email.trim().toLowerCase() || u.email : u.email,
              }
            : u
        ),
        settlements: prev.settlements.map((st) => {
          if (st.toUserId !== userId) return st;
          const group = prev.groups.find((g) => g.id === st.groupId);
          return {
            ...st,
            upiLink: buildUpiDeepLink({
              upiId: nextUpi,
              payeeName: cleanName,
              amount: st.amount,
              note: st.note || `SplitMate ${group?.name ?? 'Group'} Settlement`,
            }),
          };
        }),
        auditLogs: appendAudit(
          prev,
          currentUser.id,
          'MEMBER_UPDATED',
          'group',
          `Updated member name "${target.name}" → "${cleanName}"`
        ),
      }));
      notify(`Updated ${cleanName} across all records`, 'success');
      return { ok: true };
    },
    [currentUser, state.users, canManageGroup, notify]
  );

  const createGroup = useCallback(
    (payload: CreateGroupPayload) => {
      if (!currentUser || !canManageGroup()) {
        return { ok: false, error: 'Only Group Admins can create new groups.' };
      }
      if (!payload.name.trim()) {
        return { ok: false, error: 'Group name is required.' };
      }
      const uniqueMembers = Array.from(new Set([currentUser.id, ...payload.memberIds]));
      const cleanCap =
        payload.budgetCap !== undefined && Number.isFinite(payload.budgetCap) && payload.budgetCap > 0
          ? Math.round(payload.budgetCap)
          : undefined;
      const newGroup: Group = {
        id: uid('g'),
        name: payload.name.trim(),
        description: payload.description.trim() || 'Shared group expenses and trip tally.',
        category: payload.category,
        joinCode: generateJoinCode(payload.name),
        createdBy: currentUser.id,
        adminIds: [currentUser.id],
        memberIds: uniqueMembers,
        accentColor: payload.accentColor,
        budgetCap: cleanCap,
        createdAt: new Date().toISOString(),
      };

      const welcomeMsg: GroupMessage = {
        id: uid('msg'),
        groupId: newGroup.id,
        senderId: currentUser.id,
        text: `Created ${newGroup.name}. Share join code ${newGroup.joinCode} so friends can join.`,
        createdAt: new Date().toISOString(),
        kind: 'system',
      };

      setState((prev) => ({
        ...prev,
        groups: [newGroup, ...prev.groups],
        messages: [...prev.messages, welcomeMsg],
        auditLogs: appendAudit(
          prev,
          currentUser.id,
          'GROUP_CREATED',
          'group',
          `Created group "${newGroup.name}" (${newGroup.joinCode})`
        ),
      }));
      setSelectedGroupId(newGroup.id);
      notify(`Group "${newGroup.name}" created`, 'success');
      return { ok: true, group: newGroup };
    },
    [currentUser, canManageGroup, notify]
  );

  const updateGroup = useCallback(
    (
      groupId: string,
      updates: Partial<Pick<Group, 'name' | 'description' | 'category' | 'accentColor' | 'budgetCap'>>
    ) => {
      const group = state.groups.find((g) => g.id === groupId);
      if (!currentUser || !group || !canManageGroup(group)) {
        return { ok: false, error: 'Only Group Admins can edit group settings.' };
      }
      setState((prev) => ({
        ...prev,
        groups: prev.groups.map((g) => (g.id === groupId ? { ...g, ...updates } : g)),
        auditLogs: appendAudit(
          prev,
          currentUser.id,
          'GROUP_UPDATED',
          'group',
          `Updated settings for "${updates.name ?? group.name}"`
        ),
      }));
      notify('Group settings saved', 'success');
      return { ok: true };
    },
    [currentUser, state.groups, canManageGroup, notify]
  );

  const deleteGroup = useCallback(
    (groupId: string) => {
      const group = state.groups.find((g) => g.id === groupId);
      if (!currentUser || !group || !canManageGroup(group)) {
        return { ok: false, error: 'Only Group Admins can delete groups.' };
      }
      setState((prev) => ({
        ...prev,
        groups: prev.groups.filter((g) => g.id !== groupId),
        expenses: prev.expenses.filter((e) => e.groupId !== groupId),
        messages: prev.messages.filter((m) => m.groupId !== groupId),
        settlements: prev.settlements.filter((s) => s.groupId !== groupId),
        auditLogs: appendAudit(prev, currentUser.id, 'GROUP_DELETED', 'group', `Deleted group "${group.name}"`),
      }));
      setSelectedGroupId((prevId) => (prevId === groupId ? null : prevId));
      notify(`Deleted "${group.name}"`, 'warning');
      return { ok: true };
    },
    [currentUser, state.groups, canManageGroup, notify]
  );

  const addMemberToGroup = useCallback(
    (
      groupId: string,
      memberInput: {
        existingUserId?: string;
        name?: string;
        email?: string;
        phone?: string;
        upiId?: string;
        isGuest?: boolean;
      }
    ) => {
      const group = state.groups.find((g) => g.id === groupId);
      if (!currentUser || !group) {
        return { ok: false, error: 'Group not found.' };
      }
      // Allow Group Admins to add permanent members, and any group member to add a temporary/guest participant during splits
      if (!memberInput.isGuest && !canManageGroup(group)) {
        return { ok: false, error: 'Only Group Admins can add permanent members.' };
      }

      if (memberInput.existingUserId) {
        if (group.memberIds.includes(memberInput.existingUserId)) {
          return { ok: false, error: 'User is already in this group.' };
        }
        const member = state.users.find((u) => u.id === memberInput.existingUserId);
        if (!member) return { ok: false, error: 'User not found.' };

        setState((prev) => ({
          ...prev,
          groups: prev.groups.map((g) =>
            g.id === groupId ? { ...g, memberIds: [...g.memberIds, member.id] } : g
          ),
          messages: [
            ...prev.messages,
            {
              id: uid('msg'),
              groupId,
              senderId: currentUser.id,
              text: `${member.name} was added to ${group.name}.`,
              createdAt: new Date().toISOString(),
              kind: 'system',
            },
          ],
          auditLogs: appendAudit(
            prev,
            currentUser.id,
            'MEMBER_ADDED',
            'group',
            `Added ${member.name} to "${group.name}"`
          ),
        }));
        notify(`Added ${member.name} to ${group.name}`, 'success');
        return { ok: true, user: member };
      }

      const name = memberInput.name?.trim();
      if (!name) {
        return { ok: false, error: 'Enter member name.' };
      }

      const rawEmail = memberInput.email?.trim().toLowerCase();
      const existing = rawEmail
        ? state.users.find((u) => u.email.toLowerCase() === rawEmail)
        : undefined;
      if (existing) {
        if (group.memberIds.includes(existing.id)) {
          return { ok: false, error: `${existing.name} is already a member.` };
        }
        setState((prev) => ({
          ...prev,
          groups: prev.groups.map((g) =>
            g.id === groupId ? { ...g, memberIds: [...g.memberIds, existing.id] } : g
          ),
          auditLogs: appendAudit(
            prev,
            currentUser.id,
            'MEMBER_ADDED',
            'group',
            `Added ${existing.name} to "${group.name}"`
          ),
        }));
        notify(`Added ${existing.name} to ${group.name}`, 'success');
        return { ok: true, user: existing };
      }

      const slug =
        name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '.')
          .replace(/^\.|\.$/g, '') || 'member';
      const email =
        rawEmail || `${slug}.${Math.floor(100 + Math.random() * 899)}@splitmate.in`;

      const colors = ['#6366F1', '#10B981', '#F59E0B', '#8B5CF6', '#F43F5E', '#0EA5E9'];
      const newUser: User = {
        id: uid(memberInput.isGuest ? 'guest' : 'u'),
        name,
        email,
        passwordHash: 'demo123',
        role: 'member',
        upiId: memberInput.upiId?.trim() || `${slug}@okaxis`,
        phone: memberInput.phone?.trim() || undefined,
        currency: 'INR',
        avatarColor: colors[state.users.length % colors.length],
        isGuest: memberInput.isGuest,
        createdAt: new Date().toISOString(),
      };

      setState((prev) => ({
        ...prev,
        users: [...prev.users, newUser],
        groups: prev.groups.map((g) =>
          g.id === groupId ? { ...g, memberIds: [...g.memberIds, newUser.id] } : g
        ),
        messages: [
          ...prev.messages,
          {
            id: uid('msg'),
            groupId,
            senderId: currentUser.id,
            text: memberInput.isGuest
              ? `Added guest participant ${newUser.name} to ${group.name}.`
              : `Added ${newUser.name} (${newUser.upiId}) to ${group.name}.`,
            createdAt: new Date().toISOString(),
            kind: 'system',
          },
        ],
        auditLogs: appendAudit(
          prev,
          currentUser.id,
          'MEMBER_INVITED',
          'group',
          `Added ${newUser.name} to "${group.name}"`
        ),
      }));
      notify(`Added ${newUser.name} to ${group.name}`, 'success');
      return { ok: true, user: newUser };
    },
    [currentUser, state.groups, state.users, canManageGroup, notify]
  );

  const removeMemberFromGroup = useCallback(
    (groupId: string, userId: string) => {
      const group = state.groups.find((g) => g.id === groupId);
      if (!currentUser || !group || !canManageGroup(group)) {
        return { ok: false, error: 'Only Group Admins can remove members.' };
      }
      if (group.memberIds.length <= 1) {
        return { ok: false, error: 'A group must have at least one member.' };
      }
      const targetUser = state.users.find((u) => u.id === userId);
      setState((prev) => ({
        ...prev,
        groups: prev.groups.map((g) =>
          g.id === groupId
            ? {
                ...g,
                memberIds: g.memberIds.filter((id) => id !== userId),
                adminIds: g.adminIds.filter((id) => id !== userId),
              }
            : g
        ),
        auditLogs: appendAudit(
          prev,
          currentUser.id,
          'MEMBER_REMOVED',
          'group',
          `Removed ${targetUser?.name ?? 'member'} from "${group.name}"`
        ),
      }));
      notify(`Removed ${targetUser?.name ?? 'member'} from ${group.name}`, 'info');
      return { ok: true };
    },
    [currentUser, state.groups, state.users, canManageGroup, notify]
  );

  const joinGroupByCode = useCallback(
    (code: string) => {
      if (!currentUser) return { ok: false, error: 'Sign in to join a group.' };
      const normalized = code.trim().toUpperCase().replace(/^.*JOIN[=/]/i, '');
      const group = state.groups.find((g) => g.joinCode.toUpperCase() === normalized);
      if (!group) {
        return { ok: false, error: `No group found for code "${normalized}". Try GOA26X, FLAT4B, or FEST26.` };
      }
      if (group.memberIds.includes(currentUser.id)) {
        setSelectedGroupId(group.id);
        return { ok: true, group };
      }
      setState((prev) => ({
        ...prev,
        groups: prev.groups.map((g) =>
          g.id === group.id ? { ...g, memberIds: [...g.memberIds, currentUser.id] } : g
        ),
        messages: [
          ...prev.messages,
          {
            id: uid('msg'),
            groupId: group.id,
            senderId: currentUser.id,
            text: `${currentUser.name} joined using invite code ${group.joinCode}.`,
            createdAt: new Date().toISOString(),
            kind: 'system',
          },
        ],
        auditLogs: appendAudit(
          prev,
          currentUser.id,
          'GROUP_JOINED',
          'group',
          `Joined "${group.name}" via code ${group.joinCode}`
        ),
      }));
      setSelectedGroupId(group.id);
      notify(`Joined "${group.name}"`, 'success');
      return { ok: true, group };
    },
    [currentUser, state.groups, notify]
  );

  const saveExpense = useCallback(
    (payload: SaveExpensePayload) => {
      if (!currentUser) return { ok: false, error: 'Not signed in.' };
      if (!payload.title.trim()) return { ok: false, error: 'Expense title is required.' };
      if (!Number.isFinite(payload.amount) || payload.amount <= 0) {
        return { ok: false, error: 'Enter a valid amount greater than ₹0.' };
      }

      const isEdit = Boolean(payload.id);
      const expense: Expense = {
        id: payload.id ?? uid('exp'),
        title: payload.title.trim(),
        amount: Math.round(payload.amount * 100) / 100,
        category: payload.category,
        paymentMode: payload.paymentMode,
        date: payload.date,
        createdAt: isEdit
          ? state.expenses.find((e) => e.id === payload.id)?.createdAt ?? new Date().toISOString()
          : new Date().toISOString(),
        scope: payload.scope,
        groupId: payload.scope === 'group' ? payload.groupId : undefined,
        paidByUserId: payload.paidByUserId,
        splitType: payload.splitType,
        splits:
          payload.scope === 'personal'
            ? [{ userId: payload.paidByUserId, amount: Math.round(payload.amount * 100) / 100 }]
            : payload.splits,
        tags: payload.tags && payload.tags.length > 0 ? payload.tags : undefined,
        notes: payload.notes?.trim() || undefined,
        source: payload.source ?? 'manual',
        smsRecordId: payload.smsRecordId,
      };

      setState((prev) => ({
        ...prev,
        expenses: isEdit
          ? prev.expenses.map((e) => (e.id === expense.id ? expense : e))
          : [expense, ...prev.expenses],
        auditLogs: appendAudit(
          prev,
          currentUser.id,
          isEdit ? 'EXPENSE_UPDATED' : 'EXPENSE_ADDED',
          'expense',
          `${isEdit ? 'Updated' : 'Added'} ₹${expense.amount.toLocaleString('en-IN')} · ${expense.title}`
        ),
      }));

      notify(isEdit ? 'Expense updated' : `Added ₹${expense.amount.toLocaleString('en-IN')} expense`, 'success');
      return { ok: true, expense };
    },
    [currentUser, state.expenses, notify]
  );

  const deleteExpense = useCallback(
    (expenseId: string) => {
      if (!currentUser) return;
      const target = state.expenses.find((e) => e.id === expenseId);
      setState((prev) => ({
        ...prev,
        expenses: prev.expenses.filter((e) => e.id !== expenseId),
        auditLogs: appendAudit(
          prev,
          currentUser.id,
          'EXPENSE_DELETED',
          'expense',
          `Deleted expense "${target?.title ?? expenseId}"`
        ),
      }));
      notify('Expense deleted', 'info');
    },
    [currentUser, state.expenses, notify]
  );

  const sendGroupMessage = useCallback(
    (payload: {
      groupId: string;
      text: string;
      kind?: 'text' | 'expense_callout';
      calloutAmount?: number;
      calloutCategory?: ExpenseCategory;
      alsoAddExpense?: boolean;
    }) => {
      if (!currentUser || !payload.text.trim()) return;
      const group = state.groups.find((g) => g.id === payload.groupId);
      if (!group) return;

      let linkedExpenseId: string | undefined;
      let newExpense: Expense | undefined;

      if (payload.kind === 'expense_callout' && payload.alsoAddExpense && payload.calloutAmount && payload.calloutAmount > 0) {
        const computed = computeExpenseSplits(
          payload.calloutAmount,
          'equal',
          group.memberIds.map((userId) => ({ userId }))
        );
        if (computed.valid) {
          linkedExpenseId = uid('exp');
          newExpense = {
            id: linkedExpenseId,
            title: payload.text.trim().slice(0, 60),
            amount: payload.calloutAmount,
            category: payload.calloutCategory ?? 'Food & Dining',
            paymentMode: 'UPI',
            date: new Date().toISOString().slice(0, 10),
            createdAt: new Date().toISOString(),
            scope: 'group',
            groupId: group.id,
            paidByUserId: currentUser.id,
            splitType: 'equal',
            splits: computed.splits,
            notes: 'Added via Group Chat expense callout',
            source: 'chat_callout',
          };
        }
      }

      const msg: GroupMessage = {
        id: uid('msg'),
        groupId: payload.groupId,
        senderId: currentUser.id,
        text: payload.text.trim(),
        createdAt: new Date().toISOString(),
        kind: payload.kind ?? 'text',
        calloutAmount: payload.calloutAmount,
        calloutCategory: payload.calloutCategory,
        linkedExpenseId,
      };

      setState((prev) => ({
        ...prev,
        expenses: newExpense ? [newExpense, ...prev.expenses] : prev.expenses,
        messages: [...prev.messages, msg],
        auditLogs: appendAudit(
          prev,
          currentUser.id,
          'CHAT_MESSAGE',
          'chat',
          `Posted in ${group.name}: "${msg.text.slice(0, 48)}"`
        ),
      }));

      if (newExpense) {
        notify(`Shared ₹${newExpense.amount.toLocaleString('en-IN')} callout & split equally`, 'success');
      }
    },
    [currentUser, state.groups, notify]
  );

  const deleteGroupMessage = useCallback(
    (messageId: string) => {
      setState((prev) => ({
        ...prev,
        messages: prev.messages.filter((m) => m.id !== messageId),
      }));
      notify('Message removed', 'info');
    },
    [notify]
  );

  const recordSettlement = useCallback(
    (payload: {
      groupId: string;
      fromUserId: string;
      toUserId: string;
      amount: number;
      note?: string;
      status?: 'pending_verification' | 'verified';
    }) => {
      const toUser = state.users.find((u) => u.id === payload.toUserId);
      const fromUser = state.users.find((u) => u.id === payload.fromUserId);
      const group = state.groups.find((g) => g.id === payload.groupId);
      const upiLink = buildUpiDeepLink({
        upiId: toUser?.upiId ?? 'splitmate@okaxis',
        payeeName: toUser?.name ?? 'Member',
        amount: payload.amount,
        note: payload.note || `${group?.name ?? 'SplitMate'} Settlement`,
      });

      const autoVerified = Boolean(currentUser && canVerifySettlement(payload.groupId));
      const finalStatus: 'pending_verification' | 'verified' =
        payload.status ?? (autoVerified ? 'verified' : 'pending_verification');

      const settlement: Settlement = {
        id: uid('set'),
        groupId: payload.groupId,
        fromUserId: payload.fromUserId,
        toUserId: payload.toUserId,
        amount: Math.round(payload.amount * 100) / 100,
        upiLink,
        status: finalStatus,
        note: payload.note?.trim() || 'Paid via UPI',
        createdAt: new Date().toISOString(),
        verifiedByUserId: finalStatus === 'verified' ? currentUser?.id : undefined,
        verifiedAt: finalStatus === 'verified' ? new Date().toISOString() : undefined,
      };

      const systemMsg: GroupMessage = {
        id: uid('msg'),
        groupId: payload.groupId,
        senderId: currentUser?.id ?? payload.fromUserId,
        text: `${fromUser?.name ?? 'Member'} marked ₹${settlement.amount.toLocaleString('en-IN')} to ${toUser?.name ?? 'Member'} as ${finalStatus === 'verified' ? 'Settled' : 'Pending'} (${settlement.note}).`,
        createdAt: new Date().toISOString(),
        kind: 'system',
      };

      setState((prev) => ({
        ...prev,
        settlements: [settlement, ...prev.settlements],
        messages: [...prev.messages, systemMsg],
        auditLogs: appendAudit(
          prev,
          currentUser?.id ?? payload.fromUserId,
          'SETTLEMENT_RECORDED',
          'settlement',
          `Recorded ₹${settlement.amount.toLocaleString('en-IN')} settlement to ${toUser?.name ?? 'Member'} (${finalStatus === 'verified' ? 'Settled' : 'Pending'})`
        ),
      }));

      notify(
        finalStatus === 'verified'
          ? `Marked ₹${settlement.amount.toLocaleString('en-IN')} as Settled`
          : `Marked ₹${settlement.amount.toLocaleString('en-IN')} as Pending`,
        'success'
      );
      return settlement;
    },
    [state.users, state.groups, currentUser, canVerifySettlement, notify]
  );

  const verifySettlement = useCallback(
    (settlementId: string) => {
      const target = state.settlements.find((s) => s.id === settlementId);
      if (!currentUser || !target || !canVerifySettlement(target.groupId)) {
        return { ok: false, error: 'Only Group Admins can verify settlements.' };
      }
      setState((prev) => ({
        ...prev,
        settlements: prev.settlements.map((s) =>
          s.id === settlementId
            ? {
                ...s,
                status: 'verified',
                verifiedByUserId: currentUser.id,
                verifiedAt: new Date().toISOString(),
              }
            : s
        ),
        auditLogs: appendAudit(
          prev,
          currentUser.id,
          'SETTLEMENT_VERIFIED',
          'settlement',
          `Verified ₹${target.amount.toLocaleString('en-IN')} settlement`
        ),
      }));
      notify('Settlement verified', 'success');
      return { ok: true };
    },
    [currentUser, state.settlements, canVerifySettlement, notify]
  );

  const setSettlementStatus = useCallback(
    (settlementId: string, status: 'pending_verification' | 'verified') => {
      const target = state.settlements.find((s) => s.id === settlementId);
      if (!currentUser || !target) {
        return { ok: false, error: 'Settlement not found.' };
      }
      const allowed =
        canVerifySettlement(target.groupId) ||
        target.fromUserId === currentUser.id ||
        target.toUserId === currentUser.id;
      if (!allowed) {
        return { ok: false, error: 'Permission denied to update this settlement.' };
      }
      if (status === 'verified' && !canVerifySettlement(target.groupId) && target.toUserId !== currentUser.id) {
        return { ok: false, error: 'Only Group Admins or the payee can mark Settled.' };
      }
      setState((prev) => ({
        ...prev,
        settlements: prev.settlements.map((s) =>
          s.id === settlementId
            ? {
                ...s,
                status,
                verifiedByUserId: status === 'verified' ? currentUser.id : undefined,
                verifiedAt: status === 'verified' ? new Date().toISOString() : undefined,
              }
            : s
        ),
        auditLogs: appendAudit(
          prev,
          currentUser.id,
          'SETTLEMENT_STATUS_CHANGED',
          'settlement',
          `Marked ₹${target.amount.toLocaleString('en-IN')} settlement as ${status === 'verified' ? 'Settled' : 'Pending'}`
        ),
      }));
      notify(
        status === 'verified' ? 'Marked settlement as Settled' : 'Marked settlement as Pending',
        'info'
      );
      return { ok: true };
    },
    [currentUser, state.settlements, canVerifySettlement, notify]
  );

  const deleteSettlement = useCallback(
    (settlementId: string) => {
      if (!currentUser) return;
      setState((prev) => ({
        ...prev,
        settlements: prev.settlements.filter((s) => s.id !== settlementId),
        auditLogs: appendAudit(prev, currentUser.id, 'SETTLEMENT_DELETED', 'settlement', 'Undid / removed settlement record'),
      }));
      notify('Settlement undone · balances restored', 'info');
    },
    [currentUser, notify]
  );

  const saveSmsDetectionAsExpense = useCallback(
    (payload: {
      rawSms: string;
      amount: number;
      merchant: string;
      paymentMode: PaymentMode;
      date: string;
      category: ExpenseCategory;
      accountHint?: string;
      upiHandle?: string;
      accountLabel?: string;
      referenceId?: string;
      scope: 'personal' | 'group';
      groupId?: string;
    }) => {
      if (!currentUser) return { ok: false, error: 'Not signed in.' };
      if (!Number.isFinite(payload.amount) || payload.amount <= 0) {
        return { ok: false, error: 'Could not detect a valid INR amount.' };
      }

      const smsId = uid('sms');
      const expId = uid('exp');
      let splits: ExpenseSplit[] = [{ userId: currentUser.id, amount: payload.amount }];

      if (payload.scope === 'group' && payload.groupId) {
        const group = state.groups.find((g) => g.id === payload.groupId);
        if (group && group.memberIds.length > 0) {
          const computed = computeExpenseSplits(
            payload.amount,
            'equal',
            group.memberIds.map((userId) => ({ userId }))
          );
          if (computed.valid) {
            splits = computed.splits;
          }
        }
      }

      const record: SmsDetectionRecord = {
        id: smsId,
        rawSms: payload.rawSms,
        amount: payload.amount,
        merchant: payload.merchant,
        paymentMode: payload.paymentMode,
        date: payload.date,
        suggestedCategory: payload.category,
        accountHint: payload.accountHint,
        upiHandle: payload.upiHandle,
        accountLabel: payload.accountLabel,
        referenceId: payload.referenceId,
        savedAsExpenseId: expId,
        scope: payload.scope,
        groupId: payload.scope === 'group' ? payload.groupId : undefined,
        detectedAt: new Date().toISOString(),
        detectedByUserId: currentUser.id,
      };

      const expense: Expense = {
        id: expId,
        title: payload.merchant,
        amount: payload.amount,
        category: payload.category,
        paymentMode: payload.paymentMode,
        date: payload.date,
        createdAt: new Date().toISOString(),
        scope: payload.scope,
        groupId: payload.scope === 'group' ? payload.groupId : undefined,
        paidByUserId: currentUser.id,
        splitType: 'equal',
        splits,
        notes: [
          'Detected via Smart Bank SMS',
          payload.accountLabel || (payload.accountHint ? `Acct ${payload.accountHint}` : null),
          payload.referenceId ? `Ref ${payload.referenceId}` : null,
        ]
          .filter(Boolean)
          .join(' · '),
        source: 'sms',
        smsRecordId: smsId,
      };

      setState((prev) => ({
        ...prev,
        smsRecords: [record, ...prev.smsRecords],
        expenses: [expense, ...prev.expenses],
        auditLogs: appendAudit(
          prev,
          currentUser.id,
          'SMS_SAVED',
          'sms',
          `Saved SMS transaction ₹${payload.amount.toLocaleString('en-IN')} at ${payload.merchant} (${payload.scope})`
        ),
      }));

      notify(`Saved ₹${payload.amount.toLocaleString('en-IN')} from SMS as ${payload.scope} expense`, 'success');
      return { ok: true };
    },
    [currentUser, state.groups, notify]
  );

  const deleteSmsRecord = useCallback(
    (smsRecordId: string) => {
      setState((prev) => ({
        ...prev,
        smsRecords: prev.smsRecords.filter((r) => r.id !== smsRecordId),
      }));
      notify('SMS log removed', 'info');
    },
    [notify]
  );

  const toggleMobilePreviewMode = useCallback((value?: boolean) => {
    setState((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        mobilePreviewMode: value !== undefined ? value : !prev.preferences.mobilePreviewMode,
      },
    }));
  }, []);

  const updatePreferences = useCallback(
    (updates: Partial<Pick<AppPreferences, 'autoDetectSmsSimulation' | 'monthlyBudgetThreshold'>>) => {
      setState((prev) => ({
        ...prev,
        preferences: {
          ...prev.preferences,
          ...updates,
        },
      }));
      notify('Preferences saved', 'success');
    },
    [notify]
  );

  const addCustomSmsRule = useCallback(
    (keyword: string, category: ExpenseCategory) => {
      const clean = keyword.trim();
      if (!clean) return;
      const rule: CustomSmsRule = {
        id: uid('rule'),
        keyword: clean,
        category,
      };
      setState((prev) => ({
        ...prev,
        preferences: {
          ...prev.preferences,
          customSmsRules: [rule, ...prev.preferences.customSmsRules],
        },
      }));
      notify(`Added SMS rule "${clean}" → ${category}`, 'success');
    },
    [notify]
  );

  const deleteCustomSmsRule = useCallback(
    (ruleId: string) => {
      setState((prev) => ({
        ...prev,
        preferences: {
          ...prev.preferences,
          customSmsRules: prev.preferences.customSmsRules.filter((r) => r.id !== ruleId),
        },
      }));
      notify('SMS rule removed', 'info');
    },
    [notify]
  );

  const resetDemoData = useCallback(() => {
    const activeRole = currentUser?.role ?? 'group_admin';
    const fresh = storageRepository.resetState();
    const restoredUserId = activeRole === 'group_admin' ? 'u-admin' : 'u-member';
    const next = { ...fresh, currentUserId: restoredUserId };
    storageRepository.saveState(next);
    setState(next);
    setSelectedGroupId(next.groups[0]?.id ?? null);
    notify('Demo data restored to defaults', 'info');
  }, [currentUser, notify]);

  const value = useMemo<SplitMateContextValue>(
    () => ({
      state,
      currentUser,
      isGroupAdmin,
      activeTab,
      setActiveTab,
      selectedGroupId,
      setSelectedGroupId,
      toasts,
      notify,
      dismissToast,
      canManageGroup,
      canVerifySettlement,
      loginWithEmail,
      loginAsDemo,
      registerUser,
      logout,
      updateProfile,
      createMemberUser,
      updateMember,
      createGroup,
      updateGroup,
      deleteGroup,
      addMemberToGroup,
      removeMemberFromGroup,
      joinGroupByCode,
      saveExpense,
      deleteExpense,
      sendGroupMessage,
      deleteGroupMessage,
      recordSettlement,
      verifySettlement,
      setSettlementStatus,
      deleteSettlement,
      saveSmsDetectionAsExpense,
      deleteSmsRecord,
      toggleMobilePreviewMode,
      updatePreferences,
      addCustomSmsRule,
      deleteCustomSmsRule,
      resetDemoData,
      getUserById,
    }),
    [
      state,
      currentUser,
      isGroupAdmin,
      activeTab,
      selectedGroupId,
      toasts,
      notify,
      dismissToast,
      canManageGroup,
      canVerifySettlement,
      loginWithEmail,
      loginAsDemo,
      registerUser,
      logout,
      updateProfile,
      createMemberUser,
      updateMember,
      createGroup,
      updateGroup,
      deleteGroup,
      addMemberToGroup,
      removeMemberFromGroup,
      joinGroupByCode,
      saveExpense,
      deleteExpense,
      sendGroupMessage,
      deleteGroupMessage,
      recordSettlement,
      verifySettlement,
      setSettlementStatus,
      deleteSettlement,
      saveSmsDetectionAsExpense,
      deleteSmsRecord,
      toggleMobilePreviewMode,
      updatePreferences,
      addCustomSmsRule,
      deleteCustomSmsRule,
      resetDemoData,
      getUserById,
    ]
  );

  return <SplitMateContext.Provider value={value}>{children}</SplitMateContext.Provider>;
};

export function useSplitMate(): SplitMateContextValue {
  const ctx = useContext(SplitMateContext);
  if (!ctx) {
    throw new Error('useSplitMate must be used within SplitMateProvider');
  }
  return ctx;
}
