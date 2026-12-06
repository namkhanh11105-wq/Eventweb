import { useRef } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { CalendarPlus, Download, Maximize2, X } from 'lucide-react';
import { AnimatedModal } from './MotionPrimitives';
import { formatDateTimeVN } from '../utils/formatters';
import { buildGoogleCalendarUrl, downloadTicketAsPng } from '../utils/ticketActions';
import type { EventItem, RegistrationItem } from '../types';

interface QrZoomModalProps {
  registration: RegistrationItem | null;
  event?: EventItem | null;
  onClose: () => void;
  onNotify?: (message: string, type?: 'success' | 'error') => void;
}

export function QrZoomModal({
  registration,
  event,
  onClose,
  onNotify,
}: QrZoomModalProps) {
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const qrValue = registration
    ? JSON.stringify({
        ticketCode: registration.ticketCode,
        eventId: registration.eventId,
        regId: registration.id,
      })
    : '';

  const calendarUrl =
    registration && event ? buildGoogleCalendarUrl(event, registration) : '';

  function handleDownloadPng() {
    if (!registration) return;
    try {
      downloadTicketAsPng({
        reg: registration,
        event,
        qrSourceCanvas: qrCanvasRef.current,
      });
      onNotify?.(`Đã tải vé điện tử ${registration.ticketCode}.png về máy.`);
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Không thể xuất file PNG cho vé này.',
        'error'
      );
    }
  }

  return (
    <AnimatedModal
      isOpen={Boolean(registration)}
      onClose={onClose}
      maxWidthClassName="max-w-md"
      labelledBy="qr-zoom-modal-title"
      backdropClassName="bg-slate-950/80 backdrop-blur-sm p-4"
      panelClassName="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 rounded-2xl w-full p-5 sm:p-6 shadow-2xl space-y-5"
    >
      {registration && (
        <>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                <Maximize2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2
                  id="qr-zoom-modal-title"
                  className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate"
                >
                  Mã QR Check-in Vé điện tử
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {registration.eventTitle}
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Đóng mã QR phóng to"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/10 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Pure White Quiet-Zone QR Box for instant scanner readability */}
          <div className="flex flex-col items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-950/75 border border-slate-200 dark:border-white/10 p-5 space-y-3">
            <div className="p-4 sm:p-5 bg-white rounded-2xl shadow-md border border-slate-200">
              <QRCodeCanvas
                ref={qrCanvasRef}
                value={qrValue}
                size={230}
                level="H"
                marginSize={2}
                fgColor="#0F172A"
                bgColor="#FFFFFF"
              />
            </div>

            <div className="text-center space-y-1">
              <div className="font-mono text-lg sm:text-xl font-extrabold tracking-wider text-indigo-700 dark:text-indigo-300">
                {registration.ticketCode}
              </div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {registration.guestName} ·{' '}
                {registration.ticketTierName ||
                  (Number(registration.totalAmount ?? 0) > 0 ? 'Vé có phí' : 'Vé miễn phí')}{' '}
                ({registration.ticketQuantity || 1} vé)
              </div>
              {event?.startTime && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {formatDateTimeVN(event.startTime)} · {event.location}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={handleDownloadPng}
              className="ef-btn-tactile flex-1 min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Tải vé về máy (PNG)</span>
            </button>

            {calendarUrl && (
              <a
                href={calendarUrl}
                target="_blank"
                rel="noreferrer"
                className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 border border-indigo-200 dark:border-indigo-400/30 rounded-xl transition-colors"
              >
                <CalendarPlus className="w-4 h-4" />
                <span>Thêm vào Google Calendar</span>
              </a>
            )}
          </div>
        </>
      )}
    </AnimatedModal>
  );
}
