import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BarChart3,
  Bell,
  Bookmark,
  Calendar,
  CalendarPlus,
  Check,
  CheckCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  Coins,
  Copy,
  Download,
  Edit3,
  Layers,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Maximize2,
  Menu,
  MessageSquare,
  Plus,
  QrCode,
  Search,
  Send,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Ticket,
  Trash2,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  cancelPendingOrganizerEventRequest,
  createOrganizerEventRequest,
  isApprovedOrganizerEvent,
  isEventOwnedByUser,
  leaveEventWaitlist,
  markAllNotificationsRead,
  markNotificationRead,
  submitFeedback,
  updatePendingOrganizerEventRequest,
  updateRegistrationStatus,
} from '../services/dataService';
import { AccountMenuDropdown } from './AccountMenuDropdown';
import { BrandLogo } from './BrandLogo';
import { ConfirmModal } from './ConfirmModal';
import { ContactPage } from './ContactPage';
import { EventBanner } from './EventBanner';
import { EventDetailPage } from './EventDetailPage';
import { EventGallerySection } from './EventGalleryLightbox';
import { EventGalleryPicker } from './EventGalleryPicker';
import { EventImagePicker } from './EventImagePicker';
import {
  EventServiceSelector,
  type ServiceSelectionItem,
} from './EventServiceSelector';
import { LumaFloatingHero } from './LumaFloatingHero';
import { TicketPricingConfigPanel } from './TicketPricingConfigPanel';
import { QrZoomModal } from './QrZoomModal';
import {
  AnimatedModal,
  AnimatedNumber,
  AnimatedProgressBar,
  DirectionalTabPanel,
  handle3DTiltLeave,
  handle3DTiltMove,
  RevealBlock,
  triggerPageProgress,
  useSlidingIndicator,
  useTabDirection,
} from './MotionPrimitives';
import {
  OrganizerEventManagePanel,
  type OrganizerManageSubTab,
} from './OrganizerEventManagePanel';
import { PublicFooter } from './PublicFooter';
import { ServicesPage } from './ServicesPage';
import { ThemeControls } from './ThemeControls';
import type { AppTheme } from './AmbientBackground';
import {
  calculateTicketFeeBreakdown,
  ENTERPRISE_PARTNERS,
  EVENT_CATEGORIES,
  EVENT_STATUS_META,
  formatCurrencyVND,
  formatDateTimeVN,
  formatMoneyVND,
  formatNumberVN,
  formatShortDateVN,
  getEventCategoryMeta,
  getEventDisplayPriceInfo,
  getUserRoleMeta,
  isEventPaid,
  isRegistrationCheckedIn,
  matchesEventCategoryFilter,
  normalizeEventCategory,
  PAYMENT_STATUS_META,
  PLANNING_STATUS_META,
  PLATFORM_SERVICE_FEE_PERCENT,
  REGISTRATION_STATUS_META,
  SERVICE_STATUS_META,
  STANDARD_EVENT_CATEGORIES,
  SYSTEM_SERVICE_CATALOG,
  toDatetimeLocalValue,
} from '../utils/formatters';
import {
  buildGoogleCalendarUrl,
  downloadTicketAsPng,
  matchesEventTimeFilter,
  type DiscoverPriceFilter,
  type DiscoverTimeFilter,
} from '../utils/ticketActions';
import type {
  AppUser,
  EventGalleryImage,
  EventItem,
  EventServiceRequest,
  EventStatus,
  EventTicketMetrics,
  FeedbackItem,
  MyEventsTab,
  PaymentStatus,
  PreselectedServiceBooking,
  PublicContactInfo,
  PublicPage,
  RegistrationItem,
  TicketTier,
  TicketType,
  UserNotification,
  WaitlistEntry,
} from '../types';

function defaultRequestStartDatetime(daysAhead: number, hour: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  d.setHours(hour, 0, 0, 0);
  return toDatetimeLocalValue(d.toISOString());
}

const NAV_TAB_ORDER = ['discover', 'services', 'contact', 'tickets'] as const;
const MY_EVENTS_TAB_ORDER = ['registered', 'requests', 'managing'] as const;

interface UserLayoutProps {
  currentUser: AppUser | null;
  activePage: PublicPage;
  activeMyEventsTab?: MyEventsTab;
  openCreateRequestSignal?: number;
  selectedEventId?: string | null;
  events: EventItem[];
  eventsLoading: boolean;
  registrations: RegistrationItem[];
  regCountsByEvent?: Record<string, number>;
  regMetricsByEvent?: Record<string, EventTicketMetrics>;
  regCountsAvailable?: boolean;
  pendingServiceBooking?: PreselectedServiceBooking | null;
  feedbacks: FeedbackItem[];
  publicContact: PublicContactInfo;
  userWaitlist?: WaitlistEntry[];
  userNotifications?: UserNotification[];
  permissionWarning?: string | null;
  adminBadgeCount?: number;
  theme: AppTheme;
  ambientEnabled: boolean;
  onToggleTheme: () => void;
  onToggleAmbient: () => void;
  onNavigatePage: (
    page: 'discover' | 'services' | 'contact' | 'tickets',
    tab?: MyEventsTab
  ) => void;
  onOpenEventDetail: (eventId: string) => void;
  onRequestServiceBooking?: (preset?: PreselectedServiceBooking) => void;
  onConsumePendingBooking?: () => void;
  onSwitchToAdmin?: () => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onOpenProfileSettings: () => void;
  onLogout: () => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

function getRequestUpdateFingerprint(ev: EventItem): string | null {
  const hasServiceUpdate = ev.requestedServices.some(
    (s) => s.status !== 'pending' || Boolean(s.adminNote && s.adminNote.trim())
  );
  const hasAdminNote = Boolean(ev.adminResponseNote && ev.adminResponseNote.trim());
  if (ev.planningStatus === 'pending_review' && !hasAdminNote && !hasServiceUpdate) {
    return null;
  }
  const servicesSig = ev.requestedServices
    .map((s) => `${s.id}:${s.status}:${(s.adminNote || '').trim()}`)
    .join(',');
  return `${ev.planningStatus}|${(ev.adminResponseNote || '').trim()}|${servicesSig}|${ev.updatedAt || ''}`;
}

export function UserLayout({
  currentUser,
  activePage,
  activeMyEventsTab = 'registered',
  openCreateRequestSignal = 0,
  selectedEventId,
  events,
  eventsLoading,
  registrations,
  regCountsByEvent,
  regMetricsByEvent,
  regCountsAvailable = false,
  pendingServiceBooking,
  feedbacks,
  publicContact,
  userWaitlist = [],
  userNotifications = [],
  permissionWarning,
  adminBadgeCount = 0,
  theme,
  ambientEnabled,
  onToggleTheme,
  onToggleAmbient,
  onNavigatePage,
  onOpenEventDetail,
  onRequestServiceBooking,
  onConsumePendingBooking,
  onSwitchToAdmin,
  onOpenAuth,
  onOpenProfileSettings,
  onLogout,
  onNotify,
}: UserLayoutProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | EventStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [timeFilter, setTimeFilter] = useState<DiscoverTimeFilter>('all');
  const [priceFilter, setPriceFilter] = useState<DiscoverPriceFilter>('all');
  const [onlyAvailableToggle, setOnlyAvailableToggle] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [organizerRevFilter, setOrganizerRevFilter] = useState<'all' | 'paid' | 'free'>('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  const [isTransitioningOut, setIsTransitioningOut] = useState(false);
  const transitionTimerRef = useRef<number | null>(null);

  const [savedEventIds, setSavedEventIds] = useState<string[]>([]);
  const [cancellingRegId, setCancellingRegId] = useState<string | null>(null);
  const [confirmCancelTicketReg, setConfirmCancelTicketReg] = useState<RegistrationItem | null>(
    null
  );
  const [zoomQrReg, setZoomQrReg] = useState<RegistrationItem | null>(null);
  const [downloadingTicketId, setDownloadingTicketId] = useState<string | null>(null);
  const ticketQrCanvasMapRef = useRef<Record<string, HTMLCanvasElement | null>>({});
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [leavingWaitlistId, setLeavingWaitlistId] = useState<string | null>(null);
  const [copiedRegId, setCopiedRegId] = useState<string | null>(null);
  const [feedbackReg, setFeedbackReg] = useState<RegistrationItem | null>(null);
  const lastFeedbackRegRef = useRef<RegistrationItem | null>(null);
  if (feedbackReg) {
    lastFeedbackRegRef.current = feedbackReg;
  }
  const activeFeedbackReg = feedbackReg || lastFeedbackRegRef.current;

  const [ratingValue, setRatingValue] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [sendingFeedback, setSendingFeedback] = useState(false);

  const [myEventsTab, setMyEventsTab] = useState<MyEventsTab>(activeMyEventsTab);
  const [managingEventId, setManagingEventId] = useState<string | null>(null);
  const [managingInitialTab, setManagingInitialTab] =
    useState<OrganizerManageSubTab>('checkin');
  const [managingChartMode, setManagingChartMode] = useState<'revenue' | 'tickets'>('revenue');
  const [showCreateRequestForm, setShowCreateRequestForm] = useState(false);
  const [editingRequestId, setEditingRequestId] = useState<string | null>(null);
  const [confirmCancelRequest, setConfirmCancelRequest] = useState<EventItem | null>(null);
  const [cancellingRequestId, setCancellingRequestId] = useState<string | null>(null);
  const [bookingPackageLabel, setBookingPackageLabel] = useState<string | null>(null);
  const [seenRequestUpdates, setSeenRequestUpdates] = useState<Record<string, string>>({});

  // Create event organization request state (Tab 2 of Sự kiện của tôi)
  const [reqTitle, setReqTitle] = useState('');
  const [reqCategory, setReqCategory] = useState<string>(EVENT_CATEGORIES[0]);
  const [reqCustomCategory, setReqCustomCategory] = useState('');
  const [reqOrganizerName, setReqOrganizerName] = useState(
    currentUser?.organization || currentUser?.fullName || ''
  );
  const [reqClientName, setReqClientName] = useState(currentUser?.fullName || '');
  const [reqClientPhone, setReqClientPhone] = useState(currentUser?.phone || '');
  const [reqStartTime, setReqStartTime] = useState(() => defaultRequestStartDatetime(14, 8));
  const [reqEndTime, setReqEndTime] = useState(() => defaultRequestStartDatetime(14, 17));
  const [reqLocation, setReqLocation] = useState('');
  const [reqMaxSlots, setReqMaxSlots] = useState(100);
  const [reqTicketType, setReqTicketType] = useState<TicketType>('free');
  const [reqTicketPrice, setReqTicketPrice] = useState(0);
  const [reqTicketTiers, setReqTicketTiers] = useState<TicketTier[]>([]);
  const [reqDescription, setReqDescription] = useState('');
  const [reqBannerUrl, setReqBannerUrl] = useState('');
  const [reqGalleryImages, setReqGalleryImages] = useState<EventGalleryImage[]>([]);
  const [reqSelectedServices, setReqSelectedServices] = useState<
    Record<string, ServiceSelectionItem>
  >(() => {
    const initial: Record<string, ServiceSelectionItem> = {};
    for (const s of SYSTEM_SERVICE_CATALOG) {
      initial[s.key] = {
        enabled: s.key === 'av_stage' || s.key === 'checkin_staff',
        quantityOrScope: '',
        clientNote: '',
      };
    }
    return initial;
  });
  const [reqCustomServiceName, setReqCustomServiceName] = useState('');
  const [reqSubmitting, setReqSubmitting] = useState(false);
  const [reqFormError, setReqFormError] = useState<string | null>(null);
  const reqFormContainerRef = useRef<HTMLDivElement | null>(null);

  function createDefaultSelectedServices(): Record<string, ServiceSelectionItem> {
    const initial: Record<string, ServiceSelectionItem> = {};
    for (const s of SYSTEM_SERVICE_CATALOG) {
      initial[s.key] = {
        enabled: s.key === 'av_stage' || s.key === 'checkin_staff',
        quantityOrScope: '',
        clientNote: '',
      };
    }
    return initial;
  }

  function applyServiceBookingPreset(preset?: PreselectedServiceBooking | null) {
    if (!preset) {
      setBookingPackageLabel(null);
      return;
    }
    if (preset.serviceKeys && preset.serviceKeys.length > 0) {
      const next: Record<string, ServiceSelectionItem> = {};
      for (const s of SYSTEM_SERVICE_CATALOG) {
        next[s.key] = {
          enabled: preset.serviceKeys.includes(s.key),
          quantityOrScope: '',
          clientNote: '',
        };
      }
      setReqSelectedServices(next);
    }
    if (preset.suggestedCategory) {
      if ((EVENT_CATEGORIES as readonly string[]).includes(preset.suggestedCategory)) {
        setReqCategory(preset.suggestedCategory);
        setReqCustomCategory('');
      } else {
        setReqCategory('Khác');
        setReqCustomCategory(preset.suggestedCategory);
      }
    }
    setBookingPackageLabel(preset.packageTitle || null);
  }

  useEffect(() => {
    setMyEventsTab(activeMyEventsTab);
  }, [activeMyEventsTab]);

  useEffect(() => {
    if (openCreateRequestSignal > 0) {
      setEditingRequestId(null);
      setManagingEventId(null);
      setMyEventsTab('requests');
      setShowCreateRequestForm(true);
      if (pendingServiceBooking) {
        applyServiceBookingPreset(pendingServiceBooking);
        onConsumePendingBooking?.();
      }
      window.setTimeout(() => {
        reqFormContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 180);
    }
  }, [openCreateRequestSignal, pendingServiceBooking, onConsumePendingBooking]);

  const lastReqAutoFillRef = useRef({
    fullName: currentUser?.fullName || '',
    phone: currentUser?.phone || '',
    org: currentUser?.organization || currentUser?.fullName || '',
  });

  useEffect(() => {
    const nextName = currentUser?.fullName || '';
    const nextPhone = currentUser?.phone || '';
    const nextOrg = currentUser?.organization || currentUser?.fullName || '';
    const prev = lastReqAutoFillRef.current;

    setReqOrganizerName((val) => (!val.trim() || val === prev.org ? nextOrg : val));
    setReqClientName((val) => (!val.trim() || val === prev.fullName ? nextName : val));
    setReqClientPhone((val) => (!val.trim() || val === prev.phone ? nextPhone : val));

    lastReqAutoFillRef.current = {
      fullName: nextName,
      phone: nextPhone,
      org: nextOrg,
    };
  }, [currentUser?.fullName, currentUser?.phone, currentUser?.organization]);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  function runSmoothViewTransition(action: () => void) {
    triggerPageProgress();

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      action();
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }

    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
    }

    setIsTransitioningOut(true);
    transitionTimerRef.current = window.setTimeout(() => {
      action();
      window.scrollTo({ top: 0, behavior: 'auto' });
      setIsTransitioningOut(false);
      transitionTimerRef.current = null;
    }, 150);
  }

  function smoothNavigatePage(
    page: 'discover' | 'services' | 'contact' | 'tickets',
    tab?: MyEventsTab,
    openCreateForm = false
  ) {
    setMobileMenuOpen(false);
    if (tab) {
      setMyEventsTab(tab);
      if (tab !== 'managing') {
        setManagingEventId(null);
      }
    } else if (page !== 'tickets') {
      setManagingEventId(null);
    }
    if (!openCreateForm) {
      setEditingRequestId(null);
    }
    setShowCreateRequestForm(openCreateForm);

    if (activePage === page) {
      if (page === 'tickets' && tab) {
        onNavigatePage(page, tab);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (activePage !== 'event_detail') {
      triggerPageProgress();
      onNavigatePage(page, tab);
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }

    runSmoothViewTransition(() => onNavigatePage(page, tab));
  }

  function smoothOpenEventDetail(eventId: string) {
    setMobileMenuOpen(false);
    if (activePage === 'event_detail' && selectedEventId === eventId) return;
    runSmoothViewTransition(() => onOpenEventDetail(eventId));
  }

  const publicEvents = useMemo(() => {
    return events.filter((ev) => ev.isPublic !== false);
  }, [events]);

  const activeDetailEvent = useMemo(() => {
    if (activePage !== 'event_detail' || !selectedEventId) return null;
    return events.find((e) => e.id === selectedEventId) || null;
  }, [activePage, selectedEventId, events]);

  const myRegistrations = useMemo(() => {
    if (!currentUser) return [];
    return registrations.filter(
      (r) =>
        r.userId === currentUser.uid ||
        r.guestEmail.toLowerCase() === currentUser.email.toLowerCase()
    );
  }, [registrations, currentUser]);

  const myRequests = useMemo(() => {
    if (!currentUser) return [];
    const emailLower = currentUser.email.toLowerCase();
    return events.filter(
      (ev) =>
        ev.clientUserId === currentUser.uid ||
        ev.clientEmail?.toLowerCase() === emailLower
    );
  }, [events, currentUser]);

  const approvedMyEvents = useMemo(() => {
    return myRequests.filter(
      (ev) => isEventOwnedByUser(ev, currentUser) && isApprovedOrganizerEvent(ev)
    );
  }, [myRequests, currentUser]);

  const approvedRevenueStats = useMemo(() => {
    let totalRevenue = 0;
    let totalPlatformFee = 0;
    let totalNetRevenue = 0;
    let totalTickets = 0;
    let totalPaidTickets = 0;
    let totalFreeTickets = 0;
    let totalCheckedInTickets = 0;
    let totalMaxSlots = 0;

    const eventRows = approvedMyEvents.map((ev) => {
      const evIsPaid = isEventPaid(ev);
      const unitPrice = evIsPaid ? Math.max(0, Math.round(Number(ev.ticketPrice || 0))) : 0;
      const liveMetrics =
        regCountsAvailable && regMetricsByEvent ? regMetricsByEvent[ev.id] : undefined;
      const fallbackSold =
        regCountsAvailable && regCountsByEvent
          ? regCountsByEvent[ev.id] ?? 0
          : Math.max(0, Number(ev.registeredCount || 0));

      const soldTickets = liveMetrics ? liveMetrics.totalTickets : fallbackSold;
      const paidTickets = liveMetrics
        ? liveMetrics.paidTickets
        : evIsPaid
        ? soldTickets
        : 0;
      const freeTickets = liveMetrics
        ? liveMetrics.freeTickets
        : evIsPaid
        ? 0
        : soldTickets;
      const checkedInTickets = liveMetrics
        ? liveMetrics.checkedInTickets
        : Math.min(soldTickets, Math.max(0, Number(ev.checkedInCount || 0)));
      const grossRevenue = liveMetrics
        ? liveMetrics.grossRevenue
        : evIsPaid
        ? paidTickets * unitPrice
        : 0;

      const feePercent = evIsPaid
        ? Number.isFinite(Number(ev.platformFeePercent))
          ? Number(ev.platformFeePercent)
          : PLATFORM_SERVICE_FEE_PERCENT
        : 0;
      const platformFee =
        grossRevenue > 0 ? Math.round((grossRevenue * feePercent) / 100) : 0;
      const netRevenue = Math.max(0, grossRevenue - platformFee);
      const maxSlots = Math.max(0, Number(ev.maxSlots || 0));
      const checkInRate =
        soldTickets > 0 ? Math.round((checkedInTickets / soldTickets) * 100) : 0;
      const fillRate =
        maxSlots > 0 ? Math.min(100, Math.round((soldTickets / maxSlots) * 100)) : 0;

      totalRevenue += grossRevenue;
      totalPlatformFee += platformFee;
      totalNetRevenue += netRevenue;
      totalTickets += soldTickets;
      totalPaidTickets += paidTickets;
      totalFreeTickets += freeTickets;
      totalCheckedInTickets += checkedInTickets;
      totalMaxSlots += maxSlots;

      return {
        event: ev,
        isPaid: evIsPaid,
        unitPrice,
        soldTickets,
        paidTickets,
        freeTickets,
        checkedInTickets,
        maxSlots,
        grossRevenue,
        platformFee,
        netRevenue,
        feePercent,
        checkInRate,
        fillRate,
      };
    });

    const overallCheckInRate =
      totalTickets > 0 ? Math.round((totalCheckedInTickets / totalTickets) * 100) : 0;

    const chartData = eventRows.slice(0, 8).map((row) => ({
      name:
        row.event.title.length > 16
          ? `${row.event.title.slice(0, 16)}…`
          : row.event.title,
      grossRevenue: row.grossRevenue,
      netRevenue: row.netRevenue,
      soldTickets: row.soldTickets,
      checkedInTickets: row.checkedInTickets,
    }));

    return {
      totalRevenue,
      totalPlatformFee,
      totalNetRevenue,
      totalTickets,
      totalPaidTickets,
      totalFreeTickets,
      totalCheckedInTickets,
      totalMaxSlots,
      overallCheckInRate,
      eventRows,
      chartData,
    };
  }, [approvedMyEvents, regCountsAvailable, regMetricsByEvent, regCountsByEvent]);

  const managedEvent = useMemo(() => {
    if (!managingEventId) return null;
    return approvedMyEvents.find((e) => e.id === managingEventId) || null;
  }, [approvedMyEvents, managingEventId]);

  function openOrganizerManageEvent(
    ev: EventItem,
    initialTab: OrganizerManageSubTab = 'checkin'
  ) {
    if (!isEventOwnedByUser(ev, currentUser) || !isApprovedOrganizerEvent(ev)) {
      onNotify(
        'Bạn chỉ có thể quản lý các sự kiện do chính mình tạo và đã được Admin duyệt.',
        'error'
      );
      return;
    }
    setManagingInitialTab(initialTab);
    setManagingEventId(ev.id);
    setShowCreateRequestForm(false);
    setEditingRequestId(null);
    setMyEventsTab('managing');
    onNavigatePage('tickets', 'managing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const requestStats = useMemo(() => {
    return {
      total: myRequests.length,
      pending: myRequests.filter((e) => e.planningStatus === 'pending_review').length,
      planning: myRequests.filter((e) => e.planningStatus === 'planning').length,
      confirmed: myRequests.filter((e) => e.planningStatus === 'confirmed').length,
    };
  }, [myRequests]);

  const organizerTicketStats = useMemo(() => {
    let totalRevenue = 0;
    let totalPlatformFee = 0;
    let totalNetRevenue = 0;
    let totalTicketsSold = 0;
    let freeTicketsCount = 0;
    let paidTicketsCount = 0;
    let freeEventsCount = 0;
    let paidEventsCount = 0;

    const eventBreakdown = myRequests.map((ev) => {
      const evIsPaid = isEventPaid(ev);
      const unitPrice = evIsPaid ? Math.max(0, Math.round(Number(ev.ticketPrice || 0))) : 0;
      const liveMetrics =
        regCountsAvailable && regMetricsByEvent ? regMetricsByEvent[ev.id] : undefined;
      const fallbackSold =
        regCountsAvailable && regCountsByEvent
          ? regCountsByEvent[ev.id] ?? 0
          : Math.max(0, Number(ev.registeredCount || 0));

      const soldTickets = liveMetrics ? liveMetrics.totalTickets : fallbackSold;
      const paidTickets = liveMetrics
        ? liveMetrics.paidTickets
        : evIsPaid
        ? soldTickets
        : 0;
      const freeTickets = liveMetrics
        ? liveMetrics.freeTickets
        : evIsPaid
        ? 0
        : soldTickets;
      const grossRevenue =
        liveMetrics && liveMetrics.grossRevenue > 0
          ? liveMetrics.grossRevenue
          : evIsPaid
          ? paidTickets * unitPrice
          : 0;

      const feePercent = evIsPaid
        ? Number.isFinite(Number(ev.platformFeePercent))
          ? Number(ev.platformFeePercent)
          : PLATFORM_SERVICE_FEE_PERCENT
        : 0;
      const platformFee =
        grossRevenue > 0 ? Math.round((grossRevenue * feePercent) / 100) : 0;
      const netRevenue = Math.max(0, grossRevenue - platformFee);

      totalRevenue += grossRevenue;
      totalPlatformFee += platformFee;
      totalNetRevenue += netRevenue;
      totalTicketsSold += soldTickets;
      freeTicketsCount += freeTickets;
      paidTicketsCount += paidTickets;
      if (evIsPaid) paidEventsCount += 1;
      else freeEventsCount += 1;

      return {
        event: ev,
        isPaid: evIsPaid,
        unitPrice,
        soldTickets,
        paidTickets,
        freeTickets,
        maxSlots: Math.max(0, Number(ev.maxSlots || 0)),
        grossRevenue,
        platformFee,
        netRevenue,
        feePercent,
      };
    });

    return {
      totalRevenue,
      totalPlatformFee,
      totalNetRevenue,
      totalTicketsSold,
      freeTicketsCount,
      paidTicketsCount,
      freeEventsCount,
      paidEventsCount,
      eventBreakdown,
    };
  }, [myRequests, regCountsAvailable, regMetricsByEvent, regCountsByEvent]);

  const filteredOrganizerBreakdown = useMemo(() => {
    if (organizerRevFilter === 'paid') {
      return organizerTicketStats.eventBreakdown.filter((r) => r.isPaid || r.paidTickets > 0);
    }
    if (organizerRevFilter === 'free') {
      return organizerTicketStats.eventBreakdown.filter((r) => !r.isPaid || r.freeTickets > 0);
    }
    return organizerTicketStats.eventBreakdown;
  }, [organizerTicketStats.eventBreakdown, organizerRevFilter]);

  useEffect(() => {
    if (!currentUser?.uid) {
      setSeenRequestUpdates({});
      return;
    }
    try {
      const raw = window.localStorage.getItem(`ef_seen_req_updates_${currentUser.uid}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, string>;
        setSeenRequestUpdates(parsed && typeof parsed === 'object' ? parsed : {});
      } else {
        setSeenRequestUpdates({});
      }
    } catch {
      setSeenRequestUpdates({});
    }
  }, [currentUser?.uid]);

  const unreadRequestIds = useMemo(() => {
    const ids = new Set<string>();
    if (!currentUser || currentUser.role === 'admin') return ids;
    for (const ev of myRequests) {
      const fp = getRequestUpdateFingerprint(ev);
      if (fp && seenRequestUpdates[ev.id] !== fp) {
        ids.add(ev.id);
      }
    }
    return ids;
  }, [currentUser, myRequests, seenRequestUpdates]);

  const hasUnreadRequestUpdates = unreadRequestIds.size > 0;

  useEffect(() => {
    if (
      !currentUser?.uid ||
      currentUser.role === 'admin' ||
      activePage !== 'tickets' ||
      myEventsTab !== 'requests' ||
      showCreateRequestForm ||
      unreadRequestIds.size === 0
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      setSeenRequestUpdates((prev) => {
        const next = { ...prev };
        for (const ev of myRequests) {
          const fp = getRequestUpdateFingerprint(ev);
          if (fp) {
            next[ev.id] = fp;
          }
        }
        try {
          window.localStorage.setItem(
            `ef_seen_req_updates_${currentUser.uid}`,
            JSON.stringify(next)
          );
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [
    currentUser?.uid,
    currentUser?.role,
    activePage,
    myEventsTab,
    showCreateRequestForm,
    unreadRequestIds.size,
    myRequests,
  ]);

  const activeRegistrationMap = useMemo(() => {
    const map = new Map<string, RegistrationItem>();
    for (const r of myRegistrations) {
      if (r.status !== 'cancelled') {
        map.set(r.eventId, r);
      }
    }
    return map;
  }, [myRegistrations]);

  function getLiveRegisteredCount(ev: EventItem): number {
    if (regCountsAvailable && regCountsByEvent) {
      return regCountsByEvent[ev.id] ?? 0;
    }
    return ev.registeredCount || 0;
  }

  const heroMetrics = useMemo(() => {
    const totalEvents = publicEvents.length;
    const totalRegistrations = publicEvents.reduce(
      (acc, ev) =>
        acc +
        (regCountsAvailable && regCountsByEvent
          ? regCountsByEvent[ev.id] ?? 0
          : ev.registeredCount || 0),
      0
    );
    const activeEvents = publicEvents.filter(
      (ev) => ev.status !== 'cancelled' && ev.maxSlots > 0
    );
    const avgFillRate =
      activeEvents.length > 0
        ? Math.round(
            activeEvents.reduce((acc, ev) => {
              const count =
                regCountsAvailable && regCountsByEvent
                  ? regCountsByEvent[ev.id] ?? 0
                  : ev.registeredCount || 0;
              return acc + Math.min(100, (count / ev.maxSlots) * 100);
            }, 0) / activeEvents.length
          )
        : 0;

    return {
      totalEvents,
      totalRegistrations,
      avgFillRate,
    };
  }, [publicEvents, regCountsAvailable, regCountsByEvent]);

  const featuredEvent = useMemo(() => {
    if (
      statusFilter !== 'all' ||
      categoryFilter !== 'all' ||
      timeFilter !== 'all' ||
      priceFilter !== 'all' ||
      onlyAvailableToggle ||
      searchQuery.trim() !== ''
    ) {
      return null;
    }
    return (
      publicEvents.find((e) => e.featured && e.status !== 'cancelled') ||
      publicEvents.find((e) => e.status === 'ongoing') ||
      null
    );
  }, [
    publicEvents,
    statusFilter,
    categoryFilter,
    timeFilter,
    priceFilter,
    onlyAvailableToggle,
    searchQuery,
  ]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return publicEvents.filter((ev) => {
      if (statusFilter !== 'all' && ev.status !== statusFilter) return false;
      if (!matchesEventCategoryFilter(ev.category, categoryFilter)) return false;
      if (!matchesEventTimeFilter(ev.startTime, timeFilter)) return false;
      const evPaid = isEventPaid(ev);
      if (priceFilter === 'free' && evPaid) return false;
      if (priceFilter === 'paid' && !evPaid) return false;
      if (onlyAvailableToggle) {
        const isOpen = ev.status === 'ongoing' || ev.status === 'upcoming';
        const remaining = Math.max(0, ev.maxSlots - getLiveRegisteredCount(ev));
        if (!isOpen || remaining <= 0) return false;
      }
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.location.toLowerCase().includes(q) ||
        ev.category.toLowerCase().includes(q) ||
        ev.organizer.toLowerCase().includes(q)
      );
    });
  }, [
    publicEvents,
    statusFilter,
    categoryFilter,
    timeFilter,
    priceFilter,
    onlyAvailableToggle,
    searchQuery,
    regCountsAvailable,
    regCountsByEvent,
  ]);

  const unreadNotifications = useMemo(
    () => userNotifications.filter((n) => !n.read),
    [userNotifications]
  );

  const activeUserWaitlist = useMemo(
    () => userWaitlist.filter((w) => w.status === 'waiting' || w.status === 'notified'),
    [userWaitlist]
  );

  function toggleSaveEvent(eventId: string) {
    setSavedEventIds((prev) => {
      const exists = prev.includes(eventId);
      onNotify(exists ? 'Đã bỏ lưu sự kiện.' : 'Đã lưu sự kiện vào danh sách quan tâm.');
      return exists ? prev.filter((id) => id !== eventId) : [...prev, eventId];
    });
  }

  function resetAllFilters() {
    setStatusFilter('all');
    setCategoryFilter('all');
    setTimeFilter('all');
    setPriceFilter('all');
    setOnlyAvailableToggle(false);
    setSearchQuery('');
  }

  function scrollToOpenEvents() {
    document.getElementById('su-kien-dang-mo')?.scrollIntoView({ behavior: 'smooth' });
  }

  function handleHeroCardSelect(matchCategory?: string) {
    if (matchCategory) {
      const matched = publicEvents.find((e) =>
        matchesEventCategoryFilter(e.category, matchCategory)
      );
      if (matched) {
        smoothOpenEventDetail(matched.id);
        return;
      }
      setCategoryFilter(matchCategory);
    }
    scrollToOpenEvents();
  }

  function handleBookOrganization(preset?: PreselectedServiceBooking) {
    const validPreset =
      preset && Array.isArray(preset.serviceKeys) ? preset : undefined;
    if (!currentUser) {
      if (onRequestServiceBooking) {
        onRequestServiceBooking(validPreset);
      } else {
        onOpenAuth('register');
      }
      return;
    }
    if (currentUser.role === 'admin' && onSwitchToAdmin) {
      onSwitchToAdmin();
      return;
    }
    if (validPreset) {
      applyServiceBookingPreset(validPreset);
    } else {
      setBookingPackageLabel(null);
    }
    smoothNavigatePage('tickets', 'requests', true);
    window.setTimeout(() => {
      reqFormContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 220);
  }

  function failRequestValidation(message: string) {
    setReqFormError(message);
    onNotify(message, 'error');
    reqFormContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function resetRequestFormFields() {
    setReqFormError(null);
    setEditingRequestId(null);
    setReqTitle('');
    setReqCategory(EVENT_CATEGORIES[0]);
    setReqCustomCategory('');
    setReqOrganizerName(currentUser?.organization || currentUser?.fullName || '');
    setReqClientName(currentUser?.fullName || '');
    setReqClientPhone(currentUser?.phone || '');
    setReqStartTime(defaultRequestStartDatetime(14, 8));
    setReqEndTime(defaultRequestStartDatetime(14, 17));
    setReqLocation('');
    setReqMaxSlots(100);
    setReqTicketType('free');
    setReqTicketPrice(0);
    setReqTicketTiers([]);
    setReqDescription('');
    setReqBannerUrl('');
    setReqGalleryImages([]);
    setReqCustomServiceName('');
    setBookingPackageLabel(null);
    setReqSelectedServices(createDefaultSelectedServices());
  }

  function openNewRequestForm() {
    resetRequestFormFields();
    setMyEventsTab('requests');
    setShowCreateRequestForm(true);
    window.setTimeout(() => {
      reqFormContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
  }

  function openEditRequestForm(ev: EventItem) {
    if (ev.planningStatus !== 'pending_review' && ev.planningStatus !== 'rejected') {
      onNotify(
        'Yêu cầu đã được Ban quản trị tiếp nhận xử lý nên không thể chỉnh sửa.',
        'error'
      );
      return;
    }

    const rawCat = String(ev.category || '').trim();
    const normalizedCat = normalizeEventCategory(rawCat);
    const isStandard = (STANDARD_EVENT_CATEGORIES as string[]).includes(normalizedCat);

    const nextServices: Record<string, ServiceSelectionItem> = {};
    for (const s of SYSTEM_SERVICE_CATALOG) {
      const matched = ev.requestedServices.find((r) => r.serviceKey === s.key);
      nextServices[s.key] = {
        enabled: Boolean(matched),
        quantityOrScope: matched?.quantityOrScope || '',
        clientNote: matched?.clientNote || '',
      };
    }
    const customSrv = ev.requestedServices.find(
      (r) => r.serviceKey === 'custom' || !SYSTEM_SERVICE_CATALOG.some((c) => c.key === r.serviceKey)
    );

    setReqFormError(null);
    setBookingPackageLabel(null);
    setEditingRequestId(ev.id);
    setReqTitle(ev.title);
    setReqCategory(isStandard ? normalizedCat : 'Khác');
    setReqCustomCategory(isStandard ? '' : rawCat === 'Khác' ? '' : rawCat);
    setReqOrganizerName(ev.organizer || currentUser?.organization || currentUser?.fullName || '');
    setReqClientName(ev.clientName || currentUser?.fullName || '');
    setReqClientPhone(ev.clientPhone || currentUser?.phone || '');
    setReqStartTime(toDatetimeLocalValue(ev.startTime));
    setReqEndTime(toDatetimeLocalValue(ev.endTime));
    setReqLocation(ev.location);
    setReqMaxSlots(ev.maxSlots || 100);
    const evPaid = isEventPaid(ev);
    setReqTicketType(evPaid ? 'paid' : 'free');
    setReqTicketPrice(evPaid ? Math.round(Number(ev.ticketPrice || 0)) : 0);
    setReqTicketTiers(
      evPaid && Array.isArray(ev.ticketTiers) && ev.ticketTiers.length > 0
        ? ev.ticketTiers.map((t) => ({ ...t }))
        : []
    );
    setReqDescription(ev.description);
    setReqBannerUrl(ev.bannerUrl || '');
    setReqGalleryImages(
      ev.galleryImages && ev.galleryImages.length > 0
        ? ev.galleryImages.map((g, idx) => ({
            id: g.id || `gal-${idx}`,
            url: g.url,
            caption: g.caption || '',
          }))
        : []
    );
    setReqSelectedServices(nextServices);
    setReqCustomServiceName(customSrv?.serviceName || '');
    setMyEventsTab('requests');
    setShowCreateRequestForm(true);
    window.setTimeout(() => {
      reqFormContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
  }

  async function handleSubmitEventRequest(e: FormEvent) {
    e.preventDefault();
    if (reqSubmitting) return;
    setReqFormError(null);

    if (!currentUser) {
      onOpenAuth('login');
      return;
    }

    const missingFields: string[] = [];
    if (!reqTitle.trim()) missingFields.push('Tên sự kiện');
    if (!reqStartTime.trim() || !reqEndTime.trim()) missingFields.push('Thời gian tổ chức');
    if (!reqLocation.trim()) missingFields.push('Địa điểm tổ chức');
    if (!reqDescription.trim()) missingFields.push('Mô tả sự kiện');

    if (missingFields.length > 0) {
      failRequestValidation(
        `Vui lòng điền đầy đủ thông tin bắt buộc: ${missingFields.join(', ')}.`
      );
      return;
    }

    if (!reqOrganizerName.trim()) {
      failRequestValidation('Vui lòng nhập đơn vị hoặc người đứng tên tổ chức.');
      return;
    }

    if (!reqClientName.trim()) {
      failRequestValidation('Vui lòng nhập họ tên người liên hệ cho yêu cầu tổ chức.');
      return;
    }

    const startMs = new Date(reqStartTime).getTime();
    const endMs = new Date(reqEndTime).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
      failRequestValidation('Thời gian bắt đầu hoặc kết thúc chưa hợp lệ.');
      return;
    }
    if (endMs <= startMs) {
      failRequestValidation('Thời gian kết thúc phải sau thời gian bắt đầu sự kiện.');
      return;
    }

    if (reqCategory === 'Khác' && !reqCustomCategory.trim()) {
      failRequestValidation(
        'Vui lòng nhập tên loại hình sự kiện cụ thể khi chọn mục "Khác".'
      );
      return;
    }

    const resolvedCategory =
      reqCategory === 'Khác'
        ? reqCustomCategory.trim()
        : reqCategory || EVENT_CATEGORIES[0];

    const hasMultiTiers = reqTicketType === 'paid' && reqTicketTiers.length > 0;
    let safeMaxSlots = Number(reqMaxSlots);
    let resolvedUnitPrice = Number(reqTicketPrice);
    let normalizedTiers: TicketTier[] = [];

    if (hasMultiTiers) {
      for (let i = 0; i < reqTicketTiers.length; i += 1) {
        const tier = reqTicketTiers[i];
        if (!tier.name.trim()) {
          failRequestValidation(`Vui lòng nhập tên cho hạng vé #${i + 1}.`);
          return;
        }
        if (!Number.isFinite(Number(tier.price)) || Number(tier.price) < 1000) {
          failRequestValidation(
            `Giá vé hạng "${tier.name}" phải tối thiểu 1.000đ.`
          );
          return;
        }
        if (!Number.isFinite(Number(tier.maxSlots)) || Number(tier.maxSlots) < 1) {
          failRequestValidation(
            `Số lượng vé tối đa cho hạng "${tier.name}" phải ít nhất là 1.`
          );
          return;
        }
      }
      normalizedTiers = reqTicketTiers.map((t, idx) => ({
        id: t.id || `tier-${Date.now()}-${idx}`,
        name: t.name.trim(),
        price: Math.round(Number(t.price)),
        maxSlots: Math.round(Number(t.maxSlots)),
        soldCount: Math.max(0, Math.round(Number(t.soldCount || 0))),
        description: (t.description || '').trim(),
        ...(t.saleStartTime ? { saleStartTime: t.saleStartTime } : {}),
        ...(t.saleEndTime ? { saleEndTime: t.saleEndTime } : {}),
      }));
      safeMaxSlots = normalizedTiers.reduce((acc, t) => acc + t.maxSlots, 0);
      resolvedUnitPrice = Math.min(...normalizedTiers.map((t) => t.price));
    }

    if (!Number.isFinite(safeMaxSlots) || safeMaxSlots < 10) {
      failRequestValidation('Tổng quy mô vé / chỗ tối đa cần tối thiểu 10 người.');
      return;
    }

    if (
      reqTicketType === 'paid' &&
      !hasMultiTiers &&
      (!Number.isFinite(resolvedUnitPrice) || resolvedUnitPrice < 1000)
    ) {
      failRequestValidation('Vui lòng nhập giá vé tối thiểu 1.000đ cho sự kiện có phí.');
      return;
    }

    const pricingBreakdown = calculateTicketFeeBreakdown(
      reqTicketType,
      resolvedUnitPrice,
      Math.round(safeMaxSlots)
    );

    const servicesPayload: EventServiceRequest[] = SYSTEM_SERVICE_CATALOG.filter(
      (s) => reqSelectedServices[s.key]?.enabled
    ).map((s, idx) => ({
      id: `srv-${Date.now()}-${idx}`,
      serviceKey: s.key,
      serviceName: s.name,
      quantityOrScope: (reqSelectedServices[s.key]?.quantityOrScope ?? '').trim(),
      clientNote: (reqSelectedServices[s.key]?.clientNote ?? '').trim(),
      adminNote: '',
      status: 'pending',
    }));

    if (reqCustomServiceName.trim()) {
      servicesPayload.push({
        id: `srv-custom-${Date.now()}`,
        serviceKey: 'custom',
        serviceName: reqCustomServiceName.trim(),
        quantityOrScope: '',
        clientNote: '',
        adminNote: '',
        status: 'pending',
      });
    }

    if (servicesPayload.length === 0) {
      failRequestValidation(
        'Vui lòng chọn ít nhất 1 dịch vụ đi kèm hoặc chọn nhanh một Combo ở phía trên.'
      );
      return;
    }

    const requestPayload = {
      title: reqTitle.trim(),
      category: resolvedCategory,
      startTime: reqStartTime,
      endTime: reqEndTime,
      location: reqLocation.trim(),
      maxSlots: Math.round(safeMaxSlots),
      ticketType: reqTicketType,
      ticketPrice: reqTicketType === 'paid' ? pricingBreakdown.ticketPrice : 0,
      platformFeePercent: pricingBreakdown.feePercent,
      platformFeeAmount: pricingBreakdown.feeAmountPerTicket,
      ticketTiers: hasMultiTiers ? normalizedTiers : [],
      description: reqDescription.trim(),
      bannerUrl: reqBannerUrl.trim(),
      galleryImages: reqGalleryImages,
      organizerName:
        reqOrganizerName.trim() ||
        reqClientName.trim() ||
        currentUser.fullName ||
        'Thành viên EventFlow',
      clientUserId: currentUser.uid || '',
      clientName:
        reqClientName.trim() || (currentUser.fullName ?? '').trim() || 'Thành viên EventFlow',
      clientEmail: (currentUser.email ?? '').trim(),
      clientPhone: reqClientPhone.trim(),
      requestedServices: servicesPayload,
    };

    setReqSubmitting(true);
    try {
      if (editingRequestId) {
        await updatePendingOrganizerEventRequest(
          editingRequestId,
          currentUser.uid,
          requestPayload
        );
        onNotify('Đã cập nhật yêu cầu tổ chức sự kiện thành công trên Cloud Firestore.');
      } else {
        await createOrganizerEventRequest(requestPayload);
        onNotify(
          'Đã gửi yêu cầu tổ chức sự kiện thành công lên Cloud Firestore. Ban quản trị sẽ xem xét và phản hồi sớm.'
        );
      }

      resetRequestFormFields();
      setShowCreateRequestForm(false);
      setMyEventsTab('requests');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không thể xử lý yêu cầu tổ chức sự kiện.';
      setReqFormError(msg);
      onNotify(msg, 'error');
    } finally {
      setReqSubmitting(false);
    }
  }

  async function handleConfirmCancelRequest() {
    if (!currentUser || !confirmCancelRequest || cancellingRequestId) return;
    setCancellingRequestId(confirmCancelRequest.id);
    try {
      await cancelPendingOrganizerEventRequest(
        confirmCancelRequest.id,
        currentUser.uid,
        currentUser.email
      );
      onNotify(`Đã hủy yêu cầu "${confirmCancelRequest.title}" khỏi Cloud Firestore.`);
      setConfirmCancelRequest(null);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Không thể hủy yêu cầu tổ chức sự kiện.',
        'error'
      );
    } finally {
      setCancellingRequestId(null);
    }
  }

  async function handleConfirmCancelTicket() {
    if (!confirmCancelTicketReg || cancellingRegId) return;
    setCancellingRegId(confirmCancelTicketReg.id);
    try {
      await updateRegistrationStatus(confirmCancelTicketReg, 'cancelled');
      onNotify(
        `Đã hủy đăng ký ${confirmCancelTicketReg.ticketCode} và hoàn trả chỗ trống lên Firestore.`
      );
      setConfirmCancelTicketReg(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể hủy đăng ký.', 'error');
    } finally {
      setCancellingRegId(null);
    }
  }

  async function handleCopyRegId(regId: string) {
    try {
      await navigator.clipboard.writeText(regId);
      setCopiedRegId(regId);
      onNotify(`Đã sao chép mã đăng ký ${regId}.`);
      window.setTimeout(() => {
        setCopiedRegId((prev) => (prev === regId ? null : prev));
      }, 2000);
    } catch {
      onNotify('Không thể sao chép tự động, vui lòng bôi đen mã.', 'error');
    }
  }

  async function handleSubmitTicketFeedback(e: FormEvent) {
    e.preventDefault();
    if (sendingFeedback || !currentUser || !feedbackReg || !ratingComment.trim()) return;
    setSendingFeedback(true);
    try {
      await submitFeedback({
        eventId: feedbackReg.eventId,
        eventTitle: feedbackReg.eventTitle,
        userId: currentUser.uid,
        userName: currentUser.fullName,
        rating: ratingValue,
        comment: ratingComment,
      });
      onNotify('Đã gửi đánh giá của bạn lên Firestore.');
      setFeedbackReg(null);
      setRatingComment('');
      setRatingValue(5);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Không thể gửi đánh giá.',
        'error'
      );
    } finally {
      setSendingFeedback(false);
    }
  }

  const activeNavKey = (
    activePage === 'event_detail' ? 'discover' : activePage
  ) as (typeof NAV_TAB_ORDER)[number];
  const navDirection = useTabDirection(activeNavKey, NAV_TAB_ORDER);
  const myEventsDirection = useTabDirection(myEventsTab, MY_EVENTS_TAB_ORDER);

  const {
    containerRef: navContainerRef,
    setItemRef: setNavItemRef,
    rect: navPillRect,
  } = useSlidingIndicator(
    activeNavKey,
    `${Boolean(currentUser)}-${myRegistrations.length}-${myRequests.length}`
  );

  const {
    containerRef: myEventsTabRef,
    setItemRef: setMyEventsTabRef,
    rect: myEventsTabPill,
  } = useSlidingIndicator(
    myEventsTab,
    `${activePage}-${myRegistrations.length}-${myRequests.length}-${approvedMyEvents.length}-${Boolean(currentUser)}`
  );

  const {
    containerRef: discoverCatRef,
    setItemRef: setDiscoverCatRef,
    rect: discoverCatPill,
  } = useSlidingIndicator(categoryFilter, activePage);

  const navButtonClass = (isActive: boolean) =>
    `relative z-10 px-3.5 py-1.5 rounded-full transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
      isActive
        ? 'text-white dark:text-slate-950 font-semibold'
        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
    }`;

  const pageTransitionKey =
    activePage === 'event_detail' ? `event-${selectedEventId || ''}` : activePage;

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-transparent flex flex-col">
      {/* Multi-Page Frosted Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-slate-950/85 backdrop-blur-md border-b border-slate-200/70 dark:border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-6">
          {/* Zone 1: Brand */}
          <button
            type="button"
            onClick={() => smoothNavigatePage('discover')}
            className="inline-flex items-center whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-90"
          >
            <BrandLogo size={32} />
          </button>

          {/* Zone 2: Multi-page Navigation Links with Sliding Active Indicator Pill */}
          <nav className="hidden md:flex items-center gap-1.5 text-[13px] font-medium">
            <div
              ref={navContainerRef}
              role="tablist"
              aria-label="Điều hướng chính"
              className="relative flex items-center gap-1"
            >
              <span
                aria-hidden="true"
                className="ef-sliding-pill pointer-events-none absolute top-0 left-0 rounded-full bg-slate-900 dark:bg-white shadow-xs transition-[transform,width,opacity] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  width: `${navPillRect.width}px`,
                  height: `${navPillRect.height}px`,
                  transform: `translate3d(${navPillRect.x}px, ${navPillRect.y}px, 0)`,
                  opacity: navPillRect.ready ? 1 : 0,
                }}
              />
              <button
                ref={setNavItemRef('discover')}
                type="button"
                role="tab"
                aria-selected={activeNavKey === 'discover'}
                onClick={() => smoothNavigatePage('discover')}
                className={navButtonClass(activeNavKey === 'discover')}
              >
                Khám phá
              </button>
              <button
                ref={setNavItemRef('services')}
                type="button"
                role="tab"
                aria-selected={activeNavKey === 'services'}
                onClick={() => smoothNavigatePage('services')}
                className={navButtonClass(activeNavKey === 'services')}
              >
                Dịch vụ
              </button>
              <button
                ref={setNavItemRef('contact')}
                type="button"
                role="tab"
                aria-selected={activeNavKey === 'contact'}
                onClick={() => smoothNavigatePage('contact')}
                className={navButtonClass(activeNavKey === 'contact')}
              >
                Liên hệ
              </button>
              {currentUser && (
                <button
                  ref={setNavItemRef('tickets')}
                  type="button"
                  role="tab"
                  aria-selected={activeNavKey === 'tickets'}
                  title={
                    hasUnreadRequestUpdates
                      ? `Có ${unreadRequestIds.size} yêu cầu tổ chức vừa được Ban quản trị cập nhật`
                      : undefined
                  }
                  onClick={() => smoothNavigatePage('tickets')}
                  className={`${navButtonClass(activeNavKey === 'tickets')} inline-flex items-center gap-1.5`}
                >
                  <span>Sự kiện của tôi</span>
                  {hasUnreadRequestUpdates && (
                    <span
                      aria-label={`Có ${unreadRequestIds.size} cập nhật mới`}
                      className="w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white/90 animate-pulse"
                    />
                  )}
                </button>
              )}
            </div>
            {onSwitchToAdmin && (
              <button
                type="button"
                onClick={onSwitchToAdmin}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Không gian Quản trị</span>
                {adminBadgeCount > 0 && (
                  <span
                    title={`${adminBadgeCount} yêu cầu / liên hệ cần xử lý`}
                    className="px-1.5 py-0.5 text-[10px] font-bold leading-none bg-rose-500 text-white rounded-full tabular-nums"
                  >
                    {adminBadgeCount > 99 ? '99+' : adminBadgeCount}
                  </span>
                )}
              </button>
            )}
          </nav>

          {/* Zone 3: Theme Controls + Notification Bell + Account / Role & Auth */}
          <div className="hidden md:flex items-center gap-3 shrink-0">
            <ThemeControls
              theme={theme}
              ambientEnabled={ambientEnabled}
              onToggleTheme={onToggleTheme}
              onToggleAmbient={onToggleAmbient}
              variant="navbar"
            />
            {currentUser && (
              <div className="relative">
                <button
                  type="button"
                  aria-label="Thông báo của bạn"
                  onClick={() => setNotificationsOpen((prev) => !prev)}
                  className="relative w-9 h-9 inline-flex items-center justify-center rounded-full text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200/70 dark:border-white/15 cursor-pointer transition-colors"
                >
                  <Bell className="w-4 h-4" />
                  {unreadNotifications.length > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 inline-flex items-center justify-center rounded-full bg-rose-500 text-white text-[10px] font-bold tabular-nums ring-2 ring-white dark:ring-slate-950">
                      {unreadNotifications.length > 9 ? '9+' : unreadNotifications.length}
                    </span>
                  )}
                </button>
                {notificationsOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white dark:bg-slate-900/95 border border-slate-200 dark:border-white/15 shadow-2xl overflow-hidden z-50">
                    <div className="px-4 py-3 border-b border-slate-100 dark:border-white/10 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        Thông báo ({unreadNotifications.length} chưa đọc)
                      </span>
                      {unreadNotifications.length > 0 && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await markAllNotificationsRead(userNotifications);
                            } catch {
                              // silent
                            }
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          <span>Đọc tất cả</span>
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-white/10">
                      {userNotifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                          Chưa có thông báo mới nào.
                        </div>
                      ) : (
                        userNotifications.slice(0, 12).map((n) => (
                          <div
                            key={n.id}
                            className={`p-3.5 space-y-1.5 transition-colors ${
                              !n.read ? 'bg-indigo-50/50 dark:bg-indigo-500/10' : ''
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-bold text-slate-900 dark:text-white">
                                {n.title}
                              </span>
                              {!n.read && (
                                <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0 mt-1" />
                              )}
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                              {n.message}
                            </p>
                            <div className="flex items-center justify-between gap-2 pt-1">
                              <span className="text-[10px] text-slate-400 tabular-nums">
                                {formatShortDateVN(n.createdAt)}
                              </span>
                              <div className="flex items-center gap-2">
                                {n.eventId && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      setNotificationsOpen(false);
                                      if (!n.read) {
                                        markNotificationRead(n.id).catch(() => {});
                                      }
                                      if (n.type === 'event_approved' || n.type === 'event_rejected') {
                                        smoothNavigatePage('tickets', 'requests');
                                      } else {
                                        smoothOpenEventDetail(n.eventId!);
                                      }
                                    }}
                                    className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                                  >
                                    {n.type === 'waitlist_spot_available' ? 'Đặt vé ngay →' : 'Xem chi tiết →'}
                                  </button>
                                )}
                                {!n.read && (
                                  <button
                                    type="button"
                                    onClick={() => markNotificationRead(n.id).catch(() => {})}
                                    className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                                  >
                                    Đã đọc
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
            {currentUser ? (
              <div className="pl-3 border-l border-slate-200/80 dark:border-white/10">
                <AccountMenuDropdown
                  currentUser={currentUser}
                  variant="public"
                  adminBadgeCount={adminBadgeCount}
                  userNotificationDot={hasUnreadRequestUpdates || unreadNotifications.length > 0}
                  onOpenProfileSettings={onOpenProfileSettings}
                  onOpenMyEvents={() => smoothNavigatePage('tickets')}
                  onOpenAdminPortal={onSwitchToAdmin}
                  onLogout={onLogout}
                />
              </div>
            ) : (
              <div className="flex items-center gap-2 pl-3 border-l border-slate-200/80 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="h-8 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white rounded-full hover:bg-slate-100/80 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="ef-btn-tactile inline-flex items-center gap-1.5 h-8 px-4 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-full whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Đăng ký</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="relative md:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 active:scale-[0.97] transition-all cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            {!mobileMenuOpen &&
              (hasUnreadRequestUpdates ||
                unreadNotifications.length > 0 ||
                adminBadgeCount > 0) && (
                <span
                  aria-hidden="true"
                  className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-950"
                />
              )}
          </button>
        </div>
      </header>

      {/* Fixed 3-Part Mobile Navigation Drawer (Header + Scrollable Body + Pinned Footer) */}
      <div
        className={`fixed inset-0 z-50 h-dvh flex justify-end md:hidden transition-opacity duration-200 ease-out motion-reduce:transition-none ${
          mobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden={!mobileMenuOpen}
      >
        <div
          className="absolute inset-0 bg-slate-950/65 backdrop-blur-xs"
          onClick={() => setMobileMenuOpen(false)}
        />
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Menu điều hướng di động"
          className={`relative z-10 h-dvh w-full max-w-[340px] bg-white/98 dark:bg-slate-950/95 backdrop-blur-md border-l border-slate-200 dark:border-white/15 shadow-2xl flex flex-col overflow-hidden transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            mobileMenuOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          {/* 1. Header (Fixed Top: Logo + Close X + Compact User Card) */}
          <div className="shrink-0 border-b border-slate-200/80 dark:border-white/10">
            <div className="h-14 px-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => smoothNavigatePage('discover')}
                className="inline-flex items-center cursor-pointer hover:opacity-90 transition-opacity"
              >
                <BrandLogo size={32} />
              </button>
              <button
                type="button"
                aria-label="Đóng menu điều hướng"
                onClick={() => setMobileMenuOpen(false)}
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {currentUser && (
              <div className="px-3.5 pb-3">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenProfileSettings();
                  }}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/90 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                >
                  <div
                    className={`w-9 h-9 rounded-lg border text-sm font-bold flex items-center justify-center shrink-0 ${
                      currentUser.role === 'admin'
                        ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-400/30 text-indigo-700 dark:text-indigo-300'
                        : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-white/15 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {currentUser.fullName.trim().charAt(0).toUpperCase() || 'U'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {currentUser.fullName}
                      </span>
                      <span
                        className={`shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold rounded-full ${
                          currentUser.role === 'admin'
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-200/80 dark:bg-white/15 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {currentUser.role === 'admin' && <ShieldCheck className="w-2.5 h-2.5" />}
                        <span>
                          {currentUser.role === 'admin'
                            ? 'Quản trị'
                            : getUserRoleMeta(currentUser.role).displayLabel}
                        </span>
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {currentUser.email}
                    </div>
                  </div>
                  <Settings className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
                </button>
              </div>
            )}
          </div>

          {/* 2. Body (Scrollable Compact Navigation Links) */}
          <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-2.5 space-y-3">
            <nav className="space-y-1">
              <div className="px-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Điều hướng
              </div>
              <button
                type="button"
                onClick={() => smoothNavigatePage('discover')}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm transition-colors cursor-pointer ${
                  activePage === 'discover' || activePage === 'event_detail'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-semibold'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 font-medium'
                }`}
              >
                <span>Khám phá sự kiện</span>
                <ArrowRight className="w-4 h-4 opacity-60" />
              </button>
              <button
                type="button"
                onClick={() => smoothNavigatePage('services')}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm transition-colors cursor-pointer ${
                  activePage === 'services'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-semibold'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 font-medium'
                }`}
              >
                <span>Dịch vụ tổ chức sự kiện</span>
                <ArrowRight className="w-4 h-4 opacity-60" />
              </button>
              <button
                type="button"
                onClick={() => smoothNavigatePage('contact')}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm transition-colors cursor-pointer ${
                  activePage === 'contact'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-semibold'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 font-medium'
                }`}
              >
                <span>Liên hệ Ban quản trị</span>
                <ArrowRight className="w-4 h-4 opacity-60" />
              </button>
              {currentUser && (
                <button
                  type="button"
                  onClick={() => smoothNavigatePage('tickets')}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm transition-colors cursor-pointer ${
                    activePage === 'tickets'
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-semibold'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 font-medium'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <span>Sự kiện của tôi</span>
                    {hasUnreadRequestUpdates && (
                      <span
                        title="Có cập nhật mới từ Ban quản trị"
                        className="w-2 h-2 rounded-full bg-rose-500"
                      />
                    )}
                  </span>
                  <span
                    className={`text-xs font-bold px-2 py-0.5 rounded-full tabular-nums ${
                      activePage === 'tickets'
                        ? 'bg-white/20 dark:bg-slate-900/15 text-white dark:text-slate-950'
                        : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {myRegistrations.length + myRequests.length}
                  </span>
                </button>
              )}

              {currentUser && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenProfileSettings();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Settings className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                    <span>Cài đặt tài khoản</span>
                  </span>
                  <ArrowRight className="w-4 h-4 opacity-60" />
                </button>
              )}

              {onSwitchToAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onSwitchToAdmin();
                  }}
                  className="w-full mt-1.5 flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-semibold text-indigo-700 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/80 dark:border-indigo-400/30 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Không gian Quản trị viên</span>
                  </span>
                  <span className="inline-flex items-center gap-2">
                    {adminBadgeCount > 0 && (
                      <span className="px-2 py-0.5 text-[11px] font-bold bg-rose-500 text-white rounded-full tabular-nums">
                        {adminBadgeCount > 99 ? '99+' : adminBadgeCount}
                      </span>
                    )}
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </button>
              )}
            </nav>

            <div className="pt-2 border-t border-slate-100 dark:border-white/10">
              <ThemeControls
                theme={theme}
                ambientEnabled={ambientEnabled}
                onToggleTheme={onToggleTheme}
                onToggleAmbient={onToggleAmbient}
                variant="drawer"
              />
            </div>
          </div>

          {/* 3. Pinned Bottom Footer (Always Visible Without Scrolling) */}
          <div className="mt-auto border-t border-slate-200/80 dark:border-white/10 shrink-0 p-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-slate-50/90 dark:bg-slate-900/90">
            {currentUser ? (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onLogout();
                }}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 active:scale-[0.98] shadow-sm shadow-rose-500/20 transition-all cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Đăng xuất</span>
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth('login');
                  }}
                  className="min-h-[44px] px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth('register');
                  }}
                  className="min-h-[44px] px-3 py-2.5 rounded-xl text-sm font-semibold text-white dark:text-slate-950 bg-slate-950 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Đăng ký
                </button>
              </div>
            )}
          </div>
        </aside>
      </div>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8">
        {permissionWarning && currentUser && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-amber-200 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-500/15 px-4 py-3 text-sm text-amber-900 dark:text-amber-200"
          >
            <span className="font-semibold">Lưu ý phân quyền Cloud Firestore: </span>
            <span>
              Không thể đọc một số dữ liệu ({permissionWarning}). Vui lòng kiểm tra Firestore Rules
              của dự án quan-ly-su-kien-86a89.
            </span>
          </div>
        )}

        {/* Smooth Multi-View Directional Transition Wrapper */}
        <div
          className={`transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
            isTransitioningOut
              ? 'opacity-0 scale-[0.985] pointer-events-none'
              : 'opacity-100'
          }`}
        >
          <DirectionalTabPanel
            activeKey={pageTransitionKey}
            direction={activePage === 'event_detail' ? 'none' : navDirection}
          >
            {activePage === 'services' && (
              <ServicesPage
                publicContact={publicContact}
                onBookOrganization={handleBookOrganization}
                onGoContact={() => smoothNavigatePage('contact')}
              />
            )}

            {activePage === 'contact' && (
              <ContactPage
                currentUser={currentUser}
                publicContact={publicContact}
                onGoServices={() => smoothNavigatePage('services')}
                onBookOrganization={() => handleBookOrganization()}
                onNotify={onNotify}
              />
            )}

            {activePage === 'event_detail' && (
              eventsLoading && !activeDetailEvent ? (
                <div className="bg-white dark:bg-slate-900/88 border border-slate-200/80 dark:border-white/15 rounded-2xl overflow-hidden">
                  <div className="aspect-[16/6] ef-skeleton-shimmer" />
                  <div className="p-8 space-y-4">
                    <div className="h-7 w-2/3 ef-skeleton-shimmer rounded-lg" />
                    <div className="h-4 w-1/2 ef-skeleton-shimmer rounded" />
                    <div className="h-28 w-full ef-skeleton-shimmer rounded-xl" />
                  </div>
                </div>
              ) : activeDetailEvent ? (
                <EventDetailPage
                  event={activeDetailEvent}
                  liveRegisteredCount={getLiveRegisteredCount(activeDetailEvent)}
                  currentUser={currentUser}
                  existingRegistration={activeRegistrationMap.get(activeDetailEvent.id)}
                  feedbacks={feedbacks}
                  isSaved={savedEventIds.includes(activeDetailEvent.id)}
                  onToggleSave={toggleSaveEvent}
                  onBack={() => smoothNavigatePage('discover')}
                  onRequireAuth={() => onOpenAuth('login')}
                  onViewMyTickets={() => smoothNavigatePage('tickets', 'registered')}
                  onNotify={onNotify}
                />
              ) : (
                <div className="bg-white dark:bg-slate-900/88 border border-slate-200/80 dark:border-white/15 rounded-2xl p-12 text-center">
                  <Calendar className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                  <h1 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
                    Không tìm thấy sự kiện
                  </h1>
                  <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                    Sự kiện bạn chọn có thể đã bị xóa hoặc không còn hiển thị công khai.
                  </p>
                  <button
                    type="button"
                    onClick={() => smoothNavigatePage('discover')}
                    className="mt-5 px-5 py-2.5 text-sm font-semibold text-white dark:text-slate-950 bg-slate-950 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 rounded-full cursor-pointer transition-colors"
                  >
                    Quay lại trang Khám phá
                  </button>
                </div>
              )
            )}

            {activePage === 'discover' && (
              <div className="space-y-10">
                {/* Luma-Style Infinity Floating Hero */}
                <LumaFloatingHero
                  publicEvents={publicEvents}
                  onCreateFirstEvent={() => handleBookOrganization()}
                  onExploreEvents={scrollToOpenEvents}
                  onSelectCard={handleHeroCardSelect}
                />

                {/* Live Search, Filters & Sync Metrics Strip */}
                <section className="bg-white dark:bg-slate-900/88 border border-slate-200/80 dark:border-white/15 rounded-2xl p-4 sm:p-5 space-y-4">
                  <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
                    <div className="relative flex-1 min-w-0">
                      <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Tìm kiếm sự kiện theo tên, địa điểm, đơn vị tổ chức..."
                        className="w-full h-10 pl-10 pr-3.5 text-sm bg-slate-50/70 dark:bg-slate-950/70 border border-slate-200/80 dark:border-white/15 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:border-slate-900 dark:focus:border-indigo-400 transition-colors"
                      />
                    </div>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                      <select
                        aria-label="Lọc theo danh mục"
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        className="h-10 px-3 text-sm font-medium bg-slate-50/70 dark:bg-slate-950/70 border border-slate-200/80 dark:border-white/15 rounded-xl text-slate-700 dark:text-slate-200 focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:border-slate-900 dark:focus:border-indigo-400 cursor-pointer transition-colors"
                      >
                        <option value="all">Tất cả danh mục</option>
                        {EVENT_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Lọc theo trạng thái"
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value as 'all' | EventStatus)}
                        className="h-10 px-3 text-sm font-medium bg-slate-50/70 dark:bg-slate-950/70 border border-slate-200/80 dark:border-white/15 rounded-xl text-slate-700 dark:text-slate-200 focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:border-slate-900 dark:focus:border-indigo-400 cursor-pointer transition-colors"
                      >
                        <option value="all">Tất cả trạng thái</option>
                        <option value="ongoing">Mở đăng ký</option>
                        <option value="upcoming">Sắp diễn ra</option>
                        <option value="paused">Tạm đóng</option>
                        <option value="completed">Đã kết thúc</option>
                      </select>
                      {(searchQuery ||
                        categoryFilter !== 'all' ||
                        statusFilter !== 'all' ||
                        timeFilter !== 'all' ||
                        priceFilter !== 'all' ||
                        onlyAvailableToggle) && (
                        <button
                          type="button"
                          onClick={resetAllFilters}
                          className="h-10 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Xóa lọc
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Quick Filter Chips: Time + Price + Only Available */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100 dark:border-white/10">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'all', label: 'Mọi thời điểm' },
                          { id: 'today', label: 'Hôm nay' },
                          { id: 'week', label: 'Tuần này' },
                          { id: 'month', label: 'Tháng này' },
                        ] as { id: DiscoverTimeFilter; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setTimeFilter(opt.id)}
                          className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                            timeFilter === opt.id
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : 'bg-slate-50 dark:bg-slate-950/70 border-slate-200/80 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:border-indigo-400/50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                      <span className="mx-1 h-4 w-px bg-slate-200 dark:bg-white/15 hidden sm:inline-block" />
                      {(
                        [
                          { id: 'all', label: 'Tất cả giá' },
                          { id: 'free', label: 'Miễn phí' },
                          { id: 'paid', label: 'Có phí' },
                        ] as { id: DiscoverPriceFilter; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setPriceFilter(opt.id)}
                          className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                            priceFilter === opt.id
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : 'bg-slate-50 dark:bg-slate-950/70 border-slate-200/80 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:border-indigo-400/50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setOnlyAvailableToggle((prev) => !prev)}
                      className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                        onlyAvailableToggle
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-slate-50 dark:bg-slate-950/70 border-slate-200/80 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:border-emerald-400/50'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          onlyAvailableToggle ? 'bg-white' : 'bg-emerald-500'
                        }`}
                      />
                      <span>Chỉ hiện sự kiện còn vé</span>
                    </button>
                  </div>

                  {/* Subtle Live Firestore Telemetry Strip */}
                  <div className="pt-3 border-t border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <div className="flex flex-wrap items-center gap-4 sm:gap-6 tabular-nums">
                      <span>
                        Sự kiện công khai:{' '}
                        <strong className="text-slate-900 dark:text-white">
                          <AnimatedNumber value={heroMetrics.totalEvents} />
                        </strong>
                      </span>
                      <span>
                        Lượt đăng ký:{' '}
                        <strong className="text-slate-900 dark:text-white">
                          <AnimatedNumber value={heroMetrics.totalRegistrations} />
                        </strong>
                      </span>
                      <span>
                        Tỷ lệ lấp đầy:{' '}
                        <strong className="text-rose-600 dark:text-rose-400">
                          <AnimatedNumber value={heroMetrics.avgFillRate} suffix="%" />
                        </strong>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      {currentUser && currentUser.role !== 'admin' && (
                        <button
                          type="button"
                          onClick={() => smoothNavigatePage('tickets', 'requests', true)}
                          className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Tạo yêu cầu tổ chức sự kiện</span>
                        </button>
                      )}
                      {onSwitchToAdmin && (
                        <button
                          type="button"
                          onClick={onSwitchToAdmin}
                          className="inline-flex items-center gap-1 font-semibold text-indigo-700 dark:text-indigo-300 hover:text-indigo-800 dark:hover:text-indigo-200 cursor-pointer"
                        >
                          <span>Mở Không gian Quản trị →</span>
                        </button>
                      )}
                    </div>
                  </div>
                </section>

                {/* Featured Event Spotlight */}
                {!eventsLoading && featuredEvent && (() => {
                  const featuredRegistered = getLiveRegisteredCount(featuredEvent);
                  const featuredRemaining = Math.max(0, featuredEvent.maxSlots - featuredRegistered);
                  const featuredIsFull =
                    featuredRemaining === 0 &&
                    (featuredEvent.status === 'ongoing' || featuredEvent.status === 'upcoming');
                  const featuredFillPercent = Math.min(
                    100,
                    Math.round((featuredRegistered / Math.max(1, featuredEvent.maxSlots)) * 100)
                  );
                  const featuredMeta =
                    EVENT_STATUS_META[featuredEvent.status] || EVENT_STATUS_META.upcoming;
                  const featuredPriceInfo = getEventDisplayPriceInfo(featuredEvent);

                  return (
                  <RevealBlock>
                    <section className="space-y-3">
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">
                        Sự kiện công khai tiêu biểu
                      </h2>
                      <article
                        onClick={() => smoothOpenEventDetail(featuredEvent.id)}
                        className="group ef-card-sheen bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-white/15 rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-indigo-300 dark:hover:border-indigo-400/50 hover:shadow-[0_20px_42px_-16px_rgba(15,23,42,0.16)] dark:hover:shadow-[0_20px_42px_-16px_rgba(0,0,0,0.65)] cursor-pointer"
                      >
                        <div className="lg:col-span-6 aspect-video lg:aspect-auto bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <EventBanner
                            src={featuredEvent.bannerUrl}
                            alt={featuredEvent.title}
                            category={featuredEvent.category}
                            className="w-full h-full transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
                          />
                        </div>
                        <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-5">
                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 font-semibold border rounded-full ${
                                    getEventCategoryMeta(featuredEvent.category).badgeClass
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      getEventCategoryMeta(featuredEvent.category).dotClass
                                    }`}
                                  />
                                  <span>{featuredEvent.category}</span>
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 font-bold border rounded-full tabular-nums ${
                                    !featuredPriceInfo.isFree
                                      ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-400/30 text-indigo-700 dark:text-indigo-300'
                                      : 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-400/30 text-emerald-700 dark:text-emerald-300'
                                  }`}
                                >
                                  <Ticket className="w-3 h-3" />
                                  <span>{featuredPriceInfo.label}</span>
                                </span>
                              </div>
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-semibold ${
                                  featuredIsFull
                                    ? 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-400/30 text-rose-700 dark:text-rose-300'
                                    : `${featuredMeta.bgClass} ${featuredMeta.textClass}`
                                }`}
                              >
                                {featuredIsFull ? 'Đã đủ chỗ' : featuredMeta.label}
                              </span>
                            </div>

                            <h3 className="mt-2.5 text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                              {featuredEvent.title}
                            </h3>

                            <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                              {featuredEvent.description}
                            </p>

                            <div className="mt-4 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                              <div className="flex items-center gap-2 tabular-nums">
                                <Calendar className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                                <span>{formatDateTimeVN(featuredEvent.startTime)}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                <span className="truncate">{featuredEvent.location}</span>
                              </div>
                            </div>
                          </div>

                          <div className="pt-4 border-t border-slate-100 dark:border-white/10 space-y-3">
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-xs tabular-nums">
                                <span className="text-slate-500 dark:text-slate-400">
                                  Đã đăng ký:{' '}
                                  <strong className="text-slate-900 dark:text-white">
                                    {featuredRegistered}/{featuredEvent.maxSlots}
                                  </strong>
                                </span>
                                <span
                                  className={`font-semibold ${
                                    featuredIsFull
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-emerald-700 dark:text-emerald-400'
                                  }`}
                                >
                                  {featuredIsFull
                                    ? 'Hết chỗ trống'
                                    : `Còn ${featuredRemaining} chỗ`}
                                </span>
                              </div>
                              <AnimatedProgressBar
                                percent={featuredFillPercent}
                                barClassName={
                                  featuredIsFull
                                    ? 'bg-rose-500'
                                    : featuredFillPercent >= 85
                                    ? 'bg-amber-500'
                                    : 'bg-gradient-to-r from-indigo-500 to-violet-500'
                                }
                              />
                            </div>
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                                Giá vé:{' '}
                                <strong
                                  className={
                                    !featuredPriceInfo.isFree
                                      ? 'text-indigo-700 dark:text-indigo-300'
                                      : 'text-emerald-700 dark:text-emerald-300'
                                  }
                                >
                                  {featuredPriceInfo.label}
                                </strong>
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  smoothOpenEventDetail(featuredEvent.id);
                                }}
                                className="ef-btn-tactile w-full sm:w-auto h-11 sm:h-10 px-5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-full cursor-pointer whitespace-nowrap"
                              >
                                Xem chi tiết &amp; Đăng ký
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    </section>
                  </RevealBlock>
                  );
                })()}

                {/* Public Open Events Grid */}
                <section id="su-kien-dang-mo" className="space-y-6 scroll-mt-20">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="overflow-x-auto max-w-full">
                      <div
                        ref={discoverCatRef}
                        role="tablist"
                        aria-label="Lọc theo danh mục sự kiện"
                        className="relative inline-flex items-center gap-1 p-1 bg-slate-100/90 dark:bg-slate-900/90 border border-slate-200/70 dark:border-white/15 rounded-full"
                      >
                        <span
                          aria-hidden="true"
                          className="ef-sliding-pill pointer-events-none absolute top-0 left-0 rounded-full bg-white dark:bg-white shadow-xs transition-[transform,width,opacity] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                          style={{
                            width: `${discoverCatPill.width}px`,
                            height: `${discoverCatPill.height}px`,
                            transform: `translate3d(${discoverCatPill.x}px, ${discoverCatPill.y}px, 0)`,
                            opacity: discoverCatPill.ready ? 1 : 0,
                          }}
                        />
                        <button
                          ref={setDiscoverCatRef('all')}
                          type="button"
                          role="tab"
                          aria-selected={categoryFilter === 'all'}
                          onClick={() => setCategoryFilter('all')}
                          className={`relative z-10 px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                            categoryFilter === 'all'
                              ? 'text-slate-900 dark:text-slate-950'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          Tất cả danh mục
                        </button>
                        {EVENT_CATEGORIES.map((cat) => (
                          <button
                            key={cat}
                            ref={setDiscoverCatRef(cat)}
                            type="button"
                            role="tab"
                            aria-selected={categoryFilter === cat}
                            onClick={() => setCategoryFilter(cat)}
                            className={`relative z-10 px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                              categoryFilter === cat
                                ? 'text-slate-900 dark:text-slate-950'
                                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                      {eventsLoading
                        ? 'Đang đồng bộ Cloud Firestore...'
                        : `Hiển thị ${filteredEvents.length} sự kiện công khai`}
                    </div>
                  </div>

                  {eventsLoading ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {[1, 2, 3, 4, 5, 6].map((idx) => (
                        <div
                          key={idx}
                          className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-2xl overflow-hidden"
                        >
                          <div className="aspect-video ef-skeleton-shimmer" />
                          <div className="p-5 space-y-3">
                            <div className="flex justify-between">
                              <div className="h-4 w-24 ef-skeleton-shimmer rounded" />
                              <div className="h-4 w-16 ef-skeleton-shimmer rounded" />
                            </div>
                            <div className="h-5 w-4/5 ef-skeleton-shimmer rounded" />
                            <div className="h-4 w-full ef-skeleton-shimmer rounded" />
                            <div className="h-2 w-full ef-skeleton-shimmer rounded-full" />
                            <div className="h-9 w-full ef-skeleton-shimmer rounded-lg" />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : filteredEvents.length === 0 ? (
                    <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-2xl p-8 sm:p-12 text-center">
                      <Calendar className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                      <h2 className="mt-4 text-base font-bold text-slate-900 dark:text-white">
                        {publicEvents.length === 0
                          ? 'Hiện chưa có sự kiện công khai nào đang mở'
                          : 'Không tìm thấy sự kiện phù hợp'}
                      </h2>
                      <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-lg mx-auto">
                        {publicEvents.length === 0
                          ? 'Các sự kiện mới đang được Ban quản trị cập nhật trực tiếp trên hệ thống. Bạn có thể gửi yêu cầu tổ chức sự kiện riêng hoặc liên hệ để được hỗ trợ.'
                          : 'Thử thay đổi bộ lọc danh mục, thời gian, giá vé hoặc xóa từ khóa tìm kiếm.'}
                      </p>
                      <div className="mt-5 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-center gap-3">
                        {publicEvents.length > 0 && (
                          <button
                            type="button"
                            onClick={resetAllFilters}
                            className="min-h-[42px] px-5 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 rounded-full cursor-pointer transition-colors"
                          >
                            Đặt lại bộ lọc
                          </button>
                        )}
                        {!currentUser && (
                          <button
                            type="button"
                            onClick={() => onOpenAuth('login')}
                            className="min-h-[42px] px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-full cursor-pointer transition-colors"
                          >
                            Đăng nhập / Đăng ký ngay
                          </button>
                        )}
                        {currentUser && currentUser.role !== 'admin' && publicEvents.length === 0 && (
                          <button
                            type="button"
                            onClick={() => smoothNavigatePage('tickets', 'requests', true)}
                            className="min-h-[42px] px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-full cursor-pointer transition-colors"
                          >
                            Tạo yêu cầu tổ chức sự kiện
                          </button>
                        )}
                        {publicEvents.length === 0 && (
                          <button
                            type="button"
                            onClick={() => smoothNavigatePage('contact')}
                            className="min-h-[42px] px-5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 rounded-full cursor-pointer transition-colors"
                          >
                            Liên hệ Ban quản trị
                          </button>
                        )}
                        {onSwitchToAdmin && publicEvents.length === 0 && (
                          <button
                            type="button"
                            onClick={onSwitchToAdmin}
                            className="min-h-[42px] px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-full cursor-pointer transition-colors"
                          >
                            Mở Không gian Quản trị
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {filteredEvents.map((ev, idx) => {
                        const statusMeta =
                          EVENT_STATUS_META[ev.status] || EVENT_STATUS_META.upcoming;
                        const actualRegistered = getLiveRegisteredCount(ev);
                        const remaining = Math.max(0, ev.maxSlots - actualRegistered);
                        const isFull =
                          remaining === 0 &&
                          (ev.status === 'ongoing' || ev.status === 'upcoming');
                        const fillPercent = Math.min(
                          100,
                          Math.round((actualRegistered / Math.max(1, ev.maxSlots)) * 100)
                        );
                        const myReg = activeRegistrationMap.get(ev.id);
                        const isSaved = savedEventIds.includes(ev.id);
                        const priceInfo = getEventDisplayPriceInfo(ev);

                        return (
                          <div
                            key={ev.id}
                            style={{ animationDelay: `${Math.min(idx, 11) * 60}ms` }}
                            className="animate-ef-fade-up h-full"
                          >
                            <article
                              onClick={() => smoothOpenEventDetail(ev.id)}
                              className="group h-full ef-card-sheen bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-white/15 rounded-2xl overflow-hidden flex flex-col justify-between transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1.5 hover:border-indigo-300 dark:hover:border-indigo-400/50 hover:shadow-[0_18px_36px_-14px_rgba(15,23,42,0.16)] dark:hover:shadow-[0_18px_36px_-14px_rgba(0,0,0,0.65)] active:scale-[0.985] cursor-pointer"
                            >
                              <div>
                                <div className="relative aspect-video w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                                  <EventBanner
                                    src={ev.bannerUrl}
                                    alt={ev.title}
                                    category={ev.category}
                                    className="w-full h-full transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05]"
                                  />
                                  <div className="absolute top-3 left-3">
                                    <span
                                      className={`inline-flex items-center px-2.5 py-1 text-[11px] font-semibold border rounded-full shadow-xs ${
                                        isFull
                                          ? 'bg-rose-50/95 dark:bg-rose-950/90 border-rose-200 dark:border-rose-400/30 text-rose-700 dark:text-rose-200'
                                          : `${statusMeta.bgClass} ${statusMeta.textClass}`
                                      }`}
                                    >
                                      {isFull ? 'Hết vé' : statusMeta.label}
                                    </span>
                                  </div>
                                  <div className="absolute top-3 right-3 flex items-center gap-1.5">
                                    {myReg && (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-600 text-white rounded-full shadow-xs">
                                        <CheckCircle2 className="w-3 h-3" />
                                        Đã đăng ký
                                      </span>
                                    )}
                                    <button
                                      type="button"
                                      aria-label="Lưu sự kiện"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        toggleSaveEvent(ev.id);
                                      }}
                                      className={`p-1.5 rounded-full shadow-xs cursor-pointer transition-all duration-200 hover:scale-110 ${
                                        isSaved
                                          ? 'bg-rose-500 text-white'
                                          : 'bg-white/95 dark:bg-slate-950/80 text-slate-600 dark:text-slate-200 hover:text-rose-600 dark:hover:text-rose-400'
                                      }`}
                                    >
                                      <Bookmark
                                        className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`}
                                      />
                                    </button>
                                  </div>
                                </div>

                                <div className="p-5">
                                  <div className="flex items-center justify-between gap-2 text-xs">
                                    <span
                                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-semibold border rounded-md truncate max-w-[70%] ${
                                        getEventCategoryMeta(ev.category).badgeClass
                                      }`}
                                    >
                                      <span
                                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                          getEventCategoryMeta(ev.category).dotClass
                                        }`}
                                      />
                                      <span className="truncate">{ev.category}</span>
                                    </span>
                                    <span className="text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                                      {formatShortDateVN(ev.startTime)}
                                    </span>
                                  </div>

                                  <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-white leading-snug line-clamp-2 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                                    {ev.title}
                                  </h3>

                                  <div className="mt-3 space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                                    <div className="flex items-center gap-2 tabular-nums">
                                      <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                                      <span className="truncate">
                                        {formatDateTimeVN(ev.startTime)}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                                      <span className="truncate">{ev.location}</span>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              <div className="px-5 pb-5 pt-1">
                                <div className="mb-3.5 space-y-1.5">
                                  <div className="flex items-center justify-between text-xs tabular-nums">
                                    <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                      <Users className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                                      <span>
                                        {actualRegistered}/{ev.maxSlots} đã đăng ký
                                      </span>
                                    </span>
                                    <span
                                      className={`font-semibold ${
                                        isFull
                                          ? 'text-rose-600 dark:text-rose-400'
                                          : 'text-emerald-700 dark:text-emerald-400'
                                      }`}
                                    >
                                      {isFull ? 'Hết vé' : `Còn ${remaining} chỗ`}
                                    </span>
                                  </div>
                                  <AnimatedProgressBar
                                    percent={fillPercent}
                                    barClassName={
                                      isFull
                                        ? 'bg-rose-500'
                                        : fillPercent >= 85
                                        ? 'bg-amber-500'
                                        : 'bg-gradient-to-r from-indigo-500 to-violet-500'
                                    }
                                  />
                                </div>

                                <div className="pt-3 border-t border-slate-100 dark:border-white/10 flex items-center justify-between gap-2">
                                  <div className="min-w-0 flex items-center gap-2">
                                    <span
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-md border shrink-0 tabular-nums ${
                                        !priceInfo.isFree
                                          ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-400/30 text-indigo-700 dark:text-indigo-300'
                                          : 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-400/30 text-emerald-700 dark:text-emerald-300'
                                      }`}
                                    >
                                      {priceInfo.label}
                                    </span>
                                    <span className="text-xs text-slate-500 dark:text-slate-400 truncate inline-flex items-center gap-1">
                                      {ev.organizer}
                                      {ev.organizerVerified !== false && (
                                        <BadgeCheck className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                                      )}
                                    </span>
                                  </div>
                                  <span className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-full bg-indigo-600 group-hover:bg-indigo-700 text-white whitespace-nowrap shrink-0 transition-colors duration-200">
                                    {myReg
                                      ? 'Xem vé của tôi'
                                      : isFull || ev.status === 'paused' || ev.status === 'completed' || ev.status === 'cancelled'
                                      ? 'Xem chi tiết'
                                      : 'Đăng ký ngay'}
                                    <ArrowRight className="w-3 h-3" />
                                  </span>
                                </div>
                              </div>
                            </article>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Compact Enterprise Trust Strip + Cross-Page Link */}
                <RevealBlock>
                  <section className="bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-white/15 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        Doanh nghiệp tổ chức sự kiện chuyên nghiệp trên EventFlow
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        {ENTERPRISE_PARTNERS.map((p) => (
                          <span key={p.name}>{p.name}</span>
                        ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => smoothNavigatePage('services')}
                      className="ef-btn-tactile w-full sm:w-auto inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 px-4 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-full whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>Khám phá gói dịch vụ tổ chức</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </section>
                </RevealBlock>
              </div>
            )}

            {activePage === 'tickets' && (
              /* Unified User Workspace: "Sự kiện của tôi" with 2 Tabs */
              <section className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                      Sự kiện của tôi
                    </h1>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                      Quản lý vé QR các sự kiện bạn đã đăng ký tham gia và theo dõi các yêu cầu tổ
                      chức sự kiện của bạn.
                    </p>
                  </div>

                  {currentUser && (
                    <button
                      type="button"
                      onClick={() => {
                        openNewRequestForm();
                        onNavigatePage('tickets', 'requests');
                      }}
                      className="ef-btn-tactile w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-full shadow-xs cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Tạo yêu cầu tổ chức sự kiện</span>
                    </button>
                  )}
                </div>

                {currentUser && unreadNotifications.length > 0 && (
                  <div className="bg-indigo-50/90 dark:bg-indigo-950/55 border border-indigo-200 dark:border-indigo-400/35 rounded-2xl p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-2 text-xs font-bold text-indigo-900 dark:text-indigo-200">
                        <Bell className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                        <span>Bạn có {unreadNotifications.length} thông báo mới</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => markAllNotificationsRead(userNotifications).catch(() => {})}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Đánh dấu tất cả đã đọc</span>
                      </button>
                    </div>
                    <div className="space-y-2">
                      {unreadNotifications.slice(0, 3).map((n) => (
                        <div
                          key={n.id}
                          className="p-3 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-indigo-200/70 dark:border-indigo-400/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-white">
                              {n.title}
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                              {n.message}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {n.eventId && (
                              <button
                                type="button"
                                onClick={() => {
                                  markNotificationRead(n.id).catch(() => {});
                                  if (n.type === 'event_approved' || n.type === 'event_rejected') {
                                    setMyEventsTab('requests');
                                    onNavigatePage('tickets', 'requests');
                                  } else {
                                    smoothOpenEventDetail(n.eventId!);
                                  }
                                }}
                                className="px-3 py-1.5 text-[11px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
                              >
                                {n.type === 'waitlist_spot_available' ? 'Đặt vé ngay' : 'Xem'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => markNotificationRead(n.id).catch(() => {})}
                              className="px-2.5 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 rounded-lg cursor-pointer"
                            >
                              Đã đọc
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {!currentUser ? (
                  <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-2xl p-8 sm:p-10 text-center">
                    <Ticket className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                    <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                      Hãy đăng nhập để xem sự kiện bạn đã đăng ký tham gia hoặc gửi yêu cầu tổ chức
                      sự kiện mới.
                    </p>
                    <button
                      type="button"
                      onClick={() => onOpenAuth('login')}
                      className="mt-4 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-full cursor-pointer"
                    >
                      Đăng nhập ngay
                    </button>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {/* 3 Clean Tabs with Sliding Active Indicator Pill */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div
                        ref={myEventsTabRef}
                        role="tablist"
                        aria-label="Phân mục Sự kiện của tôi"
                        className="relative w-full sm:w-auto grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/15 rounded-full"
                      >
                        <span
                          aria-hidden="true"
                          className="ef-sliding-pill pointer-events-none absolute top-0 left-0 rounded-full bg-white dark:bg-white shadow-xs transition-[transform,width,opacity] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                          style={{
                            width: `${myEventsTabPill.width}px`,
                            height: `${myEventsTabPill.height}px`,
                            transform: `translate3d(${myEventsTabPill.x}px, ${myEventsTabPill.y}px, 0)`,
                            opacity: myEventsTabPill.ready ? 1 : 0,
                          }}
                        />
                        <button
                          ref={setMyEventsTabRef('registered')}
                          type="button"
                          role="tab"
                          aria-selected={myEventsTab === 'registered'}
                          onClick={() => {
                            setEditingRequestId(null);
                            setManagingEventId(null);
                            setShowCreateRequestForm(false);
                            setMyEventsTab('registered');
                            onNavigatePage('tickets', 'registered');
                          }}
                          className={`relative z-10 min-h-[40px] inline-flex items-center justify-center gap-1 sm:gap-2 px-2 sm:px-4 py-2 text-[11px] sm:text-sm rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                            myEventsTab === 'registered'
                              ? 'text-slate-900 dark:text-slate-950 font-semibold'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-medium'
                          }`}
                        >
                          <Ticket className="w-3.5 h-3.5 shrink-0" />
                          <span className="sm:hidden">Vé ({myRegistrations.length})</span>
                          <span className="hidden sm:inline">
                            Đã đăng ký tham gia ({myRegistrations.length})
                          </span>
                        </button>
                        <button
                          ref={setMyEventsTabRef('requests')}
                          type="button"
                          role="tab"
                          aria-selected={myEventsTab === 'requests'}
                          onClick={() => {
                            setManagingEventId(null);
                            setMyEventsTab('requests');
                            onNavigatePage('tickets', 'requests');
                          }}
                          className={`relative z-10 min-h-[40px] inline-flex items-center justify-center gap-1 sm:gap-2 px-2 sm:px-4 py-2 text-[11px] sm:text-sm rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                            myEventsTab === 'requests'
                              ? 'text-slate-900 dark:text-slate-950 font-semibold'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-medium'
                          }`}
                        >
                          <ClipboardList className="w-3.5 h-3.5 shrink-0" />
                          <span className="sm:hidden">Yêu cầu ({myRequests.length})</span>
                          <span className="hidden sm:inline">
                            Yêu cầu tổ chức ({myRequests.length})
                          </span>
                          {hasUnreadRequestUpdates && (
                            <span
                              title={`Có ${unreadRequestIds.size} yêu cầu vừa được Ban quản trị cập nhật`}
                              className="w-2 h-2 rounded-full bg-rose-500 shrink-0"
                            />
                          )}
                        </button>
                        <button
                          ref={setMyEventsTabRef('managing')}
                          type="button"
                          role="tab"
                          aria-selected={myEventsTab === 'managing'}
                          onClick={() => {
                            setEditingRequestId(null);
                            setShowCreateRequestForm(false);
                            setMyEventsTab('managing');
                            onNavigatePage('tickets', 'managing');
                          }}
                          className={`relative z-10 min-h-[40px] inline-flex items-center justify-center gap-1 sm:gap-2 px-2 sm:px-4 py-2 text-[11px] sm:text-sm rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                            myEventsTab === 'managing'
                              ? 'text-slate-900 dark:text-slate-950 font-semibold'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-medium'
                          }`}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                          <span className="sm:hidden">Tổ chức ({approvedMyEvents.length})</span>
                          <span className="hidden sm:inline">
                            Sự kiện đang tổ chức ({approvedMyEvents.length})
                          </span>
                        </button>
                      </div>
                    </div>

                    <DirectionalTabPanel activeKey={myEventsTab} direction={myEventsDirection}>
                      {/* Tab 1: Đã đăng ký tham gia */}
                      {myEventsTab === 'registered' && (
                        <div className="space-y-6">
                        {activeUserWaitlist.length > 0 && (
                          <div className="bg-white dark:bg-slate-900/90 border border-indigo-200/80 dark:border-indigo-400/30 rounded-2xl p-5 space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <h2 className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                                <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                                <span>Danh sách chờ (Waitlist) ({activeUserWaitlist.length})</span>
                              </h2>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                Tự động thông báo theo thứ tự FIFO khi có vé trống
                              </span>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              {activeUserWaitlist.map((wl) => (
                                <div
                                  key={wl.id}
                                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/75 border border-slate-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                >
                                  <div className="min-w-0 space-y-1">
                                    <div className="flex items-center gap-2">
                                      <span
                                        className={`px-2 py-0.5 text-[10px] font-bold rounded border ${
                                          wl.status === 'notified'
                                            ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-400/30 text-emerald-700 dark:text-emerald-300'
                                            : 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-400/30 text-amber-700 dark:text-amber-300'
                                        }`}
                                      >
                                        {wl.status === 'notified'
                                          ? 'Đã có chỗ trống!'
                                          : 'Đang chờ suất'}
                                      </span>
                                      <span className="text-[11px] text-slate-400 tabular-nums">
                                        {formatShortDateVN(wl.createdAt)}
                                      </span>
                                    </div>
                                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                      {wl.eventTitle}
                                    </div>
                                    {wl.ticketTierName && (
                                      <div className="text-[11px] text-indigo-600 dark:text-indigo-400">
                                        Hạng vé: {wl.ticketTierName}
                                      </div>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => smoothOpenEventDetail(wl.eventId)}
                                      className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
                                    >
                                      {wl.status === 'notified' ? 'Đặt vé ngay' : 'Xem sự kiện'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={leavingWaitlistId === wl.id}
                                      onClick={async () => {
                                        setLeavingWaitlistId(wl.id);
                                        try {
                                          await leaveEventWaitlist(wl.id);
                                          onNotify('Đã rời khỏi danh sách chờ.');
                                        } catch (err) {
                                          onNotify(
                                            err instanceof Error
                                              ? err.message
                                              : 'Không thể rời danh sách chờ.',
                                            'error'
                                          );
                                        } finally {
                                          setLeavingWaitlistId(null);
                                        }
                                      }}
                                      className="px-2.5 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 rounded-lg cursor-pointer disabled:opacity-60"
                                    >
                                      {leavingWaitlistId === wl.id ? '...' : 'Rời'}
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {myRegistrations.length === 0 ? (
                          <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-2xl p-10 text-center">
                            <Ticket className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                            <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
                              Bạn chưa đăng ký sự kiện nào
                            </h2>
                            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                              Khám phá các sự kiện công khai đang mở để đăng ký giữ chỗ và nhận mã QR.
                            </p>
                            <button
                              type="button"
                              onClick={() => smoothNavigatePage('discover')}
                              className="mt-4 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-full cursor-pointer"
                            >
                              Xem sự kiện đang mở
                            </button>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                            {myRegistrations.map((reg, idx) => {
                              const statusMeta = REGISTRATION_STATUS_META[reg.status] || REGISTRATION_STATUS_META.confirmed;
                              const linkedEvent = events.find((e) => e.id === reg.eventId);
                              const isCheckedIn = isRegistrationCheckedIn(reg.status, reg.checkedInAt);
                              const canCancel =
                                reg.status !== 'cancelled' &&
                                !isCheckedIn &&
                                linkedEvent?.status !== 'completed';
                              const canRate = isCheckedIn;
                              const qrPayload = JSON.stringify({
                                ticketCode: reg.ticketCode,
                                eventId: reg.eventId,
                                guest: reg.guestName,
                              });

                              return (
                                <div
                                  key={reg.id}
                                  style={{ animationDelay: `${Math.min(idx, 8) * 60}ms` }}
                                  className="animate-ef-fade-up h-full"
                                >
                                  <article
                                    onMouseMove={(e) => handle3DTiltMove(e, 8, false)}
                                    onMouseLeave={handle3DTiltLeave}
                                    className="ef-ticket-3d h-full bg-white dark:bg-slate-900/90 border border-slate-200/90 dark:border-white/15 hover:border-indigo-300 dark:hover:border-indigo-400/50 rounded-2xl shadow-xs flex flex-col sm:flex-row"
                                  >
                                    {/* Clipped Background Accent Strip & Interactive Holographic Glare Overlay */}
                                    <div
                                      aria-hidden="true"
                                      className="pointer-events-none absolute inset-0 rounded-[inherit] overflow-hidden z-20"
                                    >
                                      <div
                                        className={`h-1 w-full ${
                                          reg.status === 'cancelled'
                                            ? 'bg-slate-300 dark:bg-slate-700'
                                            : isCheckedIn
                                            ? 'bg-gradient-to-r from-emerald-500 via-teal-500 to-indigo-500'
                                            : 'bg-gradient-to-r from-indigo-600 via-violet-500 to-indigo-400'
                                        }`}
                                      />
                                      <div className="ef-ticket-glare absolute inset-0" />
                                    </div>

                                    {/* Hidden high-res QRCodeCanvas for 1-click PNG download */}
                                    <div className="hidden" aria-hidden="true">
                                      <QRCodeCanvas
                                        value={qrPayload}
                                        size={360}
                                        level="H"
                                        includeMargin
                                        bgColor="#FFFFFF"
                                        fgColor="#0F172A"
                                        ref={(el) => {
                                          ticketQrCanvasMapRef.current[reg.id] = el;
                                        }}
                                      />
                                    </div>

                                    {/* Left Main Pass Info */}
                                    <div className="relative z-10 flex-1 p-5 sm:p-6 flex flex-col justify-between gap-4">
                                      <div>
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <div className="flex items-center gap-2">
                                            <span className="font-mono text-[10px] font-bold tracking-wider uppercase text-slate-400 dark:text-slate-500">
                                              E-TICKET
                                            </span>
                                            <span
                                              aria-hidden="true"
                                              className="text-slate-300 dark:text-slate-600"
                                            >
                                              ·
                                            </span>
                                            <span
                                              className={`px-2.5 py-0.5 text-xs font-semibold border rounded-md ${statusMeta.bgClass} ${statusMeta.textClass}`}
                                            >
                                              {statusMeta.label}
                                            </span>
                                          </div>
                                          <span className="text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                                            ĐK: {formatShortDateVN(reg.registeredAt)}
                                          </span>
                                        </div>

                                        <h3 className="mt-2.5 text-lg font-bold text-slate-900 dark:text-white leading-snug">
                                          {reg.eventTitle}
                                        </h3>

                                        <div className="mt-3 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                                          <div>
                                            Người tham dự:{' '}
                                            <strong className="text-slate-900 dark:text-white">
                                              {reg.guestName}
                                            </strong>{' '}
                                            {reg.guestPhone ? `(${reg.guestPhone})` : ''}
                                          </div>
                                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                            <span className="px-2 py-0.5 text-[11px] font-semibold rounded border bg-slate-100 dark:bg-white/10 border-slate-200 dark:border-white/15 text-slate-800 dark:text-slate-200 tabular-nums">
                                              {reg.ticketQuantity || 1} vé
                                            </span>
                                            {reg.ticketTierName && (
                                              <span className="px-2 py-0.5 text-[11px] font-semibold rounded border bg-violet-50 dark:bg-violet-500/15 border-violet-200 dark:border-violet-400/30 text-violet-700 dark:text-violet-300">
                                                {reg.ticketTierName}
                                              </span>
                                            )}
                                            {(() => {
                                              const payStatus: PaymentStatus =
                                                reg.paymentStatus ||
                                                (Number(reg.totalAmount ?? 0) > 0 ? 'paid' : 'free');
                                              const payMeta =
                                                PAYMENT_STATUS_META[payStatus] ||
                                                PAYMENT_STATUS_META.free;
                                              return (
                                                <span
                                                  className={`px-2 py-0.5 text-[11px] font-semibold rounded border tabular-nums ${payMeta.bgClass} ${payMeta.textClass}`}
                                                >
                                                  {Number(reg.totalAmount ?? 0) > 0
                                                    ? `${payMeta.label} · ${formatCurrencyVND(
                                                        reg.totalAmount,
                                                        'paid'
                                                      )}`
                                                    : payMeta.label}
                                                </span>
                                              );
                                            })()}
                                            {reg.transactionRef && (
                                              <span className="font-mono text-[11px] text-indigo-700 dark:text-indigo-300">
                                                GD: {reg.transactionRef}
                                              </span>
                                            )}
                                          </div>
                                          {linkedEvent && (
                                            <div className="tabular-nums">
                                              Thời gian: {formatDateTimeVN(linkedEvent.startTime)}
                                            </div>
                                          )}
                                          {linkedEvent && (
                                            <div className="truncate">
                                              Địa điểm: {linkedEvent.location}
                                            </div>
                                          )}
                                          {reg.checkedInAt && (
                                            <div className="text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">
                                              Đã Check-in lúc: {formatDateTimeVN(reg.checkedInAt)}
                                            </div>
                                          )}
                                        </div>

                                        <div className="mt-3 p-2.5 rounded-xl bg-slate-50/90 dark:bg-slate-950/75 border border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                                          <div className="min-w-0">
                                            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                                              Mã đăng ký (Firestore ID)
                                            </span>
                                            <span className="font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200 break-all">
                                              {reg.id}
                                            </span>
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() => handleCopyRegId(reg.id)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900/90 hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200 dark:border-white/15 rounded-lg cursor-pointer shrink-0"
                                          >
                                            {copiedRegId === reg.id ? (
                                              <>
                                                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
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

                                      <div className="pt-3 border-t border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-between gap-2.5">
                                        <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                                          Vé QR: {reg.ticketCode}
                                        </span>
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          {reg.status !== 'cancelled' && (
                                            <button
                                              type="button"
                                              onClick={() => setZoomQrReg(reg)}
                                              className="min-h-[34px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-full cursor-pointer transition-colors"
                                            >
                                              <Maximize2 className="w-3 h-3" />
                                              <span>Phóng to QR</span>
                                            </button>
                                          )}
                                          {reg.status !== 'cancelled' && (
                                            <button
                                              type="button"
                                              disabled={downloadingTicketId === reg.id}
                                              onClick={async () => {
                                                setDownloadingTicketId(reg.id);
                                                try {
                                                  await downloadTicketAsPng({
                                                    reg,
                                                    event: linkedEvent,
                                                    qrSourceCanvas: ticketQrCanvasMapRef.current[reg.id],
                                                  });
                                                  onNotify(`Đã tải ảnh vé ${reg.ticketCode}.png`);
                                                } catch {
                                                  onNotify('Không thể tạo ảnh vé PNG.', 'error');
                                                } finally {
                                                  setDownloadingTicketId(null);
                                                }
                                              }}
                                              className="min-h-[34px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 rounded-full cursor-pointer transition-colors disabled:opacity-60"
                                            >
                                              <Download className="w-3 h-3" />
                                              <span>Tải vé PNG</span>
                                            </button>
                                          )}
                                          {linkedEvent && reg.status !== 'cancelled' && (
                                            <a
                                              href={buildGoogleCalendarUrl(linkedEvent, reg)}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="min-h-[34px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 rounded-full transition-colors"
                                            >
                                              <CalendarPlus className="w-3 h-3" />
                                              <span>Google Calendar</span>
                                            </a>
                                          )}
                                          {linkedEvent && (
                                            <button
                                              type="button"
                                              onClick={() => smoothOpenEventDetail(linkedEvent.id)}
                                              className="min-h-[34px] px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 rounded-full cursor-pointer transition-colors"
                                            >
                                              Chi tiết
                                            </button>
                                          )}
                                          {canRate && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setFeedbackReg(reg);
                                                setRatingValue(5);
                                                setRatingComment('');
                                              }}
                                              className="min-h-[34px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 rounded-full cursor-pointer transition-colors"
                                            >
                                              <Star className="w-3.5 h-3.5" />
                                              <span>Đánh giá</span>
                                            </button>
                                          )}
                                          {canCancel && (
                                            <button
                                              type="button"
                                              disabled={cancellingRegId === reg.id}
                                              onClick={() => setConfirmCancelTicketReg(reg)}
                                              className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 rounded-full cursor-pointer transition-colors disabled:opacity-60"
                                            >
                                              {cancellingRegId === reg.id && (
                                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                              )}
                                              <span>
                                                {cancellingRegId === reg.id
                                                  ? 'Đang hủy...'
                                                  : 'Hủy tham gia'}
                                              </span>
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    </div>

                                    {/* Right VIP Ticket Stub with Dashed Perforation Seam & Punch-Out Notches */}
                                    <div className="relative z-10 sm:w-48 bg-slate-50/90 dark:bg-slate-950/60 border-t sm:border-t-0 sm:border-l border-dashed border-slate-300 dark:border-white/20 rounded-b-2xl sm:rounded-bl-none sm:rounded-r-2xl p-4 sm:p-5 flex flex-col items-center justify-center text-center shrink-0">
                                      {/* Desktop top & bottom stub notches */}
                                      <span
                                        aria-hidden="true"
                                        className="hidden sm:block pointer-events-none absolute -top-2.5 -left-2.5 w-5 h-5 rounded-full bg-[#F8FAFC] dark:bg-slate-950 border border-slate-200/90 dark:border-white/15"
                                      />
                                      <span
                                        aria-hidden="true"
                                        className="hidden sm:block pointer-events-none absolute -bottom-2.5 -left-2.5 w-5 h-5 rounded-full bg-[#F8FAFC] dark:bg-slate-950 border border-slate-200/90 dark:border-white/15"
                                      />
                                      {/* Mobile left & right stub notches */}
                                      <span
                                        aria-hidden="true"
                                        className="sm:hidden pointer-events-none absolute -top-2.5 -left-2.5 w-5 h-5 rounded-full bg-[#F8FAFC] dark:bg-slate-950 border border-slate-200/90 dark:border-white/15"
                                      />
                                      <span
                                        aria-hidden="true"
                                        className="sm:hidden pointer-events-none absolute -top-2.5 -right-2.5 w-5 h-5 rounded-full bg-[#F8FAFC] dark:bg-slate-950 border border-slate-200/90 dark:border-white/15"
                                      />

                                      <div className="ef-ticket-qr-pop flex flex-col items-center">
                                        <button
                                          type="button"
                                          onClick={() => reg.status !== 'cancelled' && setZoomQrReg(reg)}
                                          disabled={reg.status === 'cancelled'}
                                          title={reg.status !== 'cancelled' ? 'Bấm để phóng to mã QR' : undefined}
                                          className="p-2.5 bg-white rounded-xl border border-slate-200/90 dark:border-white/20 shadow-xs cursor-pointer disabled:cursor-default hover:scale-[1.03] transition-transform"
                                        >
                                          <QRCodeSVG
                                            value={qrPayload}
                                            size={104}
                                            level="M"
                                            fgColor={reg.status === 'cancelled' ? '#94A3B8' : '#0F172A'}
                                          />
                                        </button>
                                        <span className="mt-2.5 font-mono text-[11px] font-bold text-slate-800 dark:text-slate-100 tracking-wide">
                                          {reg.ticketCode}
                                        </span>
                                        <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                          {reg.status === 'cancelled'
                                            ? 'Đã hủy'
                                            : isCheckedIn
                                            ? 'Đã Check-in'
                                            : 'Bấm QR để phóng to'}
                                        </span>
                                      </div>
                                    </div>
                                  </article>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Tab 2: Yêu cầu tổ chức */}
                    {myEventsTab === 'requests' && (
                      <div className="space-y-6">
                        {showCreateRequestForm ? (
                          <div
                            ref={reqFormContainerRef}
                            className="max-w-4xl mx-auto bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-2xl p-4 sm:p-8 space-y-6 animate-ef-form-spring"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-white/10 pb-4">
                              <div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    resetRequestFormFields();
                                    setShowCreateRequestForm(false);
                                  }}
                                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white mb-2 cursor-pointer"
                                >
                                  <ArrowLeft className="w-3.5 h-3.5" />
                                  <span>Quay lại danh sách yêu cầu</span>
                                </button>
                                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                                  {editingRequestId
                                    ? 'Chỉnh sửa yêu cầu tổ chức sự kiện'
                                    : 'Tạo yêu cầu tổ chức sự kiện mới'}
                                </h2>
                                <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                                  {editingRequestId
                                    ? 'Bạn có thể điều chỉnh thông tin và dịch vụ đi kèm khi yêu cầu vẫn đang ở trạng thái Chờ duyệt.'
                                    : 'Điền thông tin chương trình và chọn các dịch vụ đi kèm. Yêu cầu sẽ được đồng bộ lên Cloud Firestore để Admin phê duyệt.'}
                                </p>
                              </div>
                            </div>

                            {bookingPackageLabel && (
                              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-indigo-50/80 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-400/30 text-indigo-900 dark:text-indigo-200 text-xs sm:text-sm animate-ef-fade-in">
                                <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                                <div className="flex-1">
                                  Đã chọn sẵn cấu hình từ trang Dịch vụ:{' '}
                                  <strong className="font-semibold">{bookingPackageLabel}</strong>.
                                  Bạn có thể tùy chỉnh thêm hạng mục bên dưới trước khi gửi.
                                </div>
                              </div>
                            )}

                            {reqFormError && (
                              <div
                                role="alert"
                                className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-400/30 text-rose-800 dark:text-rose-200 text-xs sm:text-sm animate-ef-fade-in"
                              >
                                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                                <div className="flex-1 font-medium leading-relaxed">
                                  {reqFormError}
                                </div>
                                <button
                                  type="button"
                                  aria-label="Đóng thông báo lỗi"
                                  onClick={() => setReqFormError(null)}
                                  className="p-0.5 text-rose-500 dark:text-rose-300 hover:text-rose-700 dark:hover:text-rose-200 rounded cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}

                            <form onSubmit={handleSubmitEventRequest} noValidate className="space-y-6">
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <div className="sm:col-span-2">
                                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                    Tên sự kiện dự kiến <span className="text-rose-500">*</span>
                                  </label>
                                  <input
                                    type="text"
                                    required
                                    value={reqTitle}
                                    onChange={(e) => setReqTitle(e.target.value)}
                                    placeholder="Ví dụ: Hội nghị Khách hàng & Đối tác Khu vực Phía Nam 2026"
                                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-900 dark:focus:border-indigo-400"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                    Loại hình sự kiện
                                  </label>
                                  <select
                                    value={reqCategory}
                                    onChange={(e) => setReqCategory(e.target.value)}
                                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-slate-900 dark:focus:border-indigo-400"
                                  >
                                    {EVENT_CATEGORIES.map((c) => (
                                      <option key={c} value={c}>
                                        {c}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>

                              {reqCategory === 'Khác' && (
                                <div className="animate-ef-fade-in">
                                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                    Nhập tên loại hình sự kiện cụ thể{' '}
                                    <span className="text-rose-500">*</span>
                                  </label>
                                  <input
                                    type="text"
                                    required
                                    value={reqCustomCategory}
                                    onChange={(e) => setReqCustomCategory(e.target.value)}
                                    placeholder="Ví dụ: Ngày hội Gia đình, Giải chạy Marathon, Triển lãm Sản phẩm..."
                                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-900 dark:focus:border-indigo-400"
                                  />
                                </div>
                              )}

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                    Họ và tên người liên hệ <span className="text-rose-500">*</span>
                                  </label>
                                  <input
                                    type="text"
                                    required
                                    value={reqClientName}
                                    onChange={(e) => setReqClientName(e.target.value)}
                                    placeholder="Nguyễn Văn An"
                                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-900 dark:focus:border-indigo-400"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                    Số điện thoại liên hệ
                                  </label>
                                  <input
                                    type="tel"
                                    value={reqClientPhone}
                                    onChange={(e) => setReqClientPhone(e.target.value)}
                                    placeholder="0901 234 567"
                                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-900 dark:focus:border-indigo-400 tabular-nums"
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <div>
                                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                    Đơn vị / Người đứng tên tổ chức
                                  </label>
                                  <input
                                    type="text"
                                    required
                                    value={reqOrganizerName}
                                    onChange={(e) => setReqOrganizerName(e.target.value)}
                                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-slate-900 dark:focus:border-indigo-400"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                    Thời gian bắt đầu dự kiến
                                  </label>
                                  <input
                                    type="datetime-local"
                                    required
                                    value={reqStartTime}
                                    onChange={(e) => setReqStartTime(e.target.value)}
                                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-slate-900 dark:focus:border-indigo-400"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                    Thời gian kết thúc dự kiến
                                  </label>
                                  <input
                                    type="datetime-local"
                                    required
                                    value={reqEndTime}
                                    onChange={(e) => setReqEndTime(e.target.value)}
                                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-slate-900 dark:focus:border-indigo-400"
                                  />
                                </div>
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                  Địa điểm dự kiến tổ chức <span className="text-rose-500">*</span>
                                </label>
                                <input
                                  type="text"
                                  required
                                  value={reqLocation}
                                  onChange={(e) => setReqLocation(e.target.value)}
                                  placeholder="Tên khách sạn / trung tâm hội nghị hoặc khu vực..."
                                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-900 dark:focus:border-indigo-400"
                                />
                              </div>

                              <TicketPricingConfigPanel
                                ticketType={reqTicketType}
                                ticketPrice={reqTicketPrice}
                                maxSlots={reqMaxSlots}
                                minSlots={10}
                                ticketTiers={reqTicketTiers}
                                onChangeTicketType={setReqTicketType}
                                onChangeTicketPrice={setReqTicketPrice}
                                onChangeMaxSlots={setReqMaxSlots}
                                onChangeTicketTiers={(nextTiers) => setReqTicketTiers(nextTiers || [])}
                              />

                              <div>
                                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                  Mô tả mục tiêu &amp; yêu cầu tổng quan
                                </label>
                                <textarea
                                  rows={3}
                                  required
                                  value={reqDescription}
                                  onChange={(e) => setReqDescription(e.target.value)}
                                  placeholder="Nội dung chính, đối tượng khách mời VIP/đại biểu, yêu cầu đặc biệt..."
                                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-900 dark:focus:border-indigo-400"
                                />
                              </div>

                              {/* Upload Device Image (<250KB Canvas) or Direct Image URL + 16:9 Live Preview */}
                              <EventImagePicker
                                value={reqBannerUrl}
                                onChange={setReqBannerUrl}
                                eventTitle={reqTitle}
                                eventCategory={
                                  reqCategory === 'Khác' ? reqCustomCategory : reqCategory
                                }
                                accentColor="slate"
                              />

                              {/* Gallery Images (up to 8 photos with captions & set-as-banner) */}
                              <EventGalleryPicker
                                images={reqGalleryImages}
                                onChange={setReqGalleryImages}
                                currentBannerUrl={reqBannerUrl}
                                onSetAsBanner={(url) => {
                                  setReqBannerUrl(url);
                                  onNotify('Đã chọn ảnh này làm ảnh bìa chính của sự kiện.');
                                }}
                                maxImages={8}
                                accentColor="slate"
                              />

                              {/* Enhanced Services Selector with Combo Presets & Quick Chips */}
                              <EventServiceSelector
                                selectedServices={reqSelectedServices}
                                customServiceName={reqCustomServiceName}
                                expectedGuestCount={
                                  reqTicketType === 'paid' && reqTicketTiers.length > 0
                                    ? reqTicketTiers.reduce((sum, t) => sum + (Number(t.maxSlots) || 0), 0)
                                    : reqMaxSlots
                                }
                                selectedCategory={
                                  reqCategory === 'Khác' ? reqCustomCategory : reqCategory
                                }
                                onChangeSelectedServices={setReqSelectedServices}
                                onChangeCustomServiceName={setReqCustomServiceName}
                              />

                              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3 pt-3 border-t border-slate-200 dark:border-white/10">
                                <button
                                  type="button"
                                  onClick={() => {
                                    resetRequestFormFields();
                                    setShowCreateRequestForm(false);
                                  }}
                                  className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 rounded-full cursor-pointer"
                                >
                                  Hủy
                                </button>
                                <button
                                  type="submit"
                                  disabled={reqSubmitting}
                                  className="ef-btn-tactile w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-full cursor-pointer disabled:opacity-60"
                                >
                                  {reqSubmitting ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : (
                                    <Send className="w-4 h-4" />
                                  )}
                                  <span>
                                    {reqSubmitting
                                      ? 'Đang lưu lên Firestore...'
                                      : editingRequestId
                                      ? 'Lưu & Gửi duyệt lại'
                                      : 'Gửi yêu cầu tổ chức'}
                                  </span>
                                </button>
                              </div>
                            </form>
                          </div>
                        ) : (
                          <>
                            {/* Compact KPI Summary Strip for Organization Requests */}
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                              <div className="bg-white dark:bg-slate-900/88 border border-slate-200 dark:border-white/15 rounded-xl p-4">
                                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                  Tổng yêu cầu đã gửi
                                </div>
                                <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                                  <AnimatedNumber value={requestStats.total} />
                                </div>
                              </div>
                              <div className="bg-white dark:bg-slate-900/88 border border-slate-200 dark:border-white/15 rounded-xl p-4">
                                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                  Đang chờ Admin duyệt
                                </div>
                                <div className="mt-1.5 text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                                  <AnimatedNumber value={requestStats.pending} />
                                </div>
                              </div>
                              <div className="bg-white dark:bg-slate-900/88 border border-slate-200 dark:border-white/15 rounded-xl p-4">
                                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                  Đang lên kế hoạch
                                </div>
                                <div className="mt-1.5 text-2xl font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                                  <AnimatedNumber value={requestStats.planning} />
                                </div>
                              </div>
                              <div className="bg-white dark:bg-slate-900/88 border border-slate-200 dark:border-white/15 rounded-xl p-4">
                                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                  Đã xác nhận triển khai
                                </div>
                                <div className="mt-1.5 text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                  <AnimatedNumber value={requestStats.confirmed} />
                                </div>
                              </div>
                            </div>

                            {/* Organizer Ticket & Revenue Statistics Dashboard */}
                            <div className="bg-white dark:bg-slate-900/88 border border-slate-200 dark:border-white/15 rounded-2xl p-5 sm:p-6 space-y-5">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div>
                                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                    <Coins className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                                    <span>Thống kê tiền vé &amp; doanh thu sự kiện</span>
                                  </h2>
                                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                    Tổng hợp doanh thu vé và số lượng vé đã bán/đăng ký trên các sự kiện bạn tổ chức
                                    {organizerTicketStats.totalPlatformFee > 0
                                      ? ` · Phí nền tảng (${PLATFORM_SERVICE_FEE_PERCENT}%): ${formatMoneyVND(
                                          organizerTicketStats.totalPlatformFee
                                        )}`
                                      : ''}
                                  </p>
                                </div>
                                {myRequests.length > 0 && (
                                  <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950/75 border border-slate-200 dark:border-white/10 self-start sm:self-auto">
                                    {(
                                      [
                                        { key: 'all', label: 'Tất cả' },
                                        { key: 'paid', label: 'Vé có phí' },
                                        { key: 'free', label: 'Vé miễn phí' },
                                      ] as const
                                    ).map((opt) => (
                                      <button
                                        key={opt.key}
                                        type="button"
                                        onClick={() => setOrganizerRevFilter(opt.key)}
                                        className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                                          organizerRevFilter === opt.key
                                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                        }`}
                                      >
                                        {opt.label}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                                <div className="rounded-xl p-4 bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200/80 dark:border-indigo-400/25">
                                  <div className="flex items-center justify-between gap-2 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                                    <span>Tổng doanh thu vé</span>
                                    <Wallet className="w-4 h-4 shrink-0" />
                                  </div>
                                  <div className="mt-1.5 text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                                    {formatMoneyVND(organizerTicketStats.totalRevenue)}
                                  </div>
                                  <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                                    Thực nhận sau phí:{' '}
                                    <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                                      {formatMoneyVND(organizerTicketStats.totalNetRevenue)}
                                    </span>
                                  </div>
                                </div>

                                <div className="rounded-xl p-4 bg-slate-50/80 dark:bg-slate-950/50 border border-slate-200 dark:border-white/10">
                                  <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                                    <span>Tổng vé đã bán / đăng ký</span>
                                    <Ticket className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                                  </div>
                                  <div className="mt-1.5 text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                                    {formatNumberVN(organizerTicketStats.totalTicketsSold)}{' '}
                                    <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                                      vé
                                    </span>
                                  </div>
                                  <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                    Trên {myRequests.length} sự kiện do bạn tạo
                                  </div>
                                </div>

                                <div className="rounded-xl p-4 bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-400/25">
                                  <div className="flex items-center justify-between gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                                    <span>Số lượng vé miễn phí</span>
                                    <Users className="w-4 h-4 shrink-0" />
                                  </div>
                                  <div className="mt-1.5 text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                                    {formatNumberVN(organizerTicketStats.freeTicketsCount)}{' '}
                                    <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                                      vé
                                    </span>
                                  </div>
                                  <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                                    {organizerTicketStats.freeEventsCount} sự kiện miễn phí
                                  </div>
                                </div>

                                <div className="rounded-xl p-4 bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-400/25">
                                  <div className="flex items-center justify-between gap-2 text-xs font-medium text-amber-700 dark:text-amber-300">
                                    <span>Số lượng vé có phí</span>
                                    <Coins className="w-4 h-4 shrink-0" />
                                  </div>
                                  <div className="mt-1.5 text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                                    {formatNumberVN(organizerTicketStats.paidTicketsCount)}{' '}
                                    <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                                      vé
                                    </span>
                                  </div>
                                  <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                                    {organizerTicketStats.paidEventsCount} sự kiện có phí
                                  </div>
                                </div>
                              </div>

                              {myRequests.length > 0 && (
                                filteredOrganizerBreakdown.length === 0 ? (
                                  <div className="rounded-xl border border-dashed border-slate-200 dark:border-white/15 p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                                    Không có sự kiện nào phù hợp với bộ lọc loại vé đang chọn.
                                  </div>
                                ) : (
                                  <div>
                                    {/* Desktop breakdown table */}
                                    <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10">
                                      <table className="w-full text-left border-collapse">
                                        <thead>
                                          <tr className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-white/10 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                            <th className="py-2.5 px-3.5">Sự kiện</th>
                                            <th className="py-2.5 px-3.5">Hình thức vé</th>
                                            <th className="py-2.5 px-3.5 text-right">Vé đã bán / ĐK</th>
                                            <th className="py-2.5 px-3.5 text-right">Doanh thu vé</th>
                                            <th className="py-2.5 px-3.5 text-right">Thực nhận dự kiến</th>
                                            <th className="py-2.5 px-3.5 text-right">Chi tiết</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 dark:divide-white/10 text-xs">
                                          {filteredOrganizerBreakdown.map((row) => {
                                            const rowPlanMeta =
                                              PLANNING_STATUS_META[row.event.planningStatus] ||
                                              PLANNING_STATUS_META.pending_review;
                                            return (
                                              <tr
                                                key={row.event.id}
                                                className="hover:bg-slate-50/70 dark:hover:bg-white/[0.03]"
                                              >
                                                <td className="py-3 px-3.5 max-w-[260px]">
                                                  <div className="font-semibold text-slate-900 dark:text-white truncate">
                                                    {row.event.title}
                                                  </div>
                                                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                                                    <span>{formatShortDateVN(row.event.startTime)}</span>
                                                    <span>·</span>
                                                    <span className={rowPlanMeta.textClass}>
                                                      {rowPlanMeta.label}
                                                    </span>
                                                  </div>
                                                </td>
                                                <td className="py-3 px-3.5 whitespace-nowrap">
                                                  {row.isPaid ? (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-400/30 tabular-nums">
                                                      Có phí · {formatMoneyVND(row.unitPrice)}
                                                    </span>
                                                  ) : (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/30">
                                                      Miễn phí (0đ)
                                                    </span>
                                                  )}
                                                </td>
                                                <td className="py-3 px-3.5 text-right font-semibold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                                                  {formatNumberVN(row.soldTickets)} /{' '}
                                                  {formatNumberVN(row.maxSlots)} vé
                                                </td>
                                                <td className="py-3 px-3.5 text-right font-semibold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                                                  {formatMoneyVND(row.grossRevenue)}
                                                </td>
                                                <td className="py-3 px-3.5 text-right tabular-nums whitespace-nowrap">
                                                  <div className="font-semibold text-indigo-600 dark:text-indigo-400">
                                                    {formatMoneyVND(row.netRevenue)}
                                                  </div>
                                                  {row.platformFee > 0 && (
                                                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                                      -{formatMoneyVND(row.platformFee)} ({row.feePercent}%)
                                                    </div>
                                                  )}
                                                </td>
                                                <td className="py-3 px-3.5 text-right whitespace-nowrap">
                                                  {row.event.isPublic !== false ? (
                                                    <button
                                                      type="button"
                                                      onClick={() => smoothOpenEventDetail(row.event.id)}
                                                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 rounded-md cursor-pointer"
                                                    >
                                                      <span>Xem sự kiện</span>
                                                      <ArrowRight className="w-3 h-3" />
                                                    </button>
                                                  ) : (
                                                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                                      Chưa công khai
                                                    </span>
                                                  )}
                                                </td>
                                              </tr>
                                            );
                                          })}
                                        </tbody>
                                      </table>
                                    </div>

                                    {/* Mobile breakdown cards */}
                                    <div className="md:hidden space-y-2.5">
                                      {filteredOrganizerBreakdown.map((row) => (
                                        <div
                                          key={row.event.id}
                                          className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-slate-950/50 p-3.5 space-y-2"
                                        >
                                          <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                              <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                                {row.event.title}
                                              </div>
                                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                                {formatShortDateVN(row.event.startTime)}
                                              </div>
                                            </div>
                                            <span
                                              className={`shrink-0 px-2 py-0.5 text-[11px] font-semibold rounded-md border ${
                                                row.isPaid
                                                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-400/30'
                                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/30'
                                              }`}
                                            >
                                              {row.isPaid ? formatMoneyVND(row.unitPrice) : 'Miễn phí'}
                                            </span>
                                          </div>
                                          <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-slate-200/70 dark:border-white/10 text-[11px]">
                                            <div>
                                              <div className="text-slate-500 dark:text-slate-400">Đã bán</div>
                                              <div className="font-semibold text-slate-900 dark:text-white tabular-nums">
                                                {formatNumberVN(row.soldTickets)}/{formatNumberVN(row.maxSlots)}
                                              </div>
                                            </div>
                                            <div>
                                              <div className="text-slate-500 dark:text-slate-400">Doanh thu</div>
                                              <div className="font-semibold text-slate-900 dark:text-white tabular-nums">
                                                {formatMoneyVND(row.grossRevenue)}
                                              </div>
                                            </div>
                                            <div>
                                              <div className="text-slate-500 dark:text-slate-400">Thực nhận</div>
                                              <div className="font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
                                                {formatMoneyVND(row.netRevenue)}
                                              </div>
                                            </div>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )
                              )}
                            </div>

                            {myRequests.length === 0 ? (
                              <div className="bg-white dark:bg-slate-900/88 border border-slate-200 dark:border-white/15 rounded-2xl p-10 text-center">
                                <ClipboardList className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                                <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
                                  Bạn chưa gửi yêu cầu tổ chức sự kiện nào
                                </h2>
                                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                                  Gửi yêu cầu tổ chức kèm các dịch vụ đi kèm để Ban quản trị tiếp
                                  nhận và phê duyệt trực tiếp trên Cloud Firestore.
                                </p>
                                <button
                                  type="button"
                                  onClick={() => setShowCreateRequestForm(true)}
                                  className="ef-btn-tactile mt-4 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white dark:text-slate-950 bg-slate-950 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 rounded-full cursor-pointer"
                                >
                                  <Plus className="w-4 h-4" />
                                  <span>+ Tạo yêu cầu tổ chức sự kiện</span>
                                </button>
                              </div>
                            ) : (
                              <div className="space-y-5">
                                {myRequests.map((ev, idx) => {
                                  const planMeta =
                                    PLANNING_STATUS_META[ev.planningStatus] ||
                                    PLANNING_STATUS_META.pending_review;
                                  const statusMeta =
                                    EVENT_STATUS_META[ev.status] || EVENT_STATUS_META.upcoming;
                                  const isRejected = ev.planningStatus === 'rejected';
                                  const currentStepIndex =
                                    ev.planningStatus === 'confirmed'
                                      ? 2
                                      : ev.planningStatus === 'planning'
                                      ? 1
                                      : ev.planningStatus === 'rejected'
                                      ? 2
                                      : 0;
                                  const stepItems = [
                                    { key: 'pending_review', label: 'Chờ duyệt' },
                                    { key: 'planning', label: 'Đang xử lý / Triển khai' },
                                    {
                                      key: isRejected ? 'rejected' : 'confirmed',
                                      label: isRejected ? 'Từ chối' : 'Đã duyệt',
                                    },
                                  ];
                                  const serviceFeedbacks = ev.requestedServices.filter(
                                    (s) => s.adminNote && s.adminNote.trim().length > 0
                                  );

                                  return (
                                    <article
                                      key={ev.id}
                                      style={{ animationDelay: `${Math.min(idx, 5) * 60}ms` }}
                                      className="animate-ef-fade-up bg-white dark:bg-slate-900/88 border border-slate-200 dark:border-white/15 rounded-2xl overflow-hidden"
                                    >
                                      <div className="grid grid-cols-1 lg:grid-cols-12">
                                        <div className="lg:col-span-4 aspect-video lg:aspect-auto bg-slate-100 dark:bg-slate-800">
                                          <EventBanner
                                            src={ev.bannerUrl}
                                            alt={ev.title}
                                            category={ev.category}
                                            className="w-full h-full"
                                          />
                                        </div>

                                        <div className="lg:col-span-8 p-4 sm:p-6 space-y-5">
                                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-3">
                                            <div>
                                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                                {unreadRequestIds.has(ev.id) && (
                                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 font-bold bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-400/30 rounded-md">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                                                    <span>Mới cập nhật</span>
                                                  </span>
                                                )}
                                                <span
                                                  className={`px-2.5 py-1 font-semibold border rounded-md ${planMeta.bgClass} ${planMeta.textClass}`}
                                                >
                                                  Duyệt từ Admin: {planMeta.label}
                                                </span>
                                                <span
                                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 font-semibold border rounded-md ${
                                                    getEventCategoryMeta(ev.category).badgeClass
                                                  }`}
                                                >
                                                  <span
                                                    className={`w-1.5 h-1.5 rounded-full ${
                                                      getEventCategoryMeta(ev.category).dotClass
                                                    }`}
                                                  />
                                                  <span>{ev.category}</span>
                                                </span>
                                                <span
                                                  className={`px-2.5 py-1 font-medium border rounded-md ${
                                                    ev.isPublic
                                                      ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-400/30 text-emerald-700 dark:text-emerald-300'
                                                      : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300'
                                                  }`}
                                                >
                                                  {ev.isPublic
                                                    ? `Đang mở công khai (${statusMeta.label})`
                                                    : 'Chưa mở đăng ký công khai'}
                                                </span>
                                              </div>

                                              <h3 className="mt-2.5 text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                                                {ev.title}
                                              </h3>
                                            </div>

                                            <div className="text-left sm:text-right text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0 space-y-0.5">
                                              <div>Quy mô tối đa: {ev.maxSlots} vé</div>
                                              <div
                                                className={`font-semibold ${
                                                  isEventPaid(ev)
                                                    ? 'text-indigo-700 dark:text-indigo-300'
                                                    : 'text-emerald-700 dark:text-emerald-300'
                                                }`}
                                              >
                                                {isEventPaid(ev)
                                                  ? `Vé: ${getEventDisplayPriceInfo(ev).label} (Phí ${ev.platformFeePercent ?? PLATFORM_SERVICE_FEE_PERCENT}%)`
                                                  : 'Vé: Miễn phí (0đ)'}
                                              </div>
                                              {ev.isPublic && (
                                                <div className="font-semibold text-indigo-700 dark:text-indigo-300">
                                                  Đã đăng ký: {getLiveRegisteredCount(ev)}/{ev.maxSlots}
                                                </div>
                                              )}
                                            </div>
                                          </div>

                                          {isRejected && (ev.rejectionReason || ev.adminResponseNote) && (
                                            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-400/35 text-xs text-rose-900 dark:text-rose-200 flex items-start gap-2.5">
                                              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                                              <div className="space-y-0.5">
                                                <div className="font-bold">Lý do từ chối từ Ban quản trị</div>
                                                <p className="leading-relaxed">
                                                  {ev.rejectionReason || ev.adminResponseNote}
                                                </p>
                                              </div>
                                            </div>
                                          )}

                                          {/* Visual 3-Step Approval Timeline */}
                                          <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50/90 dark:bg-slate-950/65 border border-slate-200/80 dark:border-white/10 space-y-2.5">
                                            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                              <span>Tiến trình phê duyệt yêu cầu</span>
                                              <span className={planMeta.textClass}>{planMeta.label}</span>
                                            </div>
                                            <div className="grid grid-cols-3 gap-2">
                                              {stepItems.map((step, stepIdx) => {
                                                const isReached = stepIdx <= currentStepIndex;
                                                const isFinalReject = isRejected && stepIdx === 2;
                                                const isCurrent = stepIdx === currentStepIndex;

                                                return (
                                                  <div key={step.key} className="space-y-1.5">
                                                    <div
                                                      className={`h-1.5 rounded-full transition-colors ${
                                                        isFinalReject
                                                          ? 'bg-rose-500'
                                                          : isReached
                                                          ? isCurrent && ev.planningStatus === 'confirmed'
                                                            ? 'bg-emerald-500'
                                                            : 'bg-indigo-600 dark:bg-indigo-500'
                                                          : 'bg-slate-200 dark:bg-white/10'
                                                      }`}
                                                    />
                                                    <div className="flex items-center gap-1.5 text-[11px] leading-tight">
                                                      <span
                                                        className={`w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums ${
                                                          isFinalReject
                                                            ? 'bg-rose-600 text-white'
                                                            : isReached
                                                            ? isCurrent && ev.planningStatus === 'confirmed'
                                                              ? 'bg-emerald-600 text-white'
                                                              : 'bg-indigo-600 text-white'
                                                            : 'bg-slate-200 dark:bg-white/15 text-slate-500 dark:text-slate-400'
                                                        }`}
                                                      >
                                                        {isFinalReject ? (
                                                          <X className="w-2.5 h-2.5" />
                                                        ) : isReached && stepIdx < currentStepIndex ? (
                                                          <Check className="w-2.5 h-2.5" />
                                                        ) : (
                                                          stepIdx + 1
                                                        )}
                                                      </span>
                                                      <span
                                                        className={`truncate ${
                                                          isFinalReject
                                                            ? 'font-bold text-rose-700 dark:text-rose-300'
                                                            : isCurrent
                                                            ? 'font-bold text-slate-900 dark:text-white'
                                                            : isReached
                                                            ? 'font-medium text-slate-700 dark:text-slate-200'
                                                            : 'text-slate-400 dark:text-slate-500'
                                                        }`}
                                                      >
                                                        {step.label}
                                                      </span>
                                                    </div>
                                                  </div>
                                                );
                                              })}
                                            </div>
                                          </div>

                                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600 dark:text-slate-300">
                                            <div className="flex items-center gap-2 tabular-nums">
                                              <Calendar className="w-4 h-4 text-rose-500 shrink-0" />
                                              <span>
                                                {formatDateTimeVN(ev.startTime)} →{' '}
                                                {formatShortDateVN(ev.endTime)}
                                              </span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                              <MapPin className="w-4 h-4 text-rose-500 shrink-0" />
                                              <span className="truncate">{ev.location}</span>
                                            </div>
                                          </div>

                                          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                                            {ev.description}
                                          </p>

                                          {ev.galleryImages && ev.galleryImages.length > 0 && (
                                            <div className="pt-1">
                                              <EventGallerySection
                                                galleryImages={ev.galleryImages}
                                                eventTitle={ev.title}
                                              />
                                            </div>
                                          )}

                                          {/* Requested Services Progress */}
                                          <div className="pt-4 border-t border-slate-100 dark:border-white/10 space-y-2.5">
                                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                                              <span className="inline-flex items-center gap-1.5">
                                                <Layers className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                                                <span>
                                                  Dịch vụ đi kèm đã yêu cầu (
                                                  {ev.requestedServices.length})
                                                </span>
                                              </span>
                                              <div className="flex items-center gap-3 font-normal text-slate-500 dark:text-slate-400">
                                                <span>
                                                  Khách mời dự kiến: {ev.invitedGuests.length}
                                                </span>
                                                {ev.isPublic && (
                                                  <button
                                                    type="button"
                                                    onClick={() => smoothOpenEventDetail(ev.id)}
                                                    className="font-semibold text-indigo-700 dark:text-indigo-300 hover:text-indigo-800 dark:hover:text-indigo-200 cursor-pointer"
                                                  >
                                                    Xem trang công khai →
                                                  </button>
                                                )}
                                              </div>
                                            </div>

                                            {ev.requestedServices.length === 0 ? (
                                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                                Chưa có dịch vụ đi kèm được ghi nhận.
                                              </p>
                                            ) : (
                                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                                {ev.requestedServices.map((srv) => {
                                                  const sMeta =
                                                    SERVICE_STATUS_META[srv.status] ||
                                                    SERVICE_STATUS_META.pending;
                                                  return (
                                                    <div
                                                      key={srv.id}
                                                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/65 border border-slate-200 dark:border-white/10 space-y-1"
                                                    >
                                                      <div className="flex items-start justify-between gap-2">
                                                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                                                          {srv.serviceName}
                                                        </span>
                                                        <span
                                                          className={`px-2 py-0.5 text-[11px] font-semibold border rounded-md whitespace-nowrap shrink-0 ${sMeta.bgClass} ${sMeta.textClass}`}
                                                        >
                                                          {sMeta.label}
                                                        </span>
                                                      </div>
                                                      {srv.quantityOrScope && (
                                                        <div className="text-[11px] text-slate-600 dark:text-slate-300">
                                                          Quy mô: {srv.quantityOrScope}
                                                        </div>
                                                      )}
                                                      {srv.clientNote && (
                                                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                                          Ghi chú của bạn: {srv.clientNote}
                                                        </div>
                                                      )}
                                                      {srv.adminNote && (
                                                        <div className="text-[11px] text-indigo-700 dark:text-indigo-300 font-medium">
                                                          Phản hồi Admin: {srv.adminNote}
                                                        </div>
                                                      )}
                                                    </div>
                                                  );
                                                })}
                                              </div>
                                            )}
                                          </div>

                                          {/* Prominent Admin Response Panel */}
                                          <div
                                            className={`p-3.5 rounded-xl border space-y-1.5 ${
                                              isRejected
                                                ? 'bg-rose-50/70 dark:bg-rose-500/15 border-rose-200 dark:border-rose-400/30'
                                                : ev.adminResponseNote || serviceFeedbacks.length > 0
                                                ? 'bg-indigo-50/70 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-400/30'
                                                : 'bg-slate-50 dark:bg-slate-950/65 border-slate-200/80 dark:border-white/10'
                                            }`}
                                          >
                                            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                                              <MessageSquare
                                                className={`w-3.5 h-3.5 shrink-0 ${
                                                  isRejected
                                                    ? 'text-rose-600 dark:text-rose-400'
                                                    : 'text-indigo-600 dark:text-indigo-400'
                                                }`}
                                              />
                                              <span>Phản hồi từ Ban quản trị</span>
                                            </div>
                                            {ev.adminResponseNote ? (
                                              <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                                                {ev.adminResponseNote}
                                              </p>
                                            ) : serviceFeedbacks.length > 0 ? (
                                              <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                                                {serviceFeedbacks.map((sf) => (
                                                  <li key={sf.id}>
                                                    <strong className="text-slate-900 dark:text-white">
                                                      {sf.serviceName}:
                                                    </strong>{' '}
                                                    {sf.adminNote}
                                                  </li>
                                                ))}
                                              </ul>
                                            ) : (
                                              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                                                Yêu cầu của bạn đã được lưu trên Cloud Firestore.
                                                Ban quản trị sẽ cập nhật ghi chú điều phối và phản
                                                hồi chi tiết tại đây.
                                              </p>
                                            )}
                                          </div>

                                          {/* User Edit / Cancel Controls OR Approved Event Organizer Management */}
                                          <div className="pt-3 border-t border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-between gap-2.5">
                                            {ev.planningStatus === 'pending_review' || ev.planningStatus === 'rejected' ? (
                                              <>
                                                <span className="text-xs text-slate-500 dark:text-slate-400">
                                                  {ev.planningStatus === 'rejected'
                                                    ? 'Bạn có thể chỉnh sửa thông tin theo góp ý và gửi duyệt lại.'
                                                    : 'Bạn có thể chỉnh sửa hoặc hủy yêu cầu khi Ban quản trị chưa duyệt.'}
                                                </span>
                                                <div className="flex flex-wrap items-center gap-2">
                                                  <button
                                                    type="button"
                                                    onClick={() => openEditRequestForm(ev)}
                                                    className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full cursor-pointer transition-colors ${
                                                      ev.planningStatus === 'rejected'
                                                        ? 'text-white bg-indigo-600 hover:bg-indigo-700'
                                                        : 'text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15'
                                                    }`}
                                                  >
                                                    <Edit3 className="w-3.5 h-3.5" />
                                                    <span>
                                                      {ev.planningStatus === 'rejected'
                                                        ? 'Chỉnh sửa & Gửi duyệt lại'
                                                        : 'Chỉnh sửa yêu cầu'}
                                                    </span>
                                                  </button>
                                                  <button
                                                    type="button"
                                                    disabled={cancellingRequestId === ev.id}
                                                    onClick={() => setConfirmCancelRequest(ev)}
                                                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 rounded-full cursor-pointer transition-colors disabled:opacity-60"
                                                  >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                    <span>Hủy yêu cầu</span>
                                                  </button>
                                                </div>
                                              </>
                                            ) : ev.planningStatus === 'confirmed' ? (
                                              <>
                                                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                                                  <ShieldCheck className="w-4 h-4 shrink-0" />
                                                  <span>
                                                    Sự kiện đã được Admin duyệt — sẵn sàng quản lý &amp; Check-in.
                                                  </span>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                  <button
                                                    type="button"
                                                    onClick={() => openOrganizerManageEvent(ev, 'checkin')}
                                                    className="ef-btn-tactile min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-full cursor-pointer"
                                                  >
                                                    <QrCode className="w-3.5 h-3.5" />
                                                    <span>Quét QR Check-in</span>
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() => openOrganizerManageEvent(ev, 'attendees')}
                                                    className="ef-btn-tactile min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-full cursor-pointer"
                                                  >
                                                    <SlidersHorizontal className="w-3.5 h-3.5" />
                                                    <span>Quản lý sự kiện</span>
                                                  </button>
                                                </div>
                                              </>
                                            ) : (
                                              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                                                <Lock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                                                <span>
                                                  Yêu cầu đã được Ban quản trị tiếp nhận xử lý — khóa chỉnh sửa &amp; hủy trực tiếp.
                                                </span>
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      </div>
                                    </article>
                                  );
                                })}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    {/* Tab 3: Sự kiện đang tổ chức (Approved Organizer Workspace & Revenue Analytics) */}
                    {myEventsTab === 'managing' && (
                      <div className="space-y-6">
                        {managedEvent ? (
                          <OrganizerEventManagePanel
                            event={managedEvent}
                            allEvents={events}
                            currentUser={currentUser}
                            isDark={theme === 'dark'}
                            initialTab={managingInitialTab}
                            onBack={() => setManagingEventId(null)}
                            onOpenPublicDetail={smoothOpenEventDetail}
                            onNotify={onNotify}
                          />
                        ) : (
                          <>
                            {/* Organizer Revenue & Check-in Overview KPIs (Approved Events) */}
                            <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-2xl p-5 sm:p-6 space-y-5">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div>
                                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                    <BarChart3 className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                                    <span>Thống kê doanh thu Người tổ chức</span>
                                  </h2>
                                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                    Tổng hợp từ các sự kiện đã được Admin duyệt (chỉ tính đơn hợp lệ/đã thanh toán, loại trừ đơn đã hủy)
                                  </p>
                                </div>
                                {approvedMyEvents.length > 0 && (
                                  <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950/75 border border-slate-200 dark:border-white/10 self-start sm:self-auto">
                                    <button
                                      type="button"
                                      onClick={() => setManagingChartMode('revenue')}
                                      className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                                        managingChartMode === 'revenue'
                                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                      }`}
                                    >
                                      Doanh thu (VNĐ)
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setManagingChartMode('tickets')}
                                      className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                                        managingChartMode === 'tickets'
                                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                      }`}
                                    >
                                      Lượng vé &amp; Check-in
                                    </button>
                                  </div>
                                )}
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                                <div className="rounded-xl p-4 bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200/80 dark:border-indigo-400/25">
                                  <div className="flex items-center justify-between gap-2 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                                    <span>Tổng doanh thu vé thu được</span>
                                    <Wallet className="w-4 h-4 shrink-0" />
                                  </div>
                                  <div className="mt-1.5 text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                                    {formatMoneyVND(approvedRevenueStats.totalRevenue)}
                                  </div>
                                  <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                                    Thực nhận sau phí:{' '}
                                    <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                                      {formatMoneyVND(approvedRevenueStats.totalNetRevenue)}
                                    </span>
                                  </div>
                                </div>

                                <div className="rounded-xl p-4 bg-slate-50/80 dark:bg-slate-950/50 border border-slate-200 dark:border-white/10">
                                  <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                                    <span>Tổng số vé đã bán / ĐK</span>
                                    <Ticket className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                                  </div>
                                  <div className="mt-1.5 text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                                    {formatNumberVN(approvedRevenueStats.totalTickets)}{' '}
                                    <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                                      vé
                                    </span>
                                  </div>
                                  <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                    {formatNumberVN(approvedRevenueStats.totalPaidTickets)} có phí ·{' '}
                                    {formatNumberVN(approvedRevenueStats.totalFreeTickets)} miễn phí
                                  </div>
                                </div>

                                <div className="rounded-xl p-4 bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-400/25">
                                  <div className="flex items-center justify-between gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                                    <span>Tỷ lệ Check-in thực tế</span>
                                    <TrendingUp className="w-4 h-4 shrink-0" />
                                  </div>
                                  <div className="mt-1.5 text-xl sm:text-2xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                                    {approvedRevenueStats.overallCheckInRate}%
                                  </div>
                                  <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                                    {formatNumberVN(approvedRevenueStats.totalCheckedInTickets)} /{' '}
                                    {formatNumberVN(approvedRevenueStats.totalTickets)} vé hợp lệ đã tham dự
                                  </div>
                                </div>

                                <div className="rounded-xl p-4 bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-400/25">
                                  <div className="flex items-center justify-between gap-2 text-xs font-medium text-amber-700 dark:text-amber-300">
                                    <span>Sự kiện đã duyệt vận hành</span>
                                    <ShieldCheck className="w-4 h-4 shrink-0" />
                                  </div>
                                  <div className="mt-1.5 text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                                    {approvedMyEvents.length}{' '}
                                    <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                                      sự kiện
                                    </span>
                                  </div>
                                  <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                                    Tổng quy mô {formatNumberVN(approvedRevenueStats.totalMaxSlots)} vé
                                  </div>
                                </div>
                              </div>

                              {approvedMyEvents.length > 0 && (
                                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-1">
                                  {/* Visual Chart */}
                                  <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-slate-950/40 p-4 flex flex-col justify-between">
                                    <div className="mb-3">
                                      <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                                        {managingChartMode === 'revenue'
                                          ? 'Biểu đồ doanh thu theo sự kiện'
                                          : 'Biểu đồ lượng vé & Check-in theo sự kiện'}
                                      </h3>
                                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                        {managingChartMode === 'revenue'
                                          ? 'So sánh tổng tiền vé và thực nhận sau phí nền tảng'
                                          : 'So sánh số vé đã đăng ký và số vé đã Check-in thực tế'}
                                      </p>
                                    </div>

                                    {managingChartMode === 'revenue' &&
                                    approvedRevenueStats.totalRevenue === 0 ? (
                                      <div className="h-52 flex flex-col items-center justify-center text-center px-4">
                                        <Coins className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-2" />
                                        <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                          Tổng doanh thu: 0đ
                                        </p>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                          Chưa có đơn vé có phí thanh toán thành công. Bạn có thể chuyển
                                          sang chế độ Lượng vé &amp; Check-in để xem biểu đồ vé.
                                        </p>
                                      </div>
                                    ) : managingChartMode === 'tickets' &&
                                      approvedRevenueStats.totalTickets === 0 ? (
                                      <div className="h-52 flex flex-col items-center justify-center text-center px-4">
                                        <Ticket className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-2" />
                                        <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                          Chưa có lượt đăng ký vé nào (0 vé)
                                        </p>
                                      </div>
                                    ) : (
                                      <div className="h-56 w-full">
                                        <ResponsiveContainer width="100%" height="100%">
                                          <BarChart
                                            data={approvedRevenueStats.chartData}
                                            margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                                          >
                                            <CartesianGrid
                                              strokeDasharray="3 3"
                                              stroke={
                                                theme === 'dark'
                                                  ? 'rgba(255,255,255,0.1)'
                                                  : '#E2E8F0'
                                              }
                                              vertical={false}
                                            />
                                            <XAxis
                                              dataKey="name"
                                              tick={{
                                                fontSize: 10,
                                                fill: theme === 'dark' ? '#94A3B8' : '#64748B',
                                              }}
                                              axisLine={{
                                                stroke:
                                                  theme === 'dark'
                                                    ? 'rgba(255,255,255,0.12)'
                                                    : '#E2E8F0',
                                              }}
                                              tickLine={false}
                                            />
                                            <YAxis
                                              allowDecimals={managingChartMode === 'revenue'}
                                              tick={{
                                                fontSize: 10,
                                                fill: theme === 'dark' ? '#94A3B8' : '#64748B',
                                              }}
                                              axisLine={false}
                                              tickLine={false}
                                              tickFormatter={(val: number) =>
                                                managingChartMode === 'revenue'
                                                  ? val >= 1000000
                                                    ? `${(val / 1000000).toFixed(1)}tr`
                                                    : val >= 1000
                                                    ? `${Math.round(val / 1000)}k`
                                                    : String(val)
                                                  : String(val)
                                              }
                                            />
                                            <Tooltip
                                              formatter={(val) =>
                                                managingChartMode === 'revenue'
                                                  ? formatMoneyVND(Number(val ?? 0))
                                                  : `${formatNumberVN(Number(val ?? 0))} vé`
                                              }
                                              contentStyle={{
                                                backgroundColor:
                                                  theme === 'dark' ? '#0F172A' : '#FFFFFF',
                                                borderColor:
                                                  theme === 'dark'
                                                    ? 'rgba(255,255,255,0.15)'
                                                    : '#E2E8F0',
                                                color: theme === 'dark' ? '#F8FAFC' : '#0F172A',
                                                borderRadius: '8px',
                                                fontSize: '12px',
                                              }}
                                              itemStyle={{
                                                color: theme === 'dark' ? '#E2E8F0' : '#0F172A',
                                              }}
                                              labelStyle={{
                                                color: theme === 'dark' ? '#F8FAFC' : '#0F172A',
                                                fontWeight: 600,
                                              }}
                                            />
                                            {managingChartMode === 'revenue' ? (
                                              <>
                                                <Bar
                                                  dataKey="grossRevenue"
                                                  name="Tổng tiền vé"
                                                  fill="#4F46E5"
                                                  radius={[4, 4, 0, 0]}
                                                />
                                                <Bar
                                                  dataKey="netRevenue"
                                                  name="Thực nhận BTC"
                                                  fill="#10B981"
                                                  radius={[4, 4, 0, 0]}
                                                />
                                              </>
                                            ) : (
                                              <>
                                                <Bar
                                                  dataKey="soldTickets"
                                                  name="Vé đã bán / ĐK"
                                                  fill="#6366F1"
                                                  radius={[4, 4, 0, 0]}
                                                />
                                                <Bar
                                                  dataKey="checkedInTickets"
                                                  name="Đã Check-in"
                                                  fill="#10B981"
                                                  radius={[4, 4, 0, 0]}
                                                />
                                              </>
                                            )}
                                          </BarChart>
                                        </ResponsiveContainer>
                                      </div>
                                    )}
                                  </div>

                                  {/* Per-Event Revenue Summary Table */}
                                  <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-white/10 overflow-hidden flex flex-col">
                                    <div className="px-4 py-3 bg-slate-50/70 dark:bg-slate-950/60 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
                                      <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                                        Bảng tổng hợp doanh thu từng sự kiện ({approvedRevenueStats.eventRows.length})
                                      </h3>
                                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                        Dữ liệu thời gian thực
                                      </span>
                                    </div>

                                    <div className="hidden md:block overflow-x-auto">
                                      <table className="w-full text-left border-collapse">
                                        <thead>
                                          <tr className="bg-slate-50 dark:bg-slate-950/40 border-b border-slate-200 dark:border-white/10 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                            <th className="py-2.5 px-3">Sự kiện</th>
                                            <th className="py-2.5 px-3">Giá vé</th>
                                            <th className="py-2.5 px-3 text-right">Đã bán / Quy mô</th>
                                            <th className="py-2.5 px-3 text-right">Check-in</th>
                                            <th className="py-2.5 px-3 text-right">Doanh thu</th>
                                            <th className="py-2.5 px-3 text-right">Chi tiết</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 dark:divide-white/10 text-xs">
                                          {approvedRevenueStats.eventRows.map((row) => (
                                            <tr
                                              key={row.event.id}
                                              className="hover:bg-slate-50/70 dark:hover:bg-white/[0.03]"
                                            >
                                              <td className="py-2.5 px-3 max-w-[185px]">
                                                <div className="font-semibold text-slate-900 dark:text-white truncate">
                                                  {row.event.title}
                                                </div>
                                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                                  {formatShortDateVN(row.event.startTime)}
                                                </div>
                                              </td>
                                              <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">
                                                {row.isPaid ? (
                                                  <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                                                    {formatMoneyVND(row.unitPrice)}
                                                  </span>
                                                ) : (
                                                  <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                                                    Miễn phí (0đ)
                                                  </span>
                                                )}
                                              </td>
                                              <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                                                <div className="font-semibold text-slate-900 dark:text-white">
                                                  {formatNumberVN(row.soldTickets)} /{' '}
                                                  {formatNumberVN(row.maxSlots)}
                                                </div>
                                                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                                  {row.fillRate}% quy mô
                                                </div>
                                              </td>
                                              <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                                                <div className="font-semibold text-emerald-600 dark:text-emerald-400">
                                                  {row.checkInRate}%
                                                </div>
                                                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                                  {formatNumberVN(row.checkedInTickets)}/
                                                  {formatNumberVN(row.soldTickets)} vé
                                                </div>
                                              </td>
                                              <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                                                <div className="font-bold text-slate-900 dark:text-white">
                                                  {formatMoneyVND(row.grossRevenue)}
                                                </div>
                                                {row.grossRevenue > 0 && (
                                                  <div className="text-[10px] text-indigo-600 dark:text-indigo-400">
                                                    Nhận: {formatMoneyVND(row.netRevenue)}
                                                  </div>
                                                )}
                                              </td>
                                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    openOrganizerManageEvent(row.event, 'stats')
                                                  }
                                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 rounded-md cursor-pointer"
                                                >
                                                  <span>Xem biểu đồ</span>
                                                  <ArrowRight className="w-3 h-3" />
                                                </button>
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>

                                    {/* Mobile Breakdown Cards */}
                                    <div className="md:hidden divide-y divide-slate-100 dark:divide-white/10">
                                      {approvedRevenueStats.eventRows.map((row) => (
                                        <div key={row.event.id} className="p-3.5 space-y-2">
                                          <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                              <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                                {row.event.title}
                                              </div>
                                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                                {row.isPaid
                                                  ? `Giá vé: ${formatMoneyVND(row.unitPrice)}`
                                                  : 'Vé miễn phí (0đ)'}
                                              </div>
                                            </div>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                openOrganizerManageEvent(row.event, 'stats')
                                              }
                                              className="shrink-0 px-2 py-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/15 rounded-md cursor-pointer"
                                            >
                                              Chi tiết
                                            </button>
                                          </div>
                                          <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-slate-100 dark:border-white/10 text-[11px] tabular-nums">
                                            <div>
                                              <div className="text-slate-500 dark:text-slate-400">
                                                Đã bán
                                              </div>
                                              <div className="font-semibold text-slate-900 dark:text-white">
                                                {formatNumberVN(row.soldTickets)}/
                                                {formatNumberVN(row.maxSlots)}
                                              </div>
                                            </div>
                                            <div>
                                              <div className="text-slate-500 dark:text-slate-400">
                                                Check-in
                                              </div>
                                              <div className="font-semibold text-emerald-600 dark:text-emerald-400">
                                                {row.checkInRate}%
                                              </div>
                                            </div>
                                            <div>
                                              <div className="text-slate-500 dark:text-slate-400">
                                                Doanh thu
                                              </div>
                                              <div className="font-bold text-slate-900 dark:text-white">
                                                {formatMoneyVND(row.grossRevenue)}
                                              </div>
                                            </div>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>

                            {approvedMyEvents.length === 0 ? (
                              <div className="bg-white dark:bg-slate-900/88 border border-slate-200 dark:border-white/15 rounded-2xl p-10 text-center space-y-3">
                                <SlidersHorizontal className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                                  Bạn chưa có sự kiện nào đã được Admin duyệt
                                </h2>
                                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                                  Khi Ban quản trị phê duyệt yêu cầu tổ chức sự kiện của bạn, sự kiện
                                  sẽ xuất hiện tại đây để bạn chỉnh sửa thông tin, theo dõi người
                                  tham dự, xem doanh thu và quét mã QR Check-in.
                                </p>
                                <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setMyEventsTab('requests');
                                      onNavigatePage('tickets', 'requests');
                                    }}
                                    className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 rounded-full cursor-pointer"
                                  >
                                    Xem yêu cầu tổ chức ({myRequests.length})
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      openNewRequestForm();
                                      onNavigatePage('tickets', 'requests');
                                    }}
                                    className="ef-btn-tactile inline-flex items-center gap-2 px-5 py-2 text-xs sm:text-sm font-semibold text-white dark:text-slate-950 bg-slate-950 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 rounded-full cursor-pointer"
                                  >
                                    <Plus className="w-4 h-4" />
                                    <span>Tạo yêu cầu tổ chức sự kiện</span>
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                                {approvedRevenueStats.eventRows.map((row, idx) => {
                                  const ev = row.event;
                                  const opStatusMeta =
                                    EVENT_STATUS_META[ev.status] || EVENT_STATUS_META.upcoming;

                                  return (
                                    <article
                                      key={ev.id}
                                      style={{ animationDelay: `${Math.min(idx, 5) * 60}ms` }}
                                      className="animate-ef-fade-up bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-2xl overflow-hidden flex flex-col justify-between"
                                    >
                                      <div>
                                        <div className="relative aspect-video w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                          <EventBanner
                                            src={ev.bannerUrl}
                                            alt={ev.title}
                                            category={ev.category}
                                            className="w-full h-full"
                                          />
                                          <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                                            <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-600 text-white rounded-full shadow-xs">
                                              <ShieldCheck className="w-3 h-3" />
                                              Đã duyệt
                                            </span>
                                            <span
                                              className={`inline-flex items-center px-2.5 py-1 text-[11px] font-semibold border rounded-full shadow-xs ${opStatusMeta.bgClass} ${opStatusMeta.textClass}`}
                                            >
                                              {ev.status === 'paused'
                                                ? 'Đóng đăng ký'
                                                : opStatusMeta.label}
                                            </span>
                                          </div>
                                        </div>

                                        <div className="p-5 space-y-3">
                                          <h3 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
                                            {ev.title}
                                          </h3>

                                          <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                                            <div className="flex items-center gap-2 tabular-nums">
                                              <Calendar className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                              <span>{formatDateTimeVN(ev.startTime)}</span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                              <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                              <span className="truncate">{ev.location}</span>
                                            </div>
                                          </div>

                                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-white/10 text-xs">
                                            <div>
                                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                                Vé đã bán / ĐK
                                              </div>
                                              <div className="font-bold text-slate-900 dark:text-white tabular-nums">
                                                {formatNumberVN(row.soldTickets)}/
                                                {formatNumberVN(row.maxSlots)}
                                              </div>
                                            </div>
                                            <div>
                                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                                Check-in
                                              </div>
                                              <div className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                                {formatNumberVN(row.checkedInTickets)} ({row.checkInRate}%)
                                              </div>
                                            </div>
                                            <div>
                                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                                Giá vé
                                              </div>
                                              <div className="font-bold text-slate-900 dark:text-white tabular-nums">
                                                {row.isPaid
                                                  ? formatMoneyVND(row.unitPrice)
                                                  : 'Miễn phí'}
                                              </div>
                                            </div>
                                            <div>
                                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                                Doanh thu
                                              </div>
                                              <div className="font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                                                {formatMoneyVND(row.grossRevenue)}
                                              </div>
                                            </div>
                                          </div>
                                        </div>
                                      </div>

                                      <div className="px-5 pb-5 pt-2 border-t border-slate-100 dark:border-white/10 flex flex-wrap items-center gap-2">
                                        <button
                                          type="button"
                                          onClick={() => openOrganizerManageEvent(ev, 'checkin')}
                                          className="ef-btn-tactile flex-1 min-w-[140px] min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl cursor-pointer"
                                        >
                                          <QrCode className="w-3.5 h-3.5" />
                                          <span>Quét QR Check-in</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => openOrganizerManageEvent(ev, 'attendees')}
                                          className="ef-btn-tactile min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 rounded-xl cursor-pointer"
                                        >
                                          <Users className="w-3.5 h-3.5" />
                                          <span>Tham dự</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => openOrganizerManageEvent(ev, 'stats')}
                                          className="ef-btn-tactile min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 rounded-xl cursor-pointer"
                                        >
                                          <BarChart3 className="w-3.5 h-3.5" />
                                          <span>Doanh thu</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => openOrganizerManageEvent(ev, 'edit')}
                                          className="ef-btn-tactile min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 rounded-xl cursor-pointer"
                                        >
                                          <Edit3 className="w-3.5 h-3.5" />
                                          <span>Sửa</span>
                                        </button>
                                      </div>
                                    </article>
                                  );
                                })}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}
                    </DirectionalTabPanel>
                  </div>
                )}
              </section>
            )}
          </DirectionalTabPanel>
        </div>
      </main>

      {/* Enterprise Corporate Footer across all public views */}
      <PublicFooter
        publicContact={publicContact}
        activePage={activePage}
        onNavigatePage={smoothNavigatePage}
        onBookOrganization={() => handleBookOrganization()}
      />

      {/* Feedback Modal with smooth scale + backdrop-blur enter/exit */}
      <AnimatedModal
        isOpen={Boolean(feedbackReg)}
        onClose={() => setFeedbackReg(null)}
        maxWidthClassName="max-w-md"
        backdropClassName="bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-xs p-4"
        panelClassName="bg-white dark:bg-slate-900/95 dark:backdrop-blur-2xl border border-slate-200 dark:border-white/15 rounded-2xl w-full p-6 space-y-4 shadow-xl"
      >
        {activeFeedbackReg && (
          <>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Đánh giá sự kiện
              </h2>
              <button
                type="button"
                onClick={() => setFeedbackReg(null)}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeFeedbackReg.eventTitle}
            </p>

            <form onSubmit={handleSubmitTicketFeedback} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Mức độ hài lòng
                </label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRatingValue(star)}
                      className="p-1 cursor-pointer transition-transform hover:scale-110"
                    >
                      <Star
                        className={`w-6 h-6 ${
                          star <= ratingValue
                            ? 'text-amber-500 fill-amber-400'
                            : 'text-slate-300 dark:text-slate-600'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Nhận xét của bạn
                </label>
                <textarea
                  rows={3}
                  required
                  value={ratingComment}
                  onChange={(e) => setRatingComment(e.target.value)}
                  placeholder="Chia sẻ cảm nhận về nội dung, diễn giả và công tác tổ chức..."
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-900 dark:focus:border-indigo-400"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFeedbackReg(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 rounded-full cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={sendingFeedback}
                  className="ef-btn-tactile inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-full cursor-pointer disabled:opacity-60"
                >
                  {sendingFeedback && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{sendingFeedback ? 'Đang gửi...' : 'Gửi đánh giá'}</span>
                </button>
              </div>
            </form>
          </>
        )}
      </AnimatedModal>

      {/* Enlarged High-Contrast QR Zoom Modal */}
      {zoomQrReg && (
        <QrZoomModal
          registration={zoomQrReg}
          event={events.find((e) => e.id === zoomQrReg.eventId)}
          onClose={() => setZoomQrReg(null)}
          onNotify={onNotify}
        />
      )}

      {/* Unified Confirm Modal for Ticket Cancellation */}
      <ConfirmModal
        isOpen={Boolean(confirmCancelTicketReg)}
        title="Hủy đăng ký tham gia sự kiện?"
        description={
          confirmCancelTicketReg
            ? `Bạn chắc chắn muốn hủy vé ${confirmCancelTicketReg.ticketCode} cho sự kiện "${confirmCancelTicketReg.eventTitle}"? Hệ thống sẽ hoàn trả 1 chỗ trống lên Cloud Firestore.`
            : ''
        }
        confirmLabel="Xác nhận hủy vé"
        cancelLabel="Giữ lại vé"
        tone="danger"
        loading={Boolean(cancellingRegId)}
        onConfirm={handleConfirmCancelTicket}
        onCancel={() => setConfirmCancelTicketReg(null)}
      />

      {/* Unified Confirm Modal for Pending Organization Request Cancellation */}
      <ConfirmModal
        isOpen={Boolean(confirmCancelRequest)}
        title="Hủy yêu cầu tổ chức sự kiện?"
        description={
          confirmCancelRequest
            ? `Yêu cầu "${confirmCancelRequest.title}" sẽ bị xóa khỏi hàng đợi phê duyệt trên Cloud Firestore. Bạn không thể hoàn tác thao tác này.`
            : ''
        }
        confirmLabel="Xác nhận hủy yêu cầu"
        cancelLabel="Giữ lại yêu cầu"
        tone="danger"
        loading={Boolean(cancellingRequestId)}
        onConfirm={handleConfirmCancelRequest}
        onCancel={() => setConfirmCancelRequest(null)}
      />
    </div>
  );
}
