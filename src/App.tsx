import React, { useState } from 'react';
import { CheckCircle2, Info, Monitor, X } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { DashboardView } from './components/DashboardView';
import { ExpenseModal, type ExpenseModalPreset } from './components/ExpenseModal';
import { GroupsView, type GroupSubTab } from './components/GroupsView';
import { HistoryView } from './components/HistoryView';
import {
  DesktopSidebar,
  MobileBottomNav,
  MobileTopBar,
} from './components/NavigationChrome';
import { ProfileView } from './components/ProfileView';
import { SettingsView } from './components/SettingsView';
import { SmsDetectorContent, SmsDetectorModal } from './components/SmsDetectorView';
import { SplitMateProvider, useSplitMate } from './context/SplitMateContext';
import type { Expense } from './types/models';

const SplitMateShell: React.FC = () => {
  const {
    state,
    currentUser,
    activeTab,
    setActiveTab,
    toasts,
    dismissToast,
    toggleMobilePreviewMode,
  } = useSplitMate();

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [expensePreset, setExpensePreset] = useState<ExpenseModalPreset>({});
  const [smsModalOpen, setSmsModalOpen] = useState(false);
  const [groupInitialSubTab, setGroupInitialSubTab] = useState<GroupSubTab>('expenses');
  const [groupViewKey, setGroupViewKey] = useState(0);

  if (!currentUser) {
    return <AuthScreen />;
  }

  const openAddExpense = (preset?: ExpenseModalPreset) => {
    setEditingExpense(null);
    setExpensePreset(preset ?? {});
    setExpenseModalOpen(true);
  };

  const openEditExpense = (expense: Expense) => {
    setEditingExpense(expense);
    setExpensePreset({});
    setExpenseModalOpen(true);
  };

  const jumpToGroupSubTab = (tab: GroupSubTab) => {
    setGroupInitialSubTab(tab);
    setGroupViewKey((k) => k + 1);
    setActiveTab('groups');
  };

  const forceMobile = state.preferences.mobilePreviewMode;

  const mainContent = (
    <>
      <MobileTopBar
        onOpenAddExpense={() => openAddExpense()}
        forceMobileLayout={forceMobile}
      />

      <main
        className={`flex-1 w-full ${
          forceMobile
            ? 'px-4 py-4 pb-28'
            : 'max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-28 md:pb-10'
        }`}
      >
        {activeTab === 'dashboard' && (
          <DashboardView
            onOpenAddExpense={openAddExpense}
            onOpenSmsDetector={() => setSmsModalOpen(true)}
            onJumpToGroupChat={() => jumpToGroupSubTab('chat')}
            onJumpToSettleUp={() => jumpToGroupSubTab('settlements')}
            onEditExpense={openEditExpense}
          />
        )}

        {activeTab === 'groups' && (
          <GroupsView
            key={groupViewKey}
            initialSubTab={groupInitialSubTab}
            onOpenAddExpense={openAddExpense}
            onEditExpense={openEditExpense}
          />
        )}

        {activeTab === 'sms' && <SmsDetectorContent />}

        {activeTab === 'history' && <HistoryView onEditExpense={openEditExpense} />}

        {activeTab === 'profile' && <ProfileView />}

        {activeTab === 'settings' && <SettingsView />}
      </main>

      <MobileBottomNav forceMobileLayout={forceMobile} />
    </>
  );

  return (
    <div className="liquid-canvas min-h-screen w-full text-slate-100">
      {forceMobile ? (
        /* Dedicated Mobile / Capacitor App Preview Shell on Desktop */
        <div className="min-h-screen flex flex-col items-center justify-start py-5 px-4 gap-4">
          <div className="glass-panel rounded-2xl px-4 py-2.5 flex items-center justify-between gap-4 w-full max-w-[412px]">
            <span className="text-xs font-medium text-emerald-300">
              Mobile / Capacitor App Mode (412px)
            </span>
            <button
              type="button"
              onClick={() => toggleMobilePreviewMode(false)}
              className="min-h-[34px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Monitor className="h-3.5 w-3.5" />
              <span>Exit Preview</span>
            </button>
          </div>

          <div className="mobile-preview-scope w-full max-w-[412px] h-[820px] max-h-[calc(100vh-110px)] rounded-[34px] border border-white/25 overflow-hidden shadow-2xl shadow-black/70 liquid-canvas flex flex-col relative">
            <div className="flex-1 overflow-y-auto overflow-x-hidden flex flex-col">{mainContent}</div>
          </div>
        </div>
      ) : (
        /* Standard Adaptive Desktop Sidebar + Mobile Responsive Shell */
        <div className="flex min-h-screen w-full">
          <DesktopSidebar
            onOpenAddExpense={() => openAddExpense()}
            onOpenSmsDetector={() => setSmsModalOpen(true)}
            forceMobileLayout={false}
          />
          <div className="flex-1 min-w-0 flex flex-col">{mainContent}</div>
        </div>
      )}

      {/* Modals */}
      <ExpenseModal
        open={expenseModalOpen}
        onClose={() => setExpenseModalOpen(false)}
        editingExpense={editingExpense}
        preset={expensePreset}
      />

      <SmsDetectorModal
        open={smsModalOpen}
        onClose={() => setSmsModalOpen(false)}
      />

      {/* Toast Notifications */}
      <div
        aria-live="polite"
        className="fixed bottom-24 md:bottom-6 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="pointer-events-auto glass-panel glass-chrome rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-white shadow-xl"
          >
            <div className="flex items-center gap-2 min-w-0">
              {toast.tone === 'success' ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0" />
              ) : (
                <Info className="h-4 w-4 text-indigo-300 shrink-0" />
              )}
              <span className="truncate">{toast.title}</span>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-white cursor-pointer p-1"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

export default function App() {
  return (
    <SplitMateProvider>
      <SplitMateShell />
    </SplitMateProvider>
  );
}
