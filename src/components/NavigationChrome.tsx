import React from 'react';
import {
  Clock,
  LayoutDashboard,
  LogOut,
  Plus,
  ScanText,
  Settings,
  ShieldCheck,
  Smartphone,
  UserCheck,
  UserCircle2,
  Users,
} from 'lucide-react';
import { useSplitMate } from '../context/SplitMateContext';
import { resolveAvatarInitials } from '../lib/profileValidation';
import type { ActiveTab } from '../types/models';
import { BrandLogo } from './AuthScreen';

interface NavigationProps {
  onOpenAddExpense: () => void;
  onOpenSmsDetector: () => void;
  forceMobileLayout: boolean;
}

const MOBILE_NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { id: 'groups', label: 'Groups & Chat', shortLabel: 'Groups', icon: Users },
  { id: 'sms', label: 'Bank SMS', shortLabel: 'SMS', icon: ScanText },
  { id: 'history', label: 'History', shortLabel: 'History', icon: Clock },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

const DESKTOP_NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'groups', label: 'Groups & Chat', icon: Users },
  { id: 'sms', label: 'Bank SMS', icon: ScanText },
  { id: 'history', label: 'History', icon: Clock },
  { id: 'profile', label: 'Profile', icon: UserCircle2 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const UserAvatar: React.FC<{
  name: string;
  color: string;
  initials?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}> = ({ name, color, initials, size = 'sm' }) => {
  const displayInitials = resolveAvatarInitials(name, initials);

  const dims =
    size === 'xs'
      ? 'h-7 w-7 text-[11px]'
      : size === 'lg'
        ? 'h-14 w-14 text-lg'
        : size === 'md'
          ? 'h-10 w-10 text-sm'
          : 'h-8 w-8 text-xs';

  return (
    <div
      className={`${dims} rounded-full flex items-center justify-center font-display font-bold text-white shrink-0 border border-white/25 shadow-sm`}
      style={{ backgroundColor: color }}
      aria-hidden="true"
    >
      {displayInitials}
    </div>
  );
};

export const DesktopSidebar: React.FC<NavigationProps> = ({
  onOpenAddExpense,
  forceMobileLayout,
}) => {
  const { activeTab, setActiveTab, currentUser, isGroupAdmin, logout, toggleMobilePreviewMode } =
    useSplitMate();

  if (forceMobileLayout) return null;

  return (
    <aside
      aria-label="Primary navigation"
      className="hidden md:flex flex-col w-64 lg:w-[268px] shrink-0 glass-chrome border-r border-white/15 h-screen sticky top-0 px-4 py-5 justify-between"
    >
      <div className="space-y-6">
        <div className="px-2">
          <BrandLogo />
        </div>

        <button
          type="button"
          onClick={onOpenAddExpense}
          className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-indigo-500 via-violet-500 to-indigo-500 hover:brightness-110 active:scale-[0.98] transition-all px-4 py-2.5 text-sm font-semibold text-white flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/25 cursor-pointer whitespace-nowrap"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span>Add Expense</span>
        </button>

        <nav className="space-y-1">
          {DESKTOP_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full min-h-[44px] rounded-xl px-3.5 py-2.5 flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white/14 text-white border border-white/20 shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.06] border border-transparent'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-indigo-300' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 pt-4 border-t border-white/12">
        <button
          type="button"
          onClick={() => toggleMobilePreviewMode(true)}
          className="w-full min-h-[40px] rounded-xl px-3 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.07] border border-white/12 flex items-center justify-between transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 whitespace-nowrap">
            <Smartphone className="h-3.5 w-3.5 text-emerald-300" />
            Mobile App View
          </span>
          <span className="text-slate-400">Preview</span>
        </button>

        {currentUser && (
          <div className="flex items-center justify-between gap-2 px-1 py-1">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              aria-label="Open Profile"
              title="View & Edit Profile"
              className={`flex-1 flex items-center gap-2.5 min-w-0 rounded-xl px-2 py-1.5 text-left transition-colors cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-white/14 border border-white/20'
                  : 'hover:bg-white/[0.07] border border-transparent'
              }`}
            >
              <UserAvatar
                name={currentUser.name}
                color={currentUser.avatarColor}
                initials={currentUser.avatarInitials}
                size="sm"
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">{currentUser.name}</p>
                <p className="text-xs text-slate-400 flex items-center gap-1 truncate">
                  {isGroupAdmin ? (
                    <ShieldCheck className="h-3 w-3 text-indigo-300 shrink-0" />
                  ) : (
                    <UserCheck className="h-3 w-3 text-emerald-300 shrink-0" />
                  )}
                  <span>{isGroupAdmin ? 'Group Admin' : 'Member'}</span>
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={logout}
              aria-label="Sign out"
              title="Sign out"
              className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};

export const MobileTopBar: React.FC<{
  onOpenAddExpense: () => void;
  forceMobileLayout: boolean;
}> = ({ onOpenAddExpense, forceMobileLayout }) => {
  const { activeTab, setActiveTab, currentUser, isGroupAdmin } = useSplitMate();

  const pageTitle =
    DESKTOP_NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'SplitMate';

  return (
    <header
      className={`${
        forceMobileLayout ? 'flex' : 'flex md:hidden'
      } sticky top-0 z-30 h-[54px] pt-safe glass-chrome border-b border-white/15 px-4 items-center justify-between gap-3`}
    >
      <button
        type="button"
        onClick={() => setActiveTab('profile')}
        aria-label="Open Profile"
        title="View & Edit Profile"
        className="flex items-center gap-2.5 min-w-0 text-left rounded-xl py-1 pr-2 -ml-1 pl-1 hover:bg-white/[0.06] transition-colors cursor-pointer"
      >
        {currentUser ? (
          <div
            className={`rounded-full ${
              activeTab === 'profile' ? 'ring-2 ring-indigo-400 ring-offset-1 ring-offset-slate-950' : ''
            }`}
          >
            <UserAvatar
              name={currentUser.name}
              color={currentUser.avatarColor}
              initials={currentUser.avatarInitials}
              size="xs"
            />
          </div>
        ) : null}
        <div className="min-w-0">
          <p className="font-display text-[15px] font-bold text-white truncate leading-tight">
            {pageTitle}
          </p>
          <p className="text-[11px] text-slate-400 truncate leading-tight">
            {currentUser?.name.split(' ')[0] ?? 'SplitMate'} ·{' '}
            {isGroupAdmin ? 'Group Admin' : 'Member'}
          </p>
        </div>
      </button>

      <button
        type="button"
        onClick={onOpenAddExpense}
        aria-label="Add Expense"
        className="min-h-[38px] px-3.5 rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-indigo-500 hover:brightness-110 active:scale-[0.97] transition-all text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-md shadow-indigo-500/30 border border-white/25 cursor-pointer"
      >
        <Plus className="h-3.5 w-3.5" />
        <span>Expense</span>
      </button>
    </header>
  );
};

export const MobileBottomNav: React.FC<{ forceMobileLayout: boolean }> = ({
  forceMobileLayout,
}) => {
  const { activeTab, setActiveTab } = useSplitMate();

  return (
    <div
      className={`${
        forceMobileLayout ? 'sticky bottom-0 mt-auto' : 'fixed bottom-0 left-0 right-0 md:hidden'
      } z-40 pointer-events-none px-3 pb-3 pt-1 pb-safe flex justify-center`}
    >
      <nav
        aria-label="Mobile navigation"
        className="pointer-events-auto glass-pill-nav rounded-full p-1.5 w-full max-w-[388px] grid grid-cols-5 items-center gap-1"
      >
        {MOBILE_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[46px] rounded-full px-1 py-1 flex flex-col items-center justify-center gap-0.5 transition-all duration-200 cursor-pointer ${
                active
                  ? 'glass-pill-active text-white scale-[1.02]'
                  : 'text-slate-300/80 hover:text-white hover:bg-white/[0.06] border border-transparent'
              }`}
            >
              <Icon
                className={`h-[18px] w-[18px] shrink-0 transition-transform ${
                  active ? 'text-white' : 'text-slate-400'
                }`}
              />
              <span
                className={`text-[10px] leading-none whitespace-nowrap tracking-tight ${
                  active ? 'font-semibold text-white' : 'font-medium text-slate-300/85'
                }`}
              >
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
