import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { AmbientBackground, type AppTheme } from './components/AmbientBackground';
import { AuthScreen } from './components/AuthScreen';
import { BrandLogo } from './components/BrandLogo';
import { TopProgressBar, prefersReducedMotion, triggerPageProgress } from './components/MotionPrimitives';
import { ProfileSettingsModal } from './components/ProfileSettingsModal';
import { UserLayout } from './components/UserLayout';
import { AdminLayout } from './components/AdminLayout';
import {
  logoutAccount,
  subscribeAuditLogs,
  subscribeAuthUser,
  subscribeContactInquiries,
  subscribeEventRegistrationCounts,
  subscribeEvents,
  subscribeFeedbacks,
  subscribePublicContact,
  subscribeRegistrations,
  subscribeUserNotifications,
  subscribeUserWaitlist,
  subscribeUsers,
} from './services/dataService';
import { DEFAULT_PUBLIC_CONTACT } from './utils/formatters';
import {
  getPathForPublicPage,
  parseRouteFromLocation,
  pushBrowserPath,
} from './utils/routes';
import type {
  AppUser,
  AuditLogItem,
  ContactInquiry,
  EventItem,
  EventTicketMetrics,
  FeedbackItem,
  MyEventsTab,
  PreselectedServiceBooking,
  PublicContactInfo,
  PublicPage,
  RegistrationItem,
  UserNotification,
  WaitlistEntry,
} from './types';

interface ToastState {
  id: number;
  message: string;
  type: 'success' | 'error';
}

interface AuthViewState {
  mode: 'login' | 'register';
}

export default function App() {
  const initialRoute =
    typeof window !== 'undefined'
      ? parseRouteFromLocation(window.location.pathname, window.location.search)
      : { view: 'public' as const, page: 'discover' as const };

  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authView, setAuthView] = useState<AuthViewState | null>(
    initialRoute.view === 'auth' ? { mode: initialRoute.mode } : null
  );
  const [portalView, setPortalView] = useState<'admin' | 'public'>(
    initialRoute.view === 'admin' ? 'admin' : 'public'
  );
  const [publicPage, setPublicPage] = useState<PublicPage>(
    initialRoute.view === 'public' ? initialRoute.page : 'discover'
  );
  const [myEventsTab, setMyEventsTab] = useState<MyEventsTab>(
    initialRoute.view === 'public' && initialRoute.page === 'tickets' && initialRoute.tab
      ? initialRoute.tab
      : 'registered'
  );
  const [selectedEventId, setSelectedEventId] = useState<string | null>(
    initialRoute.view === 'public' && initialRoute.page === 'event_detail'
      ? initialRoute.eventId
      : null
  );

  const [events, setEvents] = useState<EventItem[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [registrations, setRegistrations] = useState<RegistrationItem[]>([]);
  const [regCountsByEvent, setRegCountsByEvent] = useState<Record<string, number>>({});
  const [regMetricsByEvent, setRegMetricsByEvent] = useState<Record<string, EventTicketMetrics>>({});
  const [regCountsAvailable, setRegCountsAvailable] = useState(false);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [contactInquiries, setContactInquiries] = useState<ContactInquiry[]>([]);
  const [feedbacks, setFeedbacks] = useState<FeedbackItem[]>([]);
  const [userWaitlist, setUserWaitlist] = useState<WaitlistEntry[]>([]);
  const [userNotifications, setUserNotifications] = useState<UserNotification[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const notifsInitializedRef = useRef(false);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const [publicContact, setPublicContact] = useState<PublicContactInfo>(DEFAULT_PUBLIC_CONTACT);
  const [permissionWarning, setPermissionWarning] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [isRootTransitioningOut, setIsRootTransitioningOut] = useState(false);
  const rootTransitionTimerRef = useRef<number | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const [theme, setTheme] = useState<AppTheme>(() => {
    try {
      return window.localStorage.getItem('ef_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [ambientEnabled, setAmbientEnabled] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('ef_ambient_enabled') !== 'false';
    } catch {
      return true;
    }
  });

  const [pendingServiceBooking, setPendingServiceBooking] =
    useState<PreselectedServiceBooking | null>(null);
  const pendingServiceBookingRef = useRef<PreselectedServiceBooking | null>(null);
  const [openCreateRequestSignal, setOpenCreateRequestSignal] = useState(0);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('ef_theme', theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem('ef_ambient_enabled', ambientEnabled ? 'true' : 'false');
    } catch {
      // Ignore storage errors
    }
  }, [ambientEnabled]);

  useEffect(() => {
    pendingServiceBookingRef.current = pendingServiceBooking;
  }, [pendingServiceBooking]);

  const authViewRef = useRef<AuthViewState | null>(authView);
  useEffect(() => {
    authViewRef.current = authView;
  }, [authView]);

  const prevAuthIdentityRef = useRef<{
    initialized: boolean;
    uid: string | null;
    isAdmin: boolean;
  }>({ initialized: false, uid: null, isAdmin: false });

  useEffect(() => {
    return () => {
      if (rootTransitionTimerRef.current !== null) {
        window.clearTimeout(rootTransitionTimerRef.current);
      }
    };
  }, []);

  function runRootTransition(action: () => void) {
    triggerPageProgress();
    if (prefersReducedMotion()) {
      action();
      return;
    }
    if (rootTransitionTimerRef.current !== null) {
      window.clearTimeout(rootTransitionTimerRef.current);
    }
    setIsRootTransitioningOut(true);
    rootTransitionTimerRef.current = window.setTimeout(() => {
      action();
      setIsRootTransitioningOut(false);
      rootTransitionTimerRef.current = null;
    }, 140);
  }

  function showToast(message: string, type: 'success' | 'error' = 'success') {
    const id = Date.now();
    setToast({ id, message, type });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4500);
  }

  function navigatePublicPage(
    page: 'discover' | 'services' | 'contact' | 'tickets',
    tab?: MyEventsTab
  ) {
    const apply = () => {
      setAuthView(null);
      setPortalView('public');
      setPublicPage(page);
      if (page === 'tickets' && tab) {
        setMyEventsTab(tab);
      }
      setSelectedEventId(null);
      pushBrowserPath(
        getPathForPublicPage(page, undefined, page === 'tickets' ? tab || myEventsTab : undefined)
      );
      window.scrollTo({ top: 0, behavior: 'auto' });
    };

    if (authView !== null || portalView !== 'public') {
      runRootTransition(apply);
    } else {
      apply();
    }
  }

  function navigateToEventDetail(eventId: string) {
    const apply = () => {
      setAuthView(null);
      setPortalView('public');
      setPublicPage('event_detail');
      setSelectedEventId(eventId);
      pushBrowserPath(getPathForPublicPage('event_detail', eventId));
      window.scrollTo({ top: 0, behavior: 'auto' });
    };

    if (authView !== null || portalView !== 'public') {
      runRootTransition(apply);
    } else {
      apply();
    }
  }

  function openAuthScreen(mode: 'login' | 'register' = 'login') {
    const apply = () => {
      setAuthView({ mode });
      const path = mode === 'register' ? '/dang-ky' : '/dang-nhap';
      pushBrowserPath(path);
      window.scrollTo({ top: 0, behavior: 'auto' });
    };

    if (authView === null) {
      runRootTransition(apply);
    } else {
      apply();
    }
  }

  function handleRequestServiceBooking(preset?: PreselectedServiceBooking) {
    const normalized: PreselectedServiceBooking = preset || {
      serviceKeys: ['av_stage', 'checkin_staff'],
    };
    setPendingServiceBooking(normalized);
    pendingServiceBookingRef.current = normalized;
    openAuthScreen('register');
  }

  function switchToAdminPortal() {
    runRootTransition(() => {
      setAuthView(null);
      setPortalView('admin');
      pushBrowserPath('/quan-tri');
      window.scrollTo({ top: 0, behavior: 'auto' });
    });
  }

  useEffect(() => {
    function handlePopState() {
      triggerPageProgress();
      const next = parseRouteFromLocation(window.location.pathname, window.location.search);
      if (next.view === 'auth') {
        setAuthView({ mode: next.mode });
      } else if (next.view === 'admin') {
        setAuthView(null);
        setPortalView(currentUser?.role === 'admin' ? 'admin' : 'public');
      } else {
        setAuthView(null);
        setPortalView('public');
        setPublicPage(next.page);
        if (next.page === 'tickets' && next.tab) {
          setMyEventsTab(next.tab);
        }
        setSelectedEventId(next.page === 'event_detail' ? next.eventId : null);
      }
    }

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [currentUser]);

  useEffect(() => {
    const unsubContact = subscribePublicContact(setPublicContact);
    return () => unsubContact();
  }, []);

  useEffect(() => {
    const unsubAuth = subscribeAuthUser(
      (user) => {
        setCurrentUser(user);
        setAuthReady(true);
        setPermissionWarning(null);

        const nextUid = user?.uid ?? null;
        const nextIsAdmin = user?.role === 'admin';
        const prevIdentity = prevAuthIdentityRef.current;
        const identityOrPrivilegeChanged =
          !prevIdentity.initialized ||
          prevIdentity.uid !== nextUid ||
          prevIdentity.isAdmin !== nextIsAdmin;

        prevAuthIdentityRef.current = {
          initialized: true,
          uid: nextUid,
          isAdmin: nextIsAdmin,
        };

        if (!identityOrPrivilegeChanged) {
          return;
        }

        const currentRoute = parseRouteFromLocation(
          window.location.pathname,
          window.location.search
        );

        if (user) {
          setAuthView(null);
          if (user.role === 'admin') {
            setPendingServiceBooking(null);
            pendingServiceBookingRef.current = null;
            setPortalView('admin');
            pushBrowserPath('/quan-tri');
          } else {
            setPortalView('public');
            if (pendingServiceBookingRef.current) {
              setPublicPage('tickets');
              setMyEventsTab('requests');
              setSelectedEventId(null);
              setOpenCreateRequestSignal((prev) => prev + 1);
              pushBrowserPath(getPathForPublicPage('tickets', undefined, 'requests'));
            } else if (currentRoute.view === 'public') {
              setPublicPage(currentRoute.page);
              if (currentRoute.page === 'tickets' && currentRoute.tab) {
                setMyEventsTab(currentRoute.tab);
              }
              setSelectedEventId(
                currentRoute.page === 'event_detail' ? currentRoute.eventId : null
              );
            } else {
              setPublicPage('discover');
              setSelectedEventId(null);
              pushBrowserPath('/');
            }
          }
        } else {
          setPortalView('public');
          setRegistrations([]);
          setUsers([]);
          setContactInquiries([]);
          setUserWaitlist([]);
          setUserNotifications([]);
          setAuditLogs([]);
          notifsInitializedRef.current = false;
          seenNotifIdsRef.current = new Set();
          if (currentRoute.view === 'admin') {
            setPublicPage('discover');
            setSelectedEventId(null);
            pushBrowserPath('/');
          }
        }
      },
      (lockedMessage) => {
        if (!authViewRef.current) {
          showToast(lockedMessage, 'error');
        }
      }
    );
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!authReady) return;

    setEventsLoading(true);

    const handlePermissionError = (msg: string) => {
      if (currentUser) {
        setPermissionWarning(msg);
      }
      setEventsLoading(false);
    };

    const unsubEvents = subscribeEvents((items) => {
      setEvents(items);
      setEventsLoading(false);
    }, handlePermissionError);

    const unsubFeedbacks = subscribeFeedbacks(setFeedbacks);
    const unsubRegCounts = subscribeEventRegistrationCounts((counts, available, metrics) => {
      setRegCountsByEvent(counts);
      setRegMetricsByEvent(metrics || {});
      setRegCountsAvailable(available);
    });

    let unsubRegs: (() => void) | undefined;
    let unsubUsers: (() => void) | undefined;
    let unsubInquiries: (() => void) | undefined;
    let unsubWaitlist: (() => void) | undefined;
    let unsubNotifications: (() => void) | undefined;
    let unsubAuditLogs: (() => void) | undefined;

    notifsInitializedRef.current = false;
    seenNotifIdsRef.current = new Set();

    if (currentUser) {
      unsubRegs = subscribeRegistrations(
        { userId: currentUser.uid, role: currentUser.role },
        setRegistrations,
        handlePermissionError
      );
      unsubWaitlist = subscribeUserWaitlist(currentUser.uid, setUserWaitlist);
      unsubNotifications = subscribeUserNotifications(currentUser.uid, (items) => {
        setUserNotifications(items);
        if (!notifsInitializedRef.current) {
          notifsInitializedRef.current = true;
          items.forEach((n) => seenNotifIdsRef.current.add(n.id));
        } else {
          for (const n of items) {
            if (!seenNotifIdsRef.current.has(n.id)) {
              seenNotifIdsRef.current.add(n.id);
              if (!n.read) {
                showToast(
                  n.message || n.title,
                  n.type === 'event_rejected' ? 'error' : 'success'
                );
              }
            }
          }
        }
      });

      if (currentUser.role === 'admin') {
        unsubUsers = subscribeUsers(setUsers, handlePermissionError);
        unsubInquiries = subscribeContactInquiries(setContactInquiries, handlePermissionError);
        unsubAuditLogs = subscribeAuditLogs(setAuditLogs, handlePermissionError);
      } else {
        setUsers([]);
        setContactInquiries([]);
        setAuditLogs([]);
      }
    } else {
      setRegistrations([]);
      setUsers([]);
      setContactInquiries([]);
      setUserWaitlist([]);
      setUserNotifications([]);
      setAuditLogs([]);
    }

    return () => {
      unsubEvents();
      unsubFeedbacks();
      unsubRegCounts();
      unsubRegs?.();
      unsubUsers?.();
      unsubInquiries?.();
      unsubWaitlist?.();
      unsubNotifications?.();
      unsubAuditLogs?.();
    };
  }, [authReady, currentUser]);

  async function handleLogout() {
    try {
      await logoutAccount();
      setProfileModalOpen(false);
      runRootTransition(() => {
        setAuthView(null);
        setPortalView('public');
        setPublicPage('discover');
        setMyEventsTab('registered');
        setSelectedEventId(null);
        setPendingServiceBooking(null);
        pendingServiceBookingRef.current = null;
        setPermissionWarning(null);
        setUserWaitlist([]);
        setUserNotifications([]);
        setAuditLogs([]);
        notifsInitializedRef.current = false;
        seenNotifIdsRef.current = new Set();
        pushBrowserPath('/');
      });
      showToast('Đã đăng xuất khỏi hệ thống.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi khi đăng xuất.', 'error');
    }
  }

  const adminBadgeCount = useMemo(() => {
    if (currentUser?.role !== 'admin') return 0;
    const pendingEventsCount = events.filter(
      (e) => e.planningStatus === 'pending_review'
    ).length;
    const newInquiriesCount = contactInquiries.filter((i) => i.status === 'new').length;
    return pendingEventsCount + newInquiriesCount;
  }, [currentUser?.role, events, contactInquiries]);

  const activeDetailEventTitle = useMemo(() => {
    if (publicPage !== 'event_detail' || !selectedEventId) return '';
    return events.find((e) => e.id === selectedEventId)?.title || '';
  }, [publicPage, selectedEventId, events]);

  useEffect(() => {
    if (!authReady) {
      document.title = 'Đang khởi tạo — EventFlow';
      return;
    }
    if (authView !== null && !currentUser) {
      document.title =
        authView.mode === 'register'
          ? 'Đăng ký tài khoản — EventFlow'
          : 'Đăng nhập — EventFlow';
      return;
    }
    if (currentUser?.role === 'admin' && portalView === 'admin') {
      document.title = 'Quản trị hệ thống — EventFlow';
      return;
    }
    switch (publicPage) {
      case 'services':
        document.title = 'Dịch vụ tổ chức — EventFlow';
        break;
      case 'contact':
        document.title = 'Liên hệ — EventFlow';
        break;
      case 'tickets':
        document.title = 'Sự kiện của tôi — EventFlow';
        break;
      case 'event_detail':
        document.title = activeDetailEventTitle
          ? `${activeDetailEventTitle} — EventFlow`
          : 'Chi tiết sự kiện — EventFlow';
        break;
      default:
        document.title = 'Khám phá sự kiện — EventFlow';
        break;
    }
  }, [authReady, authView, currentUser, portalView, publicPage, activeDetailEventTitle]);

  const rootViewKey = !authReady
    ? 'loading'
    : authView !== null && !currentUser
    ? 'auth'
    : currentUser?.role === 'admin' && portalView === 'admin'
    ? 'admin'
    : 'public';

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleToggleAmbient = () => {
    setAmbientEnabled((prev) => !prev);
  };

  return (
    <>
      <AmbientBackground theme={theme} enabled={ambientEnabled} />
      <TopProgressBar />
      <div
        className={`relative z-10 min-h-screen transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
          isRootTransitioningOut ? 'opacity-0 scale-[0.985] pointer-events-none' : 'opacity-100'
        }`}
      >
        <div key={rootViewKey} className={rootViewKey === 'loading' ? '' : 'animate-ef-page-enter'}>
      {!authReady ? (
        <div
          aria-busy="true"
          aria-label="Đang kiểm tra phiên đăng nhập EventFlow"
          className="min-h-screen bg-transparent flex flex-col"
        >
          {/* Anti-flicker Navbar Skeleton */}
          <div className="h-14 bg-white/85 dark:bg-slate-950/75 backdrop-blur-md border-b border-slate-200/70 dark:border-white/10 px-4 sm:px-6 lg:px-8 flex items-center justify-between">
            <div className="max-w-7xl w-full mx-auto flex items-center justify-between gap-6">
              <BrandLogo size={32} />
              <div className="hidden md:flex items-center gap-2">
                <div className="h-7 w-20 rounded-full bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
                <div className="h-7 w-20 rounded-full bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
                <div className="h-7 w-20 rounded-full bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
              </div>
              <div className="h-8 w-28 rounded-full bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
            </div>
          </div>

          {/* Centered Brand Pulse & Soft Page Skeleton */}
          <div className="flex-1 flex flex-col items-center justify-center px-4 py-12">
            <div className="relative flex flex-col items-center text-center max-w-sm">
              <div className="relative">
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-2xl bg-indigo-500/25 animate-ping"
                />
                <div className="relative">
                  <BrandLogo size={48} showText={false} />
                </div>
              </div>
              <p className="mt-4 text-sm font-semibold text-slate-800 dark:text-slate-100">
                Đang xác thực phiên làm việc...
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Đồng bộ dữ liệu tài khoản và sự kiện từ Cloud Firestore
              </p>
            </div>

            <div className="mt-10 max-w-5xl w-full grid grid-cols-1 sm:grid-cols-3 gap-5 opacity-60">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="bg-white/90 dark:bg-slate-900/75 dark:backdrop-blur-md border border-slate-200/70 dark:border-white/10 rounded-2xl overflow-hidden p-3 space-y-3"
                >
                  <div className="aspect-[16/9] rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
                  <div className="h-4 w-3/4 rounded bg-slate-100 dark:bg-slate-800 animate-pulse" />
                  <div className="h-3 w-1/2 rounded bg-slate-100 dark:bg-slate-800/80 animate-pulse" />
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : authView !== null && !currentUser ? (
        <AuthScreen
          mode={authView.mode}
          publicContact={publicContact}
          theme={theme}
          ambientEnabled={ambientEnabled}
          onToggleTheme={handleToggleTheme}
          onToggleAmbient={handleToggleAmbient}
          onSwitchMode={(nextMode) => openAuthScreen(nextMode)}
          onSuccess={(msg) => {
            triggerPageProgress();
            setAuthView(null);
            showToast(msg, 'success');
          }}
          onBackPublic={() => navigatePublicPage('discover')}
        />
      ) : currentUser?.role === 'admin' && portalView === 'admin' ? (
        <AdminLayout
          currentUser={currentUser}
          events={events}
          eventsLoading={eventsLoading}
          registrations={registrations}
          users={users}
          contactInquiries={contactInquiries}
          auditLogs={auditLogs}
          publicContact={publicContact}
          permissionWarning={permissionWarning}
          theme={theme}
          ambientEnabled={ambientEnabled}
          onToggleTheme={handleToggleTheme}
          onToggleAmbient={handleToggleAmbient}
          onSwitchToUser={() => navigatePublicPage('discover')}
          onOpenProfileSettings={() => setProfileModalOpen(true)}
          onLogout={handleLogout}
          onNotify={showToast}
        />
      ) : (
        <UserLayout
          currentUser={currentUser}
          activePage={publicPage}
          activeMyEventsTab={myEventsTab}
          openCreateRequestSignal={openCreateRequestSignal}
          selectedEventId={selectedEventId}
          events={events}
          eventsLoading={eventsLoading}
          registrations={registrations}
          regCountsByEvent={regCountsByEvent}
          regMetricsByEvent={regMetricsByEvent}
          regCountsAvailable={regCountsAvailable}
          pendingServiceBooking={pendingServiceBooking}
          feedbacks={feedbacks}
          publicContact={publicContact}
          userWaitlist={userWaitlist}
          userNotifications={userNotifications}
          permissionWarning={permissionWarning}
          adminBadgeCount={adminBadgeCount}
          theme={theme}
          ambientEnabled={ambientEnabled}
          onToggleTheme={handleToggleTheme}
          onToggleAmbient={handleToggleAmbient}
          onNavigatePage={navigatePublicPage}
          onOpenEventDetail={navigateToEventDetail}
          onRequestServiceBooking={handleRequestServiceBooking}
          onConsumePendingBooking={() => {
            setPendingServiceBooking(null);
            pendingServiceBookingRef.current = null;
          }}
          onSwitchToAdmin={
            currentUser?.role === 'admin' ? switchToAdminPortal : undefined
          }
          onOpenAuth={openAuthScreen}
          onOpenProfileSettings={() => setProfileModalOpen(true)}
          onLogout={handleLogout}
          onNotify={showToast}
        />
      )}
        </div>
      </div>

      <ProfileSettingsModal
        isOpen={profileModalOpen}
        currentUser={currentUser}
        onClose={() => setProfileModalOpen(false)}
        onUserUpdated={(updatedUser) => setCurrentUser(updatedUser)}
        onNotify={showToast}
      />

      {/* Toast notification */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          className={`fixed bottom-4 left-4 right-4 sm:left-auto sm:bottom-5 sm:right-5 z-50 sm:max-w-sm flex items-start gap-3 px-4 py-3 rounded-xl border shadow-lg bg-white dark:bg-slate-900/95 dark:backdrop-blur-md animate-ef-toast-in ${
            toast.type === 'error'
              ? 'border-rose-200 dark:border-rose-500/40'
              : 'border-indigo-200 dark:border-indigo-500/40'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
          )}
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100 flex-1">{toast.message}</p>
          <button
            type="button"
            aria-label="Đóng thông báo"
            onClick={() => setToast(null)}
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </>
  );
}
