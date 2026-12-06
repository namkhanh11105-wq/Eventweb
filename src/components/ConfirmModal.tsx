import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  HelpCircle,
  Loader2,
  Lock,
  ShieldCheck,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { AnimatedModal } from './MotionPrimitives';

export type ConfirmModalTone = 'danger' | 'warning' | 'primary';
export type ConfirmModalIcon = 'default' | 'lock' | 'unlock' | 'shield';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmModalTone;
  icon?: ConfirmModalIcon;
  loading?: boolean;
  noteLabel?: string;
  notePlaceholder?: string;
  noteRequired?: boolean;
  defaultNote?: string;
  onConfirm: (noteValue?: string) => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmModal({
  isOpen,
  title,
  description,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy bỏ',
  tone = 'danger',
  icon = 'default',
  loading = false,
  noteLabel,
  notePlaceholder,
  noteRequired = false,
  defaultNote = '',
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const [noteValue, setNoteValue] = useState(defaultNote);
  const [noteError, setNoteError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setNoteValue(defaultNote);
      setNoteError('');
    }
  }, [isOpen, defaultNote]);

  const iconBgClass =
    tone === 'danger'
      ? 'bg-rose-50 text-rose-600 border-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-400/30'
      : tone === 'warning'
      ? 'bg-amber-50 text-amber-600 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/30'
      : 'bg-indigo-50 text-indigo-600 border-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-400/30';

  const confirmBtnClass =
    tone === 'danger'
      ? 'bg-rose-600 hover:bg-rose-700 text-white'
      : tone === 'warning'
      ? 'bg-amber-600 hover:bg-amber-700 text-white'
      : 'bg-indigo-600 hover:bg-indigo-700 text-white';

  const Icon =
    icon === 'lock'
      ? Lock
      : icon === 'unlock'
      ? Unlock
      : icon === 'shield'
      ? ShieldCheck
      : tone === 'danger'
      ? Trash2
      : tone === 'warning'
      ? AlertTriangle
      : HelpCircle;

  return (
    <AnimatedModal
      isOpen={isOpen}
      onClose={() => {
        if (!loading) onCancel();
      }}
      maxWidthClassName="max-w-md"
      backdropClassName="bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-xs p-4"
      panelClassName="bg-white border border-slate-200/90 dark:bg-slate-900/95 dark:border-white/15 dark:text-slate-100 dark:backdrop-blur-xl rounded-2xl w-full p-5 sm:p-6 shadow-2xl space-y-4"
    >
      <div className="flex items-start gap-3.5">
        <div
          className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${iconBgClass}`}
        >
          <Icon className="w-5 h-5" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-white leading-snug">{title}</h2>
            <button
              type="button"
              disabled={loading}
              aria-label="Đóng hộp thoại"
              onClick={onCancel}
              className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/10 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {description}
          </p>
        </div>
      </div>

      {noteLabel && (
        <div className="space-y-1.5 pt-1">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            {noteLabel} {noteRequired && <span className="text-rose-500">*</span>}
          </label>
          <textarea
            rows={3}
            disabled={loading}
            value={noteValue}
            onChange={(e) => {
              setNoteValue(e.target.value);
              if (noteError && e.target.value.trim()) {
                setNoteError('');
              }
            }}
            placeholder={
              notePlaceholder ||
              (noteRequired
                ? 'Vui lòng nhập lý do cụ thể...'
                : 'Nhập ghi chú phản hồi (không bắt buộc)...')
            }
            className="w-full px-3.5 py-2 text-xs sm:text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-indigo-600 dark:bg-slate-950/75 dark:border-white/15 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950 dark:focus:border-indigo-400 transition-colors"
          />
          {noteError && (
            <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{noteError}</p>
          )}
        </div>
      )}

      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2 border-t border-slate-100 dark:border-white/10">
        <button
          type="button"
          disabled={loading}
          onClick={onCancel}
          className="w-full sm:w-auto min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 dark:text-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={() => {
            if (noteLabel && noteRequired && !noteValue.trim()) {
              setNoteError('Vui lòng nhập lý do trước khi xác nhận.');
              return;
            }
            void onConfirm(noteLabel ? noteValue : undefined);
          }}
          className={`ef-btn-tactile w-full sm:w-auto min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-60 ${confirmBtnClass}`}
        >
          {loading && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>{loading ? 'Đang xử lý...' : confirmLabel}</span>
        </button>
      </div>
    </AnimatedModal>
  );
}
