import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft,
  BadgeCheck,
  Bell,
  Bookmark,
  Building2,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  HelpCircle,
  Layers,
  Loader2,
  MapPin,
  Maximize2,
  MessageSquare,
  Minus,
  Plus,
  QrCode,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Star,
  Ticket,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import {
  createRegistration,
  joinEventWaitlist,
  leaveEventWaitlist,
  submitFeedback,
  updateRegistrationStatus,
} from '../services/dataService';
import { ConfirmModal } from './ConfirmModal';
import { EventBanner } from './EventBanner';
import { EventGallerySection } from './EventGalleryLightbox';
import { QrZoomModal } from './QrZoomModal';
import {
  AnimatedModal,
  AnimatedProgressBar,
  DirectionalTabPanel,
  useSlidingIndicator,
  useTabDirection,
} from './MotionPrimitives';

type EventDetailTab = 'overview' | 'schedule' | 'info';
const DETAIL_TAB_ORDER: readonly EventDetailTab[] = ['overview', 'schedule', 'info'];
import {
  EVENT_STATUS_META,
  formatCurrencyVND,
  formatDateTimeVN,
  formatNumberVN,
  formatShortDateVN,
  generatePaymentReference,
  getEffectiveEventTiers,
  getEventDisplayPriceInfo,
  isEventPaid,
  isRegistrationCheckedIn,
  isTierWithinSaleWindow,
  PAYMENT_STATUS_META,
  REGISTRATION_STATUS_META,
} from '../utils/formatters';
import { buildGoogleCalendarUrl, downloadTicketAsPng } from '../utils/ticketActions';
import type {
  AppUser,
  EventItem,
  FeedbackItem,
  PaymentStatus,
  RegistrationItem,
  WaitlistEntry,
} from '../types';

interface EventDetailPageProps {
  event: EventItem;
  liveRegisteredCount?: number;
  currentUser: AppUser | null;
  existingRegistration?: RegistrationItem;
  userWaitlistEntry?: WaitlistEntry;
  feedbacks: FeedbackItem[];
  isSaved: boolean;
  onToggleSave: (eventId: string) => void;
  onBack: () => void;
  onRequireAuth: () => void;
  onViewMyTickets: () => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

export function EventDetailPage({
  event,
  liveRegisteredCount,
  currentUser,
  existingRegistration,
  userWaitlistEntry,
  feedbacks,
  isSaved,
  onToggleSave,
  onBack,
  onRequireAuth,
  onViewMyTickets,
  onNotify,
}: EventDetailPageProps) {
  const [guestName, setGuestName] = useState(currentUser?.fullName || '');
  const [guestEmail, setGuestEmail] = useState(currentUser?.email || '');
  const [guestPhone, setGuestPhone] = useState(currentUser?.phone || '');
  const [note, setNote] = useState('');
  const [ticketQuantity, setTicketQuantity] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'vietqr' | 'card'>('vietqr');
  const [paymentRef, setPaymentRef] = useState(() => generatePaymentReference());
  const [paymentCountdownSec, setPaymentCountdownSec] = useState(900);
  const [copiedPayRef, setCopiedPayRef] = useState(false);

  const lastAutoFillRef = useRef({
    fullName: currentUser?.fullName || '',
    email: currentUser?.email || '',
    phone: currentUser?.phone || '',
  });

  useEffect(() => {
    const nextName = currentUser?.fullName || '';
    const nextEmail = currentUser?.email || '';
    const nextPhone = currentUser?.phone || '';
    const prev = lastAutoFillRef.current;

    setGuestName((val) => (!val.trim() || val === prev.fullName ? nextName : val));
    setGuestEmail((val) => (!val.trim() || val === prev.email ? nextEmail : val));
    setGuestPhone((val) => (!val.trim() || val === prev.phone ? nextPhone : val));

    lastAutoFillRef.current = {
      fullName: nextName,
      email: nextEmail,
      phone: nextPhone,
    };
  }, [currentUser?.fullName, currentUser?.email, currentUser?.phone]);

  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [copiedRegId, setCopiedRegId] = useState(false);
  const [zoomQrReg, setZoomQrReg] = useState<RegistrationItem | null>(null);
  const [waitlistSubmitting, setWaitlistSubmitting] = useState(false);
  const ticketQrCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  const [detailTab, setDetailTab] = useState<EventDetailTab>('overview');
  const effectiveTiers = useMemo(() => getEffectiveEventTiers(event), [event]);
  const hasMultiTiers = Boolean(event.ticketTiers && event.ticketTiers.length > 0);
  const [selectedTierId, setSelectedTierId] = useState<string>(() => {
    const firstActive = effectiveTiers.find(
      (t) => t.soldCount < t.maxSlots && isTierWithinSaleWindow(t).active
    );
    return firstActive?.id || effectiveTiers[0]?.id || 'standard';
  });

  useEffect(() => {
    setDetailTab('overview');
    setTicketQuantity(1);
    setPaymentModalOpen(false);
    const firstActive = effectiveTiers.find(
      (t) => t.soldCount < t.maxSlots && isTierWithinSaleWindow(t).active
    );
    setSelectedTierId(firstActive?.id || effectiveTiers[0]?.id || 'standard');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event.id]);

  useEffect(() => {
    if (!effectiveTiers.some((t) => t.id === selectedTierId)) {
      const firstActive = effectiveTiers.find(
        (t) => t.soldCount < t.maxSlots && isTierWithinSaleWindow(t).active
      );
      setSelectedTierId(firstActive?.id || effectiveTiers[0]?.id || 'standard');
    }
  }, [effectiveTiers, selectedTierId]);

  useEffect(() => {
    if (!paymentModalOpen) return;
    const timer = window.setInterval(() => {
      setPaymentCountdownSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [paymentModalOpen]);
  const detailTabDirection = useTabDirection(detailTab, DETAIL_TAB_ORDER);

  const eventFeedbacks = useMemo(
    () => feedbacks.filter((f) => f.eventId === event.id),
    [feedbacks, event.id]
  );

  const avgRating = useMemo(() => {
    if (eventFeedbacks.length === 0) return null;
    const sum = eventFeedbacks.reduce((acc, f) => acc + f.rating, 0);
    return (sum / eventFeedbacks.length).toFixed(1);
  }, [eventFeedbacks]);

  const {
    containerRef: detailTabRef,
    setItemRef: setDetailTabRef,
    rect: detailTabRect,
  } = useSlidingIndicator(detailTab, `${event.id}-${eventFeedbacks.length}`);

  const actualRegisteredCount =
    liveRegisteredCount !== undefined ? liveRegisteredCount : event.registeredCount;
  const remaining = Math.max(0, event.maxSlots - actualRegisteredCount);
  const isFull = remaining === 0;
  const statusMeta =
    isFull && event.status !== 'cancelled' && event.status !== 'completed' && event.status !== 'paused'
      ? {
          label: 'Đã đủ chỗ',
          textClass: 'text-amber-800 dark:text-amber-300',
          bgClass: 'bg-amber-50 border-amber-200 dark:bg-amber-500/15 dark:border-amber-400/30',
        }
      : EVENT_STATUS_META[event.status] || EVENT_STATUS_META.upcoming;

  const fillPercent = Math.min(
    100,
    Math.round((actualRegisteredCount / Math.max(1, event.maxSlots)) * 100)
  );
  const selectedTier = effectiveTiers.find((t) => t.id === selectedTierId) || effectiveTiers[0];
  const selectedTierSaleWindow = selectedTier
    ? isTierWithinSaleWindow(selectedTier)
    : { active: true, state: 'active' as const };
  const selectedTierRemaining =
    hasMultiTiers && selectedTier
      ? Math.min(remaining, Math.max(0, selectedTier.maxSlots - selectedTier.soldCount))
      : remaining;

  const displayPriceInfo = useMemo(() => getEventDisplayPriceInfo(event), [event]);
  const paidEvent = isEventPaid(event);
  const unitPrice = hasMultiTiers && selectedTier
    ? Math.max(0, Math.round(selectedTier.price))
    : paidEvent
    ? Math.round(Number(event.ticketPrice || 0))
    : 0;
  const isPaidOrder = unitPrice > 0;
  const maxSelectableQty = Math.max(1, Math.min(10, selectedTierRemaining));
  const safeQuantity = Math.max(1, Math.min(maxSelectableQty, ticketQuantity));
  const totalAmount = isPaidOrder ? unitPrice * safeQuantity : 0;
  const ticketPriceLabel = displayPriceInfo.label;

  useEffect(() => {
    if (ticketQuantity > maxSelectableQty) {
      setTicketQuantity(maxSelectableQty);
    }
  }, [ticketQuantity, maxSelectableQty]);

  const canBook =
    event.status !== 'cancelled' &&
    event.status !== 'completed' &&
    event.status !== 'paused' &&
    remaining > 0;

  const canJoinWaitlist =
    isFull &&
    event.status !== 'cancelled' &&
    event.status !== 'completed' &&
    event.status !== 'paused' &&
    (!existingRegistration || existingRegistration.status === 'cancelled');

  const canCancelExisting =
    Boolean(existingRegistration) &&
    existingRegistration?.status !== 'cancelled' &&
    !isRegistrationCheckedIn(existingRegistration?.status, existingRegistration?.checkedInAt) &&
    event.status !== 'completed';

  const canLeaveFeedback =
    Boolean(currentUser) &&
    isRegistrationCheckedIn(existingRegistration?.status, existingRegistration?.checkedInAt);

  const mapsSearchUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    event.location
  )}`;

  async function handleShare() {
    const shareText = `${event.title} — ${formatDateTimeVN(event.startTime)} tại ${
      event.location
    }`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(`${shareText} (${window.location.href})`);
      }
      onNotify('Đã sao chép liên kết sự kiện để chia sẻ.');
    } catch {
      onNotify('Đã sẵn sàng chia sẻ sự kiện.');
    }
  }

  async function handleRegister(e: FormEvent) {
    e.preventDefault();
    if (!currentUser) {
      onNotify('Vui lòng đăng nhập tài khoản để đăng ký tham gia sự kiện.', 'error');
      onRequireAuth();
      return;
    }
    if (!canBook) {
      onNotify('Sự kiện hiện không còn chỗ hoặc đang tạm đóng đăng ký.', 'error');
      return;
    }
    if (hasMultiTiers && selectedTier) {
      if (!selectedTierSaleWindow.active) {
        onNotify(
          selectedTierSaleWindow.state === 'upcoming'
            ? `Hạng vé "${selectedTier.name}" chưa đến thời gian mở bán.`
            : `Hạng vé "${selectedTier.name}" đã kết thúc thời gian mở bán.`,
          'error'
        );
        return;
      }
      if (selectedTierRemaining <= 0) {
        onNotify(`Hạng vé "${selectedTier.name}" đã hết vé. Vui lòng chọn hạng vé khác.`, 'error');
        return;
      }
    }
    if (!guestName.trim() || !guestEmail.trim() || !guestPhone.trim()) {
      onNotify('Vui lòng điền đầy đủ họ tên, email và số điện thoại liên hệ.', 'error');
      return;
    }
    if (safeQuantity > selectedTierRemaining) {
      onNotify(`Hiện chỉ còn ${selectedTierRemaining} vé trống cho hạng vé đã chọn.`, 'error');
      return;
    }

    // Paid orders require payment confirmation modal before creating registration
    if (isPaidOrder) {
      setPaymentRef(generatePaymentReference());
      setPaymentCountdownSec(900);
      setCopiedPayRef(false);
      setPaymentModalOpen(true);
      return;
    }

    setSubmitting(true);
    try {
      const reg = await createRegistration({
        eventId: event.id,
        eventTitle: event.title,
        userId: currentUser.uid,
        guestName,
        guestEmail,
        guestPhone,
        note,
        ticketQuantity: 1,
        ticketTierId: selectedTier?.id,
        ticketTierName: selectedTier?.name,
        paymentConfirmed: false,
      });
      onNotify(`Đăng ký tham gia thành công! Mã xác nhận của bạn: ${reg.ticketCode}.`);
      onViewMyTickets();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Không thể hoàn tất đăng ký.',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmPaidCheckout() {
    if (!currentUser || submitting) return;
    if (paymentCountdownSec <= 0) {
      setPaymentRef(generatePaymentReference());
      setPaymentCountdownSec(900);
      onNotify('Mã giao dịch cũ đã hết hạn, hệ thống vừa làm mới mã mới cho bạn.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const methodLabel =
        paymentMethod === 'vietqr'
          ? 'Chuyển khoản QR (VietQR)'
          : 'Thẻ nội địa / Ví điện tử';
      const reg = await createRegistration({
        eventId: event.id,
        eventTitle: event.title,
        userId: currentUser.uid,
        guestName,
        guestEmail,
        guestPhone,
        note,
        ticketQuantity: safeQuantity,
        ticketTierId: selectedTier?.id,
        ticketTierName: selectedTier?.name,
        paymentConfirmed: true,
        paymentMethod: methodLabel,
        transactionRef: paymentRef,
      });
      setPaymentModalOpen(false);
      onNotify(
        `Thanh toán ${formatCurrencyVND(reg.totalAmount, 'paid')} thành công! Mã vé QR của bạn: ${reg.ticketCode}.`
      );
      onViewMyTickets();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Không thể xác nhận thanh toán.',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleJoinWaitlist() {
    if (!currentUser) {
      onNotify('Vui lòng đăng nhập để ghi danh vào Danh sách chờ.', 'error');
      onRequireAuth();
      return;
    }
    if (waitlistSubmitting) return;
    setWaitlistSubmitting(true);
    try {
      await joinEventWaitlist({
        event,
        user: currentUser,
        ticketTierId: selectedTier?.id,
        ticketTierName: selectedTier?.name,
      });
      onNotify('Đã đăng ký Danh sách chờ thành công! Hệ thống sẽ báo ngay khi có người hủy vé.');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Không thể tham gia danh sách chờ.',
        'error'
      );
    } finally {
      setWaitlistSubmitting(false);
    }
  }

  async function handleLeaveWaitlist() {
    if (!userWaitlistEntry || waitlistSubmitting) return;
    setWaitlistSubmitting(true);
    try {
      await leaveEventWaitlist(userWaitlistEntry.id);
      onNotify('Đã rời khỏi Danh sách chờ sự kiện.');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Không thể rời danh sách chờ.',
        'error'
      );
    } finally {
      setWaitlistSubmitting(false);
    }
  }

  async function handleCopyPaymentRef() {
    try {
      await navigator.clipboard?.writeText(paymentRef);
      setCopiedPayRef(true);
      onNotify(`Đã sao chép nội dung chuyển khoản ${paymentRef}.`);
      window.setTimeout(() => setCopiedPayRef(false), 2000);
    } catch {
      onNotify(`Mã chuyển khoản: ${paymentRef}`);
    }
  }

  async function handleCancelRegistration() {
    if (!existingRegistration || cancelling) return;
    setCancelling(true);
    try {
      await updateRegistrationStatus(existingRegistration, 'cancelled');
      setConfirmCancelOpen(false);
      onNotify(
        `Đã hủy đăng ký ${existingRegistration.ticketCode} và hoàn trả chỗ trống lên Firestore.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể hủy đăng ký.', 'error');
    } finally {
      setCancelling(false);
    }
  }

  async function handleCopyRegId() {
    if (!existingRegistration) return;
    try {
      await navigator.clipboard?.writeText(existingRegistration.id);
      setCopiedRegId(true);
      onNotify(`Đã sao chép mã đăng ký ${existingRegistration.id}`);
      window.setTimeout(() => setCopiedRegId(false), 2000);
    } catch {
      onNotify(`Mã đăng ký của bạn: ${existingRegistration.id}`);
    }
  }

  async function handleSendFeedback(e: FormEvent) {
    e.preventDefault();
    if (!currentUser || !comment.trim() || submittingFeedback) return;
    setSubmittingFeedback(true);
    try {
      await submitFeedback({
        eventId: event.id,
        eventTitle: event.title,
        userId: currentUser.uid,
        userName: currentUser.fullName,
        rating,
        comment,
      });
      setComment('');
      onNotify('Cảm ơn bạn đã gửi đánh giá sự kiện.');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Không thể gửi đánh giá.',
        'error'
      );
    } finally {
      setSubmittingFeedback(false);
    }
  }

  return (
    <div className="space-y-6 animate-ef-detail-enter">
      {/* Top Breadcrumb & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 h-9 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-indigo-700 dark:hover:text-indigo-300 bg-white dark:bg-slate-900/88 border border-slate-200/80 dark:border-white/15 hover:border-indigo-200 dark:hover:border-indigo-400/40 rounded-xl transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Quay lại Khám phá</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-white dark:bg-slate-900/88 hover:bg-slate-50 dark:hover:bg-slate-800/80 border border-slate-200/80 dark:border-white/15 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Chia sẻ</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleSave(event.id)}
            className={`inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
              isSaved
                ? 'bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700'
                : 'bg-white dark:bg-slate-900/88 hover:bg-slate-50 dark:hover:bg-slate-800/80 border-slate-200/80 dark:border-white/15 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
            <span>{isSaved ? 'Đã lưu' : 'Lưu sự kiện'}</span>
          </button>
        </div>
      </div>

      {/* Main Detail Shell */}
      <article className="bg-white dark:bg-slate-900/88 border border-slate-200/80 dark:border-white/15 rounded-2xl overflow-hidden shadow-xs dark:shadow-black/30">
        {/* Hero Cover Banner */}
        <div className="relative aspect-[16/10] sm:aspect-[16/6] min-h-[240px] w-full bg-slate-100 dark:bg-slate-950 overflow-hidden">
          <EventBanner src={event.bannerUrl} alt={event.title} category={event.category} className="w-full h-full" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />

          <div className="absolute bottom-0 inset-x-0 p-4 sm:p-8 text-white">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-200">
              <span className="font-semibold text-white">{event.category}</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-emerald-300">{statusMeta.label}</span>
              <span aria-hidden="true">·</span>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold border ${
                  paidEvent
                    ? 'bg-indigo-500/30 border-indigo-300/40 text-indigo-100'
                    : 'bg-emerald-500/30 border-emerald-300/40 text-emerald-100'
                }`}
              >
                <Ticket className="w-3 h-3" />
                <span>{paidEvent ? (displayPriceInfo.isMixed ? ticketPriceLabel : `${ticketPriceLabel} / vé`) : 'Miễn phí'}</span>
              </span>
              {avgRating && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-amber-300 font-semibold tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-current" />
                    {avgRating} ({eventFeedbacks.length} đánh giá)
                  </span>
                </>
              )}
            </div>
            <h1 className="mt-2 text-xl sm:text-3xl font-bold tracking-tight text-balance leading-tight max-w-3xl">
              {event.title}
            </h1>
            <div className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 text-xs sm:text-sm text-slate-200">
              <span>Đơn vị tổ chức:</span>
              <strong className="text-white">{event.organizer}</strong>
              {event.organizerVerified !== false && (
                <BadgeCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              )}
            </div>
          </div>
        </div>

        {/* Two-column body with Sticky Registration Card */}
        <div className="p-4 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
          {/* Left Content Column */}
          <div className="lg:col-span-7 space-y-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50/80 dark:bg-slate-950/55 border border-slate-200/80 dark:border-white/10">
              <div className="flex items-start gap-3">
                <Calendar className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Thời gian tổ chức</div>
                  <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                    {formatDateTimeVN(event.startTime)}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    Kết thúc: {formatDateTimeVN(event.endTime)}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Địa điểm</div>
                  <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                    {event.location}
                  </div>
                  <a
                    href={mapsSearchUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300"
                  >
                    <span>Chỉ đường trên Google Maps</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3 sm:col-span-2 pt-3 border-t border-slate-200/70 dark:border-white/10">
                <Ticket className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                <div className="flex flex-wrap items-center justify-between gap-2 flex-1 text-xs">
                  <div>
                    <span className="font-medium text-slate-500 dark:text-slate-400">Chi phí tham gia: </span>
                    <strong
                      className={`tabular-nums ${
                        paidEvent
                          ? 'text-indigo-700 dark:text-indigo-300'
                          : 'text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {paidEvent ? `${ticketPriceLabel} / vé` : 'Miễn phí (0đ)'}
                    </strong>
                  </div>
                  <span className="text-slate-500 dark:text-slate-400">
                    {paidEvent ? 'Thanh toán trực tuyến trước khi xuất vé QR' : 'Nhận mã QR ngay khi đăng ký'}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-3 sm:col-span-2 pt-3 border-t border-slate-200/70 dark:border-white/10">
                <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                <div className="flex flex-wrap items-center justify-between gap-2 flex-1 text-xs">
                  <div>
                    <span className="font-medium text-slate-500 dark:text-slate-400">Quy mô &amp; chỗ trống thực tế: </span>
                    <strong className="text-slate-900 dark:text-white tabular-nums">
                      {actualRegisteredCount}/{event.maxSlots} vé đã đăng ký
                    </strong>
                  </div>
                  <span
                    className={`font-semibold tabular-nums ${
                      remaining === 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {remaining > 0 ? `Còn ${remaining} vé trống` : 'Đã đủ chỗ'}
                  </span>
                </div>
              </div>
            </div>

            {/* Verified Organizer Box */}
            <div className="flex items-center justify-between gap-4 p-4 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-slate-950/55">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {event.organizer}
                    </span>
                    {event.organizerVerified !== false && (
                      <BadgeCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Đơn vị tổ chức được xác thực &amp; điều phối trên EventFlow
                  </p>
                </div>
              </div>
            </div>

            {/* Gliding Underline Sub-Tabs for Event Details */}
            <div className="border-b border-slate-200 dark:border-white/10 overflow-x-auto max-w-full">
              <div
                ref={detailTabRef}
                role="tablist"
                aria-label="Chi tiết nội dung sự kiện"
                className="relative inline-flex items-center gap-5 sm:gap-7"
              >
                <span
                  aria-hidden="true"
                  className="ef-gliding-underline pointer-events-none absolute bottom-0 left-0 h-[2px] rounded-full bg-indigo-600 dark:bg-indigo-400 transition-[transform,width,opacity] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    width: `${detailTabRect.width}px`,
                    transform: `translate3d(${detailTabRect.x}px, 0, 0)`,
                    opacity: detailTabRect.ready ? 1 : 0,
                  }}
                />
                <button
                  ref={setDetailTabRef('overview')}
                  type="button"
                  role="tab"
                  aria-selected={detailTab === 'overview'}
                  onClick={() => setDetailTab('overview')}
                  className={`relative z-10 py-3 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    detailTab === 'overview'
                      ? 'text-indigo-700 dark:text-indigo-300'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Tổng quan &amp; Hình ảnh
                </button>
                <button
                  ref={setDetailTabRef('schedule')}
                  type="button"
                  role="tab"
                  aria-selected={detailTab === 'schedule'}
                  onClick={() => setDetailTab('schedule')}
                  className={`relative z-10 py-3 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    detailTab === 'schedule'
                      ? 'text-indigo-700 dark:text-indigo-300'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Lịch trình &amp; Diễn giả
                </button>
                <button
                  ref={setDetailTabRef('info')}
                  type="button"
                  role="tab"
                  aria-selected={detailTab === 'info'}
                  onClick={() => setDetailTab('info')}
                  className={`relative z-10 inline-flex items-center gap-1.5 py-3 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    detailTab === 'info'
                      ? 'text-indigo-700 dark:text-indigo-300'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>Quy định, FAQ &amp; Đánh giá</span>
                  {eventFeedbacks.length > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 tabular-nums">
                      {eventFeedbacks.length}
                    </span>
                  )}
                </button>
              </div>
            </div>

            <DirectionalTabPanel activeKey={detailTab} direction={detailTabDirection}>
            {detailTab === 'overview' && (
              <div className="space-y-8">
                <section>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">Giới thiệu sự kiện</h2>
                  <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                    {event.description}
                  </p>
                </section>

                <EventGallerySection
                  galleryImages={event.galleryImages}
                  eventTitle={event.title}
                />
              </div>
            )}

            {detailTab === 'schedule' && (
              <div className="space-y-8">
                {!(event.speakers && event.speakers.length > 0) &&
                  !(event.invitedGuests && event.invitedGuests.length > 0) &&
                  !(event.agenda && event.agenda.length > 0) && (
                    <div className="p-6 rounded-xl border border-dashed border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-slate-950/50 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                      Ban tổ chức đang cập nhật thêm lịch trình và danh sách diễn giả chi tiết cho sự kiện này.
                    </div>
                  )}

            {/* Speakers & Invited Guests */}
            {event.speakers && event.speakers.length > 0 && (
              <section>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Diễn giả &amp; Khách mời chuyên môn
                </h2>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {event.speakers.map((sp, idx) => (
                    <div
                      key={`${sp.name}-${idx}`}
                      className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-slate-950/55"
                    >
                      <div className="w-10 h-10 rounded-full bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 flex items-center justify-center font-bold text-sm shrink-0">
                        {sp.name.trim().slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {sp.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {sp.role}
                          {sp.company ? ` · ${sp.company}` : ''}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {event.invitedGuests && event.invitedGuests.length > 0 && (
              <section>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Khách mời danh dự &amp; Đại biểu ({event.invitedGuests.length})
                </h2>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {event.invitedGuests.slice(0, 6).map((g) => (
                    <div
                      key={g.id}
                      className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-950/55 border border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {g.fullName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {[g.title, g.organization].filter(Boolean).join(' · ') || g.guestType}
                        </div>
                      </div>
                      <span className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300 shrink-0">
                        {g.guestType}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Agenda */}
            {event.agenda && event.agenda.length > 0 && (
              <section>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Lịch trình chi tiết (Agenda)
                </h2>
                <div className="mt-4 relative pl-5 border-l border-slate-200 dark:border-white/15 space-y-5">
                  {event.agenda.map((item, idx) => (
                    <div key={`${item.time}-${idx}`} className="relative">
                      <span className="absolute -left-[25px] top-1.5 w-2.5 h-2.5 rounded-full bg-indigo-600 dark:bg-indigo-400 ring-4 ring-white dark:ring-slate-900" />
                      <div className="flex items-center gap-2 text-xs font-mono font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{item.time}</span>
                      </div>
                      <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                        {item.title}
                      </div>
                      {item.speaker && (
                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <User className="w-3 h-3" />
                          <span>{item.speaker}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
              </div>
            )}

            {detailTab === 'info' && (
              <div className="space-y-8">

            {/* Event FAQs */}
            {event.faqs && event.faqs.length > 0 && (
              <section>
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Câu hỏi thường gặp</span>
                </h2>
                <div className="mt-3 divide-y divide-slate-200/80 dark:divide-white/10 border border-slate-200/80 dark:border-white/10 rounded-xl overflow-hidden bg-white dark:bg-slate-950/55">
                  {event.faqs.map((faq, idx) => {
                    const isOpen = openFaqIndex === idx;
                    return (
                      <div key={idx}>
                        <button
                          type="button"
                          onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                          className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                        >
                          <span className="text-sm font-semibold text-slate-900 dark:text-white">
                            {faq.question}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                              isOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                        {isOpen && (
                          <div className="px-4 pb-3.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed animate-ef-fade-in">
                            {faq.answer}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Rules */}
            {event.rules && (
              <section className="p-4 rounded-xl bg-slate-50/80 dark:bg-slate-950/55 border border-slate-200/80 dark:border-white/10">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <ShieldAlert className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Quy định tham gia</span>
                </div>
                <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {event.rules}
                </p>
              </section>
            )}

            {/* Reviews */}
            <section className="pt-4 border-t border-slate-200 dark:border-white/10 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Đánh giá từ người tham dự ({eventFeedbacks.length})</span>
                </h2>
                {avgRating && (
                  <span className="text-sm font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                    {avgRating} / 5.0 ★
                  </span>
                )}
              </div>

              {canLeaveFeedback ? (
                <form
                  onSubmit={handleSendFeedback}
                  className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-400/30 bg-indigo-50/50 dark:bg-indigo-500/10 space-y-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Gửi đánh giá của bạn (đã xác nhận check-in)
                    </span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRating(star)}
                          className="p-0.5 cursor-pointer"
                          aria-label={`Đánh giá ${star} sao`}
                        >
                          <Star
                            className={`w-4 h-4 ${
                              star <= rating
                                ? 'text-amber-500 fill-amber-400'
                                : 'text-slate-300 dark:text-slate-600'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      required
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Chia sẻ trải nghiệm của bạn về sự kiện..."
                      className="flex-1 min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                    />
                    <button
                      type="submit"
                      disabled={submittingFeedback}
                      className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {submittingFeedback && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{submittingFeedback ? 'Đang gửi...' : 'Gửi'}</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-slate-950/60 text-xs text-slate-600 dark:text-slate-300">
                  Chỉ người tham dự đã quét mã QR check-in thành công mới có thể gửi đánh giá cho sự kiện này.
                </div>
              )}

              {eventFeedbacks.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">Chưa có đánh giá nào cho sự kiện này.</p>
              ) : (
                <div className="space-y-3">
                  {eventFeedbacks.map((fb) => (
                    <div
                      key={fb.id}
                      className="p-4 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-slate-950/55 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
                          {fb.userName}
                        </span>
                        <span className="text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                          {formatShortDateVN(fb.createdAt)}
                        </span>
                      </div>
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`w-3.5 h-3.5 ${
                              s <= fb.rating
                                ? 'text-amber-500 fill-amber-400'
                                : 'text-slate-200 dark:text-slate-700'
                            }`}
                          />
                        ))}
                      </div>
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{fb.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
              </div>
            )}
            </DirectionalTabPanel>
          </div>

          {/* Right Sticky Registration Card */}
          <aside className="lg:col-span-5 lg:sticky lg:top-20 bg-slate-50/70 dark:bg-slate-900/90 border border-slate-200/80 dark:border-white/15 rounded-2xl p-4 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Hình thức vé
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-md border ${
                      isPaidOrder
                        ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-400/30 text-indigo-700 dark:text-indigo-300'
                        : 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-400/30 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {hasMultiTiers && selectedTier
                      ? `${selectedTier.name} · ${selectedTier.price > 0 ? formatCurrencyVND(selectedTier.price, 'paid') : 'Miễn phí'}`
                      : paidEvent
                      ? `${ticketPriceLabel} / vé`
                      : 'Miễn phí'}
                  </span>
                </div>
                <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                  {isPaidOrder ? 'Đặt vé & Thanh toán' : 'Đăng ký giữ chỗ trực tuyến'}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 tabular-nums">
                  Còn {remaining}/{event.maxSlots} vé
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {actualRegisteredCount} vé đã đặt
                </div>
              </div>
            </div>

            <AnimatedProgressBar
              percent={fillPercent}
              barClassName={fillPercent >= 90 ? 'bg-amber-500' : 'bg-indigo-600 dark:bg-indigo-500'}
              trackClassName="w-full h-2 bg-slate-200/80 dark:bg-white/10 rounded-full overflow-hidden"
            />

            {existingRegistration && existingRegistration.status !== 'cancelled' ? (
              <div className="p-4 sm:p-5 rounded-xl bg-emerald-50/80 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-400/30 space-y-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-emerald-900 dark:text-emerald-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Trạng thái đăng ký hiện tại</span>
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 bg-white dark:bg-emerald-500/20 border border-emerald-200 dark:border-emerald-400/30 px-2 py-0.5 rounded-md whitespace-nowrap">
                    {REGISTRATION_STATUS_META[existingRegistration.status]?.label || 'Đã xác nhận'}
                  </span>
                </div>

                {/* Hidden high-contrast QR Canvas for instant PNG Ticket download */}
                <div className="sr-only" aria-hidden="true">
                  <QRCodeCanvas
                    ref={ticketQrCanvasRef}
                    value={JSON.stringify({
                      ticketCode: existingRegistration.ticketCode,
                      eventId: existingRegistration.eventId,
                      regId: existingRegistration.id,
                    })}
                    size={230}
                    level="H"
                    marginSize={2}
                    fgColor="#0F172A"
                    bgColor="#FFFFFF"
                  />
                </div>

                <div className="p-3 rounded-lg bg-white dark:bg-slate-950/80 border border-emerald-200/80 dark:border-emerald-400/20 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Mã vé check-in QR:</span>
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {existingRegistration.ticketCode}
                    </strong>
                  </div>
                  {existingRegistration.ticketTierName && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Hạng vé:</span>
                      <strong className="text-indigo-700 dark:text-indigo-300">
                        {existingRegistration.ticketTierName}
                      </strong>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Số lượng vé:</span>
                    <strong className="text-slate-900 dark:text-white tabular-nums">
                      {existingRegistration.ticketQuantity || 1} vé
                    </strong>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Thanh toán:</span>
                    {(() => {
                      const payStatus: PaymentStatus =
                        existingRegistration.paymentStatus ||
                        (Number(existingRegistration.totalAmount ?? 0) > 0 ? 'paid' : 'free');
                      const payMeta = PAYMENT_STATUS_META[payStatus] || PAYMENT_STATUS_META.free;
                      return (
                        <span
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${payMeta.bgClass} ${payMeta.textClass}`}
                        >
                          {Number(existingRegistration.totalAmount ?? 0) > 0
                            ? `${payMeta.label} · ${formatCurrencyVND(
                                existingRegistration.totalAmount,
                                'paid'
                              )}`
                            : payMeta.label}
                        </span>
                      );
                    })()}
                  </div>
                  {existingRegistration.transactionRef && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Mã giao dịch:</span>
                      <span className="font-mono font-semibold text-indigo-700 dark:text-indigo-300">
                        {existingRegistration.transactionRef}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Mã đăng ký Firestore:</span>
                    <button
                      type="button"
                      onClick={handleCopyRegId}
                      className="inline-flex items-center gap-1 font-mono font-semibold text-indigo-700 dark:text-indigo-300 hover:text-indigo-900 dark:hover:text-indigo-200 cursor-pointer"
                      title="Sao chép mã đăng ký"
                    >
                      <span>{existingRegistration.id}</span>
                      {copiedRegId ? (
                        <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Người tham dự:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {existingRegistration.guestName}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setZoomQrReg(existingRegistration)}
                      className="ef-btn-tactile min-h-[40px] inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                      <span>Phóng to mã QR</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          downloadTicketAsPng({
                            reg: existingRegistration,
                            event,
                            qrSourceCanvas: ticketQrCanvasRef.current,
                          });
                          onNotify(`Đã tải vé điện tử ${existingRegistration.ticketCode}.png về máy.`);
                        } catch (err) {
                          onNotify(
                            err instanceof Error ? err.message : 'Không thể tải vé PNG.',
                            'error'
                          );
                        }
                      }}
                      className="min-h-[40px] inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-slate-700 dark:text-slate-100 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-white/15 rounded-xl cursor-pointer transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Tải vé PNG</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <a
                      href={buildGoogleCalendarUrl(event, existingRegistration)}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[38px] inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-white dark:bg-indigo-500/15 hover:bg-indigo-50 dark:hover:bg-indigo-500/25 border border-indigo-200 dark:border-indigo-400/30 rounded-xl transition-colors"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                      <span>Google Calendar</span>
                    </a>
                    <button
                      type="button"
                      onClick={onViewMyTickets}
                      className="min-h-[38px] inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-white dark:bg-emerald-500/15 hover:bg-emerald-50 dark:hover:bg-emerald-500/25 border border-emerald-200 dark:border-emerald-400/30 rounded-xl cursor-pointer transition-colors"
                    >
                      <Ticket className="w-3.5 h-3.5" />
                      <span>Vé của tôi</span>
                    </button>
                  </div>

                  {canCancelExisting && (
                    <button
                      type="button"
                      onClick={() => setConfirmCancelOpen(true)}
                      className="w-full min-h-[38px] py-2 px-4 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-white dark:bg-rose-500/10 hover:bg-rose-50 dark:hover:bg-rose-500/20 border border-rose-200 dark:border-rose-400/30 rounded-xl cursor-pointer transition-colors"
                    >
                      Hủy đăng ký tham gia
                    </button>
                  )}
                </div>
              </div>
            ) : !canBook ? (
              <div className="space-y-3">
                <div className="p-4 rounded-xl bg-slate-100 dark:bg-slate-950/75 border border-slate-200 dark:border-white/10 text-sm text-slate-600 dark:text-slate-300">
                  {event.status === 'cancelled'
                    ? 'Sự kiện này đã bị hủy.'
                    : event.status === 'completed'
                    ? 'Sự kiện này đã kết thúc.'
                    : event.status === 'paused'
                    ? 'Cổng đăng ký hiện đang tạm đóng để rà soát danh sách.'
                    : 'Sự kiện hiện đã hết chỗ trống.'}
                </div>

                {canJoinWaitlist && (
                  <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-400/30 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <Bell className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Danh sách chờ (Waitlist)
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                          Nếu có người tham dự hủy vé, hệ thống sẽ tự động ưu tiên thông báo theo thứ tự đăng ký (FIFO) để bạn đặt chỗ ngay.
                        </p>
                      </div>
                    </div>

                    {!currentUser ? (
                      <button
                        type="button"
                        onClick={onRequireAuth}
                        className="ef-btn-tactile w-full min-h-[40px] inline-flex items-center justify-center gap-2 py-2 px-4 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl cursor-pointer"
                      >
                        <Bell className="w-3.5 h-3.5" />
                        <span>Đăng nhập để vào Danh sách chờ</span>
                      </button>
                    ) : userWaitlistEntry &&
                      (userWaitlistEntry.status === 'waiting' ||
                        userWaitlistEntry.status === 'notified') ? (
                      <div className="space-y-2">
                        <div className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900/90 border border-indigo-200 dark:border-indigo-400/25 text-xs font-semibold text-indigo-700 dark:text-indigo-300 flex items-center justify-between gap-2">
                          <span>
                            {userWaitlistEntry.status === 'notified'
                              ? 'Đã được ưu tiên thông báo!'
                              : 'Bạn đang ở trong Danh sách chờ'}
                          </span>
                          <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                            {formatShortDateVN(userWaitlistEntry.createdAt)}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={waitlistSubmitting}
                          onClick={handleLeaveWaitlist}
                          className="w-full min-h-[38px] py-2 px-4 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-white dark:bg-rose-500/10 hover:bg-rose-50 dark:hover:bg-rose-500/20 border border-rose-200 dark:border-rose-400/30 rounded-xl cursor-pointer disabled:opacity-60"
                        >
                          {waitlistSubmitting ? 'Đang xử lý...' : 'Rời danh sách chờ'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={waitlistSubmitting}
                        onClick={handleJoinWaitlist}
                        className="ef-btn-tactile w-full min-h-[42px] inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl cursor-pointer disabled:opacity-60"
                      >
                        {waitlistSubmitting ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Bell className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {waitlistSubmitting
                            ? 'Đang ghi danh...'
                            : 'Đăng ký Danh sách chờ (Waitlist)'}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : !currentUser ? (
              <div className="p-5 rounded-xl bg-white dark:bg-slate-950/75 border border-indigo-200 dark:border-indigo-400/30 space-y-3">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {paidEvent
                    ? 'Đăng nhập để đặt vé & thanh toán'
                    : 'Đăng nhập để đăng ký tham gia sự kiện'}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Bạn cần đăng nhập hoặc tạo tài khoản EventFlow để hệ thống lưu thông tin đăng
                  ký và cấp mã QR check-in riêng.
                </p>
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="ef-btn-tactile w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl cursor-pointer"
                >
                  <Users className="w-4 h-4" />
                  <span>Đăng nhập / Đăng ký để tham gia</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleRegister} className="space-y-4">
                {hasMultiTiers && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                        <Layers className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                        <span>Chọn hạng vé tham gia</span>
                      </label>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {effectiveTiers.length} hạng vé
                      </span>
                    </div>
                    <div className="space-y-2">
                      {effectiveTiers.map((tier) => {
                        const win = isTierWithinSaleWindow(tier);
                        const tierLeft = Math.min(remaining, Math.max(0, tier.maxSlots - tier.soldCount));
                        const disabled = tierLeft <= 0 || !win.active;
                        const isSelected = selectedTier?.id === tier.id;
                        return (
                          <button
                            key={tier.id}
                            type="button"
                            disabled={disabled}
                            onClick={() => setSelectedTierId(tier.id)}
                            className={`w-full p-3 rounded-xl border text-left transition-all ${
                              disabled
                                ? 'opacity-55 cursor-not-allowed bg-slate-100 dark:bg-slate-950/40 border-slate-200 dark:border-white/10'
                                : isSelected
                                ? 'cursor-pointer bg-white dark:bg-slate-950/90 border-indigo-600 dark:border-indigo-400 ring-2 ring-indigo-500/20'
                                : 'cursor-pointer bg-white/80 dark:bg-slate-950/55 border-slate-200 dark:border-white/15 hover:border-indigo-300 dark:hover:border-indigo-400/40'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-900 dark:text-white">
                                {tier.name}
                              </span>
                              <span
                                className={`text-xs font-extrabold tabular-nums ${
                                  tier.price > 0
                                    ? 'text-indigo-700 dark:text-indigo-300'
                                    : 'text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                {tier.price > 0 ? formatCurrencyVND(tier.price, 'paid') : 'Miễn phí'}
                              </span>
                            </div>
                            <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                              <span className="truncate">{tier.description || 'Vé tham dự sự kiện'}</span>
                              <span className="shrink-0 font-semibold tabular-nums">
                                {!win.active
                                  ? win.state === 'upcoming'
                                    ? 'Chưa mở bán'
                                    : 'Hết hạn bán'
                                  : tierLeft > 0
                                  ? `Còn ${tierLeft}/${tier.maxSlots}`
                                  : 'Hết vé'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Họ và tên người tham dự
                  </label>
                  <input
                    type="text"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Nguyễn Văn An"
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-white/15 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-xl focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Email nhận thông tin
                    </label>
                    <input
                      type="email"
                      required
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-white/15 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Số điện thoại
                    </label>
                    <input
                      type="tel"
                      required
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-white/15 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                    />
                  </div>
                </div>

                {isPaidOrder && (
                  <div className="p-3.5 rounded-xl bg-white dark:bg-slate-950/85 border border-indigo-200/80 dark:border-indigo-400/25 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Số lượng vé đặt mua
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          Tối đa {maxSelectableQty} vé / lượt (còn {selectedTierRemaining} vé)
                        </div>
                      </div>
                      <div className="inline-flex items-center gap-1.5 bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-white/15 rounded-lg p-1">
                        <button
                          type="button"
                          aria-label="Giảm số lượng vé"
                          disabled={safeQuantity <= 1}
                          onClick={() => setTicketQuantity((q) => Math.max(1, q - 1))}
                          className="w-7 h-7 rounded-md bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer disabled:opacity-40"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                          {safeQuantity}
                        </span>
                        <button
                          type="button"
                          aria-label="Tăng số lượng vé"
                          disabled={safeQuantity >= maxSelectableQty}
                          onClick={() =>
                            setTicketQuantity((q) => Math.min(maxSelectableQty, q + 1))
                          }
                          className="w-7 h-7 rounded-md bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer disabled:opacity-40"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 dark:border-white/10 space-y-1 text-xs">
                      <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>
                          {selectedTier?.name ? `${selectedTier.name} · ` : ''}
                          {formatCurrencyVND(unitPrice, 'paid')} × {safeQuantity} vé
                        </span>
                        <span>{formatCurrencyVND(totalAmount, 'paid')}</span>
                      </div>
                      <div className="flex items-center justify-between text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                        <span>Tổng thanh toán</span>
                        <span className="text-indigo-700 dark:text-indigo-300">
                          {formatCurrencyVND(totalAmount, 'paid')}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Ghi chú / Câu hỏi cho Ban tổ chức
                  </label>
                  <textarea
                    rows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Đơn vị công tác hoặc câu hỏi gửi diễn giả..."
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-white/15 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-xl focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || (hasMultiTiers && (selectedTierRemaining <= 0 || !selectedTierSaleWindow.active))}
                  className="ef-btn-tactile w-full min-h-[44px] inline-flex items-center justify-center gap-2 py-3 px-5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang ghi nhận lên Firestore...</span>
                    </>
                  ) : isPaidOrder ? (
                    <>
                      <Wallet className="w-4 h-4" />
                      <span>
                        Tiếp tục thanh toán · {formatCurrencyVND(totalAmount, 'paid')}
                      </span>
                    </>
                  ) : (
                    <>
                      <Users className="w-4 h-4" />
                      <span>Xác nhận đăng ký tham gia</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </aside>
        </div>
      </article>

      {/* Paid Ticket Payment Confirmation Modal */}
      <AnimatedModal
        isOpen={paymentModalOpen}
        onClose={() => {
          if (!submitting) setPaymentModalOpen(false);
        }}
        maxWidthClassName="max-w-lg"
      >
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 rounded-2xl overflow-hidden shadow-2xl">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-950/60">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                <Wallet className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  Thanh toán vé sự kiện
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Xác nhận thanh toán để hệ thống phát hành vé E-Ticket QR
                </p>
              </div>
            </div>
            <div className="text-right tabular-nums">
              <div className="text-[10px] uppercase font-semibold text-slate-400 dark:text-slate-500">
                Hiệu lực phiên
              </div>
              <div className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400">
                {String(Math.floor(paymentCountdownSec / 60)).padStart(2, '0')}:
                {String(paymentCountdownSec % 60).padStart(2, '0')}
              </div>
            </div>
          </div>

          <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
            {/* Order Summary */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/65 border border-slate-200/80 dark:border-white/10 space-y-2 text-xs">
              <div className="font-bold text-slate-900 dark:text-white line-clamp-1">
                {event.title}
              </div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                <span>Người nhận vé:</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {guestName} ({guestPhone})
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-300 tabular-nums">
                <span>Chi tiết vé:</span>
                <span>
                  {safeQuantity} vé × {formatCurrencyVND(unitPrice, 'paid')}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-white/10 flex items-center justify-between">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Tổng tiền cần thanh toán
                </span>
                <span className="text-lg font-extrabold text-indigo-700 dark:text-indigo-300 tabular-nums">
                  {formatCurrencyVND(totalAmount, 'paid')}
                </span>
              </div>
            </div>

            {/* Payment Method Switch */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-950/75 border border-slate-200/70 dark:border-white/10">
              <button
                type="button"
                onClick={() => setPaymentMethod('vietqr')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  paymentMethod === 'vietqr'
                    ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>Chuyển khoản VietQR</span>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('card')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  paymentMethod === 'card'
                    ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Ví / Thẻ nội địa</span>
              </button>
            </div>

            {paymentMethod === 'vietqr' ? (
              <div className="p-4 rounded-xl border border-indigo-200/80 dark:border-indigo-400/25 bg-indigo-50/40 dark:bg-indigo-500/10 flex flex-col sm:flex-row items-center gap-4">
                <div className="p-2.5 bg-white rounded-xl border border-slate-200 shadow-xs shrink-0">
                  <QRCodeSVG
                    value={`EVENTFLOW|PAY|${paymentRef}|${totalAmount}|${event.id}`}
                    size={128}
                    level="M"
                    fgColor="#0F172A"
                  />
                </div>
                <div className="flex-1 w-full space-y-2 text-xs">
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Ngân hàng thụ hưởng
                    </div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      Techcombank · EventFlow Escrow
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Số tài khoản</div>
                      <div className="font-mono font-bold text-slate-900 dark:text-white">
                        1903 8866 2026
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Số tiền</div>
                      <div className="font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                        {formatNumberVN(totalAmount)}đ
                      </div>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Nội dung chuyển khoản
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15">
                      <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">
                        {paymentRef}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyPaymentRef}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-300 cursor-pointer"
                      >
                        {copiedPayRef ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span>Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Sao chép</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-slate-950/65 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white">
                    Cổng thanh toán thẻ / ví điện tử liên kết
                  </span>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold">
                    Sẵn sàng
                  </span>
                </div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  Mã giao dịch đối soát:{' '}
                  <strong className="font-mono text-indigo-700 dark:text-indigo-300">
                    {paymentRef}
                  </strong>
                  . Bấm nút xác nhận bên dưới để hoàn tất thanh toán{' '}
                  <strong>{formatCurrencyVND(totalAmount, 'paid')}</strong> và xuất vé QR ngay lập
                  tức.
                </p>
              </div>
            )}

            <div className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>
                Hệ thống sẽ kiểm tra số lượng vé còn lại theo thời gian thực trên Cloud Firestore và
                cấp mã vé E-Ticket QR ngay sau khi bạn xác nhận đã thanh toán.
              </span>
            </div>
          </div>

          <div className="px-5 py-3.5 border-t border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setPaymentModalOpen(false)}
              className="min-h-[42px] px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200 dark:border-white/15 rounded-xl cursor-pointer disabled:opacity-60"
            >
              Quay lại chỉnh sửa
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirmPaidCheckout}
              className="ef-btn-tactile min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl cursor-pointer disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang xác nhận &amp; phát hành vé...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Tôi đã thanh toán · Nhận vé QR</span>
                </>
              )}
            </button>
          </div>
        </div>
      </AnimatedModal>

      <ConfirmModal
        isOpen={confirmCancelOpen}
        title="Hủy đăng ký tham gia sự kiện?"
        description={
          existingRegistration
            ? `Bạn chắc chắn muốn hủy vé ${existingRegistration.ticketCode} cho sự kiện "${event.title}" và hoàn trả ${existingRegistration.ticketQuantity || 1} chỗ trống lên hệ thống?`
            : 'Bạn chắc chắn muốn hủy đăng ký tham gia sự kiện này?'
        }
        confirmLabel="Xác nhận hủy vé"
        cancelLabel="Giữ lại vé"
        tone="danger"
        loading={cancelling}
        onConfirm={handleCancelRegistration}
        onCancel={() => setConfirmCancelOpen(false)}
      />

      <QrZoomModal
        registration={zoomQrReg}
        event={event}
        onClose={() => setZoomQrReg(null)}
        onNotify={onNotify}
      />
    </div>
  );
}
