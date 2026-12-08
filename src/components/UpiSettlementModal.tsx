import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, Copy, ExternalLink, QrCode, X } from 'lucide-react';
import { formatINR } from '../lib/analytics';
import { buildUpiDeepLink, generateQrMatrix } from '../lib/settlementEngine';
import type { Group, User } from '../types/models';

interface UpiSettlementModalProps {
  open: boolean;
  onClose: () => void;
  group: Group;
  fromUser: User;
  toUser: User;
  amount: number;
  onConfirmPaid: (note: string) => void;
}

export const UpiSettlementModal: React.FC<UpiSettlementModalProps> = ({
  open,
  onClose,
  group,
  fromUser,
  toUser,
  amount,
  onConfirmPaid,
}) => {
  const [note, setNote] = useState(`${group.name} SplitMate settlement`);
  const [copied, setCopied] = useState(false);

  const upiLink = useMemo(
    () =>
      buildUpiDeepLink({
        upiId: toUser.upiId,
        payeeName: toUser.name,
        amount,
        note,
      }),
    [toUser.upiId, toUser.name, amount, note]
  );

  const qrMatrix = useMemo(() => generateQrMatrix(upiLink, 21), [upiLink]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(upiLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upi-modal-title"
    >
      <div className="glass-panel glass-chrome w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-5 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-emerald-300 flex items-center gap-1.5">
              <QrCode className="h-3.5 w-3.5" />
              <span>One-Tap UPI Settlement</span>
            </p>
            <h2 id="upi-modal-title" className="font-display text-lg font-bold text-white mt-0.5">
              Pay {toUser.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close UPI settlement dialog"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Amount & Payee summary */}
        <div className="rounded-2xl bg-white/[0.06] border border-white/15 p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-slate-400">
              {fromUser.name} → {toUser.name}
            </p>
            <p className="text-sm font-mono-num text-indigo-200 truncate mt-0.5">
              {toUser.upiId}
            </p>
          </div>
          <p className="text-2xl font-display font-bold text-emerald-300 font-mono-num shrink-0">
            {formatINR(amount)}
          </p>
        </div>

        {/* Scannable QR Preview */}
        <div className="flex flex-col items-center gap-3 py-2">
          <div className="p-3.5 rounded-2xl bg-white shadow-xl">
            <svg
              width="168"
              height="168"
              viewBox={`0 0 ${qrMatrix.length} ${qrMatrix.length}`}
              role="img"
              aria-label={`UPI QR code to pay ${toUser.name} ${formatINR(amount)}`}
              className="block"
            >
              <rect width={qrMatrix.length} height={qrMatrix.length} fill="#FFFFFF" />
              {qrMatrix.map((row, r) =>
                row.map((cell, c) =>
                  cell ? (
                    <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#0F172A" />
                  ) : null
                )
              )}
            </svg>
          </div>
          <p className="text-xs text-slate-400 text-center">
            Scan with GPay, PhonePe, Paytm, or BHIM · Currency INR
          </p>
        </div>

        {/* Deep link preview + copy */}
        <div className="space-y-1.5">
          <label htmlFor="upi-note" className="block text-xs font-medium text-slate-300">
            Settlement Note
          </label>
          <input
            id="upi-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="glass-input w-full min-h-[42px] rounded-xl px-3.5 text-sm"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300">UPI Deep Link</span>
            <button
              type="button"
              onClick={handleCopy}
              className="text-xs font-medium text-indigo-300 hover:text-indigo-200 flex items-center gap-1 cursor-pointer min-h-[32px] px-1.5"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied link' : 'Copy UPI URI'}</span>
            </button>
          </div>
          <div className="rounded-xl bg-slate-950/70 border border-white/12 px-3 py-2.5 text-[11px] font-mono-num text-slate-300 break-all">
            {upiLink}
          </div>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <a
            href={upiLink}
            className="glass-interactive min-h-[46px] rounded-xl px-4 text-sm font-semibold text-white flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <ExternalLink className="h-4 w-4 text-indigo-300" />
            <span>Open UPI App</span>
          </a>

          <button
            type="button"
            onClick={() => {
              onConfirmPaid(note);
              onClose();
            }}
            className="min-h-[46px] rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 active:scale-[0.98] transition-all px-4 text-sm font-semibold text-slate-950 flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>Mark as Paid / Settled</span>
          </button>
        </div>
      </div>
    </div>
  );
};
