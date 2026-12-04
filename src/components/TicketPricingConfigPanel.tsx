import { Info, Ticket, Wallet } from 'lucide-react';
import {
  calculateTicketFeeBreakdown,
  formatCurrencyVND,
  formatNumberVN,
  PLATFORM_SERVICE_FEE_PERCENT,
} from '../utils/formatters';
import type { TicketType } from '../types';

interface TicketPricingConfigPanelProps {
  ticketType: TicketType;
  ticketPrice: number;
  maxSlots: number;
  minSlots?: number;
  onChangeTicketType: (nextType: TicketType) => void;
  onChangeTicketPrice: (nextPrice: number) => void;
  onChangeMaxSlots: (nextSlots: number) => void;
}

const PRICE_PRESETS = [50000, 100000, 200000, 500000];

export function TicketPricingConfigPanel({
  ticketType,
  ticketPrice,
  maxSlots,
  minSlots = 1,
  onChangeTicketType,
  onChangeTicketPrice,
  onChangeMaxSlots,
}: TicketPricingConfigPanelProps) {
  const isPaid = ticketType === 'paid';
  const breakdown = calculateTicketFeeBreakdown(ticketType, ticketPrice, maxSlots);

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/90 dark:bg-slate-950/65 border border-slate-200 dark:border-white/15 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Ticket className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
              Cấu hình Vé &amp; Số lượng phát hành
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Chọn hình thức vé miễn phí hoặc bán vé có phí kèm minh bạch phí dịch vụ nền tảng.
            </p>
          </div>
        </div>

        <span
          className={`px-2.5 py-1 text-[11px] font-semibold rounded-full border ${
            isPaid
              ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-400/30 text-indigo-700 dark:text-indigo-300'
              : 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-400/30 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {isPaid
            ? `Vé có phí · ${ticketPrice > 0 ? formatCurrencyVND(ticketPrice, 'paid') : 'Chưa nhập giá'}`
            : 'Miễn phí (0đ)'}
        </span>
      </div>

      {/* Free vs Paid Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => {
            onChangeTicketType('free');
            onChangeTicketPrice(0);
          }}
          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
            !isPaid
              ? 'bg-white dark:bg-slate-900 border-emerald-500 dark:border-emerald-400 ring-2 ring-emerald-500/15 shadow-xs'
              : 'bg-white/70 dark:bg-slate-900/40 border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/25'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
              Vé Miễn phí
            </span>
            <span
              className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                !isPaid
                  ? 'border-emerald-600 dark:border-emerald-400'
                  : 'border-slate-300 dark:border-slate-600'
              }`}
            >
              {!isPaid && (
                <span className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400" />
              )}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Giá vé 0đ · Người tham dự đăng ký và nhận mã QR E-Ticket ngay.
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            onChangeTicketType('paid');
            if (!ticketPrice || ticketPrice <= 0) {
              onChangeTicketPrice(100000);
            }
          }}
          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
            isPaid
              ? 'bg-white dark:bg-slate-900 border-indigo-600 dark:border-indigo-400 ring-2 ring-indigo-500/15 shadow-xs'
              : 'bg-white/70 dark:bg-slate-900/40 border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/25'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
              Vé Có phí (VNĐ)
            </span>
            <span
              className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                isPaid
                  ? 'border-indigo-600 dark:border-indigo-400'
                  : 'border-slate-300 dark:border-slate-600'
              }`}
            >
              {isPaid && (
                <span className="w-2 h-2 rounded-full bg-indigo-600 dark:bg-indigo-400" />
              )}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Thu phí vé trực tuyến khi đăng ký · Phí dịch vụ {PLATFORM_SERVICE_FEE_PERCENT}% minh bạch.
          </p>
        </button>
      </div>

      {/* Capacity + Paid Price Inputs */}
      <div className={`grid grid-cols-1 ${isPaid ? 'sm:grid-cols-2' : ''} gap-4`}>
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Số lượng vé / chỗ tối đa <span className="text-rose-500">*</span>
          </label>
          <input
            type="number"
            min={minSlots}
            max={10000}
            required
            value={maxSlots}
            onChange={(e) => onChangeMaxSlots(Math.max(minSlots, Number(e.target.value) || minSlots))}
            className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400 tabular-nums"
          />
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Giới hạn số chỗ tự động khóa cổng khi hết vé ({formatNumberVN(maxSlots)} vé).
          </p>
        </div>

        {isPaid && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Giá vé niêm yết (VNĐ) <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                type="number"
                min={1000}
                step={1000}
                required
                value={ticketPrice || ''}
                onChange={(e) => onChangeTicketPrice(Math.max(0, Number(e.target.value) || 0))}
                placeholder="150000"
                className="w-full pl-3.5 pr-12 py-2.5 text-sm font-semibold bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400 tabular-nums"
              />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 dark:text-slate-500">
                VNĐ
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PRICE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onChangeTicketPrice(preset)}
                  className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer tabular-nums ${
                    ticketPrice === preset
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/15 hover:border-indigo-300 dark:hover:border-indigo-400/50'
                  }`}
                >
                  {formatCurrencyVND(preset, 'paid')}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Transparent Fee Breakdown when Paid */}
      {isPaid && (
        <div className="p-3.5 rounded-xl bg-indigo-50/75 dark:bg-indigo-500/10 border border-indigo-200/80 dark:border-indigo-400/25 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2 font-bold text-indigo-950 dark:text-indigo-200">
            <span className="inline-flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Minh bạch phí dịch vụ &amp; Doanh thu dự kiến</span>
            </span>
            <span className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-white/80 dark:bg-slate-900/80 border border-indigo-200 dark:border-indigo-400/30 text-indigo-700 dark:text-indigo-300">
              Phí nền tảng {breakdown.feePercent}%
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
            <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/75 border border-indigo-100 dark:border-white/10">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Giá khách thanh toán</div>
              <div className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                {breakdown.ticketPrice > 0
                  ? formatCurrencyVND(breakdown.ticketPrice, 'paid')
                  : '0đ'}
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/75 border border-indigo-100 dark:border-white/10">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Phí dịch vụ ({breakdown.feePercent}% / vé)
              </div>
              <div className="mt-0.5 text-sm font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                -{formatNumberVN(breakdown.feeAmountPerTicket)}đ
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/75 border border-emerald-200/80 dark:border-emerald-400/25">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Thực nhận / vé ({100 - breakdown.feePercent}%)
              </div>
              <div className="mt-0.5 text-sm font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                {formatNumberVN(breakdown.organizerNetPerTicket)}đ
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-indigo-900 dark:text-indigo-200">
            <span className="inline-flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>
                Phí {breakdown.feePercent}% bao gồm vận hành cổng thanh toán QR, xuất vé E-Ticket và check-in hệ thống.
              </span>
            </span>
            {breakdown.ticketPrice > 0 && (
              <span className="font-semibold tabular-nums">
                Doanh thu ròng tối đa ({formatNumberVN(maxSlots)} vé):{' '}
                <strong className="text-emerald-700 dark:text-emerald-300">
                  {formatCurrencyVND(breakdown.maxNetRevenue, 'paid')}
                </strong>
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
