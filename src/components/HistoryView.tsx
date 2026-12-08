import React, { useMemo, useState } from 'react';
import {
  Download,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { useSplitMate } from '../context/SplitMateContext';
import { exportExpensesToCsv, formatINR, formatShortDate, formatTimeAgo } from '../lib/analytics';
import type { Expense } from '../types/models';

type HistoryFilter = 'all' | 'personal' | 'group' | 'sms' | 'settlements' | 'chat';

interface HistoryViewProps {
  onEditExpense: (expense: Expense) => void;
}

const FILTER_TABS: Array<{ id: HistoryFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'personal', label: 'Personal' },
  { id: 'group', label: 'Group' },
  { id: 'sms', label: 'SMS' },
  { id: 'settlements', label: 'Settlements' },
  { id: 'chat', label: 'Chat Logs' },
];

export const HistoryView: React.FC<HistoryViewProps> = ({ onEditExpense }) => {
  const {
    state,
    deleteExpense,
    deleteSettlement,
    deleteSmsRecord,
    deleteGroupMessage,
    resetDemoData,
    getUserById,
    notify,
  } = useSplitMate();

  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [query, setQuery] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const normalizedQuery = query.trim().toLowerCase();

  const unifiedEntries = useMemo(() => {
    type Row = {
      id: string;
      kind: 'personal' | 'group' | 'sms' | 'settlement' | 'chat';
      title: string;
      subtitle: string;
      amount?: number;
      dateLabel: string;
      sortTime: number;
      expenseRef?: Expense;
      rawId: string;
    };

    const rows: Row[] = [];

    for (const exp of state.expenses) {
      const payer = getUserById(exp.paidByUserId);
      const group = exp.groupId ? state.groups.find((g) => g.id === exp.groupId) : undefined;
      rows.push({
        id: `exp-${exp.id}`,
        rawId: exp.id,
        kind: exp.scope === 'personal' ? 'personal' : 'group',
        title: exp.title,
        subtitle: [
          exp.scope === 'group' ? group?.name ?? 'Group' : 'Personal',
          exp.category,
          exp.tags && exp.tags.length > 0 ? exp.tags.map((t) => `#${t}`).join(' ') : null,
          exp.paymentMode,
          `Paid by ${payer?.name ?? 'Member'}`,
          exp.source === 'sms' ? 'Detected via SMS' : null,
        ]
          .filter(Boolean)
          .join(' · '),
        amount: exp.amount,
        dateLabel: formatShortDate(exp.date),
        sortTime: new Date(exp.createdAt).getTime(),
        expenseRef: exp,
      });
    }

    for (const sms of state.smsRecords) {
      rows.push({
        id: `sms-${sms.id}`,
        rawId: sms.id,
        kind: 'sms',
        title: `Bank SMS · ${sms.merchant}`,
        subtitle: `${sms.paymentMode} · ${sms.suggestedCategory}${sms.accountLabel ? ` · ${sms.accountLabel}` : sms.accountHint ? ` · A/c ${sms.accountHint}` : ''} · "${sms.rawSms.slice(0, 68)}..."`,
        amount: sms.amount,
        dateLabel: formatTimeAgo(sms.detectedAt),
        sortTime: new Date(sms.detectedAt).getTime(),
      });
    }

    for (const st of state.settlements) {
      const fromU = getUserById(st.fromUserId);
      const toU = getUserById(st.toUserId);
      const group = state.groups.find((g) => g.id === st.groupId);
      rows.push({
        id: `set-${st.id}`,
        rawId: st.id,
        kind: 'settlement',
        title: `Settlement · ${fromU?.name ?? 'Member'} → ${toU?.name ?? 'Member'}`,
        subtitle: `${group?.name ?? 'Group'} · ${st.status === 'verified' ? 'Settled' : 'Pending'}${st.note ? ` · ${st.note}` : ''}`,
        amount: st.amount,
        dateLabel: formatTimeAgo(st.createdAt),
        sortTime: new Date(st.createdAt).getTime(),
      });
    }

    for (const msg of state.messages) {
      const sender = getUserById(msg.senderId);
      const group = state.groups.find((g) => g.id === msg.groupId);
      rows.push({
        id: `msg-${msg.id}`,
        rawId: msg.id,
        kind: 'chat',
        title: `${sender?.name ?? 'Member'} in ${group?.name ?? 'Group'}`,
        subtitle: msg.text,
        amount: msg.calloutAmount,
        dateLabel: formatTimeAgo(msg.createdAt),
        sortTime: new Date(msg.createdAt).getTime(),
      });
    }

    return rows
      .filter((r) => {
        if (filter === 'personal' && r.kind !== 'personal') return false;
        if (filter === 'group' && r.kind !== 'group') return false;
        if (filter === 'sms' && r.kind !== 'sms') return false;
        if (filter === 'settlements' && r.kind !== 'settlement') return false;
        if (filter === 'chat' && r.kind !== 'chat') return false;

        if (!normalizedQuery) return true;
        return (
          r.title.toLowerCase().includes(normalizedQuery) ||
          r.subtitle.toLowerCase().includes(normalizedQuery) ||
          (r.amount !== undefined && String(r.amount).includes(normalizedQuery))
        );
      })
      .sort((a, b) => b.sortTime - a.sortTime);
  }, [state.expenses, state.smsRecords, state.settlements, state.messages, state.groups, filter, normalizedQuery, getUserById]);

  const handleExportCsv = () => {
    const csv = exportExpensesToCsv(state.expenses, state.users, state.groups);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `splitmate-history-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Exported expenses ledger to CSV', 'success');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-white">Saved History &amp; Ledger</h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Search, filter, edit, or export your persisted expenses, SMS logs, settlements, and chat history
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="glass-interactive min-h-[44px] px-3.5 rounded-xl text-sm font-medium text-slate-100 flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Download className="h-4 w-4 text-emerald-300" />
            <span>Export CSV</span>
          </button>

          {confirmReset ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  resetDemoData();
                  setConfirmReset(false);
                }}
                className="min-h-[44px] px-3.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="glass-interactive min-h-[44px] px-3 rounded-xl text-xs text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="glass-interactive min-h-[44px] px-3.5 rounded-xl text-sm font-medium text-rose-200 flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-4 w-4 text-rose-300" />
              <span>Reset Demo Data</span>
            </button>
          )}
        </div>
      </div>

      {/* Search + Segmented Filters */}
      <div className="glass-panel rounded-3xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search
              className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search merchant, group, amount, or chat..."
              aria-label="Search history"
              className="glass-input w-full min-h-[44px] rounded-xl pl-10 pr-3.5 text-sm"
            />
          </div>

          <div
            className="flex items-center gap-1 overflow-x-auto p-1 rounded-xl bg-white/[0.06] border border-white/12"
            role="tablist"
            aria-label="History filters"
          >
            {FILTER_TABS.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'bg-indigo-500 text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Result Count */}
        <p className="text-xs text-slate-400">
          Showing <span className="font-mono-num text-slate-200">{unifiedEntries.length}</span>{' '}
          {unifiedEntries.length === 1 ? 'record' : 'records'}
        </p>

        {/* Entries List */}
        {unifiedEntries.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <p className="text-sm font-medium text-slate-200">No matching history records found.</p>
            <p className="text-xs text-slate-400">
              Try clearing your search query or switching to the All filter.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-white/10">
            {unifiedEntries.map((row) => (
              <li
                key={row.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-sm font-semibold text-white">{row.title}</span>
                    <span className="text-xs text-slate-400">· {row.dateLabel}</span>
                  </div>
                  <p className="text-xs text-slate-400 line-clamp-2">{row.subtitle}</p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  {row.amount !== undefined && (
                    <span
                      className={`text-sm font-mono-num font-bold ${
                        row.kind === 'settlement' ? 'text-emerald-300' : 'text-white'
                      }`}
                    >
                      {formatINR(row.amount)}
                    </span>
                  )}

                  <div className="flex items-center gap-1">
                    {row.expenseRef && (
                      <button
                        type="button"
                        onClick={() => onEditExpense(row.expenseRef!)}
                        aria-label={`Edit ${row.title}`}
                        className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-slate-400 hover:text-indigo-200 hover:bg-white/10 cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (row.kind === 'personal' || row.kind === 'group') {
                          deleteExpense(row.rawId);
                        } else if (row.kind === 'settlement') {
                          deleteSettlement(row.rawId);
                        } else if (row.kind === 'sms') {
                          deleteSmsRecord(row.rawId);
                        } else if (row.kind === 'chat') {
                          deleteGroupMessage(row.rawId);
                        }
                      }}
                      aria-label={`Delete ${row.title}`}
                      className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
