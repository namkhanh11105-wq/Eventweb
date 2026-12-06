import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Coins,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  Filter,
  Globe,
  HelpCircle,
  History,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Phone,
  Plus,
  QrCode,
  RotateCcw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trash2,
  TrendingUp,
  Unlock,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  Wrench,
  X,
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
  checkInByTicketCode,
  createAuditLog,
  createEvent,
  deleteEvent,
  duplicateEvent,
  isAdminEmail,
  moderateEventPlanningStatus,
  updateContactInquiryStatus,
  updateEvent,
  updateEventInvitedGuests,
  updateEventServices,
  updatePublicContact,
  updateRegistrationStatus,
  updateUserAccountStatus,
  updateUserRole,
} from '../services/dataService';
import { AccountMenuDropdown } from './AccountMenuDropdown';
import type { AppTheme } from './AmbientBackground';
import { BrandLogo } from './BrandLogo';
import { ConfirmModal } from './ConfirmModal';
import { EventBanner } from './EventBanner';
import { EventGallerySection } from './EventGalleryLightbox';
import { EventGalleryPicker } from './EventGalleryPicker';
import { EventImagePicker } from './EventImagePicker';
import { ThemeControls } from './ThemeControls';
import { TicketPricingConfigPanel } from './TicketPricingConfigPanel';
import {
  AnimatedModal,
  AnimatedNumber,
  DirectionalTabPanel,
  handleSpotlightMove,
  prefersReducedMotion,
  triggerPageProgress,
  useSlidingIndicator,
  useTabDirection,
} from './MotionPrimitives';
import {
  calculateTicketFeeBreakdown,
  EVENT_CATEGORIES,
  EVENT_STATUS_META,
  exportRegistrationsToCSV,
  formatCurrencyVND,
  formatDateTimeVN,
  formatMoneyVND,
  formatNumberVN,
  formatShortDateVN,
  getEventCategoryMeta,
  getEventDisplayPriceInfo,
  getUserRoleMeta,
  getUserStatusMeta,
  GUEST_RSVP_META,
  GUEST_TYPE_OPTIONS,
  isEventPaid,
  isRegistrationCheckedIn,
  matchesEventCategoryFilter,
  normalizeEventCategory,
  normalizeUserRole,
  normalizeUserStatus,
  PAYMENT_STATUS_META,
  PLANNING_STATUS_META,
  PLATFORM_SERVICE_FEE_PERCENT,
  REGISTRATION_STATUS_META,
  SERVICE_STATUS_META,
  STANDARD_EVENT_CATEGORIES,
  SYSTEM_SERVICE_CATALOG,
  toDatetimeLocalValue,
  USER_ROLE_OPTIONS,
} from '../utils/formatters';
import { playCheckInSound } from '../utils/ticketActions';
import type {
  AppUser,
  AssignableUserRole,
  AuditLogAction,
  AuditLogItem,
  ContactInquiry,
  ContactInquiryStatus,
  EventCategory,
  EventFormInput,
  EventGuest,
  EventItem,
  EventServiceRequest,
  EventStatus,
  GuestCategory,
  GuestRsvpStatus,
  PaymentStatus,
  PlanningStatus,
  PublicContactInfo,
  RegistrationItem,
  RegistrationStatus,
  ServiceRequestStatus,
  TicketTier,
  TicketType,
  UserAccountStatus,
} from '../types';

type AdminSection = 'overview' | 'events' | 'registrations' | 'users' | 'auditLogs' | 'contact';
type EventWorkspaceTab = 'services' | 'guests' | 'participants';
const WS_TAB_ORDER: readonly EventWorkspaceTab[] = ['services', 'guests', 'participants'];

interface AdminLayoutProps {
  currentUser: AppUser;
  events: EventItem[];
  eventsLoading?: boolean;
  registrations: RegistrationItem[];
  users: AppUser[];
  contactInquiries?: ContactInquiry[];
  auditLogs?: AuditLogItem[];
  publicContact: PublicContactInfo;
  permissionWarning?: string | null;
  theme?: AppTheme;
  ambientEnabled?: boolean;
  onToggleTheme?: () => void;
  onToggleAmbient?: () => void;
  onSwitchToUser: () => void;
  onOpenProfileSettings: () => void;
  onLogout: () => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

const SECTION_TITLES: Record<AdminSection, string> = {
  overview: 'Tổng quan điều hành',
  events: 'Quản lý sự kiện',
  registrations: 'Người tham gia & Check-in QR',
  users: 'Tài khoản hệ thống',
  auditLogs: 'Nhật ký hệ thống (Audit Logs)',
  contact: 'Thông tin liên hệ công khai',
};

const AUDIT_ACTION_META: Record<
  AuditLogAction,
  { label: string; badgeClass: string }
> = {
  approve_event: {
    label: 'Duyệt sự kiện',
    badgeClass:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/30',
  },
  reject_event: {
    label: 'Từ chối sự kiện',
    badgeClass:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-400/30',
  },
  update_planning_status: {
    label: 'Cập nhật duyệt',
    badgeClass:
      'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-400/30',
  },
  cancel_ticket: {
    label: 'Hủy vé / Hoàn chỗ',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/30',
  },
  update_user_role: {
    label: 'Phân quyền tài khoản',
    badgeClass:
      'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-400/30',
  },
  update_user_status: {
    label: 'Khóa / Mở tài khoản',
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-white/10 dark:text-slate-200 dark:border-white/15',
  },
};

const CATEGORY_COLORS: Record<string, string> = {
  'Hoạt động ngoại khóa / Teambuilding': '#10B981',
  'Hội thảo / Workshop': '#4F46E5',
  'Tiệc Gala / Ra mắt sản phẩm': '#EC4899',
  'Đào tạo nội bộ': '#0EA5E9',
  'Sự kiện văn hóa / Nghệ thuật / Ca nhạc': '#F59E0B',
  'Hoạt động tình nguyện / Cộng đồng': '#14B8A6',
  Khác: '#64748B',
};

const FALLBACK_PIE_COLORS = ['#6366F1', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899', '#14B8A6', '#64748B'];

function createEmptyForm(): EventFormInput {
  return {
    title: '',
    description: '',
    bannerUrl: '',
    galleryImages: [],
    location: '',
    startTime: '',
    endTime: '',
    maxSlots: 120,
    ticketType: 'free',
    ticketPrice: 0,
    ticketTiers: undefined,
    platformFeePercent: 0,
    platformFeeAmount: 0,
    status: 'ongoing',
    planningStatus: 'confirmed',
    isPublic: true,
    category: EVENT_CATEGORIES[0],
    organizer: 'EventFlow Enterprise',
    organizerVerified: true,
    featured: false,
    speakers: [{ name: '', role: '', company: '' }],
    agenda: [
      { time: '08:30 - 09:00', title: 'Đón khách & Check-in QR', speaker: '' },
      { time: '09:00 - 11:00', title: 'Phiên nội dung chính', speaker: '' },
    ],
    faqs: [
      {
        question: 'Tôi cần chuẩn bị gì khi đến check-in sự kiện?',
        answer: 'Vui lòng mang theo mã QR xác nhận tham gia trên mục Sự kiện đã đăng ký.',
      },
    ],
    rules: 'Vui lòng mang theo mã QR xác nhận khi tham dự.',
  };
}

export function AdminLayout({
  currentUser,
  events,
  eventsLoading = false,
  registrations,
  users,
  contactInquiries = [],
  auditLogs = [],
  publicContact,
  permissionWarning,
  theme = 'light',
  ambientEnabled = true,
  onToggleTheme,
  onToggleAmbient,
  onSwitchToUser,
  onOpenProfileSettings,
  onLogout,
  onNotify,
}: AdminLayoutProps) {
  const isDark = theme === 'dark';
  const [section, setSection] = useState<AdminSection>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isAdminTransitioningOut, setIsAdminTransitioningOut] = useState(false);
  const adminTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!sidebarOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [sidebarOpen]);

  useEffect(() => {
    return () => {
      if (adminTimerRef.current !== null) {
        window.clearTimeout(adminTimerRef.current);
      }
    };
  }, []);

  function runAdminTransition(action: () => void) {
    triggerPageProgress();
    if (prefersReducedMotion()) {
      action();
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    if (adminTimerRef.current !== null) {
      window.clearTimeout(adminTimerRef.current);
    }
    setIsAdminTransitioningOut(true);
    adminTimerRef.current = window.setTimeout(() => {
      action();
      window.scrollTo({ top: 0, behavior: 'auto' });
      setIsAdminTransitioningOut(false);
      adminTimerRef.current = null;
    }, 140);
  }

  // Events list filters
  const [eventSearch, setEventSearch] = useState('');
  const [eventCategoryFilter, setEventCategoryFilter] = useState<'all' | string>('all');
  const [eventPlanningFilter, setEventPlanningFilter] = useState<'all' | PlanningStatus>('all');

  // Per-Event Detail Workspace state (3 isolated tabs per selected event)
  const [workspaceEventId, setWorkspaceEventId] = useState<string | null>(null);
  const [workspaceTab, setWorkspaceTab] = useState<EventWorkspaceTab>('services');

  // Workspace Tab 1: Services & Event-level response editing state
  const [serviceNotesDraft, setServiceNotesDraft] = useState<Record<string, string>>({});
  const [eventResponseDraft, setEventResponseDraft] = useState('');
  const [savingEventResponse, setSavingEventResponse] = useState(false);
  const [newServiceKey, setNewServiceKey] = useState<string>(SYSTEM_SERVICE_CATALOG[0].key);
  const [newCustomServiceName, setNewCustomServiceName] = useState('');
  const [newServiceScope, setNewServiceScope] = useState('');
  const [newServiceAdminNote, setNewServiceAdminNote] = useState('');
  const [savingServices, setSavingServices] = useState(false);

  // Granular pending locks for async mutations
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [togglingPublicId, setTogglingPublicId] = useState<string | null>(null);
  const [updatingStatusEventId, setUpdatingStatusEventId] = useState<string | null>(null);
  const [updatingPlanningEventId, setUpdatingPlanningEventId] = useState<string | null>(null);
  const [pendingRegIds, setPendingRegIds] = useState<Record<string, boolean>>({});
  const [updatingInquiryId, setUpdatingInquiryId] = useState<string | null>(null);

  // Workspace Tab 2: Invited Guests state
  const [guestFullName, setGuestFullName] = useState('');
  const [guestType, setGuestType] = useState<GuestCategory>('VIP');
  const [guestTitle, setGuestTitle] = useState('');
  const [guestOrg, setGuestOrg] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestNote, setGuestNote] = useState('');
  const [guestFilterType, setGuestFilterType] = useState<'all' | GuestCategory>('all');
  const [savingGuests, setSavingGuests] = useState(false);

  // Workspace Tab 3: Event-scoped Participants state
  const [wsParticipantSearch, setWsParticipantSearch] = useState('');
  const [wsParticipantStatus, setWsParticipantStatus] = useState<'all' | RegistrationStatus>('all');
  const [wsQrInput, setWsQrInput] = useState('');
  const [wsCheckingIn, setWsCheckingIn] = useState(false);
  const [wsQrBanner, setWsQrBanner] = useState<{ outcome: 'success' | 'error'; message: string } | null>(null);

  // Global Registrations & Check-in filter
  const [regEventFilter, setRegEventFilter] = useState<string>('all');
  const [regStatusFilter, setRegStatusFilter] = useState<'all' | RegistrationStatus>('all');
  const [regSearch, setRegSearch] = useState('');
  const [qrInput, setQrInput] = useState('');
  const [checkingInQr, setCheckingInQr] = useState(false);
  const [qrBanner, setQrBanner] = useState<{ outcome: 'success' | 'error'; message: string } | null>(null);

  // Audit Logs filters
  const [auditSearch, setAuditSearch] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState<'all' | AuditLogAction>('all');

  // Admin Revenue & Platform Fee filters
  const [revEventFilter, setRevEventFilter] = useState<string>('all');
  const [revRegStatusFilter, setRevRegStatusFilter] = useState<
    'active' | 'confirmed' | 'attended' | 'cancelled' | 'all'
  >('active');
  const [revTicketTypeFilter, setRevTicketTypeFilter] = useState<'all' | 'paid' | 'free'>('all');

  // Public Contact Form state
  const [contactForm, setContactForm] = useState({
    organizationName: publicContact.organizationName,
    adminName: publicContact.adminName,
    phone: publicContact.phone,
    hotline: publicContact.hotline,
    email: publicContact.email,
    officeAddress: publicContact.officeAddress,
    workingHours: publicContact.workingHours,
  });
  const [savingContact, setSavingContact] = useState(false);

  useEffect(() => {
    setContactForm({
      organizationName: publicContact.organizationName,
      adminName: publicContact.adminName,
      phone: publicContact.phone,
      hotline: publicContact.hotline,
      email: publicContact.email,
      officeAddress: publicContact.officeAddress,
      workingHours: publicContact.workingHours,
    });
  }, [publicContact]);

  // Event create/edit modal
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [formState, setFormState] = useState<EventFormInput>(createEmptyForm);
  const [customCategory, setCustomCategory] = useState('');
  const [savingEvent, setSavingEvent] = useState(false);
  const [deleteConfirmEvent, setDeleteConfirmEvent] = useState<EventItem | null>(null);
  const [rejectConfirmEvent, setRejectConfirmEvent] = useState<EventItem | null>(null);

  // User management filters, detail modal & role/lock confirmation states
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | AssignableUserRole>('all');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | UserAccountStatus>('all');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [pendingRoleChange, setPendingRoleChange] = useState<{
    user: AppUser;
    nextRole: AssignableUserRole;
  } | null>(null);
  const [savingUserRole, setSavingUserRole] = useState(false);
  const [pendingLockToggle, setPendingLockToggle] = useState<{
    user: AppUser;
    nextStatus: UserAccountStatus;
  } | null>(null);
  const [savingUserStatus, setSavingUserStatus] = useState(false);

  const workspaceEvent = useMemo(
    () => events.find((e) => e.id === workspaceEventId) || null,
    [events, workspaceEventId]
  );

  useEffect(() => {
    if (!workspaceEvent) return;
    const notes: Record<string, string> = {};
    for (const srv of workspaceEvent.requestedServices) {
      notes[srv.id] = srv.adminNote || '';
    }
    setServiceNotesDraft(notes);
    setEventResponseDraft(workspaceEvent.adminResponseNote || '');
  }, [workspaceEvent]);

  const stats = useMemo(() => {
    const totalEvents = events.length;
    const publicEventsCount = events.filter((e) => e.isPublic !== false).length;
    const pendingReviewCount = events.filter((e) => e.planningStatus === 'pending_review').length;
    const planningCount = events.filter((e) => e.planningStatus === 'planning').length;
    const activeRegistrations = registrations.filter((r) => r.status !== 'cancelled');
    const attendedCount = registrations.filter((r) =>
      isRegistrationCheckedIn(r.status, r.checkedInAt)
    ).length;
    const newInquiriesCount = contactInquiries.filter((i) => i.status === 'new').length;

    const fillRates = events
      .filter((e) => e.maxSlots > 0 && e.status !== 'cancelled' && e.isPublic)
      .map((e) => Math.min(100, (e.registeredCount / e.maxSlots) * 100));
    const avgFillRate =
      fillRates.length > 0
        ? Math.round(fillRates.reduce((a, b) => a + b, 0) / fillRates.length)
        : 0;

    const checkInRate =
      activeRegistrations.length > 0
        ? Math.round((attendedCount / activeRegistrations.length) * 100)
        : 0;

    return {
      totalEvents,
      publicEventsCount,
      pendingReviewCount,
      planningCount,
      totalRegistrations: registrations.length,
      activeRegistrationsCount: activeRegistrations.length,
      attendedCount,
      newInquiriesCount,
      avgFillRate,
      checkInRate,
    };
  }, [events, registrations, contactInquiries]);

  const capacityChartData = useMemo(() => {
    return events.slice(0, 6).map((ev) => ({
      name: ev.title.length > 16 ? `${ev.title.slice(0, 16)}…` : ev.title,
      registered: ev.registeredCount,
      checkedIn: ev.checkedInCount ?? 0,
      maxSlots: ev.maxSlots,
    }));
  }, [events]);

  const categoryChartData = useMemo(() => {
    const eventCategoryMap = new Map<string, string>();
    for (const ev of events) {
      eventCategoryMap.set(ev.id, normalizeEventCategory(ev.category || EVENT_CATEGORIES[0]));
    }
    const counts = new Map<string, number>();
    for (const cat of EVENT_CATEGORIES) {
      counts.set(cat, 0);
    }
    for (const r of registrations) {
      if (r.status === 'cancelled') continue;
      const cat = eventCategoryMap.get(r.eventId);
      if (cat) {
        counts.set(cat, (counts.get(cat) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([name, value], idx) => ({
        name,
        value,
        color: CATEGORY_COLORS[name] || FALLBACK_PIE_COLORS[idx % FALLBACK_PIE_COLORS.length],
      }))
      .filter((d) => d.value > 0);
  }, [events, registrations]);

  const adminRevenueAnalytics = useMemo(() => {
    const eventMap = new Map<string, EventItem>();
    for (const ev of events) {
      eventMap.set(ev.id, ev);
    }

    interface EventRevenueRow {
      eventId: string;
      eventTitle: string;
      organizer: string;
      isPaidEvent: boolean;
      unitPrice: number;
      feePercent: number;
      orderCount: number;
      totalTickets: number;
      paidTickets: number;
      freeTickets: number;
      grossRevenue: number;
      platformFee: number;
      organizerNet: number;
      cancelledValue: number;
    }

    const perEventMap = new Map<string, EventRevenueRow>();

    const ensureRow = (eventId: string, fallbackTitle: string): EventRevenueRow => {
      const existing = perEventMap.get(eventId);
      if (existing) return existing;
      const ev = eventMap.get(eventId);
      const evPaid = ev ? isEventPaid(ev) : false;
      const unitPrice = evPaid && ev ? Math.max(0, Math.round(Number(ev.ticketPrice || 0))) : 0;
      const feePercent = ev
        ? evPaid
          ? Number.isFinite(Number(ev.platformFeePercent))
            ? Number(ev.platformFeePercent)
            : PLATFORM_SERVICE_FEE_PERCENT
          : 0
        : PLATFORM_SERVICE_FEE_PERCENT;
      const created: EventRevenueRow = {
        eventId,
        eventTitle: ev?.title || fallbackTitle || 'Sự kiện không xác định',
        organizer: ev?.organizer || 'EventFlow',
        isPaidEvent: evPaid,
        unitPrice,
        feePercent,
        orderCount: 0,
        totalTickets: 0,
        paidTickets: 0,
        freeTickets: 0,
        grossRevenue: 0,
        platformFee: 0,
        organizerNet: 0,
        cancelledValue: 0,
      };
      perEventMap.set(eventId, created);
      return created;
    };

    if (revRegStatusFilter === 'active' || revRegStatusFilter === 'all') {
      for (const ev of events) {
        if (revEventFilter !== 'all' && ev.id !== revEventFilter) continue;
        const evPaid = isEventPaid(ev);
        if (revTicketTypeFilter === 'paid' && !evPaid) continue;
        if (revTicketTypeFilter === 'free' && evPaid) continue;
        ensureRow(ev.id, ev.title);
      }
    }

    let totalGrossRevenue = 0;
    let totalPlatformFee = 0;
    let totalOrganizerNet = 0;
    let totalTickets = 0;
    let paidTickets = 0;
    let freeTickets = 0;
    let orderCount = 0;
    let paidOrderCount = 0;
    let cancelledValueTotal = 0;

    for (const r of registrations) {
      if (revEventFilter !== 'all' && r.eventId !== revEventFilter) continue;
      if (revRegStatusFilter === 'active' && r.status === 'cancelled') continue;
      if (revRegStatusFilter === 'confirmed' && r.status !== 'confirmed') continue;
      if (revRegStatusFilter === 'attended' && !isRegistrationCheckedIn(r.status, r.checkedInAt)) continue;
      if (revRegStatusFilter === 'cancelled' && r.status !== 'cancelled') continue;

      const rawQty = Number(r.ticketQuantity ?? 1);
      const qty = Number.isFinite(rawQty) && rawQty > 0 ? Math.round(rawQty) : 1;
      const rawUnit = Number(r.unitPrice ?? 0);
      const safeUnit = Number.isFinite(rawUnit) && rawUnit > 0 ? Math.round(rawUnit) : 0;
      const rawTotal = Number(r.totalAmount ?? safeUnit * qty);
      const safeTotal = Number.isFinite(rawTotal) && rawTotal > 0 ? Math.round(rawTotal) : 0;
      const orderIsPaid = r.ticketType === 'paid' || safeTotal > 0;

      if (revTicketTypeFilter === 'paid' && !orderIsPaid) continue;
      if (revTicketTypeFilter === 'free' && orderIsPaid) continue;

      const isRealized = r.status !== 'cancelled' && r.paymentStatus !== 'refunded';
      const ev = eventMap.get(r.eventId);
      const feePercent = orderIsPaid
        ? ev && Number.isFinite(Number(ev.platformFeePercent))
          ? Number(ev.platformFeePercent)
          : PLATFORM_SERVICE_FEE_PERCENT
        : 0;

      const gross = isRealized && orderIsPaid ? safeTotal : 0;
      const platformFee = gross > 0 ? Math.round((gross * feePercent) / 100) : 0;
      const organizerNet = Math.max(0, gross - platformFee);
      const cancelledVal = !isRealized && orderIsPaid ? safeTotal : 0;

      orderCount += 1;
      if (orderIsPaid && isRealized) paidOrderCount += 1;
      totalTickets += qty;
      if (orderIsPaid) paidTickets += qty;
      else freeTickets += qty;
      totalGrossRevenue += gross;
      totalPlatformFee += platformFee;
      totalOrganizerNet += organizerNet;
      cancelledValueTotal += cancelledVal;

      const row = ensureRow(r.eventId, r.eventTitle);
      row.orderCount += 1;
      row.totalTickets += qty;
      if (orderIsPaid) row.paidTickets += qty;
      else row.freeTickets += qty;
      row.grossRevenue += gross;
      row.platformFee += platformFee;
      row.organizerNet += organizerNet;
      row.cancelledValue += cancelledVal;
    }

    const eventRows = Array.from(perEventMap.values()).sort((a, b) => {
      if (b.grossRevenue !== a.grossRevenue) return b.grossRevenue - a.grossRevenue;
      if (b.paidTickets !== a.paidTickets) return b.paidTickets - a.paidTickets;
      if (b.totalTickets !== a.totalTickets) return b.totalTickets - a.totalTickets;
      return a.eventTitle.localeCompare(b.eventTitle, 'vi');
    });

    const chartData = eventRows
      .filter((row) => row.grossRevenue > 0 || row.platformFee > 0)
      .slice(0, 6)
      .map((row) => ({
        name: row.eventTitle.length > 16 ? `${row.eventTitle.slice(0, 16)}…` : row.eventTitle,
        gross: row.grossRevenue,
        platformFee: row.platformFee,
        organizerNet: row.organizerNet,
      }));

    return {
      totalGrossRevenue,
      totalPlatformFee,
      totalOrganizerNet,
      totalTickets,
      paidTickets,
      freeTickets,
      orderCount,
      paidOrderCount,
      cancelledValueTotal,
      eventRows,
      chartData,
    };
  }, [events, registrations, revEventFilter, revRegStatusFilter, revTicketTypeFilter]);

  const filteredEvents = useMemo(() => {
    const q = eventSearch.trim().toLowerCase();
    return events.filter((ev) => {
      if (!matchesEventCategoryFilter(ev.category, eventCategoryFilter)) return false;
      if (eventPlanningFilter !== 'all' && ev.planningStatus !== eventPlanningFilter) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.location.toLowerCase().includes(q) ||
        ev.organizer.toLowerCase().includes(q) ||
        ev.category.toLowerCase().includes(q) ||
        (ev.clientName || '').toLowerCase().includes(q)
      );
    });
  }, [events, eventCategoryFilter, eventPlanningFilter, eventSearch]);

  const filteredRegistrations = useMemo(() => {
    const q = regSearch.trim().toLowerCase();
    return registrations.filter((r) => {
      if (regEventFilter !== 'all' && r.eventId !== regEventFilter) return false;
      if (regStatusFilter !== 'all') {
        if (regStatusFilter === 'attended' || regStatusFilter === 'checked_in') {
          if (!isRegistrationCheckedIn(r.status, r.checkedInAt)) return false;
        } else if (r.status !== regStatusFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        r.guestName.toLowerCase().includes(q) ||
        r.guestEmail.toLowerCase().includes(q) ||
        r.ticketCode.toLowerCase().includes(q) ||
        r.eventTitle.toLowerCase().includes(q) ||
        (r.ticketTierName || '').toLowerCase().includes(q)
      );
    });
  }, [registrations, regEventFilter, regStatusFilter, regSearch]);

  // Scoped participants for the currently opened Event Workspace
  const workspaceEventRegs = useMemo(() => {
    if (!workspaceEvent) return [];
    return registrations.filter((r) => r.eventId === workspaceEvent.id);
  }, [registrations, workspaceEvent]);

  const filteredWorkspaceRegs = useMemo(() => {
    const q = wsParticipantSearch.trim().toLowerCase();
    return workspaceEventRegs.filter((r) => {
      if (wsParticipantStatus !== 'all') {
        if (wsParticipantStatus === 'attended' || wsParticipantStatus === 'checked_in') {
          if (!isRegistrationCheckedIn(r.status, r.checkedInAt)) return false;
        } else if (r.status !== wsParticipantStatus) {
          return false;
        }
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
  }, [workspaceEventRegs, wsParticipantSearch, wsParticipantStatus]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (auditActionFilter !== 'all' && log.action !== auditActionFilter) return false;
      if (!q) return true;
      return (
        log.actorName.toLowerCase().includes(q) ||
        log.actorEmail.toLowerCase().includes(q) ||
        log.targetTitle.toLowerCase().includes(q) ||
        (log.reason || '').toLowerCase().includes(q) ||
        (log.details || '').toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditActionFilter, auditSearch]);

  const filteredWorkspaceGuests = useMemo(() => {
    if (!workspaceEvent) return [];
    if (guestFilterType === 'all') return workspaceEvent.invitedGuests;
    return workspaceEvent.invitedGuests.filter((g) => g.guestType === guestFilterType);
  }, [workspaceEvent, guestFilterType]);

  const userStats = useMemo(() => {
    let activeCount = 0;
    let lockedCount = 0;
    let userCount = 0;
    let adminCount = 0;
    for (const u of users) {
      if (normalizeUserStatus(u.status) === 'locked') lockedCount += 1;
      else activeCount += 1;
      const role = normalizeUserRole(u.role);
      if (role === 'admin') adminCount += 1;
      else userCount += 1;
    }
    return { activeCount, lockedCount, userCount, adminCount };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userRoleFilter !== 'all' && normalizeUserRole(u.role) !== userRoleFilter) {
        return false;
      }
      if (userStatusFilter !== 'all' && normalizeUserStatus(u.status) !== userStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q) ||
        (u.organization || '').toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, userRoleFilter, userStatusFilter]);

  const selectedUserDetail = useMemo(
    () => users.find((u) => u.uid === selectedUserId) || null,
    [users, selectedUserId]
  );

  const selectedUserActivity = useMemo(() => {
    if (!selectedUserDetail) {
      return {
        createdEvents: [] as EventItem[],
        bookedTickets: [] as RegistrationItem[],
      };
    }
    const emailLower = selectedUserDetail.email.trim().toLowerCase();
    const createdEvents = events.filter(
      (ev) =>
        ev.clientUserId === selectedUserDetail.uid ||
        (emailLower && ev.clientEmail?.trim().toLowerCase() === emailLower)
    );
    const bookedTickets = registrations.filter(
      (reg) =>
        reg.userId === selectedUserDetail.uid ||
        (emailLower && reg.guestEmail?.trim().toLowerCase() === emailLower)
    );
    return { createdEvents, bookedTickets };
  }, [selectedUserDetail, events, registrations]);

  function openCreateModal() {
    const start = new Date();
    start.setDate(start.getDate() + 5);
    start.setHours(9, 0, 0, 0);
    const end = new Date(start);
    end.setHours(17, 0, 0, 0);

    setEditingEventId(null);
    setCustomCategory('');
    setFormState({
      ...createEmptyForm(),
      startTime: toDatetimeLocalValue(start.toISOString()),
      endTime: toDatetimeLocalValue(end.toISOString()),
    });
    setEventModalOpen(true);
  }

  function openEditModal(ev: EventItem) {
    const rawCat = String(ev.category || '').trim();
    const normalizedCat = normalizeEventCategory(rawCat);
    const isStandard = (STANDARD_EVENT_CATEGORIES as string[]).includes(normalizedCat);

    setEditingEventId(ev.id);
    setCustomCategory(isStandard ? '' : rawCat === 'Khác' ? '' : rawCat);
    setFormState({
      title: ev.title,
      description: ev.description,
      bannerUrl: ev.bannerUrl || '',
      galleryImages:
        ev.galleryImages && ev.galleryImages.length > 0
          ? ev.galleryImages.map((g, idx) => ({
              id: g.id || `gal-${idx}`,
              url: g.url,
              caption: g.caption || '',
            }))
          : [],
      location: ev.location,
      startTime: toDatetimeLocalValue(ev.startTime),
      endTime: toDatetimeLocalValue(ev.endTime),
      maxSlots: ev.maxSlots,
      ticketType: isEventPaid(ev) ? 'paid' : 'free',
      ticketPrice: isEventPaid(ev) ? Math.round(Number(ev.ticketPrice || 0)) : 0,
      ticketTiers:
        ev.ticketTiers && ev.ticketTiers.length > 0
          ? ev.ticketTiers.map((t) => ({ ...t }))
          : undefined,
      platformFeePercent: ev.platformFeePercent ?? 0,
      platformFeeAmount: ev.platformFeeAmount ?? 0,
      status: ev.status,
      planningStatus: ev.planningStatus || 'confirmed',
      isPublic: ev.isPublic,
      category: isStandard ? normalizedCat : 'Khác',
      organizer: ev.organizer,
      organizerVerified: ev.organizerVerified !== false,
      featured: Boolean(ev.featured),
      speakers:
        ev.speakers.length > 0
          ? ev.speakers.map((s) => ({
              name: s.name,
              role: s.role,
              company: s.company || '',
            }))
          : [{ name: '', role: '', company: '' }],
      agenda: ev.agenda.length > 0 ? ev.agenda : [{ time: '', title: '', speaker: '' }],
      faqs:
        ev.faqs && ev.faqs.length > 0 ? ev.faqs : [{ question: '', answer: '' }],
      rules: ev.rules,
    });
    setEventModalOpen(true);
  }

  async function handleSaveEvent(e: FormEvent) {
    e.preventDefault();
    if (savingEvent) return;

    if (formState.category === 'Khác' && !customCategory.trim()) {
      onNotify('Vui lòng nhập tên loại hình sự kiện khi chọn mục "Khác".', 'error');
      return;
    }

    const tiersToSave: TicketTier[] | undefined =
      formState.ticketTiers && formState.ticketTiers.length > 0
        ? formState.ticketTiers
        : undefined;
    if (tiersToSave) {
      for (let i = 0; i < tiersToSave.length; i += 1) {
        const tier = tiersToSave[i];
        if (!tier.name.trim()) {
          onNotify(`Vui lòng nhập tên cho hạng vé #${i + 1}.`, 'error');
          return;
        }
        const p = Math.round(Number(tier.price || 0));
        if (p < 0 || (p > 0 && p < 1000)) {
          onNotify(`Hạng vé "${tier.name}": giá phải là 0đ hoặc tối thiểu 1.000đ.`, 'error');
          return;
        }
        if (!Number.isFinite(Number(tier.maxSlots)) || Number(tier.maxSlots) < 1) {
          onNotify(`Hạng vé "${tier.name}": số lượng vé phải lớn hơn 0.`, 'error');
          return;
        }
      }
    }

    const ticketType: TicketType = formState.ticketType === 'paid' ? 'paid' : 'free';
    const rawPrice = Number(formState.ticketPrice || 0);
    if (!tiersToSave && ticketType === 'paid' && (!Number.isFinite(rawPrice) || rawPrice < 1000)) {
      onNotify('Vui lòng nhập giá vé tối thiểu 1.000đ cho sự kiện có phí.', 'error');
      return;
    }
    const pricing = calculateTicketFeeBreakdown(ticketType, rawPrice, formState.maxSlots);

    const resolvedCategory =
      formState.category === 'Khác'
        ? customCategory.trim()
        : formState.category || EVENT_CATEGORIES[0];

    const payload: EventFormInput = {
      ...formState,
      ticketType,
      ticketPrice: ticketType === 'paid' ? pricing.ticketPrice : 0,
      ticketTiers: tiersToSave ?? [],
      platformFeePercent: pricing.feePercent,
      platformFeeAmount: pricing.feeAmountPerTicket,
      category: resolvedCategory,
      bannerUrl: (formState.bannerUrl || '').trim(),
      galleryImages: formState.galleryImages || [],
    };

    setSavingEvent(true);
    try {
      if (editingEventId) {
        await updateEvent(editingEventId, payload);
        onNotify('Đã cập nhật thông tin sự kiện.');
      } else {
        await createEvent(payload);
        onNotify('Đã tạo sự kiện mới thành công.');
      }
      setEventModalOpen(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể lưu sự kiện.', 'error');
    } finally {
      setSavingEvent(false);
    }
  }

  async function handleDuplicateEvent(ev: EventItem) {
    if (duplicatingId) return;
    setDuplicatingId(ev.id);
    try {
      await duplicateEvent(ev);
      onNotify(`Đã nhân bản sự kiện "${ev.title}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể nhân bản sự kiện.', 'error');
    } finally {
      setDuplicatingId(null);
    }
  }

  async function handleQuickEventStatus(id: string, nextStatus: EventStatus) {
    if (updatingStatusEventId) return;
    setUpdatingStatusEventId(id);
    try {
      await updateEvent(id, { status: nextStatus });
      onNotify(`Đã đổi trạng thái đăng ký sang "${EVENT_STATUS_META[nextStatus].label}".`);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Không thể đổi trạng thái sự kiện.',
        'error'
      );
    } finally {
      setUpdatingStatusEventId(null);
    }
  }

  async function handlePlanningStatusChange(id: string, nextPlanning: PlanningStatus) {
    if (updatingPlanningEventId) return;
    const target = events.find((ev) => ev.id === id) || null;
    if (!target) return;
    if (nextPlanning === 'rejected') {
      setRejectConfirmEvent(target);
      return;
    }
    setUpdatingPlanningEventId(id);
    try {
      await moderateEventPlanningStatus({
        event: target,
        nextPlanningStatus: nextPlanning,
        actor: currentUser,
      });
      onNotify(`Đã cập nhật tiến độ duyệt sang "${PLANNING_STATUS_META[nextPlanning].label}".`);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Không thể cập nhật tiến độ kế hoạch.',
        'error'
      );
    } finally {
      setUpdatingPlanningEventId(null);
    }
  }

  async function handleConfirmRejectPlanning(noteValue?: string) {
    if (!rejectConfirmEvent || updatingPlanningEventId) return;
    const trimmedNote = (noteValue ?? '').trim();
    if (!trimmedNote) {
      onNotify('Vui lòng nhập lý do từ chối yêu cầu tổ chức sự kiện.', 'error');
      return;
    }
    setUpdatingPlanningEventId(rejectConfirmEvent.id);
    try {
      await moderateEventPlanningStatus({
        event: rejectConfirmEvent,
        nextPlanningStatus: 'rejected',
        rejectionReason: trimmedNote,
        adminResponseNote: trimmedNote,
        actor: currentUser,
      });
      if (workspaceEventId === rejectConfirmEvent.id) {
        setEventResponseDraft(trimmedNote);
      }
      onNotify(`Đã từ chối yêu cầu "${rejectConfirmEvent.title}" và ghi nhận vào nhật ký hệ thống.`);
      setRejectConfirmEvent(null);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Không thể từ chối yêu cầu tổ chức.',
        'error'
      );
    } finally {
      setUpdatingPlanningEventId(null);
    }
  }

  async function handleTogglePublic(ev: EventItem) {
    if (togglingPublicId) return;
    setTogglingPublicId(ev.id);
    try {
      await updateEvent(ev.id, { isPublic: !ev.isPublic });
      onNotify(
        !ev.isPublic
          ? `Đã công khai sự kiện "${ev.title}" lên trang chủ.`
          : `Đã ẩn sự kiện "${ev.title}" khỏi trang công khai.`
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Không thể thay đổi trạng thái công khai.',
        'error'
      );
    } finally {
      setTogglingPublicId(null);
    }
  }

  async function handleConfirmDelete(id: string) {
    if (deletingId) return;
    setDeletingId(id);
    try {
      await deleteEvent(id);
      setDeleteConfirmEvent(null);
      if (workspaceEventId === id) {
        setWorkspaceEventId(null);
      }
      onNotify('Đã xóa sự kiện khỏi hệ thống.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể xóa sự kiện.', 'error');
    } finally {
      setDeletingId(null);
    }
  }

  // ---- Per-Event Workspace Tab 1: Services & Response handlers ----
  async function handleSaveEventResponse() {
    if (!workspaceEvent || savingEventResponse) return;
    setSavingEventResponse(true);
    try {
      await updateEvent(workspaceEvent.id, {
        adminResponseNote: eventResponseDraft.trim(),
      });
      onNotify('Đã lưu phản hồi của Ban quản trị lên Firestore cho khách hàng.');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Không thể lưu ghi chú phản hồi.',
        'error'
      );
    } finally {
      setSavingEventResponse(false);
    }
  }

  async function handleServiceStatusChange(srvId: string, nextStatus: ServiceRequestStatus) {
    if (!workspaceEvent || savingServices) return;
    setSavingServices(true);
    try {
      const next = workspaceEvent.requestedServices.map((s) =>
        s.id === srvId
          ? {
              ...s,
              status: nextStatus,
              adminNote: serviceNotesDraft[srvId] ?? s.adminNote ?? '',
            }
          : s
      );
      await updateEventServices(workspaceEvent.id, next);
      onNotify('Đã cập nhật trạng thái dịch vụ cho sự kiện.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể cập nhật dịch vụ.', 'error');
    } finally {
      setSavingServices(false);
    }
  }

  async function handleSaveServiceNote(srvId: string) {
    if (!workspaceEvent || savingServices) return;
    setSavingServices(true);
    try {
      const next = workspaceEvent.requestedServices.map((s) =>
        s.id === srvId ? { ...s, adminNote: serviceNotesDraft[srvId] ?? '' } : s
      );
      await updateEventServices(workspaceEvent.id, next);
      onNotify('Đã lưu ghi chú phản hồi cho dịch vụ.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể lưu ghi chú dịch vụ.', 'error');
    } finally {
      setSavingServices(false);
    }
  }

  async function handleAddServiceToEvent(e: FormEvent) {
    e.preventDefault();
    if (!workspaceEvent) return;
    const isCustom = newServiceKey === 'custom';
    const catalogItem = SYSTEM_SERVICE_CATALOG.find((c) => c.key === newServiceKey);
    const serviceName = isCustom ? newCustomServiceName.trim() : catalogItem?.name || '';
    if (!serviceName) {
      onNotify('Vui lòng chọn hoặc nhập tên dịch vụ.', 'error');
      return;
    }

    const newReq: EventServiceRequest = {
      id: `srv-${Date.now()}`,
      serviceKey: isCustom ? 'custom' : newServiceKey,
      serviceName,
      quantityOrScope: newServiceScope.trim(),
      clientNote: '',
      adminNote: newServiceAdminNote.trim(),
      status: 'approved',
    };

    setSavingServices(true);
    try {
      await updateEventServices(workspaceEvent.id, [
        ...workspaceEvent.requestedServices,
        newReq,
      ]);
      setNewCustomServiceName('');
      setNewServiceScope('');
      setNewServiceAdminNote('');
      onNotify(`Đã thêm dịch vụ "${serviceName}" vào sự kiện.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể thêm dịch vụ.', 'error');
    } finally {
      setSavingServices(false);
    }
  }

  async function handleRemoveService(srvId: string) {
    if (!workspaceEvent) return;
    setSavingServices(true);
    try {
      const next = workspaceEvent.requestedServices.filter((s) => s.id !== srvId);
      await updateEventServices(workspaceEvent.id, next);
      onNotify('Đã gỡ dịch vụ khỏi sự kiện.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể gỡ dịch vụ.', 'error');
    } finally {
      setSavingServices(false);
    }
  }

  // ---- Per-Event Workspace Tab 2: Invited Guests handlers ----
  async function handleAddGuest(e: FormEvent) {
    e.preventDefault();
    if (!workspaceEvent) return;
    if (!guestFullName.trim()) {
      onNotify('Vui lòng nhập họ tên khách mời.', 'error');
      return;
    }

    const newGuest: EventGuest = {
      id: `gst-${Date.now()}`,
      fullName: guestFullName.trim(),
      guestType,
      title: guestTitle.trim(),
      organization: guestOrg.trim(),
      email: guestEmail.trim(),
      phone: guestPhone.trim(),
      note: guestNote.trim(),
      rsvpStatus: 'invited',
    };

    setSavingGuests(true);
    try {
      await updateEventInvitedGuests(workspaceEvent.id, [
        ...workspaceEvent.invitedGuests,
        newGuest,
      ]);
      setGuestFullName('');
      setGuestTitle('');
      setGuestOrg('');
      setGuestEmail('');
      setGuestPhone('');
      setGuestNote('');
      onNotify(`Đã thêm khách mời ${newGuest.fullName} (${newGuest.guestType}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể thêm khách mời.', 'error');
    } finally {
      setSavingGuests(false);
    }
  }

  async function handleGuestRsvpChange(guestId: string, nextRsvp: GuestRsvpStatus) {
    if (!workspaceEvent) return;
    setSavingGuests(true);
    try {
      const next = workspaceEvent.invitedGuests.map((g) =>
        g.id === guestId ? { ...g, rsvpStatus: nextRsvp } : g
      );
      await updateEventInvitedGuests(workspaceEvent.id, next);
      onNotify('Đã cập nhật trạng thái khách mời.');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Không thể cập nhật khách mời.',
        'error'
      );
    } finally {
      setSavingGuests(false);
    }
  }

  async function handleRemoveGuest(guestId: string) {
    if (!workspaceEvent) return;
    setSavingGuests(true);
    try {
      const next = workspaceEvent.invitedGuests.filter((g) => g.id !== guestId);
      await updateEventInvitedGuests(workspaceEvent.id, next);
      onNotify('Đã xóa khách mời khỏi danh sách sự kiện.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể xóa khách mời.', 'error');
    } finally {
      setSavingGuests(false);
    }
  }

  // ---- Per-Event Workspace Tab 3 & Global Participants handlers ----
  async function handleStatusChange(reg: RegistrationItem, nextStatus: RegistrationStatus) {
    if (pendingRegIds[reg.id]) return;
    setPendingRegIds((prev) => ({ ...prev, [reg.id]: true }));
    try {
      await updateRegistrationStatus(
        reg,
        nextStatus,
        nextStatus === 'cancelled'
          ? {
              uid: currentUser.uid,
              name: currentUser.fullName,
              email: currentUser.email,
              reason: `Quản trị viên ${currentUser.fullName} hủy vé từ cổng điều hành`,
            }
          : undefined
      );
      if (isRegistrationCheckedIn(nextStatus)) {
        playCheckInSound('success');
        onNotify(`Check-in thành công cho ${reg.guestName} (${reg.ticketCode}).`);
      } else {
        onNotify(
          `Đã cập nhật trạng thái mã ${reg.ticketCode} sang "${REGISTRATION_STATUS_META[nextStatus].label}".`
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái.', 'error');
    } finally {
      setPendingRegIds((prev) => {
        const next = { ...prev };
        delete next[reg.id];
        return next;
      });
    }
  }

  async function handleWorkspaceQrCheckIn(e: FormEvent) {
    e.preventDefault();
    if (!wsQrInput.trim() || !workspaceEvent) return;
    setWsCheckingIn(true);
    try {
      let parsedCode = wsQrInput.trim();
      if (parsedCode.startsWith('{')) {
        try {
          const obj = JSON.parse(parsedCode) as { ticketCode?: string };
          if (obj.ticketCode) parsedCode = obj.ticketCode;
        } catch {
          // fallback raw string
        }
      }
      const checked = await checkInByTicketCode(parsedCode, workspaceEventRegs);
      setWsQrInput('');
      playCheckInSound('success');
      const successMsg = `Check-in thành công tại sự kiện: ${checked.guestName} (${checked.ticketCode}).`;
      setWsQrBanner({ outcome: 'success', message: successMsg });
      onNotify(successMsg);
    } catch (err) {
      playCheckInSound('error');
      const errMsg = err instanceof Error ? err.message : 'Check-in thất bại.';
      setWsQrBanner({ outcome: 'error', message: errMsg });
      onNotify(errMsg, 'error');
    } finally {
      setWsCheckingIn(false);
    }
  }

  async function handleQrCheckIn(e: FormEvent) {
    e.preventDefault();
    if (!qrInput.trim()) return;
    setCheckingInQr(true);
    try {
      let parsedCode = qrInput.trim();
      if (parsedCode.startsWith('{')) {
        try {
          const obj = JSON.parse(parsedCode) as { ticketCode?: string };
          if (obj.ticketCode) parsedCode = obj.ticketCode;
        } catch {
          // fallback raw string
        }
      }
      const checked = await checkInByTicketCode(parsedCode, registrations);
      setQrInput('');
      playCheckInSound('success');
      const successMsg = `Check-in QR thành công: ${checked.guestName} · Mã ${checked.ticketCode} (${checked.eventTitle}).`;
      setQrBanner({ outcome: 'success', message: successMsg });
      onNotify(successMsg);
    } catch (err) {
      playCheckInSound('error');
      const errMsg = err instanceof Error ? err.message : 'Check-in thất bại.';
      setQrBanner({ outcome: 'error', message: errMsg });
      onNotify(errMsg, 'error');
    } finally {
      setCheckingInQr(false);
    }
  }

  function handleExportCsv(targetRegs: RegistrationItem[], suffix: string) {
    if (targetRegs.length === 0) {
      onNotify('Không có dữ liệu người tham gia để xuất file.', 'error');
      return;
    }
    exportRegistrationsToCSV(targetRegs, `nguoi-tham-gia-${suffix}.csv`);
    onNotify(`Đã xuất ${targetRegs.length} dòng ra file CSV chuẩn UTF-8.`);
  }

  async function handleSavePublicContact(e: FormEvent) {
    e.preventDefault();
    setSavingContact(true);
    try {
      await updatePublicContact(contactForm);
      onNotify('Đã cập nhật thông tin liên hệ Ban quản trị lên trang công khai.');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Không thể lưu thông tin liên hệ.',
        'error'
      );
    } finally {
      setSavingContact(false);
    }
  }

  function requestUserRoleChange(user: AppUser, nextRole: AssignableUserRole) {
    const currentNormalized = normalizeUserRole(user.role);
    if (nextRole === currentNormalized) return;
    if (isAdminEmail(user.email) && nextRole !== 'admin') {
      onNotify('Không thể thay đổi vai trò của tài khoản Quản trị viên gốc.', 'error');
      return;
    }
    if (user.uid === currentUser.uid && nextRole !== 'admin') {
      onNotify('Bạn không thể tự hạ quyền Quản trị viên của chính mình.', 'error');
      return;
    }
    setPendingRoleChange({ user, nextRole });
  }

  async function handleConfirmUserRoleChange() {
    if (!pendingRoleChange || savingUserRole) return;
    const { user, nextRole } = pendingRoleChange;
    setSavingUserRole(true);
    try {
      await updateUserRole({
        uid: user.uid,
        role: nextRole,
        actorUid: currentUser.uid,
      });
      await createAuditLog({
        actorUid: currentUser.uid,
        actorName: currentUser.fullName,
        actorEmail: currentUser.email,
        action: 'update_user_role',
        targetType: 'user',
        targetId: user.uid,
        targetTitle: `${user.fullName} (${user.email})`,
        details: `Đổi vai trò sang "${getUserRoleMeta(nextRole).label}"`,
      });
      onNotify(
        `Đã cập nhật vai trò của ${user.fullName} thành "${getUserRoleMeta(nextRole).label}".`
      );
      setPendingRoleChange(null);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Không thể phân quyền tài khoản.',
        'error'
      );
    } finally {
      setSavingUserRole(false);
    }
  }

  function requestUserLockToggle(user: AppUser) {
    const currentStatus = normalizeUserStatus(user.status);
    const nextStatus: UserAccountStatus = currentStatus === 'locked' ? 'active' : 'locked';
    if (nextStatus === 'locked') {
      if (isAdminEmail(user.email)) {
        onNotify('Không thể khóa tài khoản Quản trị viên gốc của hệ thống.', 'error');
        return;
      }
      if (user.uid === currentUser.uid) {
        onNotify('Bạn không thể tự khóa tài khoản Quản trị viên đang đăng nhập.', 'error');
        return;
      }
    }
    setPendingLockToggle({ user, nextStatus });
  }

  async function handleConfirmUserLockToggle(noteValue?: string) {
    if (!pendingLockToggle || savingUserStatus) return;
    const { user, nextStatus } = pendingLockToggle;
    setSavingUserStatus(true);
    try {
      await updateUserAccountStatus({
        uid: user.uid,
        status: nextStatus,
        reason: nextStatus === 'locked' ? noteValue : undefined,
        actorUid: currentUser.uid,
      });
      await createAuditLog({
        actorUid: currentUser.uid,
        actorName: currentUser.fullName,
        actorEmail: currentUser.email,
        action: 'update_user_status',
        targetType: 'user',
        targetId: user.uid,
        targetTitle: `${user.fullName} (${user.email})`,
        ...(nextStatus === 'locked' && noteValue?.trim() ? { reason: noteValue.trim() } : {}),
        details: nextStatus === 'locked' ? 'Khóa tài khoản người dùng' : 'Mở khóa tài khoản người dùng',
      });
      onNotify(
        nextStatus === 'locked'
          ? `Đã khóa tài khoản ${user.fullName} (${user.email}).`
          : `Đã mở khóa tài khoản ${user.fullName} (${user.email}).`
      );
      setPendingLockToggle(null);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Không thể cập nhật trạng thái tài khoản.',
        'error'
      );
    } finally {
      setSavingUserStatus(false);
    }
  }

  function openUserEventWorkspace(ev: EventItem) {
    setSelectedUserId(null);
    runAdminTransition(() => {
      setSection('events');
      setWorkspaceEventId(ev.id);
      setWorkspaceTab('services');
    });
  }

  const totalAdminAttentionCount = stats.pendingReviewCount + stats.newInquiriesCount;

  const navItems: { key: AdminSection; label: string; icon: typeof LayoutDashboard; badge?: number }[] = [
    { key: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
    {
      key: 'events',
      label: 'Quản lý sự kiện',
      icon: Calendar,
      badge: stats.pendingReviewCount > 0 ? stats.pendingReviewCount : undefined,
    },
    { key: 'registrations', label: 'Người tham gia & QR', icon: UserCheck },
    { key: 'users', label: 'Tài khoản hệ thống', icon: Users },
    { key: 'auditLogs', label: 'Nhật ký hệ thống', icon: History },
    {
      key: 'contact',
      label: 'Liên hệ công khai',
      icon: Phone,
      badge: stats.newInquiriesCount > 0 ? stats.newInquiriesCount : undefined,
    },
  ];

  const headerTitle =
    section === 'events' && workspaceEvent
      ? `Không gian sự kiện: ${workspaceEvent.title}`
      : SECTION_TITLES[section];

  const {
    containerRef: sidebarNavRef,
    setItemRef: setSidebarNavRef,
    rect: sidebarNavPill,
  } = useSlidingIndicator(section, `${stats.pendingReviewCount}-${stats.newInquiriesCount}`);

  const wsTabDirection = useTabDirection(workspaceTab, WS_TAB_ORDER);

  const {
    containerRef: wsTabNavRef,
    setItemRef: setWsTabNavRef,
    rect: wsTabPill,
  } = useSlidingIndicator(workspaceTab, workspaceEvent?.id || '');

  const adminViewKey = `${section}-${workspaceEvent ? workspaceEvent.id : 'list'}`;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-transparent flex">
      <div
        aria-hidden="true"
        className={`fixed inset-0 z-40 h-dvh bg-slate-950/60 backdrop-blur-xs lg:hidden transition-opacity duration-200 ease-out motion-reduce:transition-none ${
          sidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={() => setSidebarOpen(false)}
      />

      {/* Sidebar (Fixed 3-part h-dvh drawer on mobile; static full-height rail on lg+) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 h-dvh w-72 lg:w-64 bg-white dark:bg-slate-950/95 border-r border-slate-200 dark:border-white/10 flex flex-col overflow-hidden transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none lg:static lg:h-auto lg:min-h-screen lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* 1. Header (Fixed Top: Brand + Close X + Compact Admin Card) */}
        <div className="shrink-0 border-b border-slate-200 dark:border-white/10">
          <div className="h-14 lg:h-16 px-4 flex items-center justify-between">
            <BrandLogo size={30} suffix="Admin" textClassName="text-[16px]" />
            <button
              type="button"
              aria-label="Đóng thanh bên"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="px-3.5 pb-3">
            <button
              type="button"
              onClick={() => {
                setSidebarOpen(false);
                onOpenProfileSettings();
              }}
              className="w-full text-left px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200/70 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {currentUser.fullName}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {currentUser.email}
                </div>
              </div>
              <Settings className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>
          </div>
        </div>

        {/* 2. Body (Scrollable Navigation & Tools) */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3">
          <nav>
            <div ref={sidebarNavRef} className="relative space-y-1">
              <span
                aria-hidden="true"
                className="ef-sliding-pill pointer-events-none absolute top-0 left-0 rounded-lg bg-indigo-50 dark:bg-indigo-500/20 border border-indigo-200/70 dark:border-indigo-400/35 transition-[transform,width,height,opacity] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  width: `${sidebarNavPill.width}px`,
                  height: `${sidebarNavPill.height}px`,
                  transform: `translate3d(${sidebarNavPill.x}px, ${sidebarNavPill.y}px, 0)`,
                  opacity: sidebarNavPill.ready ? 1 : 0,
                }}
              />
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = section === item.key;
                return (
                  <button
                    key={item.key}
                    ref={setSidebarNavRef(item.key)}
                    type="button"
                    onClick={() => {
                      setSidebarOpen(false);
                      if (section === item.key && !(item.key === 'events' && workspaceEventId)) {
                        return;
                      }
                      runAdminTransition(() => {
                        setSection(item.key);
                        if (item.key !== 'events') {
                          setWorkspaceEventId(null);
                        } else if (section === 'events') {
                          setWorkspaceEventId(null);
                        }
                      });
                    }}
                    className={`relative z-10 w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'text-indigo-700 dark:text-indigo-200 font-semibold'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-rose-500 text-white tabular-nums shadow-xs">
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>

          <div className="pt-2.5 border-t border-slate-100 dark:border-white/10 space-y-1.5">
            {onToggleTheme && onToggleAmbient && (
              <div className="sm:hidden pb-1">
                <ThemeControls
                  theme={theme}
                  ambientEnabled={ambientEnabled}
                  onToggleTheme={onToggleTheme}
                  onToggleAmbient={onToggleAmbient}
                  variant="drawer"
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setSidebarOpen(false);
                onOpenProfileSettings();
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5 shrink-0" />
              <span>Cài đặt tài khoản</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSidebarOpen(false);
                onSwitchToUser();
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span>Xem trang giới thiệu công khai</span>
            </button>
          </div>
        </div>

        {/* 3. Pinned Bottom Footer (Logout Always Visible Without Scrolling) */}
        <div className="mt-auto border-t border-slate-200 dark:border-white/10 shrink-0 p-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-slate-50/90 dark:bg-slate-900/90">
          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              onLogout();
            }}
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 active:scale-[0.98] shadow-sm shadow-rose-500/20 rounded-xl transition-all cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-slate-950/75 backdrop-blur-md border-b border-slate-200 dark:border-white/10 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Mở menu quản trị"
              onClick={() => setSidebarOpen(true)}
              className="relative lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
              {totalAdminAttentionCount > 0 && (
                <span
                  aria-label={`${totalAdminAttentionCount} mục cần xử lý`}
                  className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 inline-flex items-center justify-center text-[10px] font-bold text-white bg-rose-500 rounded-full ring-2 ring-white dark:ring-slate-950 tabular-nums"
                >
                  {totalAdminAttentionCount > 99 ? '99+' : totalAdminAttentionCount}
                </span>
              )}
            </button>
            <div className="min-w-0">
              <div className="text-xs text-slate-500 dark:text-slate-400 hidden sm:block">
                Quản trị viên / {SECTION_TITLES[section]}
              </div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                {headerTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {onToggleTheme && onToggleAmbient && (
              <div className="hidden sm:block">
                <ThemeControls
                  theme={theme}
                  ambientEnabled={ambientEnabled}
                  onToggleTheme={onToggleTheme}
                  onToggleAmbient={onToggleAmbient}
                  variant="navbar"
                />
              </div>
            )}

            <div className="hidden sm:block">
              <AccountMenuDropdown
                currentUser={currentUser}
                variant="admin"
                adminBadgeCount={totalAdminAttentionCount}
                onOpenProfileSettings={onOpenProfileSettings}
                onOpenAdminPortal={() => {
                  if (section === 'overview' && !workspaceEventId) return;
                  runAdminTransition(() => {
                    setSection('overview');
                    setWorkspaceEventId(null);
                  });
                }}
                onOpenPublicSite={onSwitchToUser}
                onLogout={onLogout}
              />
            </div>

            <button
              type="button"
              onClick={openCreateModal}
              className="ef-btn-tactile min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span>Tạo sự kiện</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {permissionWarning && (
            <div
              role="alert"
              className="rounded-xl border border-amber-200 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-500/15 px-4 py-3.5 text-sm text-amber-900 dark:text-amber-200"
            >
              <p className="font-semibold">
                Cloud Firestore đang từ chối quyền truy cập ({permissionWarning})
              </p>
              <p className="mt-1 text-xs text-amber-800 dark:text-amber-200/90 leading-relaxed">
                Hãy mở Firebase Console của dự án <strong>quan-ly-su-kien-86a89</strong> →{' '}
                <strong>Firestore Database → Rules</strong> và cập nhật rules cho phép đọc/ghi các
                collection <code>events</code>, <code>users</code>, <code>registrations</code>,{' '}
                <code>feedbacks</code>, <code>contact_inquiries</code>, <code>site_settings</code>.
              </p>
            </div>
          )}

          <div
            className={`transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
              isAdminTransitioningOut
                ? 'opacity-0 scale-[0.985] pointer-events-none'
                : 'opacity-100'
            }`}
          >
            <div key={adminViewKey} className="animate-ef-page-enter">
          {/* SECTION 1: OVERVIEW */}
          {section === 'overview' && (
            <div className="space-y-6">
              {/* Alert banner if pending event organization requests exist */}
              {stats.pendingReviewCount > 0 && (
                <div className="rounded-xl border border-indigo-200 dark:border-indigo-400/30 bg-indigo-50/70 dark:bg-indigo-500/15 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <ClipboardList className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        Có {stats.pendingReviewCount} yêu cầu tổ chức sự kiện mới đang chờ duyệt
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        Kiểm tra yêu cầu dịch vụ từ Người dùng, phê duyệt và lên danh sách khách
                        mời trong không gian riêng của từng sự kiện.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      runAdminTransition(() => {
                        setSection('events');
                        setEventPlanningFilter('pending_review');
                        setWorkspaceEventId(null);
                      })
                    }
                    className="ef-btn-tactile px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Xem yêu cầu chờ duyệt
                  </button>
                </div>
              )}

              {/* 4 Clickable Real-time KPI Cards with Cursor Spotlight & 60ms Staggered Reveal */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div style={{ animationDelay: '0ms' }} className="animate-ef-fade-up h-full">
                  <button
                    type="button"
                    onMouseMove={handleSpotlightMove}
                    onClick={() =>
                      runAdminTransition(() => {
                        setSection('events');
                        setEventPlanningFilter('all');
                        setWorkspaceEventId(null);
                      })
                    }
                    className="ef-spotlight-card group w-full h-full text-left bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-xl p-5 hover:border-indigo-300 dark:hover:border-indigo-400/50 cursor-pointer flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Tổng số sự kiện
                      </p>
                      <Calendar className="w-4 h-4 text-indigo-500 dark:text-indigo-400 shrink-0" />
                    </div>
                    <p className="mt-2 text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                      <AnimatedNumber value={stats.totalEvents} />
                    </p>
                    <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span className="tabular-nums">
                        {stats.publicEventsCount} công khai · Lấp đầy TB {stats.avgFillRate}%
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 group-hover:translate-x-0.5 transition-all shrink-0" />
                    </div>
                  </button>
                </div>

                <div style={{ animationDelay: '60ms' }} className="animate-ef-fade-up h-full">
                  <button
                    type="button"
                    onMouseMove={handleSpotlightMove}
                    onClick={() =>
                      runAdminTransition(() => {
                        setSection('events');
                        setEventPlanningFilter('pending_review');
                        setWorkspaceEventId(null);
                      })
                    }
                    className={`ef-spotlight-card group w-full h-full text-left bg-white dark:bg-slate-900/90 border rounded-xl p-5 cursor-pointer flex flex-col justify-between ${
                      stats.pendingReviewCount > 0
                        ? 'border-amber-200 dark:border-amber-400/35 hover:border-amber-400 dark:hover:border-amber-400/70'
                        : 'border-slate-200 dark:border-white/15 hover:border-indigo-300 dark:hover:border-indigo-400/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Yêu cầu tổ chức chờ duyệt
                      </p>
                      <ClipboardList
                        className={`w-4 h-4 shrink-0 ${
                          stats.pendingReviewCount > 0
                            ? 'text-amber-500 dark:text-amber-400'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      />
                    </div>
                    <p
                      className={`mt-2 text-3xl font-bold tabular-nums ${
                        stats.pendingReviewCount > 0
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      <AnimatedNumber value={stats.pendingReviewCount} />
                    </p>
                    <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span className="tabular-nums">
                        {stats.planningCount} đang lên kế hoạch
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 group-hover:text-amber-600 dark:group-hover:text-amber-400 group-hover:translate-x-0.5 transition-all shrink-0" />
                    </div>
                  </button>
                </div>

                <div style={{ animationDelay: '120ms' }} className="animate-ef-fade-up h-full">
                  <button
                    type="button"
                    onMouseMove={handleSpotlightMove}
                    onClick={() =>
                      runAdminTransition(() => {
                        setSection('registrations');
                      })
                    }
                    className="ef-spotlight-card group w-full h-full text-left bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-xl p-5 hover:border-emerald-300 dark:hover:border-emerald-400/50 cursor-pointer flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Tổng lượt đăng ký tham gia
                      </p>
                      <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    </div>
                    <p className="mt-2 text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                      <AnimatedNumber value={stats.activeRegistrationsCount} />
                    </p>
                    <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span className="tabular-nums">
                        {stats.attendedCount} đã Check-in ({stats.checkInRate}%)
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all shrink-0" />
                    </div>
                  </button>
                </div>

                <div style={{ animationDelay: '180ms' }} className="animate-ef-fade-up h-full">
                  <button
                    type="button"
                    onMouseMove={handleSpotlightMove}
                    onClick={() => {
                      runAdminTransition(() => {
                        setSection('contact');
                      });
                      window.setTimeout(() => {
                        document
                          .getElementById('admin-contact-inquiries')
                          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 220);
                    }}
                    className={`ef-spotlight-card group w-full h-full text-left bg-white dark:bg-slate-900/90 border rounded-xl p-5 cursor-pointer flex flex-col justify-between ${
                      stats.newInquiriesCount > 0
                        ? 'border-rose-200 dark:border-rose-400/35 hover:border-rose-400 dark:hover:border-rose-400/70'
                        : 'border-slate-200 dark:border-white/15 hover:border-indigo-300 dark:hover:border-indigo-400/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Yêu cầu tư vấn mới
                      </p>
                      <MessageSquare
                        className={`w-4 h-4 shrink-0 ${
                          stats.newInquiriesCount > 0
                            ? 'text-rose-500 dark:text-rose-400'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      />
                    </div>
                    <p
                      className={`mt-2 text-3xl font-bold tabular-nums ${
                        stats.newInquiriesCount > 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      <AnimatedNumber value={stats.newInquiriesCount} />
                    </p>
                    <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span className="tabular-nums">
                        {contactInquiries.length} tổng yêu cầu tư vấn
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 group-hover:text-rose-600 dark:group-hover:text-rose-400 group-hover:translate-x-0.5 transition-all shrink-0" />
                    </div>
                  </button>
                </div>
              </div>

              {/* Admin Ticket Revenue & Platform Fee Statistics Section */}
              <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-xl p-5 sm:p-6 space-y-5">
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Coins className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <span>Thống kê Doanh thu Vé &amp; Phí Tổ chức Hệ thống</span>
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Đối chiếu tổng giá trị tiền vé và phí nền tảng ({PLATFORM_SERVICE_FEE_PERCENT}%) từ dữ liệu đơn đăng ký thực tế trên Cloud Firestore
                    </p>
                  </div>

                  {/* Reconciliation Filters */}
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Lọc doanh thu theo sự kiện"
                      value={revEventFilter}
                      onChange={(e) => setRevEventFilter(e.target.value)}
                      className="px-3 py-1.5 text-xs bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-white/15 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400 max-w-[220px]"
                    >
                      <option value="all">Tất cả sự kiện ({events.length})</option>
                      {events.map((ev) => (
                        <option key={ev.id} value={ev.id}>
                          {ev.title}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Lọc doanh thu theo trạng thái đơn"
                      value={revRegStatusFilter}
                      onChange={(e) =>
                        setRevRegStatusFilter(
                          e.target.value as 'active' | 'confirmed' | 'attended' | 'cancelled' | 'all'
                        )
                      }
                      className="px-3 py-1.5 text-xs bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-white/15 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                    >
                      <option value="active">Đơn hợp lệ (Chưa hủy)</option>
                      <option value="confirmed">Đã xác nhận</option>
                      <option value="attended">Đã Check-in</option>
                      <option value="cancelled">Đã hủy / Hoàn tiền</option>
                      <option value="all">Tất cả trạng thái</option>
                    </select>

                    <select
                      aria-label="Lọc doanh thu theo loại vé"
                      value={revTicketTypeFilter}
                      onChange={(e) =>
                        setRevTicketTypeFilter(e.target.value as 'all' | 'paid' | 'free')
                      }
                      className="px-3 py-1.5 text-xs bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-white/15 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                    >
                      <option value="all">Tất cả loại vé</option>
                      <option value="paid">Chỉ vé có phí</option>
                      <option value="free">Chỉ vé miễn phí</option>
                    </select>

                    {(revEventFilter !== 'all' ||
                      revRegStatusFilter !== 'active' ||
                      revTicketTypeFilter !== 'all') && (
                      <button
                        type="button"
                        onClick={() => {
                          setRevEventFilter('all');
                          setRevRegStatusFilter('active');
                          setRevTicketTypeFilter('all');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Đặt lại</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* 4 Financial KPI Summary Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                  <div className="rounded-xl p-4 bg-indigo-50/75 dark:bg-indigo-500/10 border border-indigo-200/80 dark:border-indigo-400/25">
                    <div className="flex items-center justify-between gap-2 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                      <span>Tổng giá trị tiền vé</span>
                      <Wallet className="w-4 h-4 shrink-0" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatMoneyVND(adminRevenueAnalytics.totalGrossRevenue)}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                      {formatNumberVN(adminRevenueAnalytics.paidOrderCount)} đơn có phí hợp lệ
                    </p>
                  </div>

                  <div className="rounded-xl p-4 bg-emerald-50/75 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-400/25">
                    <div className="flex items-center justify-between gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                      <span>Phí tổ chức / nền tảng thu</span>
                      <TrendingUp className="w-4 h-4 shrink-0" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                      {formatMoneyVND(adminRevenueAnalytics.totalPlatformFee)}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                      Mức phí nền tảng tiêu chuẩn {PLATFORM_SERVICE_FEE_PERCENT}%
                    </p>
                  </div>

                  <div className="rounded-xl p-4 bg-sky-50/75 dark:bg-sky-500/10 border border-sky-200/80 dark:border-sky-400/25">
                    <div className="flex items-center justify-between gap-2 text-xs font-medium text-sky-700 dark:text-sky-300">
                      <span>Thực nhận Người tổ chức</span>
                      <Coins className="w-4 h-4 shrink-0" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatMoneyVND(adminRevenueAnalytics.totalOrganizerNet)}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                      Tổng tiền vé sau trừ phí tổ chức
                    </p>
                  </div>

                  <div className="rounded-xl p-4 bg-slate-50/90 dark:bg-slate-950/60 border border-slate-200 dark:border-white/10">
                    <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                      <span>Tổng số vé ghi nhận</span>
                      <Ticket className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatNumberVN(adminRevenueAnalytics.totalTickets)}{' '}
                      <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                        vé
                      </span>
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatNumberVN(adminRevenueAnalytics.paidTickets)} có phí ·{' '}
                      {formatNumberVN(adminRevenueAnalytics.freeTickets)} miễn phí
                    </p>
                  </div>
                </div>

                {adminRevenueAnalytics.cancelledValueTotal > 0 && (
                  <div className="px-3.5 py-2.5 rounded-lg bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-400/30 text-xs text-amber-800 dark:text-amber-200 tabular-nums">
                    Lưu ý đối soát: Có{' '}
                    <span className="font-semibold">
                      {formatMoneyVND(adminRevenueAnalytics.cancelledValueTotal)}
                    </span>{' '}
                    giá trị đơn vé đã hủy/hoàn tiền trong tập lọc và không được tính vào doanh thu thực tế.
                  </div>
                )}

                {/* Revenue & Fee BarChart + Event Reconciliation Table */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-slate-950/40 p-4 flex flex-col justify-between">
                    <div className="mb-3">
                      <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                        Biểu đồ Doanh thu &amp; Phí nền tảng theo sự kiện
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Top sự kiện có doanh thu vé cao nhất theo bộ lọc hiện tại
                      </p>
                    </div>
                    {adminRevenueAnalytics.chartData.length === 0 ? (
                      <div className="h-56 flex flex-col items-center justify-center text-center px-4">
                        <Coins className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-2" />
                        <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                          Chưa có dữ liệu doanh thu vé có phí
                        </p>
                        <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                          Khi có đơn vé có phí hợp lệ, biểu đồ đối chiếu doanh thu và phí nền tảng sẽ hiển thị tại đây.
                        </p>
                      </div>
                    ) : (
                      <div className="h-60 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={adminRevenueAnalytics.chartData}
                            margin={{ top: 8, right: 8, left: 4, bottom: 0 }}
                          >
                            <CartesianGrid
                              strokeDasharray="3 3"
                              stroke={isDark ? 'rgba(255,255,255,0.1)' : '#E2E8F0'}
                              vertical={false}
                            />
                            <XAxis
                              dataKey="name"
                              tick={{ fontSize: 10, fill: isDark ? '#94A3B8' : '#64748B' }}
                              axisLine={{ stroke: isDark ? 'rgba(255,255,255,0.12)' : '#E2E8F0' }}
                              tickLine={false}
                            />
                            <YAxis
                              tick={{ fontSize: 10, fill: isDark ? '#94A3B8' : '#64748B' }}
                              axisLine={false}
                              tickLine={false}
                              tickFormatter={(val: number) =>
                                val >= 1000000
                                  ? `${(val / 1000000).toFixed(1)}tr`
                                  : val >= 1000
                                  ? `${Math.round(val / 1000)}k`
                                  : String(val)
                              }
                            />
                            <Tooltip
                              formatter={(value) => formatMoneyVND(Number(value ?? 0))}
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
                            <Bar
                              dataKey="gross"
                              name="Tổng tiền vé"
                              fill="#4F46E5"
                              radius={[4, 4, 0, 0]}
                            />
                            <Bar
                              dataKey="platformFee"
                              name="Phí tổ chức (5%)"
                              fill="#10B981"
                              radius={[4, 4, 0, 0]}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-white/10 overflow-hidden flex flex-col">
                    <div className="px-4 py-3 bg-slate-50/70 dark:bg-slate-950/60 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                        Bảng đối chiếu theo sự kiện ({adminRevenueAnalytics.eventRows.length})
                      </h3>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatNumberVN(adminRevenueAnalytics.orderCount)} đơn phù hợp
                      </span>
                    </div>

                    {adminRevenueAnalytics.eventRows.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                        Không có dữ liệu vé hoặc sự kiện nào khớp với bộ lọc hiện tại.
                      </div>
                    ) : (
                      <>
                        {/* Desktop Table */}
                        <div className="hidden md:block overflow-x-auto max-h-72 overflow-y-auto">
                          <table className="w-full text-left border-collapse">
                            <thead className="sticky top-0 bg-slate-50 dark:bg-slate-900 z-10 border-b border-slate-200 dark:border-white/10">
                              <tr className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                <th className="py-2.5 px-3">Sự kiện</th>
                                <th className="py-2.5 px-3 text-right">Số vé</th>
                                <th className="py-2.5 px-3 text-right">Tổng tiền vé</th>
                                <th className="py-2.5 px-3 text-right">Phí nền tảng</th>
                                <th className="py-2.5 px-3 text-right">Thực nhận BTC</th>
                                <th className="py-2.5 px-3 text-right">Đơn vé</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-white/10 text-xs">
                              {adminRevenueAnalytics.eventRows.map((row) => (
                                <tr
                                  key={row.eventId}
                                  className="hover:bg-slate-50/70 dark:hover:bg-white/[0.03]"
                                >
                                  <td className="py-2.5 px-3 max-w-[210px]">
                                    <div className="font-semibold text-slate-900 dark:text-white truncate">
                                      {row.eventTitle}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                      {row.organizer} ·{' '}
                                      {row.isPaidEvent ? formatMoneyVND(row.unitPrice) : 'Miễn phí'}
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                                    <div className="font-semibold text-slate-900 dark:text-white">
                                      {formatNumberVN(row.totalTickets)} vé
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                      {row.paidTickets} phí · {row.freeTickets} 0đ
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-semibold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                                    {formatMoneyVND(row.grossRevenue)}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                                    {formatMoneyVND(row.platformFee)}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-medium text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                                    {formatMoneyVND(row.organizerNet)}
                                  </td>
                                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        runAdminTransition(() => {
                                          setRegEventFilter(row.eventId);
                                          setSection('registrations');
                                        })
                                      }
                                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 rounded-md cursor-pointer"
                                    >
                                      <span>Xem đơn</span>
                                      <ArrowRight className="w-3 h-3" />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {/* Mobile Card List */}
                        <div className="md:hidden divide-y divide-slate-100 dark:divide-white/10">
                          {adminRevenueAnalytics.eventRows.map((row) => (
                            <div key={row.eventId} className="p-3.5 space-y-2">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                    {row.eventTitle}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {row.organizer} ·{' '}
                                    {row.isPaidEvent ? formatMoneyVND(row.unitPrice) : 'Miễn phí'}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    runAdminTransition(() => {
                                      setRegEventFilter(row.eventId);
                                      setSection('registrations');
                                    })
                                  }
                                  className="shrink-0 px-2 py-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/15 rounded-md cursor-pointer"
                                >
                                  Xem đơn
                                </button>
                              </div>
                              <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-slate-100 dark:border-white/10 text-[11px]">
                                <div>
                                  <div className="text-slate-500 dark:text-slate-400">Số vé</div>
                                  <div className="font-semibold text-slate-900 dark:text-white tabular-nums">
                                    {formatNumberVN(row.totalTickets)} vé
                                  </div>
                                </div>
                                <div>
                                  <div className="text-slate-500 dark:text-slate-400">Tiền vé</div>
                                  <div className="font-semibold text-slate-900 dark:text-white tabular-nums">
                                    {formatMoneyVND(row.grossRevenue)}
                                  </div>
                                </div>
                                <div>
                                  <div className="text-slate-500 dark:text-slate-400">Phí thu</div>
                                  <div className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                    {formatMoneyVND(row.platformFee)}
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {events.length === 0 ? (
                <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-xl p-8 sm:p-10 text-center">
                  <Calendar className="w-10 h-10 text-indigo-300 dark:text-indigo-400/70 mx-auto" />
                  <h2 className="mt-4 text-base font-bold text-slate-900 dark:text-white">
                    Chưa có sự kiện nào trên hệ thống
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    Bắt đầu bằng cách tạo sự kiện công khai mới hoặc chờ người dùng gửi yêu cầu tổ
                    chức sự kiện từ cổng công khai.
                  </p>
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="ef-btn-tactile mt-5 min-h-[42px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tạo sự kiện mới</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-xl p-4 sm:p-6">
                    <div className="mb-4">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        Lượt tham gia theo từng sự kiện
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        So sánh số người đã đăng ký, đã Check-in và sức chứa tối đa
                      </p>
                    </div>
                    <div className="h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={capacityChartData}
                          margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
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
                            tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#64748B' }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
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
                          <Bar
                            dataKey="registered"
                            name="Đã đăng ký"
                            fill="#4F46E5"
                            radius={[4, 4, 0, 0]}
                          />
                          <Bar
                            dataKey="checkedIn"
                            name="Đã Check-in"
                            fill="#10B981"
                            radius={[4, 4, 0, 0]}
                          />
                          <Bar
                            dataKey="maxSlots"
                            name="Sức chứa"
                            fill={isDark ? '#475569' : '#CBD5E1'}
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="lg:col-span-5 bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-xl p-4 sm:p-6 flex flex-col justify-between">
                    <div className="mb-2">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        Phân bổ người tham gia theo Danh mục
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Tỷ trọng lượt đăng ký hợp lệ giữa các lĩnh vực sự kiện
                      </p>
                    </div>

                    <div className="h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={categoryChartData}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={52}
                            outerRadius={82}
                            paddingAngle={3}
                          >
                            {categoryChartData.map((entry) => (
                              <Cell key={entry.name} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip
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

                    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 pt-2 border-t border-slate-100 dark:border-white/10">
                      {categoryChartData.map((entry) => (
                        <div
                          key={entry.name}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300 truncate">
                            <span
                              className="w-2.5 h-2.5 rounded-xs shrink-0"
                              style={{ backgroundColor: entry.color }}
                            />
                            <span className="truncate">{entry.name}</span>
                          </span>
                          <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                            {entry.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION 2: EVENTS LIST OR PER-EVENT 3-TAB WORKSPACE */}
          {section === 'events' && !workspaceEvent && (
            <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-slate-200 dark:border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 flex-1">
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={eventSearch}
                      onChange={(e) => setEventSearch(e.target.value)}
                      placeholder="Tìm sự kiện, địa điểm, khách hàng..."
                      className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                    />
                  </div>
                  <select
                    aria-label="Lọc danh mục sự kiện"
                    value={eventCategoryFilter}
                    onChange={(e) => setEventCategoryFilter(e.target.value)}
                    className="px-3 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                  >
                    <option value="all">Tất cả danh mục</option>
                    {EVENT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Lọc tiến độ duyệt"
                    value={eventPlanningFilter}
                    onChange={(e) =>
                      setEventPlanningFilter(e.target.value as 'all' | PlanningStatus)
                    }
                    className="px-3 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                  >
                    <option value="all">Mọi tiến độ tổ chức</option>
                    <option value="pending_review">Chờ duyệt</option>
                    <option value="planning">Đang lên kế hoạch</option>
                    <option value="confirmed">Đã xác nhận</option>
                    <option value="rejected">Từ chối</option>
                  </select>
                </div>

                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {filteredEvents.length} sự kiện · Bấm &ldquo;Quản lý chi tiết&rdquo; để thao tác 3
                  mục riêng biệt
                </span>
              </div>

              {eventsLoading && events.length === 0 ? (
                <div className="p-4 sm:p-6 space-y-3" aria-busy="true" aria-label="Đang tải danh sách sự kiện">
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-950/60"
                    >
                      <div className="flex items-center gap-3 flex-1">
                        <div className="w-16 h-12 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse shrink-0" />
                        <div className="space-y-2 flex-1 max-w-md">
                          <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                          <div className="h-3 w-1/2 rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="h-7 w-24 rounded-md bg-slate-200 dark:bg-slate-800 animate-pulse" />
                        <div className="h-8 w-28 rounded-md bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredEvents.length === 0 ? (
                <div className="p-8 sm:p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Chưa có sự kiện phù hợp trên hệ thống. Hãy bấm &ldquo;Tạo sự kiện&rdquo; để thêm
                  mới.
                </div>
              ) : (
                <>
                  {/* Mobile Card View (< md) */}
                  <div className="md:hidden divide-y divide-slate-100 dark:divide-white/10">
                    {filteredEvents.map((ev) => {
                      const planMeta = PLANNING_STATUS_META[ev.planningStatus || 'confirmed'];
                      return (
                        <div key={ev.id} className="p-4 space-y-3">
                          <div className="flex items-start gap-3">
                            <EventBanner
                              src={ev.bannerUrl}
                              alt={ev.title}
                              category={ev.category}
                              className="w-16 h-12 rounded-lg shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() =>
                                  runAdminTransition(() => {
                                    setWorkspaceEventId(ev.id);
                                    setWorkspaceTab('services');
                                  })
                                }
                                className="font-bold text-sm text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 text-left line-clamp-2 flex items-start gap-1 cursor-pointer"
                              >
                                <span>{ev.title}</span>
                                {ev.featured && (
                                  <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                                )}
                              </button>
                              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                {ev.clientName ? (
                                  <span className="text-indigo-700 dark:text-indigo-300 font-medium">
                                    Yêu cầu: {ev.clientName}
                                  </span>
                                ) : (
                                  <span>{ev.organizer}</span>
                                )}
                                <span>·</span>
                                <span className="tabular-nums">{formatShortDateVN(ev.startTime)}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`inline-block px-2 py-0.5 font-semibold rounded border ${planMeta.bgClass} ${planMeta.textClass}`}
                              >
                                {planMeta.label}
                              </span>
                              <span
                                className={`inline-block px-2 py-0.5 font-medium rounded border ${
                                  getEventCategoryMeta(ev.category).badgeClass
                                }`}
                              >
                                {ev.category}
                              </span>
                              <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                                {ev.isPublic ? (
                                  <>
                                    <Globe className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                    <span>Công khai</span>
                                  </>
                                ) : (
                                  <>
                                    <Lock className="w-3 h-3 text-slate-400 dark:text-slate-500" />
                                    <span>Ẩn</span>
                                  </>
                                )}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              {(() => {
                                const priceInfo = getEventDisplayPriceInfo(ev);
                                return (
                                  <span
                                    className={`px-2 py-0.5 text-[11px] font-bold rounded border tabular-nums ${
                                      !priceInfo.isFree
                                        ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-400/30 text-indigo-700 dark:text-indigo-300'
                                        : 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-400/30 text-emerald-700 dark:text-emerald-300'
                                    }`}
                                  >
                                    {priceInfo.label}
                                  </span>
                                );
                              })()}
                              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                                {ev.registeredCount}/{ev.maxSlots} ĐK
                              </span>
                            </div>
                          </div>

                          <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                            <span>{ev.requestedServices.length} dịch vụ</span>
                            <span>{ev.invitedGuests.length} khách mời VIP</span>
                          </div>

                          <div className="space-y-2 pt-1">
                            <select
                              aria-label={`Trạng thái sự kiện ${ev.title}`}
                              disabled={updatingStatusEventId === ev.id}
                              value={ev.status}
                              onChange={(e) =>
                                handleQuickEventStatus(ev.id, e.target.value as EventStatus)
                              }
                              className={`w-full min-h-[40px] px-3 py-2 text-xs font-semibold bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400 cursor-pointer disabled:opacity-60 ${
                                EVENT_STATUS_META[ev.status]?.textClass ||
                                'text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              <option value="ongoing">Mở đăng ký</option>
                              <option value="upcoming">Sắp diễn ra</option>
                              <option value="paused">Tạm đóng</option>
                              <option value="completed">Đã kết thúc</option>
                              <option value="cancelled">Đã hủy</option>
                            </select>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  runAdminTransition(() => {
                                    setWorkspaceEventId(ev.id);
                                    setWorkspaceTab('services');
                                  })
                                }
                                className="flex-1 min-h-[40px] px-3 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-500/20 hover:bg-indigo-100 dark:hover:bg-indigo-500/30 border border-indigo-200 dark:border-indigo-400/35 rounded-lg cursor-pointer"
                              >
                                Quản lý chi tiết
                              </button>
                              <button
                                type="button"
                                disabled={duplicatingId === ev.id}
                                onClick={() => handleDuplicateEvent(ev)}
                                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/70 hover:text-indigo-600 dark:hover:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/20 border border-slate-200 dark:border-white/15 rounded-lg cursor-pointer disabled:opacity-60"
                                title="Nhân bản sự kiện"
                              >
                                {duplicatingId === ev.id ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <Copy className="w-4 h-4" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(ev)}
                                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/70 hover:text-indigo-600 dark:hover:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/20 border border-slate-200 dark:border-white/15 rounded-lg cursor-pointer"
                                title="Chỉnh sửa thông tin sự kiện"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmEvent(ev)}
                                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/70 hover:text-rose-600 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-500/20 border border-slate-200 dark:border-white/15 rounded-lg cursor-pointer"
                                title="Xóa sự kiện"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Table View (>= md) */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <th className="py-3 px-4">Sự kiện &amp; Nguồn yêu cầu</th>
                        <th className="py-3 px-4">Tiến độ tổ chức</th>
                        <th className="py-3 px-4">Dịch vụ / Khách mời</th>
                        <th className="py-3 px-4 text-right">Tham gia</th>
                        <th className="py-3 px-4">Trạng thái đăng ký</th>
                        <th className="py-3 px-4 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/10 text-sm">
                      {filteredEvents.map((ev) => {
                        const planMeta =
                          PLANNING_STATUS_META[ev.planningStatus || 'confirmed'];
                        return (
                          <tr
                            key={ev.id}
                            className="hover:bg-slate-50/70 dark:hover:bg-white/5 transition-colors"
                          >
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-3 min-w-[240px]">
                                <EventBanner
                                  src={ev.bannerUrl}
                                  alt={ev.title}
                                  category={ev.category}
                                  className="w-14 h-9 rounded-md shrink-0"
                                />
                                <div className="min-w-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      runAdminTransition(() => {
                                        setWorkspaceEventId(ev.id);
                                        setWorkspaceTab('services');
                                      })
                                    }
                                    className="font-semibold text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 text-left line-clamp-1 flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <span className="truncate">{ev.title}</span>
                                    {ev.featured && (
                                      <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                    )}
                                  </button>
                                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                                    {ev.clientName ? (
                                      <span className="text-indigo-700 dark:text-indigo-300 font-medium truncate max-w-[140px]">
                                        Yêu cầu từ: {ev.clientName}
                                      </span>
                                    ) : (
                                      <span className="truncate max-w-[140px]">{ev.organizer}</span>
                                    )}
                                    <span>·</span>
                                    <span className="shrink-0">{formatShortDateVN(ev.startTime)}</span>
                                    <span>·</span>
                                    <span
                                      className={`inline-block px-1.5 py-0.5 text-[10px] font-semibold rounded border truncate max-w-[155px] ${
                                        getEventCategoryMeta(ev.category).badgeClass
                                      }`}
                                    >
                                      {ev.category}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`inline-block px-2 py-0.5 text-xs font-semibold rounded border ${planMeta.bgClass} ${planMeta.textClass}`}
                              >
                                {planMeta.label}
                              </span>
                              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                                {ev.isPublic ? (
                                  <>
                                    <Globe className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                    <span>Đang công khai</span>
                                  </>
                                ) : (
                                  <>
                                    <Lock className="w-3 h-3 text-slate-400 dark:text-slate-500" />
                                    <span>Nội bộ / Ẩn</span>
                                  </>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-200 whitespace-nowrap tabular-nums">
                              <div>{ev.requestedServices.length} dịch vụ yêu cầu</div>
                              <div className="text-slate-500 dark:text-slate-400">
                                {ev.invitedGuests.length} khách mời VIP/Đại biểu
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap tabular-nums">
                              <div className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                                {ev.registeredCount}/{ev.maxSlots}
                              </div>
                              {(() => {
                                const priceInfo = getEventDisplayPriceInfo(ev);
                                const hasTiers = Boolean(ev.ticketTiers && ev.ticketTiers.length > 0);
                                return (
                                  <div
                                    className={`text-[11px] font-semibold mt-0.5 ${
                                      !priceInfo.isFree
                                        ? 'text-indigo-700 dark:text-indigo-300'
                                        : 'text-emerald-700 dark:text-emerald-300'
                                    }`}
                                  >
                                    {priceInfo.label}
                                    {hasTiers
                                      ? ` (${ev.ticketTiers!.length} hạng)`
                                      : !priceInfo.isFree
                                      ? ` (Phí ${ev.platformFeePercent ?? PLATFORM_SERVICE_FEE_PERCENT}%)`
                                      : ''}
                                  </div>
                                );
                              })()}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <select
                                aria-label={`Trạng thái sự kiện ${ev.title}`}
                                disabled={updatingStatusEventId === ev.id}
                                value={ev.status}
                                onChange={(e) =>
                                  handleQuickEventStatus(ev.id, e.target.value as EventStatus)
                                }
                                className={`px-2.5 py-1.5 text-xs font-semibold bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-md focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400 cursor-pointer disabled:opacity-60 ${
                                  EVENT_STATUS_META[ev.status]?.textClass ||
                                  'text-slate-700 dark:text-slate-200'
                                }`}
                              >
                                <option value="ongoing">Mở đăng ký</option>
                                <option value="upcoming">Sắp diễn ra</option>
                                <option value="paused">Tạm đóng</option>
                                <option value="completed">Đã kết thúc</option>
                                <option value="cancelled">Đã hủy</option>
                              </select>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    runAdminTransition(() => {
                                      setWorkspaceEventId(ev.id);
                                      setWorkspaceTab('services');
                                    })
                                  }
                                  className="px-2.5 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-500/20 hover:bg-indigo-100 dark:hover:bg-indigo-500/30 border border-indigo-200 dark:border-indigo-400/35 rounded-md cursor-pointer"
                                >
                                  Quản lý chi tiết
                                </button>
                                <button
                                  type="button"
                                  disabled={duplicatingId === ev.id}
                                  onClick={() => handleDuplicateEvent(ev)}
                                  className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/20 rounded-md cursor-pointer disabled:opacity-60"
                                  title="Nhân bản sự kiện"
                                >
                                  {duplicatingId === ev.id ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : (
                                    <Copy className="w-4 h-4" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(ev)}
                                  className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/20 rounded-md cursor-pointer"
                                  title="Chỉnh sửa thông tin sự kiện"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteConfirmEvent(ev)}
                                  className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-500/20 rounded-md cursor-pointer"
                                  title="Xóa sự kiện"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                </>
              )}
            </div>
          )}

          {/* PER-EVENT WORKSPACE (STRICTLY 3 ISOLATED TABS FOR THIS SPECIFIC EVENT) */}
          {section === 'events' && workspaceEvent && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => runAdminTransition(() => setWorkspaceEventId(null))}
                  className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-white/15 hover:border-indigo-300 dark:hover:border-indigo-400/50 hover:text-indigo-700 dark:hover:text-indigo-300 rounded-lg cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Quay lại danh sách sự kiện</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={togglingPublicId === workspaceEvent.id}
                    onClick={() => handleTogglePublic(workspaceEvent)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer disabled:opacity-60 ${
                      workspaceEvent.isPublic
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-400/30 hover:bg-emerald-100 dark:hover:bg-emerald-500/25'
                        : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/15 hover:bg-slate-200 dark:hover:bg-white/15'
                    }`}
                  >
                    {togglingPublicId === workspaceEvent.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : workspaceEvent.isPublic ? (
                      <Globe className="w-3.5 h-3.5" />
                    ) : (
                      <Lock className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {workspaceEvent.isPublic
                        ? 'Đang công khai trên trang chủ'
                        : 'Đang ẩn · Bấm để công khai'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditModal(workspaceEvent)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-white/15 hover:bg-slate-50 dark:hover:bg-white/10 rounded-lg cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Sửa thông tin chung</span>
                  </button>
                </div>
              </div>

              {/* Event Summary Header Card */}
              <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-2xl p-5 flex flex-col lg:flex-row gap-5 justify-between">
                <div className="flex flex-col sm:flex-row gap-4 min-w-0">
                  <EventBanner
                    src={workspaceEvent.bannerUrl}
                    alt={workspaceEvent.title}
                    category={workspaceEvent.category}
                    className="w-full sm:w-44 h-28 rounded-xl shrink-0"
                  />
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 font-semibold border rounded-md ${
                          getEventCategoryMeta(workspaceEvent.category).badgeClass
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            getEventCategoryMeta(workspaceEvent.category).dotClass
                          }`}
                        />
                        <span>{workspaceEvent.category}</span>
                      </span>
                      <span className="text-slate-300 dark:text-slate-600">·</span>
                      <span className="text-slate-600 dark:text-slate-300">
                        {workspaceEvent.organizer}
                      </span>
                    </div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                      {workspaceEvent.title}
                    </h2>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {formatDateTimeVN(workspaceEvent.startTime)} · {workspaceEvent.location}
                    </div>
                    {workspaceEvent.clientName && (
                      <div className="pt-1 text-xs text-slate-700 dark:text-slate-300 flex flex-wrap items-center gap-3">
                        <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                          Khách đặt tổ chức: {workspaceEvent.clientName}
                        </span>
                        {workspaceEvent.clientPhone && <span>SĐT: {workspaceEvent.clientPhone}</span>}
                        {workspaceEvent.clientEmail && <span>Email: {workspaceEvent.clientEmail}</span>}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0 lg:w-60">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Tiến độ duyệt &amp; kế hoạch
                    </label>
                    <select
                      disabled={updatingPlanningEventId === workspaceEvent.id}
                      value={workspaceEvent.planningStatus}
                      onChange={(e) =>
                        handlePlanningStatusChange(
                          workspaceEvent.id,
                          e.target.value as PlanningStatus
                        )
                      }
                      className={`w-full px-3 py-1.5 text-xs font-semibold bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg cursor-pointer disabled:opacity-60 ${
                        PLANNING_STATUS_META[workspaceEvent.planningStatus]?.textClass
                      }`}
                    >
                      <option value="pending_review">Chờ duyệt</option>
                      <option value="planning">Đang lên kế hoạch</option>
                      <option value="confirmed">Đã xác nhận</option>
                      <option value="rejected">Từ chối</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Trạng thái mở đăng ký
                    </label>
                    <select
                      disabled={updatingStatusEventId === workspaceEvent.id}
                      value={workspaceEvent.status}
                      onChange={(e) =>
                        handleQuickEventStatus(workspaceEvent.id, e.target.value as EventStatus)
                      }
                      className={`w-full px-3 py-1.5 text-xs font-semibold bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg cursor-pointer disabled:opacity-60 ${
                        EVENT_STATUS_META[workspaceEvent.status]?.textClass
                      }`}
                    >
                      <option value="ongoing">Mở đăng ký</option>
                      <option value="upcoming">Sắp diễn ra</option>
                      <option value="paused">Tạm đóng</option>
                      <option value="completed">Đã kết thúc</option>
                      <option value="cancelled">Đã hủy</option>
                    </select>
                  </div>
                </div>
              </div>

              {workspaceEvent.galleryImages && workspaceEvent.galleryImages.length > 0 && (
                <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-2xl p-5">
                  <EventGallerySection
                    galleryImages={workspaceEvent.galleryImages}
                    eventTitle={workspaceEvent.title}
                  />
                </div>
              )}

              {/* 3 Isolated Event-Scoped Tabs with Gliding Underline Indicator */}
              <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-2xl overflow-hidden">
                <div className="border-b border-slate-200 dark:border-white/10 px-4 sm:px-5 overflow-x-auto bg-slate-50/50 dark:bg-slate-950/50">
                  <div
                    ref={wsTabNavRef}
                    role="tablist"
                    aria-label="Phân mục quản lý sự kiện"
                    className="relative inline-flex items-center gap-4 sm:gap-6"
                  >
                    <span
                      aria-hidden="true"
                      className="ef-gliding-underline pointer-events-none absolute bottom-0 left-0 h-[2px] rounded-full bg-indigo-600 dark:bg-indigo-400 transition-[transform,width,opacity] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                      style={{
                        width: `${wsTabPill.width}px`,
                        transform: `translate3d(${wsTabPill.x}px, 0, 0)`,
                        opacity: wsTabPill.ready ? 1 : 0,
                      }}
                    />
                    <button
                      ref={setWsTabNavRef('services')}
                      type="button"
                      role="tab"
                      aria-selected={workspaceTab === 'services'}
                      onClick={() => {
                        triggerPageProgress();
                        setWorkspaceTab('services');
                      }}
                      className={`relative z-10 inline-flex items-center gap-2 py-3.5 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                        workspaceTab === 'services'
                          ? 'text-indigo-700 dark:text-indigo-300'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Wrench className="w-4 h-4" />
                      <span>
                        1. Dịch vụ khách hàng yêu cầu ({workspaceEvent.requestedServices.length})
                      </span>
                    </button>

                    <button
                      ref={setWsTabNavRef('guests')}
                      type="button"
                      role="tab"
                      aria-selected={workspaceTab === 'guests'}
                      onClick={() => {
                        triggerPageProgress();
                        setWorkspaceTab('guests');
                      }}
                      className={`relative z-10 inline-flex items-center gap-2 py-3.5 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                        workspaceTab === 'guests'
                          ? 'text-indigo-700 dark:text-indigo-300'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <BadgeCheck className="w-4 h-4" />
                      <span>
                        2. Danh sách khách mời của sự kiện ({workspaceEvent.invitedGuests.length})
                      </span>
                    </button>

                    <button
                      ref={setWsTabNavRef('participants')}
                      type="button"
                      role="tab"
                      aria-selected={workspaceTab === 'participants'}
                      onClick={() => {
                        triggerPageProgress();
                        setWorkspaceTab('participants');
                      }}
                      className={`relative z-10 inline-flex items-center gap-2 py-3.5 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                        workspaceTab === 'participants'
                          ? 'text-indigo-700 dark:text-indigo-300'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <UserCheck className="w-4 h-4" />
                      <span>
                        3. Danh sách người tham gia ({workspaceEventRegs.length}/
                        {workspaceEvent.maxSlots})
                      </span>
                    </button>
                  </div>
                </div>

                <DirectionalTabPanel activeKey={workspaceTab} direction={wsTabDirection}>
                {/* TAB 1: REQUESTED SERVICES FOR THIS EVENT */}
                {workspaceTab === 'services' && (
                  <div className="p-5 sm:p-6 space-y-6">
                    {/* Overall Event Response Note for Client */}
                    <div className="p-4 sm:p-5 rounded-xl bg-indigo-50/60 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-400/30 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <MessageSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                            Ghi chú phản hồi cho khách hàng
                          </h3>
                        </div>
                        <span className="text-[11px] text-indigo-700 dark:text-indigo-300 font-medium">
                          Hiển thị trực tiếp tại mục &ldquo;Sự kiện của tôi → Yêu cầu tổ chức&rdquo;
                        </span>
                      </div>

                      <textarea
                        rows={2}
                        value={eventResponseDraft}
                        onChange={(e) => setEventResponseDraft(e.target.value)}
                        placeholder="Nhập phản hồi phê duyệt, lịch khảo sát địa điểm hoặc lưu ý điều phối gửi tới người yêu cầu tổ chức..."
                        className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white dark:bg-slate-950/80 border border-indigo-200/80 dark:border-white/15 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Đồng bộ trường <code className="font-mono">adminResponseNote</code> lên Cloud Firestore.
                        </span>
                        <button
                          type="button"
                          disabled={savingEventResponse}
                          onClick={handleSaveEventResponse}
                          className="ef-btn-tactile min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer disabled:opacity-60"
                        >
                          {savingEventResponse ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Save className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {savingEventResponse ? 'Đang lưu...' : 'Lưu phản hồi cho khách'}
                          </span>
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          Hạng mục dịch vụ của sự kiện này
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Duyệt yêu cầu từ khách hàng tổ chức, cập nhật tiến độ chuẩn bị và phản hồi
                          ghi chú trực tiếp cho từng dịch vụ.
                        </p>
                      </div>
                    </div>

                    {workspaceEvent.requestedServices.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 dark:border-white/15 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                        Sự kiện này chưa có dịch vụ đi kèm nào. Bạn có thể bổ sung dịch vụ bằng biểu
                        mẫu bên dưới.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {workspaceEvent.requestedServices.map((srv) => {
                          const sMeta = SERVICE_STATUS_META[srv.status];
                          return (
                            <div
                              key={srv.id}
                              className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-slate-950/60 space-y-3"
                            >
                              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                                      {srv.serviceName}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${sMeta.bgClass} ${sMeta.textClass}`}
                                    >
                                      {sMeta.label}
                                    </span>
                                  </div>
                                  {srv.quantityOrScope && (
                                    <p className="text-xs text-slate-700 dark:text-slate-300">
                                      <span className="font-semibold">Quy mô / Số lượng:</span>{' '}
                                      {srv.quantityOrScope}
                                    </p>
                                  )}
                                  {srv.clientNote && (
                                    <p className="text-xs text-slate-600 dark:text-slate-400">
                                      <span className="font-semibold">Ghi chú từ khách:</span>{' '}
                                      {srv.clientNote}
                                    </p>
                                  )}
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <select
                                    aria-label={`Trạng thái dịch vụ ${srv.serviceName}`}
                                    disabled={savingServices}
                                    value={srv.status}
                                    onChange={(e) =>
                                      handleServiceStatusChange(
                                        srv.id,
                                        e.target.value as ServiceRequestStatus
                                      )
                                    }
                                    className="px-2.5 py-1.5 text-xs font-semibold bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400 cursor-pointer disabled:opacity-60"
                                  >
                                    <option value="pending">Chờ duyệt</option>
                                    <option value="approved">Đã duyệt</option>
                                    <option value="in_progress">Đang chuẩn bị</option>
                                    <option value="completed">Sẵn sàng / Hoàn tất</option>
                                    <option value="rejected">Không áp dụng</option>
                                  </select>
                                  <button
                                    type="button"
                                    disabled={savingServices}
                                    onClick={() => handleRemoveService(srv.id)}
                                    className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-500/20 rounded-md cursor-pointer disabled:opacity-60"
                                    title="Xóa dịch vụ"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>

                              <div className="flex flex-col sm:flex-row gap-2">
                                <input
                                  type="text"
                                  value={serviceNotesDraft[srv.id] ?? ''}
                                  onChange={(e) =>
                                    setServiceNotesDraft((prev) => ({
                                      ...prev,
                                      [srv.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Phản hồi / ghi chú điều phối của Ban quản trị cho khách..."
                                  className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                                />
                                <button
                                  type="button"
                                  disabled={savingServices}
                                  onClick={() => handleSaveServiceNote(srv.id)}
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-200 bg-white dark:bg-indigo-500/20 border border-indigo-200 dark:border-indigo-400/35 hover:bg-indigo-50 dark:hover:bg-indigo-500/30 rounded-lg cursor-pointer shrink-0 disabled:opacity-60"
                                >
                                  {savingServices ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Save className="w-3.5 h-3.5" />
                                  )}
                                  <span>Lưu ghi chú</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Add service to this event */}
                    <form
                      onSubmit={handleAddServiceToEvent}
                      className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-white/10 space-y-3"
                    >
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        + Bổ sung dịch vụ vận hành cho sự kiện này
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        <select
                          value={newServiceKey}
                          onChange={(e) => setNewServiceKey(e.target.value)}
                          className="sm:col-span-4 px-3 py-2 text-xs bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-lg text-slate-800 dark:text-slate-100"
                        >
                          {SYSTEM_SERVICE_CATALOG.map((c) => (
                            <option key={c.key} value={c.key}>
                              {c.name}
                            </option>
                          ))}
                          <option value="custom">Dịch vụ tùy chỉnh khác...</option>
                        </select>

                        {newServiceKey === 'custom' && (
                          <input
                            type="text"
                            value={newCustomServiceName}
                            onChange={(e) => setNewCustomServiceName(e.target.value)}
                            placeholder="Tên dịch vụ tùy chỉnh..."
                            className="sm:col-span-3 px-3 py-2 text-xs bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                          />
                        )}

                        <input
                          type="text"
                          value={newServiceScope}
                          onChange={(e) => setNewServiceScope(e.target.value)}
                          placeholder="Quy mô / Số lượng (vd: 2 nhân sự)"
                          className={`${
                            newServiceKey === 'custom' ? 'sm:col-span-2' : 'sm:col-span-4'
                          } px-3 py-2 text-xs bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500`}
                        />
                        <input
                          type="text"
                          value={newServiceAdminNote}
                          onChange={(e) => setNewServiceAdminNote(e.target.value)}
                          placeholder="Ghi chú xác nhận..."
                          className="sm:col-span-3 px-3 py-2 text-xs bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                        />
                        <button
                          type="submit"
                          disabled={savingServices}
                          className="sm:col-span-1 inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer disabled:opacity-60"
                        >
                          {savingServices ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <span>Thêm</span>
                          )}
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {/* TAB 2: INVITED GUESTS FOR THIS EVENT */}
                {workspaceTab === 'guests' && (
                  <div className="p-5 sm:p-6 space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          Danh sách khách mời chính thức của sự kiện
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Quản lý VIP, Đại biểu, Diễn giả và Khách mời riêng biệt cho sự kiện{' '}
                          <strong className="dark:text-slate-200">{workspaceEvent.title}</strong>.
                        </p>
                      </div>
                      <select
                        value={guestFilterType}
                        onChange={(e) =>
                          setGuestFilterType(e.target.value as 'all' | GuestCategory)
                        }
                        className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                      >
                        <option value="all">Tất cả nhóm khách mời</option>
                        {GUEST_TYPE_OPTIONS.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Add Guest Form */}
                    <form
                      onSubmit={handleAddGuest}
                      className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-white/10 space-y-3"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                        <UserPlus className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                        <span>Thêm khách mời mới vào sự kiện</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        <input
                          type="text"
                          required
                          value={guestFullName}
                          onChange={(e) => setGuestFullName(e.target.value)}
                          placeholder="Họ và tên khách mời *"
                          className="sm:col-span-3 px-3 py-2 text-xs bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                        />
                        <select
                          value={guestType}
                          onChange={(e) => setGuestType(e.target.value as GuestCategory)}
                          className="sm:col-span-2 px-3 py-2 text-xs bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                        >
                          {GUEST_TYPE_OPTIONS.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={guestTitle}
                          onChange={(e) => setGuestTitle(e.target.value)}
                          placeholder="Chức danh (vd: Giám đốc)"
                          className="sm:col-span-2 px-3 py-2 text-xs bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                        />
                        <input
                          type="text"
                          value={guestOrg}
                          onChange={(e) => setGuestOrg(e.target.value)}
                          placeholder="Đơn vị / Công ty"
                          className="sm:col-span-2 px-3 py-2 text-xs bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                        />
                        <input
                          type="text"
                          value={guestPhone}
                          onChange={(e) => setGuestPhone(e.target.value)}
                          placeholder="Số điện thoại"
                          className="sm:col-span-3 px-3 py-2 text-xs bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                        />
                        <input
                          type="email"
                          value={guestEmail}
                          onChange={(e) => setGuestEmail(e.target.value)}
                          placeholder="Email liên hệ"
                          className="sm:col-span-4 px-3 py-2 text-xs bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                        />
                        <input
                          type="text"
                          value={guestNote}
                          onChange={(e) => setGuestNote(e.target.value)}
                          placeholder="Ghi chú đón tiếp / vị trí ghế..."
                          className="sm:col-span-6 px-3 py-2 text-xs bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                        />
                        <button
                          type="submit"
                          disabled={savingGuests}
                          className="ef-btn-tactile sm:col-span-2 px-3 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer disabled:opacity-60"
                        >
                          {savingGuests ? 'Đang lưu...' : 'Thêm khách mời'}
                        </button>
                      </div>
                    </form>

                    {filteredWorkspaceGuests.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 dark:border-white/15 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                        Chưa có khách mời nào trong danh sách của sự kiện này.
                      </div>
                    ) : (
                      <>
                        {/* Mobile Card View (< md) */}
                        <div className="md:hidden space-y-3">
                          {filteredWorkspaceGuests.map((g) => (
                            <div
                              key={g.id}
                              className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-950/60 space-y-2.5 text-xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-bold text-sm text-slate-900 dark:text-white">
                                    {g.fullName}
                                  </div>
                                  {(g.title || g.organization) && (
                                    <div className="text-slate-600 dark:text-slate-400 mt-0.5">
                                      {[g.title, g.organization].filter(Boolean).join(' · ')}
                                    </div>
                                  )}
                                </div>
                                <span className="px-2 py-0.5 font-semibold rounded bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-400/30 shrink-0">
                                  {g.guestType}
                                </span>
                              </div>
                              {(g.phone || g.email) && (
                                <div className="text-slate-600 dark:text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5">
                                  {g.phone && <span className="tabular-nums">{g.phone}</span>}
                                  {g.email && <span className="truncate">{g.email}</span>}
                                </div>
                              )}
                              {g.note && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/80 px-2.5 py-1.5 rounded-lg">
                                  {g.note}
                                </div>
                              )}
                              <div className="flex items-center gap-2 pt-1">
                                <select
                                  disabled={savingGuests}
                                  value={g.rsvpStatus}
                                  onChange={(e) =>
                                    handleGuestRsvpChange(
                                      g.id,
                                      e.target.value as GuestRsvpStatus
                                    )
                                  }
                                  className={`flex-1 min-h-[40px] px-3 py-1.5 text-xs font-semibold bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-lg cursor-pointer ${
                                    GUEST_RSVP_META[g.rsvpStatus]?.textClass
                                  }`}
                                >
                                  <option value="invited">Đã gửi mời</option>
                                  <option value="confirmed">Xác nhận tham dự</option>
                                  <option value="checked_in">Đã có mặt</option>
                                  <option value="declined">Từ chối</option>
                                </select>
                                <button
                                  type="button"
                                  disabled={savingGuests}
                                  onClick={() => handleRemoveGuest(g.id)}
                                  className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 bg-slate-50 dark:bg-white/5 hover:bg-rose-50 dark:hover:bg-rose-500/15 border border-slate-200 dark:border-white/15 rounded-lg cursor-pointer"
                                  title="Xóa khách mời"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Desktop Table View (>= md) */}
                        <div className="hidden md:block overflow-x-auto border border-slate-200 dark:border-white/10 rounded-xl">
                          <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                              <th className="py-3 px-4">Khách mời</th>
                              <th className="py-3 px-4">Nhóm</th>
                              <th className="py-3 px-4">Đơn vị &amp; Chức danh</th>
                              <th className="py-3 px-4">Liên hệ</th>
                              <th className="py-3 px-4">Trạng thái tham dự</th>
                              <th className="py-3 px-4 text-right">Xóa</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/10 text-xs">
                            {filteredWorkspaceGuests.map((g) => (
                              <tr key={g.id} className="hover:bg-slate-50/70 dark:hover:bg-white/5">
                                <td className="py-3 px-4">
                                  <div className="font-bold text-slate-900 dark:text-white">{g.fullName}</div>
                                  {g.note && (
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                      {g.note}
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <span className="px-2 py-0.5 font-semibold rounded bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-400/30">
                                    {g.guestType}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                                  <div>{g.title || '—'}</div>
                                  <div className="text-slate-500 dark:text-slate-400">{g.organization || ''}</div>
                                </td>
                                <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                                  <div>{g.phone || '—'}</div>
                                  <div className="text-slate-500 dark:text-slate-400">{g.email || ''}</div>
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <select
                                    disabled={savingGuests}
                                    value={g.rsvpStatus}
                                    onChange={(e) =>
                                      handleGuestRsvpChange(
                                        g.id,
                                        e.target.value as GuestRsvpStatus
                                      )
                                    }
                                    className={`px-2.5 py-1 text-xs font-semibold bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-md cursor-pointer ${
                                      GUEST_RSVP_META[g.rsvpStatus]?.textClass
                                    }`}
                                  >
                                    <option value="invited">Đã gửi mời</option>
                                    <option value="confirmed">Xác nhận tham dự</option>
                                    <option value="checked_in">Đã có mặt</option>
                                    <option value="declined">Từ chối</option>
                                  </select>
                                </td>
                                <td className="py-3 px-4 text-right">
                                  <button
                                    type="button"
                                    disabled={savingGuests}
                                    onClick={() => handleRemoveGuest(g.id)}
                                    className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 rounded-md cursor-pointer"
                                    title="Xóa khách mời"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      </>
                    )}
                  </div>
                )}

                {/* TAB 3: PARTICIPANTS REGISTERED FOR THIS SPECIFIC EVENT */}
                {workspaceTab === 'participants' && (
                  <div className="p-5 sm:p-6 space-y-5">
                    <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-400/25 space-y-3">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <QrCode className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                          <div>
                            <div className="text-xs font-bold text-slate-900 dark:text-white">
                              Check-in nhanh mã QR cho sự kiện này
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300">
                              Chỉ đối chiếu với danh sách người đã đăng ký của{' '}
                              <strong className="dark:text-white">{workspaceEvent.title}</strong>.
                            </div>
                          </div>
                        </div>
                        <form onSubmit={handleWorkspaceQrCheckIn} className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto">
                          <input
                            type="text"
                            value={wsQrInput}
                            onChange={(e) => setWsQrInput(e.target.value)}
                            placeholder="Nhập mã EF-XXXX-XXXX..."
                            className="min-h-[40px] flex-1 px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                          />
                          <button
                            type="submit"
                            disabled={wsCheckingIn || !wsQrInput.trim()}
                            className="ef-btn-tactile min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            {wsCheckingIn ? 'Đang xử lý...' : 'Check-in'}
                          </button>
                        </form>
                      </div>
                      {wsQrBanner && (
                        <div
                          role="status"
                          className={`px-3.5 py-2.5 rounded-lg border text-xs font-semibold flex items-center justify-between gap-2 ${
                            wsQrBanner.outcome === 'success'
                              ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-400/40 text-emerald-800 dark:text-emerald-200'
                              : 'bg-rose-50 dark:bg-rose-500/20 border-rose-300 dark:border-rose-400/40 text-rose-800 dark:text-rose-200'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2">
                            {wsQrBanner.outcome === 'success' ? (
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                            ) : (
                              <AlertCircle className="w-4 h-4 shrink-0" />
                            )}
                            <span>{wsQrBanner.message}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setWsQrBanner(null)}
                            className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
                            aria-label="Đóng thông báo check-in"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="search"
                            value={wsParticipantSearch}
                            onChange={(e) => setWsParticipantSearch(e.target.value)}
                            placeholder="Tìm tên, email, SĐT, mã QR..."
                            className="pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                          />
                        </div>
                        <select
                          value={wsParticipantStatus}
                          onChange={(e) =>
                            setWsParticipantStatus(
                              e.target.value as 'all' | RegistrationStatus
                            )
                          }
                          className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                        >
                          <option value="all">Tất cả trạng thái</option>
                          <option value="confirmed">Đã xác nhận</option>
                          <option value="attended">Đã tham dự</option>
                          <option value="pending">Chờ duyệt</option>
                          <option value="cancelled">Đã hủy</option>
                        </select>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleExportCsv(filteredWorkspaceRegs, workspaceEvent.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 border border-slate-200 dark:border-white/15 rounded-lg cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Xuất CSV sự kiện</span>
                      </button>
                    </div>

                    {filteredWorkspaceRegs.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 dark:border-white/15 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                        Chưa có người tham gia nào đăng ký sự kiện này.
                      </div>
                    ) : (
                      <>
                        {/* Mobile Card View (< md) */}
                        <div className="md:hidden space-y-3">
                          {filteredWorkspaceRegs.map((reg) => {
                            const statusMeta = REGISTRATION_STATUS_META[reg.status];
                            return (
                              <div
                                key={reg.id}
                                className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-950/60 space-y-2.5 text-xs"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="font-bold text-sm text-slate-900 dark:text-white">
                                      {reg.guestName}
                                    </div>
                                    <div className="font-mono text-[11px] font-semibold text-indigo-700 dark:text-indigo-400 mt-0.5">
                                      {reg.ticketCode}
                                    </div>
                                  </div>
                                  <span className={`font-semibold shrink-0 ${statusMeta.textClass}`}>
                                    {statusMeta.label}
                                  </span>
                                </div>
                                <div className="text-slate-600 dark:text-slate-400">
                                  {reg.guestEmail} · {reg.guestPhone}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {reg.ticketTierName && (
                                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded border bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-400/30 text-indigo-700 dark:text-indigo-300">
                                      {reg.ticketTierName}
                                    </span>
                                  )}
                                  <span className="px-2 py-0.5 text-[11px] font-semibold rounded border bg-slate-100 dark:bg-white/10 border-slate-200 dark:border-white/15 text-slate-800 dark:text-slate-200 tabular-nums">
                                    {reg.ticketQuantity || 1} vé
                                  </span>
                                  {(() => {
                                    const payStatus: PaymentStatus =
                                      reg.paymentStatus ||
                                      (Number(reg.totalAmount ?? 0) > 0 ? 'paid' : 'free');
                                    const payMeta =
                                      PAYMENT_STATUS_META[payStatus] || PAYMENT_STATUS_META.free;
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
                                </div>
                                {reg.note && (
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/80 px-2.5 py-1.5 rounded-lg">
                                    {reg.note}
                                  </div>
                                )}
                                <div className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                                  {reg.checkedInAt
                                    ? `Check-in: ${formatDateTimeVN(reg.checkedInAt)}`
                                    : `ĐK: ${formatShortDateVN(reg.registeredAt)}`}
                                </div>
                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                  {(reg.status === 'confirmed' || reg.status === 'pending') && (
                                    <button
                                      type="button"
                                      disabled={Boolean(pendingRegIds[reg.id])}
                                      onClick={() => handleStatusChange(reg, 'checked_in')}
                                      className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-transparent dark:border-emerald-400/25 rounded-lg cursor-pointer disabled:opacity-60"
                                    >
                                      {pendingRegIds[reg.id] ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                      )}
                                      <span>Check-in</span>
                                    </button>
                                  )}
                                  <select
                                    disabled={Boolean(pendingRegIds[reg.id])}
                                    value={isRegistrationCheckedIn(reg.status) ? 'checked_in' : reg.status}
                                    onChange={(e) =>
                                      handleStatusChange(
                                        reg,
                                        e.target.value as RegistrationStatus
                                      )
                                    }
                                    className="flex-1 min-h-[40px] px-3 py-1.5 text-xs bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 text-slate-900 dark:text-slate-100 rounded-lg cursor-pointer disabled:opacity-60"
                                  >
                                    <option value="pending">Chờ duyệt</option>
                                    <option value="confirmed">Đã xác nhận</option>
                                    <option value="checked_in">Đã check-in</option>
                                    <option value="cancelled">Đã hủy</option>
                                  </select>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Desktop Table View (>= md) */}
                        <div className="hidden md:block overflow-x-auto border border-slate-200 dark:border-white/10 rounded-xl">
                          <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                              <th className="py-3 px-4">Mã QR</th>
                              <th className="py-3 px-4">Người tham gia</th>
                              <th className="py-3 px-4">Ghi chú đăng ký</th>
                              <th className="py-3 px-4">Trạng thái</th>
                              <th className="py-3 px-4 text-right">Cập nhật</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/10 text-xs">
                            {filteredWorkspaceRegs.map((reg) => {
                              const statusMeta = REGISTRATION_STATUS_META[reg.status];
                              return (
                                <tr key={reg.id} className="hover:bg-slate-50/70 dark:hover:bg-white/5">
                                  <td className="py-3 px-4 font-mono font-bold text-slate-800 dark:text-indigo-300 whitespace-nowrap">
                                    <div>{reg.ticketCode}</div>
                                    <div className="mt-0.5 font-sans text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                                      {reg.ticketQuantity || 1} vé{reg.ticketTierName ? ` · ${reg.ticketTierName}` : ''}
                                    </div>
                                  </td>
                                  <td className="py-3 px-4">
                                    <div className="font-semibold text-slate-900 dark:text-white">
                                      {reg.guestName}
                                    </div>
                                    <div className="text-slate-500 dark:text-slate-400">
                                      {reg.guestEmail} · {reg.guestPhone}
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 text-slate-600 dark:text-slate-300 max-w-xs">
                                    {(() => {
                                      const payStatus: PaymentStatus =
                                        reg.paymentStatus ||
                                        (Number(reg.totalAmount ?? 0) > 0 ? 'paid' : 'free');
                                      const payMeta =
                                        PAYMENT_STATUS_META[payStatus] || PAYMENT_STATUS_META.free;
                                      return (
                                        <span
                                          className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded border tabular-nums ${payMeta.bgClass} ${payMeta.textClass}`}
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
                                    {reg.note && (
                                      <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                        {reg.note}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-3 px-4 whitespace-nowrap">
                                    <div className={`font-semibold ${statusMeta.textClass}`}>
                                      {statusMeta.label}
                                    </div>
                                    <div className="text-[11px] text-slate-400 dark:text-slate-500">
                                      {reg.checkedInAt
                                        ? `Check-in: ${formatDateTimeVN(reg.checkedInAt)}`
                                        : `ĐK: ${formatShortDateVN(reg.registeredAt)}`}
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center gap-2">
                                      {(reg.status === 'confirmed' || reg.status === 'pending') && (
                                        <button
                                          type="button"
                                          disabled={Boolean(pendingRegIds[reg.id])}
                                          onClick={() => handleStatusChange(reg, 'checked_in')}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-transparent dark:border-emerald-400/25 rounded-md cursor-pointer disabled:opacity-60"
                                        >
                                          {pendingRegIds[reg.id] ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                          ) : (
                                            <CheckCircle2 className="w-3.5 h-3.5" />
                                          )}
                                          <span>Check-in</span>
                                        </button>
                                      )}
                                      <select
                                        disabled={Boolean(pendingRegIds[reg.id])}
                                        value={isRegistrationCheckedIn(reg.status) ? 'checked_in' : reg.status}
                                        onChange={(e) =>
                                          handleStatusChange(
                                            reg,
                                            e.target.value as RegistrationStatus
                                          )
                                        }
                                        className="px-2 py-1 text-xs bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 text-slate-900 dark:text-slate-100 rounded-md cursor-pointer disabled:opacity-60"
                                      >
                                        <option value="pending">Chờ duyệt</option>
                                        <option value="confirmed">Đã xác nhận</option>
                                        <option value="checked_in">Đã check-in</option>
                                        <option value="cancelled">Đã hủy</option>
                                      </select>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      </>
                    )}
                  </div>
                )}
                </DirectionalTabPanel>
              </div>
            </div>
          )}

          {/* SECTION 3: GLOBAL PARTICIPANTS & QR CHECK-IN */}
          {section === 'registrations' && (
            <div className="space-y-5">
              <div className="bg-white dark:bg-slate-900/90 border border-indigo-200 dark:border-indigo-400/25 rounded-xl p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                      <QrCode className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        Check-in nhanh bằng mã QR toàn hệ thống
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Nhập mã xác nhận (ví dụ <code className="font-mono dark:text-indigo-300">EF-8421-TECH</code>)
                        hoặc dán chuỗi JSON từ mã QR của người tham gia để ghi nhận check-in.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleQrCheckIn} className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto">
                    <input
                      type="text"
                      value={qrInput}
                      onChange={(e) => setQrInput(e.target.value)}
                      placeholder="Nhập mã EF-XXXX-XXXX..."
                      className="min-h-[42px] flex-1 lg:w-64 px-3.5 py-2 text-sm font-mono bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                    />
                    <button
                      type="submit"
                      disabled={checkingInQr || !qrInput.trim()}
                      className="ef-btn-tactile min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {checkingInQr ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      <span>{checkingInQr ? 'Đang xử lý...' : 'Check-in QR'}</span>
                    </button>
                  </form>
                </div>

                {qrBanner && (
                  <div
                    role="status"
                    className={`px-4 py-3 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 ${
                      qrBanner.outcome === 'success'
                        ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-400/40 text-emerald-800 dark:text-emerald-200'
                        : 'bg-rose-50 dark:bg-rose-500/20 border-rose-300 dark:border-rose-400/40 text-rose-800 dark:text-rose-200'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      {qrBanner.outcome === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0" />
                      )}
                      <span>{qrBanner.message}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setQrBanner(null)}
                      className="p-1 opacity-75 hover:opacity-100 cursor-pointer shrink-0"
                      aria-label="Đóng kết quả check-in"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-xl overflow-hidden">
                <div className="p-4 border-b border-slate-200 dark:border-white/10 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                  <div className="flex flex-col sm:flex-row flex-wrap gap-2.5">
                    <select
                      aria-label="Lọc theo sự kiện"
                      value={regEventFilter}
                      onChange={(e) => setRegEventFilter(e.target.value)}
                      className="px-3 py-2 text-xs font-medium bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400 max-w-xs"
                    >
                      <option value="all">Tất cả sự kiện ({events.length})</option>
                      {events.map((ev) => (
                        <option key={ev.id} value={ev.id}>
                          {ev.title}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950/70 border border-transparent dark:border-white/10 rounded-lg overflow-x-auto">
                      {(
                        [
                          { key: 'all', label: 'Tất cả' },
                          { key: 'confirmed', label: 'Đã xác nhận' },
                          { key: 'attended', label: 'Đã tham dự' },
                          { key: 'pending', label: 'Chờ duyệt' },
                          { key: 'cancelled', label: 'Đã hủy' },
                        ] as const
                      ).map((tabItem) => (
                        <button
                          key={tabItem.key}
                          type="button"
                          onClick={() => setRegStatusFilter(tabItem.key)}
                          className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                            regStatusFilter === tabItem.key
                              ? 'bg-white dark:bg-indigo-500/25 text-slate-900 dark:text-white shadow-xs dark:border dark:border-indigo-400/35'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {tabItem.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative w-full sm:w-64">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        value={regSearch}
                        onChange={(e) => setRegSearch(e.target.value)}
                        placeholder="Tìm tên, email, mã QR..."
                        className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleExportCsv(
                          filteredRegistrations,
                          regEventFilter === 'all' ? 'tat-ca-su-kien' : regEventFilter
                        )
                      }
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 border border-slate-200 dark:border-white/15 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Xuất CSV (UTF-8)</span>
                    </button>
                  </div>
                </div>

                {filteredRegistrations.length === 0 ? (
                  <div className="p-8 sm:p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    Không tìm thấy lượt đăng ký phù hợp.
                  </div>
                ) : (
                  <>
                    {/* Mobile Card View (< md) */}
                    <div className="md:hidden divide-y divide-slate-100 dark:divide-white/10">
                      {filteredRegistrations.map((reg) => {
                        const statusMeta = REGISTRATION_STATUS_META[reg.status];
                        return (
                          <div key={reg.id} className="p-4 space-y-2.5 text-xs">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-bold text-sm text-slate-900 dark:text-white">
                                  {reg.guestName}
                                </div>
                                <div className="font-mono text-[11px] font-semibold text-indigo-700 dark:text-indigo-400 mt-0.5">
                                  {reg.ticketCode}
                                </div>
                              </div>
                              <span className={`font-semibold shrink-0 ${statusMeta.textClass}`}>
                                {statusMeta.label}
                              </span>
                            </div>
                            <div className="text-slate-700 dark:text-slate-200 font-medium line-clamp-1">
                              {reg.eventTitle}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {reg.ticketTierName && (
                                <span className="px-2 py-0.5 text-[11px] font-semibold rounded border bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-400/30 text-indigo-700 dark:text-indigo-300">
                                  {reg.ticketTierName}
                                </span>
                              )}
                              <span className="px-2 py-0.5 text-[11px] font-semibold rounded border bg-slate-100 dark:bg-white/10 border-slate-200 dark:border-white/15 text-slate-800 dark:text-slate-200 tabular-nums">
                                {reg.ticketQuantity || 1} vé
                              </span>
                              {(() => {
                                const payStatus: PaymentStatus =
                                  reg.paymentStatus ||
                                  (Number(reg.totalAmount ?? 0) > 0 ? 'paid' : 'free');
                                const payMeta =
                                  PAYMENT_STATUS_META[payStatus] || PAYMENT_STATUS_META.free;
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
                            </div>
                            <div className="text-slate-500 dark:text-slate-400">
                              {reg.guestEmail} · {reg.guestPhone}
                            </div>
                            {reg.note && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/60 px-2.5 py-1.5 rounded-lg">
                                {reg.note}
                              </div>
                            )}
                            <div className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                              {reg.checkedInAt
                                ? `Check-in: ${formatDateTimeVN(reg.checkedInAt)}`
                                : `ĐK: ${formatShortDateVN(reg.registeredAt)}`}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              {(reg.status === 'confirmed' || reg.status === 'pending') && (
                                <button
                                  type="button"
                                  disabled={Boolean(pendingRegIds[reg.id])}
                                  onClick={() => handleStatusChange(reg, 'checked_in')}
                                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-transparent dark:border-emerald-400/25 rounded-lg cursor-pointer disabled:opacity-60"
                                >
                                  {pendingRegIds[reg.id] ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                  )}
                                  <span>Check-in</span>
                                </button>
                              )}
                              <select
                                aria-label={`Trạng thái mã ${reg.ticketCode}`}
                                disabled={Boolean(pendingRegIds[reg.id])}
                                value={isRegistrationCheckedIn(reg.status) ? 'checked_in' : reg.status}
                                onChange={(e) =>
                                  handleStatusChange(reg, e.target.value as RegistrationStatus)
                                }
                                className="flex-1 min-h-[40px] px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400 cursor-pointer disabled:opacity-60"
                              >
                                <option value="pending">Chờ duyệt</option>
                                <option value="confirmed">Đã xác nhận</option>
                                <option value="checked_in">Đã check-in</option>
                                <option value="cancelled">Đã hủy</option>
                              </select>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Desktop Table View (>= md) */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          <th className="py-3 px-4">Mã QR / Số vé</th>
                          <th className="py-3 px-4">Người tham gia</th>
                          <th className="py-3 px-4">Sự kiện &amp; Thanh toán</th>
                          <th className="py-3 px-4">Trạng thái / Check-in</th>
                          <th className="py-3 px-4 text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-white/10 text-sm">
                        {filteredRegistrations.map((reg) => {
                          const statusMeta = REGISTRATION_STATUS_META[reg.status];
                          const payStatus: PaymentStatus =
                            reg.paymentStatus ||
                            (Number(reg.totalAmount ?? 0) > 0 ? 'paid' : 'free');
                          const payMeta = PAYMENT_STATUS_META[payStatus] || PAYMENT_STATUS_META.free;
                          return (
                            <tr key={reg.id} className="hover:bg-slate-50/70 dark:hover:bg-white/5">
                              <td className="py-3 px-4 font-mono text-xs font-bold text-slate-800 dark:text-indigo-300 whitespace-nowrap">
                                <div>{reg.ticketCode}</div>
                                <div className="mt-0.5 font-sans text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                                  {reg.ticketQuantity || 1} vé{reg.ticketTierName ? ` · ${reg.ticketTierName}` : ''}
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-semibold text-slate-900 dark:text-white">{reg.guestName}</div>
                                <div className="text-xs text-slate-500 dark:text-slate-400">
                                  {reg.guestEmail} · {reg.guestPhone}
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <div className="text-slate-800 dark:text-slate-200 font-medium max-w-[260px] truncate">
                                  {reg.eventTitle}
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded border tabular-nums ${payMeta.bgClass} ${payMeta.textClass}`}
                                  >
                                    {Number(reg.totalAmount ?? 0) > 0
                                      ? `${payMeta.label} · ${formatCurrencyVND(
                                          reg.totalAmount,
                                          'paid'
                                        )}`
                                      : payMeta.label}
                                  </span>
                                  {reg.transactionRef && (
                                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                      {reg.transactionRef}
                                    </span>
                                  )}
                                </div>
                                {reg.note && (
                                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate max-w-[260px]">
                                    {reg.note}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <div className={`text-xs font-semibold ${statusMeta.textClass}`}>
                                  {statusMeta.label}
                                </div>
                                <div className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                                  {reg.checkedInAt
                                    ? `Check-in: ${formatDateTimeVN(reg.checkedInAt)}`
                                    : `ĐK: ${formatShortDateVN(reg.registeredAt)}`}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-2">
                                  {(reg.status === 'confirmed' || reg.status === 'pending') && (
                                    <button
                                      type="button"
                                      disabled={Boolean(pendingRegIds[reg.id])}
                                      onClick={() => handleStatusChange(reg, 'checked_in')}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-transparent dark:border-emerald-400/25 rounded-md cursor-pointer disabled:opacity-60"
                                    >
                                      {pendingRegIds[reg.id] ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                      )}
                                      <span>Check-in</span>
                                    </button>
                                  )}
                                  <select
                                    aria-label={`Trạng thái mã ${reg.ticketCode}`}
                                    disabled={Boolean(pendingRegIds[reg.id])}
                                    value={isRegistrationCheckedIn(reg.status) ? 'checked_in' : reg.status}
                                    onChange={(e) =>
                                      handleStatusChange(reg, e.target.value as RegistrationStatus)
                                    }
                                    className="px-2 py-1.5 text-xs font-medium bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 text-slate-900 dark:text-slate-100 rounded-md focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400 cursor-pointer disabled:opacity-60"
                                  >
                                    <option value="pending">Chờ duyệt</option>
                                    <option value="confirmed">Đã xác nhận</option>
                                    <option value="checked_in">Đã check-in</option>
                                    <option value="cancelled">Đã hủy</option>
                                  </select>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* SECTION 4: USERS */}
          {section === 'users' && (
            <div className="space-y-4">
              {/* Filter & Search Bar */}
              <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-xl p-4 space-y-3.5">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Quản lý tài khoản hệ thống
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Tìm kiếm, phân quyền vai trò và kiểm soát trạng thái truy cập tài khoản người dùng trên Cloud Firestore.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 font-semibold tabular-nums">
                      <Users className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                      <span>Tổng: {users.length}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-400/30 text-emerald-700 dark:text-emerald-300 font-semibold tabular-nums">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      <span>Hoạt động: {userStats.activeCount}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-500/15 border border-rose-200/80 dark:border-rose-400/30 text-rose-700 dark:text-rose-300 font-semibold tabular-nums">
                      <Lock className="w-3 h-3" />
                      <span>Đã khóa: {userStats.lockedCount}</span>
                    </span>
                  </div>
                </div>

                <div className="flex flex-col md:flex-row md:items-center gap-2.5">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Tìm theo tên hiển thị, email, SĐT hoặc đơn vị..."
                      aria-label="Tìm kiếm người dùng theo tên hiển thị hoặc email"
                      className="w-full h-10 pl-9 pr-9 text-sm bg-slate-50/70 dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-950 focus:border-indigo-500"
                    />
                    {userSearch && (
                      <button
                        type="button"
                        aria-label="Xóa từ khóa tìm kiếm"
                        onClick={() => setUserSearch('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                    <div className="relative flex-1 sm:flex-initial">
                      <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        value={userRoleFilter}
                        onChange={(e) =>
                          setUserRoleFilter(e.target.value as 'all' | AssignableUserRole)
                        }
                        aria-label="Lọc theo vai trò"
                        className="w-full sm:w-44 h-10 pl-8 pr-3 text-xs sm:text-sm bg-slate-50/70 dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500 cursor-pointer"
                      >
                        <option value="all">Tất cả</option>
                        {USER_ROLE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <select
                      value={userStatusFilter}
                      onChange={(e) =>
                        setUserStatusFilter(e.target.value as 'all' | UserAccountStatus)
                      }
                      aria-label="Lọc theo trạng thái tài khoản"
                      className="flex-1 sm:flex-initial sm:w-44 h-10 px-3 text-xs sm:text-sm bg-slate-50/70 dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500 cursor-pointer"
                    >
                      <option value="all">Tất cả trạng thái</option>
                      <option value="active">Hoạt động</option>
                      <option value="locked">Đã khóa</option>
                    </select>

                    {(userSearch || userRoleFilter !== 'all' || userStatusFilter !== 'all') && (
                      <button
                        type="button"
                        onClick={() => {
                          setUserSearch('');
                          setUserRoleFilter('all');
                          setUserStatusFilter('all');
                        }}
                        className="h-10 inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Đặt lại</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Users List Container */}
              <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-xl overflow-hidden">
                <div className="p-4 border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Danh sách người dùng
                  </h3>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    Hiển thị {filteredUsers.length} / {users.length} tài khoản
                  </span>
                </div>

                {filteredUsers.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <Users className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                      Không tìm thấy tài khoản phù hợp
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Hãy thử thay đổi từ khóa tìm kiếm hoặc điều chỉnh bộ lọc vai trò / trạng thái.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Mobile Card View (< md) */}
                    <div className="md:hidden divide-y divide-slate-100 dark:divide-white/10">
                      {filteredUsers.map((u) => {
                        const roleVal = normalizeUserRole(u.role);
                        const roleMeta = getUserRoleMeta(u.role);
                        const statusVal = normalizeUserStatus(u.status);
                        const statusMeta = getUserStatusMeta(u.status);
                        const isLocked = statusVal === 'locked';
                        const isProtectedAdmin = isAdminEmail(u.email);
                        const isSelf = u.uid === currentUser.uid;
                        const roleDisabled = isProtectedAdmin || isSelf || savingUserRole;
                        const lockDisabled = isProtectedAdmin || isSelf || savingUserStatus;

                        return (
                          <div
                            key={u.uid}
                            className={`p-4 space-y-3 text-xs ${
                              isLocked ? 'bg-rose-50/35 dark:bg-rose-950/15' : ''
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2.5">
                              <button
                                type="button"
                                onClick={() => setSelectedUserId(u.uid)}
                                className="flex items-start gap-2.5 min-w-0 text-left cursor-pointer group"
                              >
                                <span
                                  className={`w-9 h-9 rounded-xl text-xs font-bold flex items-center justify-center shrink-0 ${
                                    isLocked
                                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                                      : roleVal === 'admin'
                                      ? 'bg-indigo-600 text-white'
                                      : 'bg-slate-900 text-white dark:bg-slate-700'
                                  }`}
                                >
                                  {u.fullName.trim().charAt(0).toUpperCase() || 'U'}
                                </span>
                                <span className="min-w-0">
                                  <span className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition-colors block truncate">
                                    {u.fullName}
                                  </span>
                                  <span className="text-slate-600 dark:text-slate-300 truncate block">
                                    {u.email}
                                  </span>
                                </span>
                              </button>
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md border shrink-0 ${statusMeta.badgeClass}`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                                <span>{statusMeta.label}</span>
                              </span>
                            </div>

                            {u.organization && (
                              <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                                <Building2 className="w-3 h-3 shrink-0" />
                                <span className="truncate">{u.organization}</span>
                              </div>
                            )}

                            {isLocked && u.lockedReason && (
                              <div className="px-2.5 py-1.5 rounded-lg bg-rose-50/90 dark:bg-rose-500/10 border border-rose-200/80 dark:border-rose-400/25 text-[11px] text-rose-700 dark:text-rose-300">
                                Lý do khóa: {u.lockedReason}
                              </div>
                            )}

                            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 tabular-nums">
                              <span>{u.phone || 'Chưa có SĐT'}</span>
                              <span>Tạo: {formatShortDateVN(u.createdAt)}</span>
                            </div>

                            <div className="pt-2 border-t border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 flex-1 min-w-[160px]">
                                <select
                                  value={roleVal}
                                  disabled={roleDisabled}
                                  onChange={(e) =>
                                    requestUserRoleChange(u, e.target.value as AssignableUserRole)
                                  }
                                  aria-label={`Phân quyền vai trò cho ${u.fullName}`}
                                  className={`w-full h-8 px-2 text-xs font-semibold rounded-lg border bg-white dark:bg-slate-950/75 border-slate-200 dark:border-white/15 focus:outline-none focus:border-indigo-500 ${
                                    roleDisabled
                                      ? 'opacity-65 cursor-not-allowed text-slate-500 dark:text-slate-400'
                                      : `${roleMeta.textClass} cursor-pointer`
                                  }`}
                                >
                                  {USER_ROLE_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedUserId(u.uid)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-500/20 border border-indigo-200 dark:border-indigo-400/35 rounded-lg cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Chi tiết</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={lockDisabled}
                                  onClick={() => requestUserLockToggle(u)}
                                  title={
                                    isProtectedAdmin
                                      ? 'Không thể khóa Quản trị viên gốc'
                                      : isSelf
                                      ? 'Không thể tự khóa chính mình'
                                      : isLocked
                                      ? 'Mở khóa tài khoản'
                                      : 'Khóa tài khoản'
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                                    isLocked
                                      ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-400/30'
                                      : 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-400/30'
                                  }`}
                                >
                                  {isLocked ? (
                                    <>
                                      <Unlock className="w-3.5 h-3.5" />
                                      <span>Mở khóa</span>
                                    </>
                                  ) : (
                                    <>
                                      <Lock className="w-3.5 h-3.5" />
                                      <span>Khóa</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Desktop Table View (>= md) */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                            <th className="py-3 px-4">Người dùng &amp; Đơn vị</th>
                            <th className="py-3 px-4">Liên hệ</th>
                            <th className="py-3 px-4">Vai trò (Phân quyền)</th>
                            <th className="py-3 px-4">Trạng thái</th>
                            <th className="py-3 px-4">Ngày tạo</th>
                            <th className="py-3 px-4 text-right">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/10 text-sm">
                          {filteredUsers.map((u) => {
                            const roleVal = normalizeUserRole(u.role);
                            const roleMeta = getUserRoleMeta(u.role);
                            const statusVal = normalizeUserStatus(u.status);
                            const statusMeta = getUserStatusMeta(u.status);
                            const isLocked = statusVal === 'locked';
                            const isProtectedAdmin = isAdminEmail(u.email);
                            const isSelf = u.uid === currentUser.uid;
                            const roleDisabled = isProtectedAdmin || isSelf || savingUserRole;
                            const lockDisabled = isProtectedAdmin || isSelf || savingUserStatus;

                            return (
                              <tr
                                key={u.uid}
                                className={`hover:bg-slate-50/70 dark:hover:bg-white/5 transition-colors ${
                                  isLocked ? 'bg-rose-50/25 dark:bg-rose-950/10' : ''
                                }`}
                              >
                                <td className="py-3 px-4">
                                  <div className="flex items-center gap-3">
                                    <span
                                      className={`w-9 h-9 rounded-xl text-xs font-bold flex items-center justify-center shrink-0 ${
                                        isLocked
                                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                                          : roleVal === 'admin'
                                          ? 'bg-indigo-600 text-white'
                                          : 'bg-slate-900 text-white dark:bg-slate-700'
                                      }`}
                                    >
                                      {u.fullName.trim().charAt(0).toUpperCase() || 'U'}
                                    </span>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => setSelectedUserId(u.uid)}
                                          className="font-semibold text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors cursor-pointer text-left truncate"
                                        >
                                          {u.fullName}
                                        </button>
                                        {isProtectedAdmin && (
                                          <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-400/30">
                                            Gốc
                                          </span>
                                        )}
                                        {isSelf && !isProtectedAdmin && (
                                          <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                                            Bạn
                                          </span>
                                        )}
                                      </div>
                                      {u.organization && (
                                        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                                          <Building2 className="w-3 h-3 shrink-0" />
                                          <span className="truncate max-w-[200px]">
                                            {u.organization}
                                          </span>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </td>

                                <td className="py-3 px-4">
                                  <div className="text-slate-700 dark:text-slate-200 text-xs font-medium">
                                    {u.email}
                                  </div>
                                  <div className="text-slate-500 dark:text-slate-400 text-xs tabular-nums mt-0.5">
                                    {u.phone || 'Chưa có SĐT'}
                                  </div>
                                </td>

                                <td className="py-3 px-4">
                                  <select
                                    value={roleVal}
                                    disabled={roleDisabled}
                                    onChange={(e) =>
                                      requestUserRoleChange(
                                        u,
                                        e.target.value as AssignableUserRole
                                      )
                                    }
                                    title={
                                      isProtectedAdmin
                                        ? 'Tài khoản Quản trị viên gốc được bảo vệ'
                                        : isSelf
                                        ? 'Không thể tự hạ quyền của chính mình'
                                        : 'Đổi vai trò tài khoản'
                                    }
                                    aria-label={`Đổi vai trò cho ${u.fullName}`}
                                    className={`h-8 px-2.5 text-xs font-semibold rounded-lg border bg-white dark:bg-slate-950/75 border-slate-200 dark:border-white/15 focus:outline-none focus:border-indigo-500 ${
                                      roleDisabled
                                        ? 'opacity-70 cursor-not-allowed text-slate-500 dark:text-slate-400'
                                        : `${roleMeta.textClass} cursor-pointer`
                                    }`}
                                  >
                                    {USER_ROLE_OPTIONS.map((opt) => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                </td>

                                <td className="py-3 px-4">
                                  <span
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-full border whitespace-nowrap ${statusMeta.badgeClass}`}
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`}
                                    />
                                    <span>{statusMeta.label}</span>
                                  </span>
                                  {isLocked && u.lockedReason && (
                                    <p
                                      title={u.lockedReason}
                                      className="text-[11px] text-rose-600 dark:text-rose-300 mt-1 max-w-[180px] truncate"
                                    >
                                      {u.lockedReason}
                                    </p>
                                  )}
                                </td>

                                <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                                  {formatShortDateVN(u.createdAt)}
                                </td>

                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedUserId(u.uid)}
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-500/20 hover:bg-indigo-100 dark:hover:bg-indigo-500/30 border border-indigo-200 dark:border-indigo-400/35 rounded-md cursor-pointer transition-colors"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>Chi tiết</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={lockDisabled}
                                      onClick={() => requestUserLockToggle(u)}
                                      title={
                                        isProtectedAdmin
                                          ? 'Không thể khóa Quản trị viên gốc'
                                          : isSelf
                                          ? 'Không thể tự khóa tài khoản đang đăng nhập'
                                          : isLocked
                                          ? 'Mở khóa tài khoản'
                                          : 'Khóa tài khoản'
                                      }
                                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                                        isLocked
                                          ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border-emerald-200 dark:border-emerald-400/30'
                                          : 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 border-rose-200 dark:border-rose-400/30'
                                      }`}
                                    >
                                      {isLocked ? (
                                        <>
                                          <Unlock className="w-3.5 h-3.5" />
                                          <span>Mở khóa</span>
                                        </>
                                      ) : (
                                        <>
                                          <Lock className="w-3.5 h-3.5" />
                                          <span>Khóa</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* SECTION 4.5: AUDIT LOGS */}
          {section === 'auditLogs' && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-xl p-4 space-y-3.5">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <History className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      <span>Nhật ký thao tác Quản trị viên (Audit Logs)</span>
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Tự động ghi nhận mọi thao tác phê duyệt / từ chối sự kiện, hủy vé và phân quyền tài khoản từ Cloud Firestore.
                    </p>
                  </div>
                  <span className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/80 dark:border-indigo-400/30 text-indigo-700 dark:text-indigo-300 tabular-nums self-start lg:self-auto">
                    {filteredAuditLogs.length} / {auditLogs.length} bản ghi
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder="Tìm theo người thao tác, sự kiện, mã vé, lý do..."
                      className="w-full h-10 pl-9 pr-3 text-sm bg-slate-50/70 dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <select
                    aria-label="Lọc theo loại hành động"
                    value={auditActionFilter}
                    onChange={(e) =>
                      setAuditActionFilter(e.target.value as 'all' | AuditLogAction)
                    }
                    className="sm:w-56 h-10 px-3 text-xs sm:text-sm bg-slate-50/70 dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="all">Tất cả hành động</option>
                    <option value="approve_event">Duyệt sự kiện</option>
                    <option value="reject_event">Từ chối sự kiện</option>
                    <option value="update_planning_status">Cập nhật tiến độ</option>
                    <option value="cancel_ticket">Hủy vé / Hoàn chỗ</option>
                    <option value="update_user_role">Phân quyền tài khoản</option>
                    <option value="update_user_status">Khóa / Mở tài khoản</option>
                  </select>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-xl overflow-hidden">
                {filteredAuditLogs.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <History className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                      Chưa có bản ghi nhật ký phù hợp
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Khi Quản trị viên phê duyệt/từ chối sự kiện, hủy vé hoặc thay đổi quyền tài khoản, nhật ký sẽ hiển thị tại đây.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="md:hidden divide-y divide-slate-100 dark:divide-white/10">
                      {filteredAuditLogs.map((log) => {
                        const meta = AUDIT_ACTION_META[log.action] || {
                          label: log.action,
                          badgeClass:
                            'bg-slate-100 text-slate-700 border-slate-200 dark:bg-white/10 dark:text-slate-200 dark:border-white/15',
                        };
                        return (
                          <div key={log.id} className="p-4 space-y-2 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${meta.badgeClass}`}
                              >
                                {meta.label}
                              </span>
                              <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                                {formatDateTimeVN(log.createdAt)}
                              </span>
                            </div>
                            <div className="font-bold text-slate-900 dark:text-white">
                              {log.targetTitle}
                            </div>
                            <div className="text-slate-600 dark:text-slate-300">
                              Thực hiện bởi: <span className="font-semibold">{log.actorName}</span>{' '}
                              {log.actorEmail ? `(${log.actorEmail})` : ''}
                            </div>
                            {(log.reason || log.details) && (
                              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-300">
                                {log.reason ? `Lý do: ${log.reason}` : log.details}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                            <th className="py-3 px-4">Thời gian</th>
                            <th className="py-3 px-4">Hành động</th>
                            <th className="py-3 px-4">Quản trị viên</th>
                            <th className="py-3 px-4">Đối tượng tác động</th>
                            <th className="py-3 px-4">Lý do / Chi tiết</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/10 text-xs">
                          {filteredAuditLogs.map((log) => {
                            const meta = AUDIT_ACTION_META[log.action] || {
                              label: log.action,
                              badgeClass:
                                'bg-slate-100 text-slate-700 border-slate-200 dark:bg-white/10 dark:text-slate-200 dark:border-white/15',
                            };
                            return (
                              <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-white/5">
                                <td className="py-3 px-4 text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                                  {formatDateTimeVN(log.createdAt)}
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <span
                                    className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded border ${meta.badgeClass}`}
                                  >
                                    {meta.label}
                                  </span>
                                </td>
                                <td className="py-3 px-4">
                                  <div className="font-semibold text-slate-900 dark:text-white">
                                    {log.actorName}
                                  </div>
                                  {log.actorEmail && (
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                      {log.actorEmail}
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 px-4 max-w-[260px]">
                                  <div className="font-semibold text-slate-900 dark:text-white truncate">
                                    {log.targetTitle}
                                  </div>
                                  <div className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                                    {log.targetType} · {log.targetId}
                                  </div>
                                </td>
                                <td className="py-3 px-4 text-slate-600 dark:text-slate-300 max-w-xs">
                                  {log.reason && (
                                    <div className="font-medium text-rose-700 dark:text-rose-300">
                                      Lý do: {log.reason}
                                    </div>
                                  )}
                                  {log.details && (
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                      {log.details}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* SECTION 5: PUBLIC CONTACT SETTINGS & INQUIRIES */}
          {section === 'contact' && (
            <div className="space-y-6">
              <div className="max-w-3xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-2xl p-4 sm:p-8">
                <div className="mb-6">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    Cấu hình thông tin liên hệ công khai
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Số điện thoại, hotline và email tại đây sẽ hiển thị công khai trên trang Liên
                    hệ và chân trang để khách chưa đăng nhập có thể liên hệ trực tiếp với Ban quản
                    trị.
                  </p>
                </div>

                <form onSubmit={handleSavePublicContact} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Tên nền tảng / Ban tổ chức
                      </label>
                      <input
                        type="text"
                        required
                        value={contactForm.organizationName}
                        onChange={(e) =>
                          setContactForm((s) => ({ ...s, organizationName: e.target.value }))
                        }
                        className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Đại diện Ban quản trị
                      </label>
                      <input
                        type="text"
                        required
                        value={contactForm.adminName}
                        onChange={(e) =>
                          setContactForm((s) => ({ ...s, adminName: e.target.value }))
                        }
                        className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Số điện thoại trực tiếp
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={contactForm.phone}
                          onChange={(e) =>
                            setContactForm((s) => ({ ...s, phone: e.target.value }))
                          }
                          className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Tổng đài / Hotline
                      </label>
                      <input
                        type="text"
                        required
                        value={contactForm.hotline}
                        onChange={(e) =>
                          setContactForm((s) => ({ ...s, hotline: e.target.value }))
                        }
                        className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Email liên hệ chính thức
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="email"
                          required
                          value={contactForm.email}
                          onChange={(e) =>
                            setContactForm((s) => ({ ...s, email: e.target.value }))
                          }
                          className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Địa chỉ văn phòng
                      </label>
                      <input
                        type="text"
                        required
                        value={contactForm.officeAddress}
                        onChange={(e) =>
                          setContactForm((s) => ({ ...s, officeAddress: e.target.value }))
                        }
                        className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Khung giờ làm việc
                      </label>
                      <input
                        type="text"
                        required
                        value={contactForm.workingHours}
                        onChange={(e) =>
                          setContactForm((s) => ({ ...s, workingHours: e.target.value }))
                        }
                        className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                      />
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-white/10 flex justify-end">
                    <button
                      type="submit"
                      disabled={savingContact}
                      className="ef-btn-tactile w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer disabled:opacity-60"
                    >
                      {savingContact ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      <span>{savingContact ? 'Đang lưu...' : 'Lưu thông tin liên hệ'}</span>
                    </button>
                  </div>
                </form>
              </div>

              {/* Incoming Consultation Inquiries from /lien-he */}
              <div
                id="admin-contact-inquiries"
                className="max-w-3xl bg-white dark:bg-slate-900/88 border border-slate-200 dark:border-white/15 rounded-2xl p-4 sm:p-8 space-y-4 scroll-mt-20"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Yêu cầu tư vấn từ trang Liên hệ ({contactInquiries.length})
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Đồng bộ trực tiếp từ collection <span className="font-mono dark:text-indigo-300">contact_inquiries</span> trên Cloud Firestore.
                    </p>
                  </div>
                </div>

                {contactInquiries.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                    Chưa có yêu cầu tư vấn nào được gửi từ trang Liên hệ.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {contactInquiries.map((inq) => {
                      const statusMeta =
                        inq.status === 'resolved'
                          ? {
                              label: 'Đã xử lý',
                              badgeClass: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-400/30',
                            }
                          : inq.status === 'reviewed'
                          ? {
                              label: 'Đã liên hệ',
                              badgeClass: 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-400/30',
                            }
                          : {
                              label: 'Chờ xử lý',
                              badgeClass: 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-400/30',
                            };

                      return (
                        <div
                          key={inq.id}
                          className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold text-slate-900 dark:text-white">
                                  {inq.fullName}
                                </span>
                                <span
                                  className={`px-2 py-0.5 text-[11px] font-semibold border rounded-md ${statusMeta.badgeClass}`}
                                >
                                  {statusMeta.label}
                                </span>
                                <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                                  {inq.id}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                                {inq.phone && (
                                  <a
                                    href={`tel:${inq.phone.replace(/\s+/g, '')}`}
                                    className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200 hover:text-indigo-700 dark:hover:text-indigo-300 tabular-nums"
                                  >
                                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                                    <span>{inq.phone}</span>
                                  </a>
                                )}
                                {inq.email && (
                                  <a
                                    href={`mailto:${inq.email}`}
                                    className="inline-flex items-center gap-1 font-medium text-indigo-700 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 break-all"
                                  >
                                    <Mail className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
                                    <span>{inq.email}</span>
                                  </a>
                                )}
                                {!inq.phone && !inq.email && inq.contactInfo && (
                                  <span>{inq.contactInfo}</span>
                                )}
                              </div>
                            </div>

                            <div className="inline-flex items-center gap-1.5">
                              {updatingInquiryId === inq.id && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600 dark:text-indigo-400" />
                              )}
                              <select
                                aria-label={`Trạng thái yêu cầu ${inq.fullName}`}
                                disabled={updatingInquiryId === inq.id}
                                value={inq.status}
                                onChange={async (e) => {
                                  const next = e.target.value as ContactInquiryStatus;
                                  setUpdatingInquiryId(inq.id);
                                  try {
                                    await updateContactInquiryStatus(inq.id, next);
                                    onNotify('Đã cập nhật trạng thái yêu cầu tư vấn.');
                                  } catch (err) {
                                    onNotify(
                                      err instanceof Error ? err.message : 'Lỗi cập nhật.',
                                      'error'
                                    );
                                  } finally {
                                    setUpdatingInquiryId(null);
                                  }
                                }}
                                className="h-8 px-2.5 text-xs font-semibold bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 text-slate-900 dark:text-slate-100 rounded-lg cursor-pointer disabled:opacity-60"
                              >
                                <option value="new">Chờ xử lý (Mới tiếp nhận)</option>
                                <option value="reviewed">Đã liên hệ</option>
                                <option value="resolved">Đã xử lý</option>
                              </select>
                            </div>
                          </div>

                          <div className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                            Chủ đề: {inq.topic}
                          </div>
                          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line bg-white/80 dark:bg-slate-900/80 border border-slate-200/70 dark:border-white/10 rounded-lg p-3">
                            {inq.message}
                          </p>
                          <div className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                            Gửi lúc: {formatDateTimeVN(inq.createdAt)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
            </div>
          </div>
        </main>
      </div>

      {/* Create / Edit Event Modal with smooth scale + backdrop-blur enter/exit */}
      <AnimatedModal
        isOpen={eventModalOpen}
        onClose={() => setEventModalOpen(false)}
        maxWidthClassName="max-w-3xl"
        labelledBy="admin-event-modal-title"
        backdropClassName="bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-xs p-4"
        panelClassName="bg-white dark:bg-slate-900/95 dark:backdrop-blur-2xl border border-slate-200 dark:border-white/15 rounded-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl"
      >
            <div className="sticky top-0 z-10 bg-white dark:bg-slate-900/95 backdrop-blur-md px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
              <h2 id="admin-event-modal-title" className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                {editingEventId ? 'Chỉnh sửa thông tin sự kiện' : 'Tạo sự kiện mới'}
              </h2>
              <button
                type="button"
                onClick={() => setEventModalOpen(false)}
                className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEvent} className="p-4 sm:p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Tên sự kiện
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.title}
                    onChange={(e) => setFormState((s) => ({ ...s, title: e.target.value }))}
                    placeholder="Ví dụ: Hội thảo AI & Cloud 2026"
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Loại hình sự kiện
                  </label>
                  <select
                    value={formState.category}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, category: e.target.value as EventCategory }))
                    }
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                  >
                    {EVENT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {formState.category === 'Khác' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Nhập tên loại hình sự kiện cụ thể <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    placeholder="Ví dụ: Ngày hội Gia đình, Giải chạy Marathon, Triển lãm Sản phẩm..."
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Mô tả chi tiết
                </label>
                <textarea
                  rows={3}
                  required
                  value={formState.description}
                  onChange={(e) => setFormState((s) => ({ ...s, description: e.target.value }))}
                  placeholder="Nội dung chính, đối tượng tham dự, giá trị nhận được..."
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                />
              </div>

              <EventImagePicker
                value={formState.bannerUrl}
                onChange={(nextUrl) => setFormState((s) => ({ ...s, bannerUrl: nextUrl }))}
                eventTitle={formState.title}
                eventCategory={
                  formState.category === 'Khác' ? customCategory : formState.category
                }
                accentColor="indigo"
              />

              <EventGalleryPicker
                images={formState.galleryImages || []}
                onChange={(nextImages) =>
                  setFormState((s) => ({ ...s, galleryImages: nextImages }))
                }
                currentBannerUrl={formState.bannerUrl}
                onSetAsBanner={(url) => {
                  setFormState((s) => ({ ...s, bannerUrl: url }));
                  onNotify('Đã chọn ảnh này làm ảnh bìa chính.');
                }}
                maxImages={8}
                accentColor="indigo"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Địa điểm tổ chức
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.location}
                    onChange={(e) => setFormState((s) => ({ ...s, location: e.target.value }))}
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Đơn vị tổ chức
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.organizer}
                    onChange={(e) => setFormState((s) => ({ ...s, organizer: e.target.value }))}
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Thời gian bắt đầu
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={formState.startTime}
                    onChange={(e) => setFormState((s) => ({ ...s, startTime: e.target.value }))}
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Thời gian kết thúc
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={formState.endTime}
                    onChange={(e) => setFormState((s) => ({ ...s, endTime: e.target.value }))}
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Trạng thái mở đăng ký
                  </label>
                  <select
                    value={formState.status}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, status: e.target.value as EventStatus }))
                    }
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                  >
                    <option value="ongoing">Mở đăng ký</option>
                    <option value="upcoming">Sắp diễn ra</option>
                    <option value="paused">Tạm đóng</option>
                    <option value="completed">Đã kết thúc</option>
                    <option value="cancelled">Đã hủy</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Tiến độ kế hoạch
                  </label>
                  <select
                    value={formState.planningStatus || 'confirmed'}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        planningStatus: e.target.value as PlanningStatus,
                      }))
                    }
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                  >
                    <option value="pending_review">Chờ duyệt</option>
                    <option value="planning">Đang lên kế hoạch</option>
                    <option value="confirmed">Đã xác nhận</option>
                    <option value="rejected">Từ chối</option>
                  </select>
                </div>
              </div>

              <TicketPricingConfigPanel
                ticketType={formState.ticketType || 'free'}
                ticketPrice={Number(formState.ticketPrice || 0)}
                maxSlots={formState.maxSlots}
                minSlots={1}
                ticketTiers={formState.ticketTiers}
                onChangeTicketType={(nextType) =>
                  setFormState((s) => ({ ...s, ticketType: nextType }))
                }
                onChangeTicketPrice={(nextPrice) =>
                  setFormState((s) => ({ ...s, ticketPrice: nextPrice }))
                }
                onChangeMaxSlots={(nextSlots) =>
                  setFormState((s) => ({ ...s, maxSlots: nextSlots }))
                }
                onChangeTicketTiers={(nextTiers) =>
                  setFormState((s) => ({ ...s, ticketTiers: nextTiers }))
                }
              />

              <div className="flex flex-wrap gap-6 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-white/10">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.isPublic !== false}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, isPublic: e.target.checked }))
                    }
                    className="w-4 h-4 accent-indigo-600 dark:accent-indigo-500 rounded"
                  />
                  <span>Công khai trên Trang chủ (cho phép người tham gia đăng ký)</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(formState.featured)}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, featured: e.target.checked }))
                    }
                    className="w-4 h-4 accent-indigo-600 dark:accent-indigo-500 rounded"
                  />
                  <span>Đánh dấu nổi bật</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.organizerVerified !== false}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, organizerVerified: e.target.checked }))
                    }
                    className="w-4 h-4 accent-indigo-600 dark:accent-indigo-500 rounded"
                  />
                  <span>Xác thực đơn vị tổ chức</span>
                </label>
              </div>

              {/* Speakers Builder */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">Diễn giả / Chủ trì</span>
                  <button
                    type="button"
                    onClick={() =>
                      setFormState((s) => ({
                        ...s,
                        speakers: [...s.speakers, { name: '', role: '', company: '' }],
                      }))
                    }
                    className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 cursor-pointer"
                  >
                    + Thêm diễn giả
                  </button>
                </div>

                {formState.speakers.map((sp, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={sp.name}
                      onChange={(e) => {
                        const next = [...formState.speakers];
                        next[idx] = { ...next[idx], name: e.target.value };
                        setFormState((s) => ({ ...s, speakers: next }));
                      }}
                      placeholder="Tên diễn giả"
                      className="sm:col-span-4 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    />
                    <input
                      type="text"
                      value={sp.role}
                      onChange={(e) => {
                        const next = [...formState.speakers];
                        next[idx] = { ...next[idx], role: e.target.value };
                        setFormState((s) => ({ ...s, speakers: next }));
                      }}
                      placeholder="Chức danh"
                      className="sm:col-span-4 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    />
                    <input
                      type="text"
                      value={sp.company || ''}
                      onChange={(e) => {
                        const next = [...formState.speakers];
                        next[idx] = { ...next[idx], company: e.target.value };
                        setFormState((s) => ({ ...s, speakers: next }));
                      }}
                      placeholder="Doanh nghiệp / Đơn vị"
                      className="sm:col-span-3 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setFormState((s) => ({
                          ...s,
                          speakers: s.speakers.filter((_, i) => i !== idx),
                        }))
                      }
                      className="sm:col-span-1 p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                      aria-label="Xóa diễn giả"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Agenda Builder */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    Lịch trình chi tiết (Agenda)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setFormState((s) => ({
                        ...s,
                        agenda: [...s.agenda, { time: '', title: '', speaker: '' }],
                      }))
                    }
                    className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 cursor-pointer"
                  >
                    + Thêm mốc giờ
                  </button>
                </div>

                {formState.agenda.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={item.time}
                      onChange={(e) => {
                        const next = [...formState.agenda];
                        next[idx] = { ...next[idx], time: e.target.value };
                        setFormState((s) => ({ ...s, agenda: next }));
                      }}
                      placeholder="09:00 - 10:30"
                      className="sm:col-span-3 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    />
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) => {
                        const next = [...formState.agenda];
                        next[idx] = { ...next[idx], title: e.target.value };
                        setFormState((s) => ({ ...s, agenda: next }));
                      }}
                      placeholder="Nội dung phiên"
                      className="sm:col-span-5 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    />
                    <input
                      type="text"
                      value={item.speaker || ''}
                      onChange={(e) => {
                        const next = [...formState.agenda];
                        next[idx] = { ...next[idx], speaker: e.target.value };
                        setFormState((s) => ({ ...s, agenda: next }));
                      }}
                      placeholder="Diễn giả (tùy chọn)"
                      className="sm:col-span-3 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setFormState((s) => ({
                          ...s,
                          agenda: s.agenda.filter((_, i) => i !== idx),
                        }))
                      }
                      className="sm:col-span-1 p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                      aria-label="Xóa mốc giờ"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* FAQ Builder */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Câu hỏi thường gặp (FAQ)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setFormState((s) => ({
                        ...s,
                        faqs: [...s.faqs, { question: '', answer: '' }],
                      }))
                    }
                    className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 cursor-pointer"
                  >
                    + Thêm câu hỏi
                  </button>
                </div>

                {formState.faqs.map((faq, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start">
                    <input
                      type="text"
                      value={faq.question}
                      onChange={(e) => {
                        const next = [...formState.faqs];
                        next[idx] = { ...next[idx], question: e.target.value };
                        setFormState((s) => ({ ...s, faqs: next }));
                      }}
                      placeholder="Câu hỏi..."
                      className="sm:col-span-5 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    />
                    <input
                      type="text"
                      value={faq.answer}
                      onChange={(e) => {
                        const next = [...formState.faqs];
                        next[idx] = { ...next[idx], answer: e.target.value };
                        setFormState((s) => ({ ...s, faqs: next }));
                      }}
                      placeholder="Câu trả lời..."
                      className="sm:col-span-6 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setFormState((s) => ({
                          ...s,
                          faqs: s.faqs.filter((_, i) => i !== idx),
                        }))
                      }
                      className="sm:col-span-1 p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                      aria-label="Xóa câu hỏi"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Quy định tham gia
                </label>
                <input
                  type="text"
                  value={formState.rules}
                  onChange={(e) => setFormState((s) => ({ ...s, rules: e.target.value }))}
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950/75 border border-slate-200 dark:border-white/15 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
                />
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-white/10 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => setEventModalOpen(false)}
                  className="w-full sm:w-auto min-h-[42px] px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 border border-transparent dark:border-white/10 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingEvent}
                  className="ef-btn-tactile w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {savingEvent && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {savingEvent ? 'Đang lưu...' : editingEventId ? 'Lưu thay đổi' : 'Tạo sự kiện'}
                  </span>
                </button>
              </div>
            </form>
      </AnimatedModal>

      {/* Unified Confirm Modal: Delete Event */}
      <ConfirmModal
        isOpen={Boolean(deleteConfirmEvent)}
        title="Xóa sự kiện khỏi hệ thống?"
        description={
          deleteConfirmEvent
            ? `Sự kiện "${deleteConfirmEvent.title}" sẽ bị xóa vĩnh viễn khỏi Cloud Firestore. Thao tác này không thể hoàn tác.`
            : ''
        }
        confirmLabel="Xóa sự kiện"
        cancelLabel="Hủy bỏ"
        tone="danger"
        loading={Boolean(deletingId)}
        onConfirm={() => {
          if (deleteConfirmEvent) {
            void handleConfirmDelete(deleteConfirmEvent.id);
          }
        }}
        onCancel={() => setDeleteConfirmEvent(null)}
      />

      {/* Unified Confirm Modal: Reject Organization Request with Mandatory Admin Reason */}
      <ConfirmModal
        isOpen={Boolean(rejectConfirmEvent)}
        title="Từ chối yêu cầu tổ chức sự kiện?"
        description={
          rejectConfirmEvent
            ? `Vui lòng nhập lý do từ chối yêu cầu "${rejectConfirmEvent.title}". Người tổ chức sẽ thấy lý do này để chỉnh sửa và gửi duyệt lại.`
            : ''
        }
        confirmLabel="Xác nhận từ chối"
        cancelLabel="Quay lại"
        tone="warning"
        loading={Boolean(updatingPlanningEventId)}
        noteLabel="Lý do từ chối / gợi ý điều chỉnh gửi tới người tổ chức"
        noteRequired={true}
        notePlaceholder="Ví dụ: Thời gian dự kiến trùng với lịch bảo trì hoặc cần bổ sung thông tin địa điểm cụ thể..."
        defaultNote={rejectConfirmEvent?.rejectionReason || rejectConfirmEvent?.adminResponseNote || ''}
        onConfirm={(note) => {
          void handleConfirmRejectPlanning(note);
        }}
        onCancel={() => setRejectConfirmEvent(null)}
      />

      {/* User Detail Modal */}
      <AnimatedModal
        isOpen={Boolean(selectedUserDetail)}
        onClose={() => setSelectedUserId(null)}
        maxWidthClassName="max-w-3xl"
        labelledBy="admin-user-detail-title"
        backdropClassName="bg-slate-900/55 dark:bg-slate-950/75 backdrop-blur-sm p-3 sm:p-5"
        panelClassName="bg-white dark:bg-slate-900/95 dark:backdrop-blur-xl rounded-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-white/15"
      >
        {selectedUserDetail && (() => {
          const u = selectedUserDetail;
          const roleVal = normalizeUserRole(u.role);
          const roleMeta = getUserRoleMeta(u.role);
          const statusVal = normalizeUserStatus(u.status);
          const statusMeta = getUserStatusMeta(u.status);
          const isLocked = statusVal === 'locked';
          const isProtectedAdmin = isAdminEmail(u.email);
          const isSelf = u.uid === currentUser.uid;
          const roleDisabled = isProtectedAdmin || isSelf || savingUserRole;
          const lockDisabled = isProtectedAdmin || isSelf || savingUserStatus;

          return (
            <div>
              {/* Sticky Header */}
              <div className="sticky top-0 z-10 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-white/10 flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-xl text-base font-bold flex items-center justify-center shrink-0 ${
                      isLocked
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                        : roleVal === 'admin'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-900 text-white dark:bg-slate-700'
                    }`}
                  >
                    {u.fullName.trim().charAt(0).toUpperCase() || 'U'}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2
                        id="admin-user-detail-title"
                        className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate"
                      >
                        {u.fullName}
                      </h2>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-full border ${roleMeta.badgeClass}`}
                      >
                        {roleMeta.label}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-full border ${statusMeta.badgeClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                        <span>{statusMeta.label}</span>
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {u.email}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  aria-label="Đóng chi tiết người dùng"
                  onClick={() => setSelectedUserId(null)}
                  className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 rounded-lg cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 sm:p-6 space-y-6">
                {isLocked && (
                  <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-400/30 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
                    <Lock className="w-4 h-4 text-rose-600 dark:text-rose-300 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <div className="font-bold">Tài khoản này đang bị khóa truy cập</div>
                      <p>
                        {u.lockedReason
                          ? `Lý do: ${u.lockedReason}`
                          : 'Chưa ghi nhận lý do khóa cụ thể.'}
                      </p>
                      {u.lockedAt && (
                        <p className="text-[11px] opacity-80">
                          Thời điểm khóa: {formatDateTimeVN(u.lockedAt)}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Profile Metadata Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10">
                    <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5" />
                      <span>Email tài khoản</span>
                    </div>
                    <div className="font-semibold text-slate-900 dark:text-white mt-1 break-all">
                      {u.email}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10">
                    <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5" />
                      <span>Số điện thoại</span>
                    </div>
                    <div className="font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
                      {u.phone || 'Chưa cập nhật'}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10">
                    <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5" />
                      <span>Đơn vị / Tổ chức</span>
                    </div>
                    <div className="font-semibold text-slate-900 dark:text-white mt-1">
                      {u.organization || 'Chưa cập nhật'}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10">
                    <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Ngày tham gia</span>
                    </div>
                    <div className="font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
                      {formatDateTimeVN(u.createdAt)}
                    </div>
                    {u.updatedAt && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        Cập nhật: {formatDateTimeVN(u.updatedAt)}
                      </div>
                    )}
                  </div>
                </div>

                {/* Role & Lock Controls */}
                <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-slate-950/70 border border-slate-200 dark:border-white/15 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                  <div>
                    <label
                      htmlFor="modal-user-role-select"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Phân quyền vai trò tài khoản
                    </label>
                    <select
                      id="modal-user-role-select"
                      value={roleVal}
                      disabled={roleDisabled}
                      onChange={(e) =>
                        requestUserRoleChange(u, e.target.value as AssignableUserRole)
                      }
                      className="w-full h-10 px-3 text-xs sm:text-sm font-semibold rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {USER_ROLE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    {(isProtectedAdmin || isSelf) && (
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {isProtectedAdmin
                          ? 'Tài khoản Quản trị viên gốc không thể hạ quyền.'
                          : 'Không thể tự hạ quyền tài khoản đang đăng nhập.'}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col sm:items-end gap-1.5">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 sm:self-end">
                      Kiểm soát truy cập
                    </span>
                    <button
                      type="button"
                      disabled={lockDisabled}
                      onClick={() => requestUserLockToggle(u)}
                      className={`w-full sm:w-auto h-10 inline-flex items-center justify-center gap-2 px-4 text-xs sm:text-sm font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                        isLocked
                          ? 'text-emerald-700 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-500/20 hover:bg-emerald-100 dark:hover:bg-emerald-500/30 border-emerald-200 dark:border-emerald-400/35'
                          : 'text-rose-700 dark:text-rose-200 bg-rose-50 dark:bg-rose-500/20 hover:bg-rose-100 dark:hover:bg-rose-500/30 border-rose-200 dark:border-rose-400/35'
                      }`}
                    >
                      {isLocked ? (
                        <>
                          <Unlock className="w-4 h-4" />
                          <span>Mở khóa tài khoản</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-4 h-4" />
                          <span>Khóa tài khoản</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Activity Summary */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900/60">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Sự kiện đã tạo / yêu cầu
                      </span>
                      <Calendar className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    </div>
                    <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                      {selectedUserActivity.createdEvents.length}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900/60">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Vé đã đăng ký tham dự
                      </span>
                      <Ticket className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    </div>
                    <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                      {selectedUserActivity.bookedTickets.length}
                    </div>
                  </div>
                </div>

                {/* Concise Activity Lists */}
                <div className="space-y-4">
                  {/* Created Events (Organizer / Client) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Sự kiện đã tạo ({selectedUserActivity.createdEvents.length})
                      </h3>
                    </div>
                    {selectedUserActivity.createdEvents.length === 0 ? (
                      <div className="p-3 rounded-xl border border-dashed border-slate-200 dark:border-white/15 text-xs text-slate-500 dark:text-slate-400">
                        Tài khoản này chưa tạo hoặc gửi yêu cầu tổ chức sự kiện nào.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-white/10 rounded-xl border border-slate-200 dark:border-white/15 overflow-hidden">
                        {selectedUserActivity.createdEvents.slice(0, 6).map((ev) => {
                          const planMeta =
                            PLANNING_STATUS_META[ev.planningStatus || 'confirmed'];
                          return (
                            <div
                              key={ev.id}
                              className="p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-white dark:bg-slate-900/50 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 dark:text-white truncate">
                                  {ev.title}
                                </div>
                                <div className="text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                                  {formatShortDateVN(ev.startTime)} · {ev.registeredCount}/
                                  {ev.maxSlots} chỗ
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span
                                  className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border ${planMeta.bgClass} ${planMeta.textClass}`}
                                >
                                  {planMeta.label}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => openUserEventWorkspace(ev)}
                                  className="px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-500/20 hover:bg-indigo-100 dark:hover:bg-indigo-500/30 border border-indigo-200 dark:border-indigo-400/35 rounded-md cursor-pointer"
                                >
                                  Mở sự kiện
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Booked Tickets (Attendee) */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Vé đã đặt gần đây ({selectedUserActivity.bookedTickets.length})
                    </h3>
                    {selectedUserActivity.bookedTickets.length === 0 ? (
                      <div className="p-3 rounded-xl border border-dashed border-slate-200 dark:border-white/15 text-xs text-slate-500 dark:text-slate-400">
                        Tài khoản này chưa có lượt đăng ký tham dự sự kiện nào.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-white/10 rounded-xl border border-slate-200 dark:border-white/15 overflow-hidden">
                        {selectedUserActivity.bookedTickets.slice(0, 6).map((reg) => {
                          const regMeta = REGISTRATION_STATUS_META[reg.status];
                          return (
                            <div
                              key={reg.id}
                              className="p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-white dark:bg-slate-900/50 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 dark:text-white truncate">
                                  {reg.eventTitle || 'Sự kiện'}
                                </div>
                                <div className="text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                                  Mã vé: <span className="font-mono font-semibold">{reg.ticketCode}</span> · Đăng ký:{' '}
                                  {formatShortDateVN(reg.registeredAt)}
                                </div>
                              </div>
                              <span
                                className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border shrink-0 self-start sm:self-auto ${regMeta.bgClass} ${regMeta.textClass}`}
                              >
                                {regMeta.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-white/10 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500">
                  <span className="font-mono truncate">UID: {u.uid}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedUserId(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 rounded-lg cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </AnimatedModal>

      {/* Unified Confirm Modal: Change User Role */}
      <ConfirmModal
        isOpen={Boolean(pendingRoleChange)}
        title="Xác nhận phân quyền tài khoản?"
        description={
          pendingRoleChange
            ? `Bạn chắc chắn muốn chuyển vai trò của "${pendingRoleChange.user.fullName}" (${pendingRoleChange.user.email}) từ "${getUserRoleMeta(pendingRoleChange.user.role).label}" sang "${getUserRoleMeta(pendingRoleChange.nextRole).label}"? Thay đổi sẽ được đồng bộ ngay lên Cloud Firestore.`
            : ''
        }
        confirmLabel="Xác nhận phân quyền"
        cancelLabel="Hủy bỏ"
        tone="primary"
        icon="shield"
        loading={savingUserRole}
        onConfirm={() => {
          void handleConfirmUserRoleChange();
        }}
        onCancel={() => {
          if (!savingUserRole) setPendingRoleChange(null);
        }}
      />

      {/* Unified Confirm Modal: Lock / Unlock User Account */}
      <ConfirmModal
        isOpen={Boolean(pendingLockToggle)}
        title={
          pendingLockToggle?.nextStatus === 'locked'
            ? 'Khóa tài khoản người dùng?'
            : 'Mở khóa tài khoản người dùng?'
        }
        description={
          pendingLockToggle
            ? pendingLockToggle.nextStatus === 'locked'
              ? `Tài khoản "${pendingLockToggle.user.fullName}" (${pendingLockToggle.user.email}) sẽ bị ngắt phiên làm việc ngay lập tức và không thể đăng nhập cho đến khi được mở khóa.`
              : `Khôi phục quyền truy cập bình thường cho tài khoản "${pendingLockToggle.user.fullName}" (${pendingLockToggle.user.email}).`
            : ''
        }
        confirmLabel={
          pendingLockToggle?.nextStatus === 'locked' ? 'Khóa tài khoản' : 'Mở khóa tài khoản'
        }
        cancelLabel="Hủy bỏ"
        tone={pendingLockToggle?.nextStatus === 'locked' ? 'danger' : 'primary'}
        icon={pendingLockToggle?.nextStatus === 'locked' ? 'lock' : 'unlock'}
        loading={savingUserStatus}
        noteLabel={
          pendingLockToggle?.nextStatus === 'locked'
            ? 'Lý do khóa tài khoản (tùy chọn)'
            : undefined
        }
        notePlaceholder="Ví dụ: Vi phạm điều khoản sử dụng hoặc tạm khóa theo yêu cầu..."
        onConfirm={(note) => {
          void handleConfirmUserLockToggle(note);
        }}
        onCancel={() => {
          if (!savingUserStatus) setPendingLockToggle(null);
        }}
      />
    </div>
  );
}
