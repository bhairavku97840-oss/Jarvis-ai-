import React from 'react';
import {AlertTriangle, Clock, X} from 'lucide-react';
import type {ComingSoonFeature, LanguageCode} from '../types';

interface ComingSoonModalProps {
  feature: ComingSoonFeature | null;
  language: LanguageCode;
  onClose: () => void;
}

export const ComingSoonModal: React.FC<ComingSoonModalProps> = ({
  feature,
  language,
  onClose,
}) => {
  if (!feature) return null;
  const isHi = language === 'hi';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="coming-soon-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#101827] border border-slate-200 dark:border-white/10 p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-white/20 mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2 text-xs font-medium text-[#168BFF] dark:text-[#00D9FF]">
            <Clock className="w-3.5 h-3.5" />
            <span>{feature.phaseLabel}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="w-9 h-9 -mt-1.5 -me-1.5 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <h3
          id="coming-soon-title"
          className="mt-2 font-display text-lg font-semibold text-slate-900 dark:text-white"
        >
          {isHi ? feature.titleHi : feature.titleEn}
        </h3>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {isHi ? feature.summaryHi : feature.summaryEn}
        </p>

        <div className="mt-5 pt-4 border-t border-slate-200 dark:border-white/10">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2.5">
            {isHi ? 'आगामी तकनीकी आवश्यकताएं' : 'Planned integration requirements'}
          </div>
          <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed list-disc ps-4 marker:text-[#168BFF]">
            {feature.requirements.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full h-11 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.07] dark:hover:bg-white/[0.12] text-sm font-medium text-slate-900 dark:text-white transition-colors cursor-pointer"
        >
          {isHi ? 'ठीक है, समझ गया' : 'Got it'}
        </button>
      </div>
    </div>
  );
};

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#101827] border border-slate-200 dark:border-white/10 p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 text-red-500 dark:text-red-400 mb-2">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <h3
            id="confirm-dialog-title"
            className="font-display text-base font-semibold text-slate-900 dark:text-white"
          >
            {title}
          </h3>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{body}</p>
        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 h-10 rounded-xl border border-slate-200 dark:border-white/10 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 h-10 rounded-xl bg-red-600 hover:bg-red-500 text-sm font-medium text-white transition-colors cursor-pointer"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
