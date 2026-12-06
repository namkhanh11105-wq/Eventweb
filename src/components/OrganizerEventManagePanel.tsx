import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import jsQR from 'jsqr';
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  Calendar,
  Camera,
  CameraOff,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  ImageUp,
  Loader2,
  Lock,
  MapPin,
  QrCode,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Ticket,
  TrendingUp,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  isApprovedOrganizerEvent,
  isEventOwnedByUser,
  organizerCheckInByTicketCode,
  subscribeEventRegistrationsForOrganizer,
  updateApprovedOrganizerEvent,
} from '../services/dataService';
import { EventImagePicker } from './EventImagePicker';
import { TicketPricingConfigPanel } from './TicketPricingConfigPanel';
import {
  DirectionalTabPanel,
  useSlidingIndicator,
  useTabDirection,
} from './MotionPrimitives';
import {
  EVENT_STATUS_META,
  exportRegistrationsToCSV,
  formatCurrencyVND,
  formatDateTimeVN,
  formatMoneyVND,
  formatNumberVN,
  isEventPaid,
  isRegistrationCheckedIn,
  PAYMENT_STATUS_META,
  PLATFORM_SERVICE_FEE_PERCENT,
  REGISTRATION_STATUS_META,
  toDatetimeLocalValue,
} from '../utils/formatters';
import { playCheckInSound } from '../utils/ticketActions';
import type {
  AppUser,
  EventItem,
  OrganizerCheckInResult,
  PaymentStatus,
  RegistrationItem,
  RegistrationStatus,
  TicketTier,
  TicketType,
} from '../types';

export type OrganizerManageSubTab = 'checkin' | 'attendees' | 'stats' | 'edit';
const MANAGE_SUB_TAB_ORDER = ['checkin', 'attendees', 'stats', 'edit'] as const;

interface OrganizerEventManagePanelProps {
  event: EventItem;
  allEvents: EventItem[];
  currentUser: AppUser;
  isDark?: boolean;
  initialTab?: OrganizerManageSubTab;
  onBack: () => void;
  onOpenPublicDetail: (eventId: string) => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

export function OrganizerEventManagePanel({
  event,
  allEvents,
  currentUser,
  isDark = false,
  initialTab = 'checkin',
  onBack,
  onOpenPublicDetail,
  onNotify,
}: OrganizerEventManagePanelProps) {
  const canManage = isEventOwnedByUser(event, currentUser) && isApprovedOrganizerEvent(event);

  const [activeTab, setActiveTab] = useState<OrganizerManageSubTab>(initialTab);
  const tabDirection = useTabDirection(activeTab, MANAGE_SUB_TAB_ORDER);
  const {
    containerRef: subTabBarRef,
    setItemRef: setSubTabItemRef,
    rect: subTabUnderline,
  } = useSlidingIndicator(activeTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [event.id, initialTab]);

  // Real-time attendee registrations scoped to this event
  const [eventRegs, setEventRegs] = useState<RegistrationItem[]>([]);
  const [regsLoading, setRegsLoading] = useState(true);
  const [regsError, setRegsError] = useState<string | null>(null);

  useEffect(() => {
    if (!canManage) {
      setEventRegs([]);
      setRegsLoading(false);
      return;
    }
    setRegsLoading(true);
    setRegsError(null);
    const unsub = subscribeEventRegistrationsForOrganizer(
      event.id,
      (list) => {
        setEventRegs(list);
        setRegsLoading(false);
        setRegsError(null);
      },
      (msg) => {
        setRegsError(msg);
        setRegsLoading(false);
      }
    );
    return () => unsub();
  }, [canManage, event.id]);

  const metrics = useMemo(() => {
    let totalTickets = 0;
    let paidTickets = 0;
    let freeTickets = 0;
    let checkedInTickets = 0;
    let pendingCheckInTickets = 0;
    let cancelledTickets = 0;
    let activeOrders = 0;
    let paidOrders = 0;
    let checkedInOrders = 0;
    let grossRevenue = 0;
    let cancelledValue = 0;

    for (const r of eventRegs) {
      const rawQty = Number(r.ticketQuantity ?? 1);
      const qty = Number.isFinite(rawQty) && rawQty > 0 ? Math.round(rawQty) : 1;
      const rawUnit = Number(r.unitPrice ?? 0);
      const safeUnit = Number.isFinite(rawUnit) && rawUnit > 0 ? Math.round(rawUnit) : 0;
      const rawAmount = Number(r.totalAmount ?? safeUnit * qty);
      const safeAmount = Number.isFinite(rawAmount) && rawAmount > 0 ? Math.round(rawAmount) : 0;
      const orderIsPaid = r.ticketType === 'paid' || safeAmount > 0;

      if (r.status === 'cancelled') {
        cancelledTickets += qty;
        if (orderIsPaid) cancelledValue += safeAmount;
        continue;
      }

      activeOrders += 1;
      totalTickets += qty;
      if (isRegistrationCheckedIn(r.status, r.checkedInAt)) {
        checkedInTickets += qty;
        checkedInOrders += 1;
      } else {
        pendingCheckInTickets += qty;
      }

      if (orderIsPaid && r.paymentStatus !== 'pending' && r.paymentStatus !== 'refunded') {
        paidTickets += qty;
        paidOrders += 1;
        grossRevenue += safeAmount;
      } else {
        freeTickets += qty;
      }
    }

    const evPaid = isEventPaid(event);
    const unitPrice = evPaid ? Math.max(0, Math.round(Number(event.ticketPrice || 0))) : 0;
    const effectiveRegistered = regsError ? Math.max(0, event.registeredCount || 0) : totalTickets;
    const effectiveCheckedIn = regsError
      ? Math.min(effectiveRegistered, Math.max(0, event.checkedInCount || 0))
      : checkedInTickets;
    const effectivePending = regsError
      ? Math.max(0, effectiveRegistered - effectiveCheckedIn)
      : pendingCheckInTickets;
    const effectivePaidTickets = regsError
      ? evPaid
        ? effectiveRegistered
        : 0
      : paidTickets;
    const effectiveFreeTickets = regsError
      ? evPaid
        ? 0
        : effectiveRegistered
      : freeTickets;
    const effectiveGrossRevenue = regsError
      ? evPaid
        ? effectiveRegistered * unitPrice
        : 0
      : grossRevenue;

    const feePercent = evPaid
      ? Number.isFinite(Number(event.platformFeePercent))
        ? Number(event.platformFeePercent)
        : PLATFORM_SERVICE_FEE_PERCENT
      : 0;
    const platformFee =
      effectiveGrossRevenue > 0 ? Math.round((effectiveGrossRevenue * feePercent) / 100) : 0;
    const netRevenue = Math.max(0, effectiveGrossRevenue - platformFee);

    const maxSlots = Math.max(0, Number(event.maxSlots || 0));
    const remainingSlots = Math.max(0, maxSlots - effectiveRegistered);
    const fillRate = maxSlots > 0 ? Math.min(100, Math.round((effectiveRegistered / maxSlots) * 100)) : 0;
    const checkInRate =
      effectiveRegistered > 0 ? Math.round((effectiveCheckedIn / effectiveRegistered) * 100) : 0;

    return {
      isPaidEvent: evPaid,
      unitPrice,
      maxSlots,
      remainingSlots,
      fillRate,
      totalTickets: effectiveRegistered,
      paidTickets: effectivePaidTickets,
      freeTickets: effectiveFreeTickets,
      checkedInTickets: effectiveCheckedIn,
      pendingCheckInTickets: effectivePending,
      cancelledTickets,
      activeOrders,
      paidOrders,
      checkedInOrders,
      grossRevenue: effectiveGrossRevenue,
      feePercent,
      platformFee,
      netRevenue,
      cancelledValue,
      checkInRate,
    };
  }, [eventRegs, regsError, event]);

  // --- QR Check-in state & camera lifecycle ---
  const [manualCode, setManualCode] = useState('');
  const [checkingIn, setCheckingIn] = useState(false);
  const [rowCheckInId, setRowCheckInId] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<OrganizerCheckInResult | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastScanRef = useRef<{ value: string; time: number }>({ value: '', time: 0 });
  const isVerifyingRef = useRef(false);

  // Keep latest refs so camera scan callback always reads fresh Firestore state without restarting camera
  const latestEventRef = useRef(event);
  latestEventRef.current = event;
  const latestRegsRef = useRef(eventRegs);
  latestRegsRef.current = eventRegs;
  const latestAllEventsRef = useRef(allEvents);
  latestAllEventsRef.current = allEvents;

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraStarting(false);
  }, []);

  useEffect(() => {
    if (activeTab !== 'checkin') {
      stopCamera();
    }
  }, [activeTab, stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const executeCheckIn = useCallback(
    async (rawInput: string, source: 'camera' | 'manual' | 'image') => {
      if (isVerifyingRef.current) return;
      isVerifyingRef.current = true;
      setCheckingIn(true);
      try {
        const result = await organizerCheckInByTicketCode({
          event: latestEventRef.current,
          currentUser,
          rawCodeInput: rawInput,
          eventRegistrations: latestRegsRef.current,
          allEvents: latestAllEventsRef.current,
        });
        setLastResult(result);
        if (result.outcome === 'success') {
          playCheckInSound('success');
          onNotify(result.message, 'success');
          if (source === 'manual') {
            setManualCode('');
          }
        } else {
          playCheckInSound('error');
          onNotify(result.message, 'error');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Không thể xác thực mã check-in.';
        playCheckInSound('error');
        setLastResult({
          outcome: 'invalid',
          code: rawInput.trim().toUpperCase(),
          message: msg,
          timestamp: new Date().toISOString(),
        });
        onNotify(msg, 'error');
      } finally {
        isVerifyingRef.current = false;
        setCheckingIn(false);
      }
    },
    [currentUser, onNotify]
  );

  const startCamera = useCallback(
    async (requestedFacing: 'environment' | 'user' = facingMode) => {
      stopCamera();
      setCameraError(null);

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Trình duyệt hoặc thiết bị hiện tại không hỗ trợ truy cập camera. Vui lòng nhập mã xác nhận thủ công hoặc tải ảnh mã QR.'
        );
        return;
      }

      setCameraStarting(true);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: requestedFacing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;
        setCameraActive(true);
        setCameraStarting(false);

        const attachStream = () => {
          const video = videoRef.current;
          if (!video) return;
          video.srcObject = stream;
          video.play().catch(() => {
            // Autoplay fallback handled by playsInline + muted
          });
        };
        window.requestAnimationFrame(attachStream);

        let lastFrameCheck = 0;
        const scanLoop = (now: number) => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!streamRef.current) return;

          if (
            video &&
            canvas &&
            video.readyState >= video.HAVE_ENOUGH_DATA &&
            video.videoWidth > 0 &&
            video.videoHeight > 0 &&
            now - lastFrameCheck >= 85
          ) {
            lastFrameCheck = now;
            const targetWidth = Math.min(640, video.videoWidth);
            const scale = targetWidth / video.videoWidth;
            const targetHeight = Math.round(video.videoHeight * scale);
            canvas.width = targetWidth;
            canvas.height = targetHeight;

            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
              const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
              const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: 'dontInvert',
              });
              if (decoded && decoded.data) {
                const rawVal = decoded.data.trim();
                const currentTime = Date.now();
                if (
                  rawVal &&
                  (rawVal !== lastScanRef.current.value ||
                    currentTime - lastScanRef.current.time > 2500) &&
                  !isVerifyingRef.current
                ) {
                  lastScanRef.current = { value: rawVal, time: currentTime };
                  void executeCheckIn(rawVal, 'camera');
                }
              }
            }
          }

          rafRef.current = window.requestAnimationFrame(scanLoop);
        };

        rafRef.current = window.requestAnimationFrame(scanLoop);
      } catch (err) {
        stopCamera();
        const errName = err instanceof Error ? err.name : '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          setCameraError(
            'Bạn đã từ chối quyền truy cập camera. Hãy cấp quyền camera trong trình duyệt hoặc dùng ô nhập mã vé bên cạnh.'
          );
        } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          setCameraError(
            'Không tìm thấy camera trên thiết bị. Vui lòng nhập mã vé thủ công hoặc tải ảnh chứa mã QR.'
          );
        } else {
          setCameraError(
            'Không thể khởi động camera trên thiết bị này. Vui lòng dùng ô nhập mã vé thủ công hoặc tải ảnh QR.'
          );
        }
      }
    },
    [facingMode, stopCamera, executeCheckIn]
  );

  async function handleDecodeQrImageFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const objectUrl = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Không thể đọc file ảnh đã chọn.'));
        img.src = objectUrl;
      });

      const canvas = document.createElement('canvas');
      const maxDim = 1024;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Không thể xử lý ảnh mã QR.');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imageData.data, imageData.width, imageData.height);
      if (!decoded?.data) {
        onNotify('Không nhận diện được mã QR trong ảnh này. Hãy chọn ảnh rõ nét hơn.', 'error');
        return;
      }
      await executeCheckIn(decoded.data, 'image');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể đọc ảnh mã QR.', 'error');
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  async function handleManualSubmit(e: FormEvent) {
    e.preventDefault();
    await executeCheckIn(manualCode, 'manual');
  }

  // --- Attendee List filters & quick check-in ---
  const [attendeeSearch, setAttendeeSearch] = useState('');
  const [attendeeStatusFilter, setAttendeeStatusFilter] = useState<'all' | RegistrationStatus>('all');
  const [copiedTicketCode, setCopiedTicketCode] = useState<string | null>(null);

  const filteredAttendees = useMemo(() => {
    const q = attendeeSearch.trim().toLowerCase();
    return eventRegs.filter((r) => {
      if (attendeeStatusFilter === 'attended' || attendeeStatusFilter === 'checked_in') {
        if (!isRegistrationCheckedIn(r.status, r.checkedInAt)) return false;
      } else if (attendeeStatusFilter !== 'all' && r.status !== attendeeStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        r.guestName.toLowerCase().includes(q) ||
        r.guestEmail.toLowerCase().includes(q) ||
        r.guestPhone.toLowerCase().includes(q) ||
        r.ticketCode.toLowerCase().includes(q) ||
        (r.ticketTierName || '').toLowerCase().includes(q)
      );
    });
  }, [eventRegs, attendeeSearch, attendeeStatusFilter]);

  const recentCheckedIn = useMemo(() => {
    return eventRegs
      .filter((r) => isRegistrationCheckedIn(r.status, r.checkedInAt))
      .sort((a, b) => (b.checkedInAt || b.registeredAt).localeCompare(a.checkedInAt || a.registeredAt))
      .slice(0, 5);
  }, [eventRegs]);

  async function handleQuickRowCheckIn(reg: RegistrationItem) {
    if (rowCheckInId || checkingIn) return;
    setRowCheckInId(reg.id);
    try {
      const res = await organizerCheckInByTicketCode({
        event,
        currentUser,
        rawCodeInput: reg.ticketCode,
        eventRegistrations: eventRegs,
        allEvents,
      });
      setLastResult(res);
      playCheckInSound(res.outcome === 'success' ? 'success' : 'error');
      onNotify(res.message, res.outcome === 'success' ? 'success' : 'error');
    } catch (err) {
      playCheckInSound('error');
      onNotify(err instanceof Error ? err.message : 'Không thể check-in vé này.', 'error');
    } finally {
      setRowCheckInId(null);
    }
  }

  async function handleCopyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedTicketCode(code);
      onNotify(`Đã sao chép mã vé ${code}.`);
      window.setTimeout(() => {
        setCopiedTicketCode((prev) => (prev === code ? null : prev));
      }, 1800);
    } catch {
      onNotify('Không thể sao chép tự động.', 'error');
    }
  }

  // --- Edit Event Details Form ---
  const [editTitle, setEditTitle] = useState(event.title);
  const [editLocation, setEditLocation] = useState(event.location);
  const [editStartTime, setEditStartTime] = useState(toDatetimeLocalValue(event.startTime));
  const [editEndTime, setEditEndTime] = useState(toDatetimeLocalValue(event.endTime));
  const [editMaxSlots, setEditMaxSlots] = useState(event.maxSlots);
  const [editStatus, setEditStatus] = useState<'ongoing' | 'upcoming' | 'paused' | 'completed'>(
    event.status === 'paused' || event.status === 'completed' || event.status === 'upcoming'
      ? event.status
      : 'ongoing'
  );
  const [editIsPublic, setEditIsPublic] = useState(event.isPublic !== false);
  const [editBannerUrl, setEditBannerUrl] = useState(event.bannerUrl);
  const [editDescription, setEditDescription] = useState(event.description);
  const [editTicketType, setEditTicketType] = useState<TicketType>(
    event.ticketType === 'paid' ? 'paid' : 'free'
  );
  const [editTicketPrice, setEditTicketPrice] = useState<number>(event.ticketPrice || 0);
  const [editTicketTiers, setEditTicketTiers] = useState<TicketTier[] | undefined>(
    event.ticketTiers && event.ticketTiers.length > 0 ? event.ticketTiers : undefined
  );
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  useEffect(() => {
    setEditTitle(event.title);
    setEditLocation(event.location);
    setEditStartTime(toDatetimeLocalValue(event.startTime));
    setEditEndTime(toDatetimeLocalValue(event.endTime));
    setEditMaxSlots(event.maxSlots);
    setEditStatus(
      event.status === 'paused' || event.status === 'completed' || event.status === 'upcoming'
        ? event.status
        : 'ongoing'
    );
    setEditIsPublic(event.isPublic !== false);
    setEditBannerUrl(event.bannerUrl);
    setEditDescription(event.description);
    setEditTicketType(event.ticketType === 'paid' ? 'paid' : 'free');
    setEditTicketPrice(event.ticketPrice || 0);
    setEditTicketTiers(
      event.ticketTiers && event.ticketTiers.length > 0 ? event.ticketTiers : undefined
    );
    setEditError(null);
    // Only reset draft fields when switching to another event
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event.id]);

  async function handleSaveEventChanges(e: FormEvent) {
    e.preventDefault();
    if (savingEdit) return;
    setEditError(null);
    setSavingEdit(true);
    try {
      await updateApprovedOrganizerEvent(event.id, currentUser, {
        title: editTitle,
        location: editLocation,
        startTime: editStartTime,
        endTime: editEndTime,
        maxSlots: editMaxSlots,
        ticketTiers: editTicketTiers ?? [],
        status: editStatus,
        isPublic: editIsPublic,
        bannerUrl: editBannerUrl,
        description: editDescription,
      });
      onNotify('Đã cập nhật thông tin sự kiện lên Cloud Firestore.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể lưu thông tin sự kiện.';
      setEditError(msg);
      onNotify(msg, 'error');
    } finally {
      setSavingEdit(false);
    }
  }

  if (!canManage) {
    return (
      <div className="bg-white dark:bg-slate-900/90 border border-rose-200 dark:border-rose-400/30 rounded-2xl p-8 text-center space-y-4">
        <Lock className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Không đủ quyền quản lý sự kiện này
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
          Bạn chỉ có thể chỉnh sửa thông tin, xem danh sách người tham dự và quét QR Check-in cho các
          sự kiện do chính bạn tạo và đã được Admin duyệt/xác nhận.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white dark:text-slate-950 bg-slate-950 dark:bg-white rounded-full cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại</span>
        </button>
      </div>
    );
  }

  const opStatusMeta = EVENT_STATUS_META[event.status] || EVENT_STATUS_META.upcoming;

  return (
    <div className="space-y-5">
      {/* Top Action & Summary Header */}
      <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-2.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 rounded-full cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Quay lại danh sách</span>
              </button>

              <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-400/30 rounded-md">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Đã Admin duyệt</span>
              </span>

              <span
                className={`inline-flex items-center px-2.5 py-1 text-xs font-semibold border rounded-md ${opStatusMeta.bgClass} ${opStatusMeta.textClass}`}
              >
                {event.status === 'paused' ? 'Đang đóng đăng ký' : opStatusMeta.label}
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">
              {event.title}
            </h2>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Calendar className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                {formatDateTimeVN(event.startTime)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                <span className="truncate max-w-xs sm:max-w-md">{event.location}</span>
              </span>
            </div>
          </div>

          {event.isPublic !== false && (
            <button
              type="button"
              onClick={() => onOpenPublicDetail(event.id)}
              className="self-start inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 border border-indigo-200 dark:border-indigo-400/30 rounded-full cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Xem trang công khai</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Live KPI Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-white/10">
          <div className="rounded-xl p-3.5 bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Vé đã đăng ký / Quy mô
            </div>
            <div className="mt-1 text-lg sm:text-xl font-bold text-slate-900 dark:text-white tabular-nums">
              {formatNumberVN(metrics.totalTickets)} / {formatNumberVN(event.maxSlots)}
            </div>
          </div>

          <div className="rounded-xl p-3.5 bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-400/25">
            <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              Đã Check-in (Có mặt)
            </div>
            <div className="mt-1 text-lg sm:text-xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {formatNumberVN(metrics.checkedInTickets)}{' '}
              <span className="text-xs font-semibold">({metrics.checkInRate}%)</span>
            </div>
          </div>

          <div className="rounded-xl p-3.5 bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-400/25">
            <div className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
              Chưa Check-in
            </div>
            <div className="mt-1 text-lg sm:text-xl font-bold text-amber-700 dark:text-amber-300 tabular-nums">
              {formatNumberVN(metrics.pendingCheckInTickets)} vé
            </div>
          </div>

          <div className="rounded-xl p-3.5 bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200/80 dark:border-indigo-400/25">
            <div className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
              Hình thức &amp; Doanh thu
            </div>
            <div className="mt-1 text-lg sm:text-xl font-bold text-slate-900 dark:text-white tabular-nums">
              {isEventPaid(event) ? formatMoneyVND(metrics.grossRevenue) : 'Miễn phí'}
            </div>
          </div>
        </div>

        {/* Sub-navigation Tabs with Gliding Underline Indicator */}
        <div className="border-b border-slate-200 dark:border-white/10 -mx-5 sm:-mx-6 px-5 sm:px-6 overflow-x-auto">
          <div
            ref={subTabBarRef}
            role="tablist"
            aria-label="Công cụ quản lý sự kiện"
            className="relative inline-flex items-center gap-6 min-w-max"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-0 h-0.5 rounded-full bg-indigo-600 dark:bg-indigo-400 transition-[transform,width,opacity] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                width: `${subTabUnderline.width}px`,
                transform: `translate3d(${subTabUnderline.x}px, 0, 0)`,
                opacity: subTabUnderline.ready ? 1 : 0,
              }}
            />
            {(
              [
                {
                  key: 'checkin' as const,
                  label: 'Quét mã QR Check-in',
                  icon: QrCode,
                },
                {
                  key: 'attendees' as const,
                  label: `Người tham dự (${metrics.activeOrders})`,
                  icon: Users,
                },
                {
                  key: 'stats' as const,
                  label: 'Thống kê doanh thu',
                  icon: BarChart3,
                },
                {
                  key: 'edit' as const,
                  label: 'Chỉnh sửa sự kiện',
                  icon: Edit3,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  ref={setSubTabItemRef(tab.key)}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.key)}
                  className={`relative inline-flex items-center gap-2 py-3 text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'text-indigo-600 dark:text-indigo-400 font-bold'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {regsError && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-400/30 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold">Lưu ý kết nối danh sách người tham dự</div>
            <p className="mt-0.5">{regsError}</p>
          </div>
        </div>
      )}

      <DirectionalTabPanel activeKey={activeTab} direction={tabDirection}>
        {/* TAB 1: QR CHECK-IN TOOL */}
        {activeTab === 'checkin' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Camera Scanner + QR Image Upload */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Camera className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span>Quét mã QR bằng Camera</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Đưa mã QR trên vé điện tử của người tham dự vào khung hình
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {cameraActive && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextMode = facingMode === 'environment' ? 'user' : 'environment';
                        setFacingMode(nextMode);
                        void startCamera(nextMode);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 rounded-full cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Đổi camera</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={cameraStarting}
                    onClick={() => (cameraActive ? stopCamera() : void startCamera(facingMode))}
                    className={`ef-btn-tactile inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full cursor-pointer disabled:opacity-60 ${
                      cameraActive
                        ? 'bg-rose-600 hover:bg-rose-700 text-white'
                        : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                    }`}
                  >
                    {cameraStarting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : cameraActive ? (
                      <CameraOff className="w-3.5 h-3.5" />
                    ) : (
                      <Camera className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {cameraStarting
                        ? 'Đang bật...'
                        : cameraActive
                        ? 'Tắt Camera'
                        : 'Bật Camera quét QR'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-slate-950 border border-slate-200 dark:border-white/15 flex items-center justify-center">
                {cameraActive ? (
                  <>
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className="w-full h-full object-cover"
                    />
                    {/* Viewfinder Overlay */}
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="w-48 h-48 sm:w-56 sm:h-56 relative rounded-2xl border-2 border-white/40 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)]">
                        <span className="absolute -top-0.5 -left-0.5 w-6 h-6 border-t-4 border-l-4 border-emerald-400 rounded-tl-xl" />
                        <span className="absolute -top-0.5 -right-0.5 w-6 h-6 border-t-4 border-r-4 border-emerald-400 rounded-tr-xl" />
                        <span className="absolute -bottom-0.5 -left-0.5 w-6 h-6 border-b-4 border-l-4 border-emerald-400 rounded-bl-xl" />
                        <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 border-b-4 border-r-4 border-emerald-400 rounded-br-xl" />
                      </div>
                    </div>
                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-slate-950/80 text-[11px] font-medium text-emerald-300 border border-emerald-400/30">
                      {checkingIn ? 'Đang xác thực mã vé...' : 'Camera đang quét tự động'}
                    </div>
                  </>
                ) : (
                  <div className="p-6 text-center space-y-3 max-w-xs">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-400/30 text-indigo-400 flex items-center justify-center mx-auto">
                      <QrCode className="w-6 h-6" />
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Bấm <strong>Bật Camera quét QR</strong> để quét trực tiếp bằng camera điện thoại
                      hoặc webcam, hoặc chọn ảnh chứa mã QR.
                    </p>
                  </div>
                )}
                <canvas ref={canvasRef} className="hidden" />
              </div>

              {cameraError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-400/30 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{cameraError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 rounded-full cursor-pointer transition-colors">
                  <ImageUp className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Tải ảnh mã QR từ thiết bị</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleDecodeQrImageFile}
                    className="hidden"
                  />
                </label>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Hỗ trợ mã QR E-Ticket của EventFlow
                </span>
              </div>
            </div>

            {/* Right: Manual Input + Live Check-in Result & Activity */}
            <div className="lg:col-span-6 space-y-5">
              <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-2xl p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <ClipboardCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Nhập / Dán mã xác nhận thủ công</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Dùng để check-in dự phòng bằng mã vé dạng <code className="font-mono">EF-XXXX-XXXX</code>
                  </p>
                </div>

                <form onSubmit={handleManualSubmit} className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder="Nhập mã vé EF-XXXX-XXXX hoặc nội dung QR..."
                    className="flex-1 min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-white/15 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                  />
                  <button
                    type="submit"
                    disabled={checkingIn || !manualCode.trim()}
                    className="ef-btn-tactile min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    {checkingIn ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>{checkingIn ? 'Đang kiểm tra...' : 'Xác nhận Check-in'}</span>
                  </button>
                </form>

                {/* Live Validation Result Feedback Card */}
                {lastResult && (
                  <div
                    className={`p-4 rounded-xl border space-y-2 ${
                      lastResult.outcome === 'success'
                        ? 'bg-emerald-50/90 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-400/35 text-emerald-900 dark:text-emerald-100'
                        : lastResult.outcome === 'already_checked_in'
                        ? 'bg-amber-50/90 dark:bg-amber-500/15 border-amber-200 dark:border-amber-400/35 text-amber-900 dark:text-amber-100'
                        : 'bg-rose-50/90 dark:bg-rose-500/15 border-rose-200 dark:border-rose-400/35 text-rose-900 dark:text-rose-100'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      {lastResult.outcome === 'success' ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      ) : lastResult.outcome === 'already_checked_in' ? (
                        <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-xs font-bold uppercase tracking-wide">
                          {lastResult.outcome === 'success'
                            ? 'Vé hợp lệ · Check-in thành công'
                            : lastResult.outcome === 'already_checked_in'
                            ? 'Vé đã Check-in trước đó'
                            : lastResult.outcome === 'wrong_event'
                            ? 'Vé không thuộc sự kiện này'
                            : lastResult.outcome === 'cancelled'
                            ? 'Vé đã bị hủy'
                            : 'Không tìm thấy vé hợp lệ'}
                        </div>
                        <p className="text-xs sm:text-sm font-medium leading-snug">
                          {lastResult.message}
                        </p>
                        {lastResult.registration && (
                          <div className="pt-2 mt-2 border-t border-black/10 dark:border-white/10 grid grid-cols-2 gap-2 text-xs">
                            <div>
                              <span className="opacity-70">Người tham dự:</span>{' '}
                              <span className="font-semibold">{lastResult.registration.guestName}</span>
                            </div>
                            <div>
                              <span className="opacity-70">Số vé:</span>{' '}
                              <span className="font-semibold tabular-nums">
                                {lastResult.registration.ticketQuantity ?? 1} vé
                              </span>
                            </div>
                            <div>
                              <span className="opacity-70">Mã vé:</span>{' '}
                              <span className="font-mono font-semibold">
                                {lastResult.registration.ticketCode}
                              </span>
                            </div>
                            <div>
                              <span className="opacity-70">Thanh toán:</span>{' '}
                              <span className="font-semibold">
                                {lastResult.registration.ticketType === 'paid'
                                  ? PAYMENT_STATUS_META[
                                      lastResult.registration.paymentStatus || 'paid'
                                    ]?.label || 'Có phí'
                                  : 'Miễn phí'}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Recent Check-ins Feed */}
              <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Check-in gần nhất ({metrics.checkedInOrders})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('attendees')}
                    className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    Xem toàn bộ danh sách →
                  </button>
                </div>

                {recentCheckedIn.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center">
                    Chưa có người tham dự nào check-in cho sự kiện này.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-white/10">
                    {recentCheckedIn.map((reg) => (
                      <div key={reg.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white truncate">
                            {reg.guestName}{' '}
                            <span className="font-mono font-normal text-slate-500 dark:text-slate-400">
                              ({reg.ticketCode})
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {reg.ticketQuantity ?? 1} vé ·{' '}
                            {reg.checkedInAt ? formatDateTimeVN(reg.checkedInAt) : 'Vừa check-in'}
                          </div>
                        </div>
                        <span className="shrink-0 px-2 py-0.5 text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-400/30 rounded-md">
                          Đã tham dự
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: ATTENDEE LIST */}
        {activeTab === 'attendees' && (
          <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-2xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 flex-1">
                <div className="relative flex-1 sm:max-w-xs">
                  <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={attendeeSearch}
                    onChange={(e) => setAttendeeSearch(e.target.value)}
                    placeholder="Tìm tên, email, SĐT, mã vé..."
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-white/15 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                  />
                </div>
                <select
                  aria-label="Lọc theo trạng thái tham dự"
                  value={attendeeStatusFilter}
                  onChange={(e) =>
                    setAttendeeStatusFilter(e.target.value as 'all' | RegistrationStatus)
                  }
                  className="px-3 py-2 text-xs sm:text-sm bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-white/15 rounded-xl text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                >
                  <option value="all">Tất cả trạng thái ({eventRegs.length})</option>
                  <option value="confirmed">Đã xác nhận</option>
                  <option value="attended">Đã tham dự</option>
                  <option value="pending">Chờ duyệt</option>
                  <option value="cancelled">Đã hủy</option>
                </select>
              </div>

              <button
                type="button"
                disabled={filteredAttendees.length === 0}
                onClick={() =>
                  exportRegistrationsToCSV(
                    filteredAttendees,
                    `nguoi-tham-du-${event.id.slice(0, 8)}.csv`
                  )
                }
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 rounded-xl cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Xuất CSV ({filteredAttendees.length})</span>
              </button>
            </div>

            {regsLoading ? (
              <div className="p-10 text-center space-y-2">
                <Loader2 className="w-6 h-6 text-indigo-600 dark:text-indigo-400 animate-spin mx-auto" />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Đang đồng bộ danh sách người tham dự từ Cloud Firestore...
                </p>
              </div>
            ) : filteredAttendees.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Ticket className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {eventRegs.length === 0
                    ? 'Chưa có người tham dự nào đăng ký sự kiện này'
                    : 'Không có kết quả phù hợp với bộ lọc'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Danh sách sẽ tự động cập nhật theo thời gian thực ngay khi có người đặt vé.
                </p>
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-white/10 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4">Người tham dự</th>
                        <th className="py-3 px-4">Mã vé</th>
                        <th className="py-3 px-4">Loại vé &amp; Thanh toán</th>
                        <th className="py-3 px-4">Trạng thái</th>
                        <th className="py-3 px-4 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/10 text-xs">
                      {filteredAttendees.map((reg) => {
                        const statusMeta = REGISTRATION_STATUS_META[reg.status] || REGISTRATION_STATUS_META.confirmed;
                        const qty = Math.max(1, Number(reg.ticketQuantity ?? 1));
                        const totalAmount = Number(
                          reg.totalAmount ?? Number(reg.unitPrice ?? 0) * qty
                        );
                        const isPaidTicket = reg.ticketType === 'paid' || totalAmount > 0;
                        const payStatus: PaymentStatus =
                          reg.paymentStatus || (isPaidTicket ? 'paid' : 'free');
                        const payMeta = PAYMENT_STATUS_META[payStatus];
                        const isCheckedIn = isRegistrationCheckedIn(reg.status, reg.checkedInAt);
                        const canDirectCheckIn =
                          reg.status !== 'cancelled' && !isCheckedIn;

                        return (
                          <tr
                            key={reg.id}
                            className="hover:bg-slate-50/70 dark:hover:bg-white/[0.03]"
                          >
                            <td className="py-3 px-4 max-w-[240px]">
                              <div className="font-semibold text-slate-900 dark:text-white truncate">
                                {reg.guestName}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {reg.guestEmail}
                              </div>
                              {reg.guestPhone && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                  {reg.guestPhone}
                                </div>
                              )}
                            </td>

                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                                  {reg.ticketCode}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Sao chép ${reg.ticketCode}`}
                                  onClick={() => void handleCopyCode(reg.ticketCode)}
                                  className="p-1 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                                >
                                  {copiedTicketCode === reg.ticketCode ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                {reg.ticketTierName ? `${reg.ticketTierName} · ` : ''}
                                {qty} vé
                              </div>
                            </td>

                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="font-semibold text-slate-900 dark:text-white tabular-nums">
                                {isPaidTicket
                                  ? `Có phí · ${formatCurrencyVND(totalAmount, 'paid')}`
                                  : 'Miễn phí (0đ)'}
                              </div>
                              <span
                                className={`mt-1 inline-flex items-center px-2 py-0.5 text-[10px] font-semibold border rounded-md ${payMeta.bgClass} ${payMeta.textClass}`}
                              >
                                {payMeta.label}
                              </span>
                            </td>

                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-1 text-[11px] font-semibold border rounded-md ${statusMeta.bgClass} ${statusMeta.textClass}`}
                              >
                                {statusMeta.label}
                              </span>
                              {reg.checkedInAt && (
                                <div className="mt-1 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                                  {formatDateTimeVN(reg.checkedInAt)}
                                </div>
                              )}
                            </td>

                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {canDirectCheckIn ? (
                                <button
                                  type="button"
                                  disabled={rowCheckInId === reg.id}
                                  onClick={() => void handleQuickRowCheckIn(reg)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer disabled:opacity-60"
                                >
                                  {rowCheckInId === reg.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                  )}
                                  <span>Check-in</span>
                                </button>
                              ) : (
                                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                  {isCheckedIn ? 'Hoàn tất' : 'Đã đóng'}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="md:hidden divide-y divide-slate-100 dark:divide-white/10">
                  {filteredAttendees.map((reg) => {
                    const statusMeta = REGISTRATION_STATUS_META[reg.status] || REGISTRATION_STATUS_META.confirmed;
                    const qty = Math.max(1, Number(reg.ticketQuantity ?? 1));
                    const totalAmount = Number(reg.totalAmount ?? Number(reg.unitPrice ?? 0) * qty);
                    const isPaidTicket = reg.ticketType === 'paid' || totalAmount > 0;
                    const payStatus: PaymentStatus =
                      reg.paymentStatus || (isPaidTicket ? 'paid' : 'free');
                    const payMeta = PAYMENT_STATUS_META[payStatus];
                    const isCheckedIn = isRegistrationCheckedIn(reg.status, reg.checkedInAt);
                    const canDirectCheckIn =
                      reg.status !== 'cancelled' && !isCheckedIn;

                    return (
                      <div key={reg.id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {reg.guestName}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {reg.guestEmail} {reg.guestPhone ? `· ${reg.guestPhone}` : ''}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 px-2 py-0.5 text-[11px] font-semibold border rounded-md ${statusMeta.bgClass} ${statusMeta.textClass}`}
                          >
                            {statusMeta.label}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-semibold text-slate-900 dark:text-white">
                              {reg.ticketCode}
                            </span>
                            <span className="text-slate-500 dark:text-slate-400">
                              {reg.ticketTierName ? `(${reg.ticketTierName} · ${qty} vé)` : `(${qty} vé)`}
                            </span>
                            <span
                              className={`px-2 py-0.5 text-[10px] font-semibold border rounded-md ${payMeta.bgClass} ${payMeta.textClass}`}
                            >
                              {isPaidTicket ? formatMoneyVND(totalAmount) : 'Miễn phí'} ·{' '}
                              {payMeta.label}
                            </span>
                          </div>

                          {canDirectCheckIn && (
                            <button
                              type="button"
                              disabled={rowCheckInId === reg.id}
                              onClick={() => void handleQuickRowCheckIn(reg)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer disabled:opacity-60"
                            >
                              {rowCheckInId === reg.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              )}
                              <span>Check-in</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 3: EVENT REVENUE & CHECK-IN ANALYTICS */}
        {activeTab === 'stats' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-white dark:bg-slate-900/90 border border-indigo-200/80 dark:border-indigo-400/25 rounded-2xl p-4 space-y-1">
                <div className="flex items-center justify-between text-xs font-medium text-indigo-700 dark:text-indigo-300">
                  <span>Doanh thu vé sự kiện</span>
                  <Wallet className="w-4 h-4 shrink-0" />
                </div>
                <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatMoneyVND(metrics.grossRevenue)}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  Thực nhận sau phí ({metrics.feePercent}%):{' '}
                  <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                    {formatMoneyVND(metrics.netRevenue)}
                  </span>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-2xl p-4 space-y-1">
                <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
                  <span>Giá vé niêm yết</span>
                  <Coins className="w-4 h-4 text-amber-500 shrink-0" />
                </div>
                <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {metrics.isPaidEvent ? formatMoneyVND(metrics.unitPrice) : 'Miễn phí'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {metrics.isPaidEvent
                    ? `${formatNumberVN(metrics.paidOrders)} đơn thanh toán hợp lệ`
                    : 'Sự kiện phát hành vé 0đ'}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-2xl p-4 space-y-1">
                <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
                  <span>Vé đã bán / Quy mô</span>
                  <Ticket className="w-4 h-4 text-indigo-500 shrink-0" />
                </div>
                <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatNumberVN(metrics.totalTickets)} / {formatNumberVN(metrics.maxSlots)}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {formatNumberVN(metrics.paidTickets)} có phí · {formatNumberVN(metrics.freeTickets)} miễn phí ({metrics.fillRate}%)
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900/90 border border-emerald-200/80 dark:border-emerald-400/25 rounded-2xl p-4 space-y-1">
                <div className="flex items-center justify-between text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  <span>Tỷ lệ Check-in thực tế</span>
                  <TrendingUp className="w-4 h-4 shrink-0" />
                </div>
                <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {metrics.checkInRate}%
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {formatNumberVN(metrics.checkedInTickets)} / {formatNumberVN(metrics.totalTickets)} vé hợp lệ đã tham dự
                </div>
              </div>
            </div>

            {metrics.cancelledTickets > 0 && (
              <div className="px-4 py-2.5 rounded-xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                Đã loại trừ khỏi doanh thu &amp; số vé hợp lệ: <strong className="text-slate-900 dark:text-white">{formatNumberVN(metrics.cancelledTickets)} vé đã hủy</strong>
                {metrics.cancelledValue > 0 ? ` (${formatMoneyVND(metrics.cancelledValue)} hoàn tiền)` : ''}.
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Ticket Distribution BarChart */}
              <div className="lg:col-span-7 bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-2xl p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Biểu đồ lượng vé &amp; trạng thái tham dự
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    So sánh vé đã tham dự, chờ check-in, vé còn trống và vé đã hủy
                  </p>
                </div>

                {metrics.maxSlots === 0 && metrics.totalTickets === 0 ? (
                  <div className="h-56 flex flex-col items-center justify-center text-center text-xs text-slate-500 dark:text-slate-400">
                    <Ticket className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-2" />
                    <span>Chưa có dữ liệu vé cho sự kiện này (0 vé).</span>
                  </div>
                ) : (
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={[
                          { name: 'Đã Check-in', value: metrics.checkedInTickets, fill: '#10B981' },
                          { name: 'Chờ Check-in', value: metrics.pendingCheckInTickets, fill: '#F59E0B' },
                          { name: 'Vé còn trống', value: metrics.remainingSlots, fill: '#6366F1' },
                          { name: 'Đã hủy', value: metrics.cancelledTickets, fill: isDark ? '#64748B' : '#94A3B8' },
                        ]}
                        margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke={isDark ? 'rgba(255,255,255,0.1)' : '#E2E8F0'}
                          vertical={false}
                        />
                        <XAxis
                          dataKey="name"
                          tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#64748B' }}
                          axisLine={{ stroke: isDark ? 'rgba(255,255,255,0.12)' : '#E2E8F0' }}
                          tickLine={false}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#64748B' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          formatter={(val) => [`${formatNumberVN(Number(val ?? 0))} vé`, 'Số lượng']}
                          contentStyle={{
                            backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                            borderColor: isDark ? 'rgba(255,255,255,0.15)' : '#E2E8F0',
                            color: isDark ? '#F8FAFC' : '#0F172A',
                            borderRadius: '8px',
                            fontSize: '12px',
                          }}
                          itemStyle={{ color: isDark ? '#E2E8F0' : '#0F172A' }}
                          labelStyle={{ color: isDark ? '#F8FAFC' : '#0F172A', fontWeight: 600 }}
                        />
                        <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                          {[
                            '#10B981',
                            '#F59E0B',
                            '#6366F1',
                            isDark ? '#64748B' : '#94A3B8',
                          ].map((color, idx) => (
                            <Cell key={idx} fill={color} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              {/* Financial & Revenue Breakdown Pie/Detail Card */}
              <div className="lg:col-span-5 bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-2xl p-5 flex flex-col justify-between space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Cơ cấu doanh thu &amp; phí nền tảng
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Chỉ tính các đơn đã thanh toán hợp lệ, không gồm vé đã hủy
                  </p>
                </div>

                {metrics.grossRevenue <= 0 ? (
                  <div className="h-44 flex flex-col items-center justify-center text-center px-4">
                    <Coins className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-2" />
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Doanh thu hiện tại: 0đ
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      {metrics.isPaidEvent
                        ? 'Chưa có đơn vé có phí thanh toán thành công.'
                        : 'Sự kiện hiện đang phát hành vé miễn phí.'}
                    </p>
                  </div>
                ) : (
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={[
                            { name: 'Thực nhận Người tổ chức', value: metrics.netRevenue, color: '#4F46E5' },
                            { name: `Phí nền tảng (${metrics.feePercent}%)`, value: metrics.platformFee, color: '#10B981' },
                          ]}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={44}
                          outerRadius={70}
                          paddingAngle={3}
                        >
                          <Cell fill="#4F46E5" />
                          <Cell fill="#10B981" />
                        </Pie>
                        <Tooltip
                          formatter={(val) => formatMoneyVND(Number(val ?? 0))}
                          contentStyle={{
                            backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                            borderColor: isDark ? 'rgba(255,255,255,0.15)' : '#E2E8F0',
                            color: isDark ? '#F8FAFC' : '#0F172A',
                            borderRadius: '8px',
                            fontSize: '12px',
                          }}
                          itemStyle={{ color: isDark ? '#E2E8F0' : '#0F172A' }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-100 dark:border-white/10 space-y-2 text-xs tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Tổng tiền vé thu được</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {formatMoneyVND(metrics.grossRevenue)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">
                      Phí nền tảng ({metrics.feePercent}%)
                    </span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      -{formatMoneyVND(metrics.platformFee)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 dark:border-white/10">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      Thực nhận Người tổ chức
                    </span>
                    <span className="font-bold text-indigo-600 dark:text-indigo-400">
                      {formatMoneyVND(metrics.netRevenue)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {event.ticketTiers && event.ticketTiers.length > 0 && (
              <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Chi tiết bán vé theo từng hạng vé
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {event.ticketTiers.map((tier) => {
                    const sold = Math.max(0, Number(tier.soldCount || 0));
                    const cap = Math.max(1, Number(tier.maxSlots || 1));
                    const pct = Math.min(100, Math.round((sold / cap) * 100));
                    return (
                      <div
                        key={tier.id}
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {tier.name}
                          </span>
                          <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-300 tabular-nums">
                            {tier.price > 0 ? formatMoneyVND(tier.price) : 'Miễn phí'}
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-indigo-600 dark:bg-indigo-400 rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          <span>
                            Đã bán: <strong className="text-slate-800 dark:text-slate-200">{sold}/{cap}</strong> ({pct}%)
                          </span>
                          <span>Doanh thu: {formatMoneyVND(sold * tier.price)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: EDIT APPROVED EVENT DETAILS */}
        {activeTab === 'edit' && (
          <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-2xl p-5 sm:p-6">
            <div className="mb-5 pb-4 border-b border-slate-100 dark:border-white/10">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Chỉnh sửa thông tin sự kiện đã duyệt
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Cập nhật trực tiếp tên, thời gian, địa điểm, ảnh bìa, quy mô vé và trạng thái mở/đóng
                đăng ký lên Cloud Firestore.
              </p>
            </div>

            <form onSubmit={handleSaveEventChanges} className="space-y-5">
              {editError && (
                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-400/30 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{editError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Tên sự kiện *
                  </label>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-white/15 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Thời gian bắt đầu *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={editStartTime}
                    onChange={(e) => setEditStartTime(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-white/15 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Thời gian kết thúc *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={editEndTime}
                    onChange={(e) => setEditEndTime(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-white/15 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Địa điểm tổ chức *
                  </label>
                  <input
                    type="text"
                    required
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-white/15 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Trạng thái mở/đóng đăng ký *
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) =>
                      setEditStatus(
                        e.target.value as 'ongoing' | 'upcoming' | 'paused' | 'completed'
                      )
                    }
                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-white/15 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                  >
                    <option value="ongoing">Đang mở đăng ký (Đang diễn ra)</option>
                    <option value="upcoming">Đang mở đăng ký (Sắp diễn ra)</option>
                    <option value="paused">Đóng cổng đăng ký (Tạm dừng)</option>
                    <option value="completed">Đã kết thúc</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Quy mô số lượng vé tối đa * (Đã đăng ký: {metrics.totalTickets})
                  </label>
                  <input
                    type="number"
                    min={Math.max(1, metrics.totalTickets)}
                    max={50000}
                    required
                    disabled={Boolean(editTicketTiers && editTicketTiers.length > 0)}
                    value={editMaxSlots}
                    onChange={(e) => setEditMaxSlots(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-white/15 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400 tabular-nums disabled:opacity-60"
                  />
                </div>
              </div>

              <TicketPricingConfigPanel
                ticketType={editTicketType}
                ticketPrice={editTicketPrice}
                maxSlots={editMaxSlots}
                minSlots={Math.max(1, metrics.totalTickets)}
                ticketTiers={editTicketTiers}
                onChangeTicketType={setEditTicketType}
                onChangeTicketPrice={setEditTicketPrice}
                onChangeMaxSlots={setEditMaxSlots}
                onChangeTicketTiers={setEditTicketTiers}
              />

              <div className="flex items-center gap-2.5 pt-1">
                <input
                  id="org-edit-public"
                  type="checkbox"
                  checked={editIsPublic}
                  onChange={(e) => setEditIsPublic(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                />
                <label
                  htmlFor="org-edit-public"
                  className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Hiển thị sự kiện công khai trên trang Khám phá để người tham dự đăng ký vé
                </label>
              </div>

              <EventImagePicker
                value={editBannerUrl}
                onChange={setEditBannerUrl}
                eventTitle={editTitle}
                eventCategory={event.category}
                accentColor="indigo"
              />

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Mô tả sự kiện *
                </label>
                <textarea
                  rows={4}
                  required
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-white/15 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                />
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onBack}
                  className="px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 rounded-full cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="ef-btn-tactile inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-full cursor-pointer disabled:opacity-60"
                >
                  {savingEdit ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>{savingEdit ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </DirectionalTabPanel>
    </div>
  );
}
