import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, isFirebaseConfigured, OperationType } from '../firebase';
import {
  DEFAULT_PUBLIC_CONTACT,
  generatePaymentReference,
  generateTicketCode,
  isRegistrationCheckedIn,
  isTierWithinSaleWindow,
  PLATFORM_SERVICE_FEE_PERCENT,
} from '../utils/formatters';
import type {
  AppUser,
  AssignableUserRole,
  AuditLogAction,
  AuditLogItem,
  ContactInquiry,
  ContactInquiryInput,
  ContactInquiryStatus,
  EventFormInput,
  EventGalleryImage,
  EventGuest,
  EventItem,
  EventServiceRequest,
  EventStatus,
  EventTicketMetrics,
  FeedbackItem,
  OrganizerApprovedEventUpdateInput,
  OrganizerCheckInResult,
  OrganizerEventRequestInput,
  PaymentStatus,
  PlanningStatus,
  PublicContactInfo,
  RegistrationInput,
  RegistrationItem,
  RegistrationStatus,
  TicketTier,
  TicketType,
  UserAccountStatus,
  UserNotification,
  UserRole,
  WaitlistEntry,
} from '../types';

function requireFirebase() {
  if (!isFirebaseConfigured || !auth || !db) {
    throw new Error(
      'Kết nối Firebase chưa sẵn sàng. Vui lòng kiểm tra cấu hình dự án quan-ly-su-kien-86a89.'
    );
  }
  return { auth, db };
}

export const ADMIN_EMAIL = 'admin@eventflow.vn';

export function isAdminEmail(email: string): boolean {
  return email.trim().toLowerCase() === ADMIN_EMAIL;
}

function resolveUserRole(email: string, storedRole?: unknown): UserRole {
  if (isAdminEmail(email) || storedRole === 'admin') {
    return 'admin';
  }
  return 'user';
}

function normalizeUserDoc(uid: string, raw: Record<string, unknown>): AppUser {
  const email = String(raw.email ?? '').trim().toLowerCase();
  const role = resolveUserRole(email, raw.role);
  const status: UserAccountStatus =
    !isAdminEmail(email) && raw.status === 'locked' ? 'locked' : 'active';
  return {
    uid: String(raw.uid ?? uid).trim() || uid,
    fullName: String(raw.fullName ?? '').trim() || email.split('@')[0] || 'Thành viên',
    email,
    phone: String(raw.phone ?? '').trim(),
    role,
    roles: Array.isArray(raw.roles)
      ? (raw.roles as UserRole[])
      : [role],
    status,
    lockedReason: raw.lockedReason ? String(raw.lockedReason).trim() : '',
    lockedAt: raw.lockedAt ? String(raw.lockedAt) : '',
    lockedBy: raw.lockedBy ? String(raw.lockedBy) : '',
    organization: raw.organization ? String(raw.organization).trim() : '',
    createdAt: String(raw.createdAt ?? new Date().toISOString()),
    updatedAt: raw.updatedAt ? String(raw.updatedAt) : undefined,
  };
}

function buildLockedAccountMessage(reason?: string): string {
  const cleanReason = String(reason ?? '').trim();
  return cleanReason
    ? `Tài khoản của bạn đã bị khóa bởi Quản trị viên. Lý do: ${cleanReason}. Vui lòng liên hệ Ban quản trị để được hỗ trợ.`
    : 'Tài khoản của bạn hiện đang bị khóa bởi Quản trị viên và không thể truy cập hệ thống. Vui lòng liên hệ Ban quản trị để được hỗ trợ.';
}

function toSafeIsoDate(
  value: string | undefined | null,
  fallback: string = new Date().toISOString()
): string {
  if (!value || !String(value).trim()) {
    return fallback;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return fallback;
  }
  return parsed.toISOString();
}

/**
 * Recursively strip `undefined` values from objects and arrays before writing to Firestore.
 * Converts NaN/Infinity numbers to 0 and Date instances to ISO strings.
 */
export function sanitizeForFirestore<T>(value: T): T {
  if (value === null || value === undefined) {
    return value;
  }
  if (value instanceof Date) {
    return (Number.isNaN(value.getTime())
      ? new Date().toISOString()
      : value.toISOString()) as unknown as T;
  }
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : 0) as unknown as T;
  }
  if (Array.isArray(value)) {
    const cleaned = value
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item));
    return cleaned as unknown as T;
  }
  if (typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        result[key] = sanitizeForFirestore(val);
      }
    }
    return result as T;
  }
  return value;
}

function normalizeServiceRequests(
  services?: EventServiceRequest[]
): EventServiceRequest[] {
  if (!Array.isArray(services)) return [];
  return services
    .filter((srv) => Boolean(srv && (srv.serviceName || srv.serviceKey)))
    .map((srv, idx) => ({
      id: String(srv.id || `srv-${Date.now()}-${idx}`),
      serviceKey: String(srv.serviceKey || 'custom'),
      serviceName: String(srv.serviceName ?? '').trim(),
      quantityOrScope: String(srv.quantityOrScope ?? '').trim(),
      clientNote: String(srv.clientNote ?? '').trim(),
      adminNote: String(srv.adminNote ?? '').trim(),
      status: srv.status || 'pending',
    }));
}

function normalizeInvitedGuests(guests?: EventGuest[]): EventGuest[] {
  if (!Array.isArray(guests)) return [];
  return guests
    .filter((g) => Boolean(g && g.fullName))
    .map((g, idx) => ({
      id: String(g.id || `guest-${Date.now()}-${idx}`),
      fullName: String(g.fullName ?? '').trim(),
      title: String(g.title ?? '').trim(),
      organization: String(g.organization ?? '').trim(),
      email: String(g.email ?? '').trim(),
      phone: String(g.phone ?? '').trim(),
      guestType: g.guestType || 'Khách mời',
      rsvpStatus: g.rsvpStatus || 'invited',
      note: String(g.note ?? '').trim(),
    }));
}

function normalizeGalleryImages(images?: EventGalleryImage[]): EventGalleryImage[] {
  if (!Array.isArray(images)) return [];
  return images
    .filter((img) => Boolean(img && typeof img.url === 'string' && img.url.trim()))
    .slice(0, 8)
    .map((img, idx) => ({
      id: String(img.id || `gal-${Date.now()}-${idx}`),
      url: String(img.url ?? '').trim(),
      caption: String(img.caption ?? '').trim(),
    }));
}

function assertEventMediaSizeSafe(bannerUrl: string, galleryImages: EventGalleryImage[]) {
  const totalStringChars =
    (bannerUrl || '').length +
    galleryImages.reduce((acc, g) => acc + (g.url || '').length + (g.caption || '').length, 0);
  if (totalStringChars > 960 * 1024) {
    throw new Error(
      'Tổng dung lượng ảnh đính kèm vượt quá giới hạn an toàn của Firestore (1MB). Vui lòng giảm bớt số ảnh tải từ máy hoặc dùng link URL.'
    );
  }
}

function normalizeTicketTiers(rawTiers?: unknown): TicketTier[] {
  if (!Array.isArray(rawTiers)) return [];
  return rawTiers
    .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
    .map((t, idx) => {
      const priceNum = Math.round(Number(t.price ?? 0) || 0);
      const maxNum = Math.max(1, Math.round(Number(t.maxSlots ?? 1) || 1));
      const soldNum = Math.max(0, Math.round(Number(t.soldCount ?? 0) || 0));
      return {
        id: String(t.id || `tier-${idx + 1}`).trim(),
        name: String(t.name ?? `Hạng vé ${idx + 1}`).trim() || `Hạng vé ${idx + 1}`,
        price: Math.max(0, priceNum),
        maxSlots: maxNum,
        soldCount: soldNum,
        saleStartTime: t.saleStartTime ? String(t.saleStartTime).trim() : '',
        saleEndTime: t.saleEndTime ? String(t.saleEndTime).trim() : '',
        description: t.description ? String(t.description).trim() : '',
      };
    });
}

function resolveTicketTiersForSave(
  tiersInput?: TicketTier[],
  existingTiers?: TicketTier[]
): TicketTier[] | undefined {
  if (!Array.isArray(tiersInput) || tiersInput.length === 0) {
    return undefined;
  }
  const existingMap = new Map((existingTiers || []).map((t) => [t.id, t]));
  return tiersInput.map((rawTier, idx) => {
    const id = String(rawTier.id || `tier-${Date.now()}-${idx}`).trim();
    const name = String(rawTier.name ?? '').trim();
    if (!name) {
      throw new Error(`Vui lòng nhập tên cho hạng vé #${idx + 1}.`);
    }
    const price = Math.round(Number(rawTier.price ?? 0) || 0);
    if (price < 0 || (price > 0 && price < 1000)) {
      throw new Error(`Hạng vé "${name}": giá vé phải là 0đ (miễn phí) hoặc tối thiểu 1.000đ.`);
    }
    const maxSlots = Math.round(Number(rawTier.maxSlots ?? 0) || 0);
    if (!Number.isFinite(maxSlots) || maxSlots < 1) {
      throw new Error(`Hạng vé "${name}": số lượng vé phải lớn hơn 0.`);
    }
    const prevSold = existingMap.get(id)?.soldCount ?? Math.max(0, Math.round(Number(rawTier.soldCount ?? 0) || 0));
    if (maxSlots < prevSold) {
      throw new Error(
        `Hạng vé "${name}": số lượng tối đa (${maxSlots}) không thể nhỏ hơn số vé đã bán (${prevSold}).`
      );
    }
    const saleStartTime = rawTier.saleStartTime ? toSafeIsoDate(rawTier.saleStartTime, '') : '';
    const saleEndTime = rawTier.saleEndTime ? toSafeIsoDate(rawTier.saleEndTime, '') : '';
    if (saleStartTime && saleEndTime && new Date(saleEndTime).getTime() <= new Date(saleStartTime).getTime()) {
      throw new Error(`Hạng vé "${name}": thời gian kết thúc mở bán phải sau thời gian bắt đầu.`);
    }
    return {
      id,
      name,
      price,
      maxSlots,
      soldCount: prevSold,
      saleStartTime,
      saleEndTime,
      description: String(rawTier.description ?? '').trim(),
    };
  });
}

function normalizeEventPricing(raw: Record<string, unknown>, ticketTiers?: TicketTier[]): {
  ticketType: TicketType;
  ticketPrice: number;
  platformFeePercent: number;
  platformFeeAmount: number;
} {
  if (ticketTiers && ticketTiers.length > 0) {
    const paidTiers = ticketTiers.filter((t) => t.price > 0);
    if (paidTiers.length === 0) {
      return {
        ticketType: 'free',
        ticketPrice: 0,
        platformFeePercent: 0,
        platformFeeAmount: 0,
      };
    }
    const minPaid = Math.min(...paidTiers.map((t) => t.price));
    return {
      ticketType: 'paid',
      ticketPrice: minPaid,
      platformFeePercent: PLATFORM_SERVICE_FEE_PERCENT,
      platformFeeAmount: Math.round((minPaid * PLATFORM_SERVICE_FEE_PERCENT) / 100),
    };
  }
  const rawPrice = Number(raw.ticketPrice ?? 0);
  const isPaid = raw.ticketType === 'paid' && Number.isFinite(rawPrice) && rawPrice > 0;
  if (!isPaid) {
    return {
      ticketType: 'free',
      ticketPrice: 0,
      platformFeePercent: 0,
      platformFeeAmount: 0,
    };
  }
  const ticketPrice = Math.round(rawPrice);
  const rawPercent = Number(raw.platformFeePercent ?? PLATFORM_SERVICE_FEE_PERCENT);
  const platformFeePercent =
    Number.isFinite(rawPercent) && rawPercent >= 0 ? rawPercent : PLATFORM_SERVICE_FEE_PERCENT;
  const rawFeeAmount = Number(raw.platformFeeAmount);
  const platformFeeAmount =
    Number.isFinite(rawFeeAmount) && rawFeeAmount >= 0
      ? Math.round(rawFeeAmount)
      : Math.round((ticketPrice * platformFeePercent) / 100);
  return {
    ticketType: 'paid',
    ticketPrice,
    platformFeePercent,
    platformFeeAmount,
  };
}

function resolveStrictEventPricing(
  ticketTypeInput?: TicketType,
  ticketPriceInput?: number
): {
  ticketType: TicketType;
  ticketPrice: number;
  platformFeePercent: number;
  platformFeeAmount: number;
} {
  if (ticketTypeInput !== 'paid') {
    return {
      ticketType: 'free',
      ticketPrice: 0,
      platformFeePercent: 0,
      platformFeeAmount: 0,
    };
  }
  const parsedPrice = Math.round(Number(ticketPriceInput) || 0);
  if (!Number.isFinite(parsedPrice) || parsedPrice < 1000) {
    throw new Error('Giá vé sự kiện có phí cần tối thiểu 1.000đ.');
  }
  const platformFeePercent = PLATFORM_SERVICE_FEE_PERCENT;
  const platformFeeAmount = Math.round((parsedPrice * platformFeePercent) / 100);
  return {
    ticketType: 'paid',
    ticketPrice: parsedPrice,
    platformFeePercent,
    platformFeeAmount,
  };
}

function normalizeEventDoc(id: string, raw: Record<string, unknown>): EventItem {
  const ticketTiers = normalizeTicketTiers(raw.ticketTiers);
  const pricing = normalizeEventPricing(raw, ticketTiers);
  return {
    id,
    title: String(raw.title ?? ''),
    description: String(raw.description ?? ''),
    bannerUrl: String(raw.bannerUrl ?? ''),
    galleryImages: Array.isArray(raw.galleryImages)
      ? normalizeGalleryImages(raw.galleryImages as EventGalleryImage[])
      : [],
    location: String(raw.location ?? ''),
    startTime: String(raw.startTime ?? new Date().toISOString()),
    endTime: String(raw.endTime ?? new Date().toISOString()),
    maxSlots: Number(raw.maxSlots ?? 50),
    registeredCount: Number(raw.registeredCount ?? 0),
    checkedInCount: Number(raw.checkedInCount ?? 0),
    ticketType: pricing.ticketType,
    ticketPrice: pricing.ticketPrice,
    ...(ticketTiers.length > 0 ? { ticketTiers } : {}),
    platformFeePercent: pricing.platformFeePercent,
    platformFeeAmount: pricing.platformFeeAmount,
    status: (raw.status as EventStatus) || 'upcoming',
    planningStatus: (raw.planningStatus as PlanningStatus) || 'confirmed',
    rejectionReason: String(raw.rejectionReason ?? '').trim(),
    isPublic: raw.isPublic !== false,
    category: String(raw.category ?? 'Hội thảo / Workshop'),
    organizer: String(raw.organizer ?? 'EventFlow Enterprise'),
    organizerVerified: raw.organizerVerified !== false,
    featured: Boolean(raw.featured),
    clientUserId: raw.clientUserId ? String(raw.clientUserId) : '',
    clientName: raw.clientName ? String(raw.clientName) : '',
    clientEmail: raw.clientEmail ? String(raw.clientEmail) : '',
    clientPhone: raw.clientPhone ? String(raw.clientPhone) : '',
    requestedServices: Array.isArray(raw.requestedServices)
      ? normalizeServiceRequests(raw.requestedServices as EventServiceRequest[])
      : [],
    invitedGuests: Array.isArray(raw.invitedGuests)
      ? normalizeInvitedGuests(raw.invitedGuests as EventGuest[])
      : [],
    speakers: Array.isArray(raw.speakers) ? (raw.speakers as EventItem['speakers']) : [],
    agenda: Array.isArray(raw.agenda) ? (raw.agenda as EventItem['agenda']) : [],
    faqs: Array.isArray(raw.faqs) ? (raw.faqs as EventItem['faqs']) : [],
    rules: String(raw.rules ?? 'Vui lòng mang theo mã QR xác nhận khi tham dự.'),
    adminResponseNote: String(raw.adminResponseNote ?? '').trim(),
    createdAt: String(raw.createdAt ?? new Date().toISOString()),
    updatedAt: raw.updatedAt ? String(raw.updatedAt) : undefined,
  };
}

function normalizeRegistrationDoc(id: string, raw: Record<string, unknown>): RegistrationItem {
  const rawQty = Number(raw.ticketQuantity ?? 1);
  const ticketQuantity = Number.isFinite(rawQty) && rawQty >= 1 ? Math.round(rawQty) : 1;
  const rawUnitPrice = Number(raw.unitPrice ?? 0);
  const unitPrice = Number.isFinite(rawUnitPrice) && rawUnitPrice > 0 ? Math.round(rawUnitPrice) : 0;
  const rawTotalAmount = Number(raw.totalAmount ?? unitPrice * ticketQuantity);
  const totalAmount =
    Number.isFinite(rawTotalAmount) && rawTotalAmount > 0 ? Math.round(rawTotalAmount) : 0;
  const ticketType: TicketType =
    raw.ticketType === 'paid' || totalAmount > 0 || unitPrice > 0 ? 'paid' : 'free';
  const status = (raw.status as RegistrationStatus) || 'confirmed';
  const inferredPaymentStatus: PaymentStatus =
    (raw.paymentStatus as PaymentStatus) ||
    (ticketType === 'paid' ? (status === 'cancelled' ? 'refunded' : 'paid') : 'free');

  return {
    id,
    eventId: String(raw.eventId ?? ''),
    eventTitle: String(raw.eventTitle ?? ''),
    userId: String(raw.userId ?? ''),
    guestName: String(raw.guestName ?? ''),
    guestEmail: String(raw.guestEmail ?? ''),
    guestPhone: String(raw.guestPhone ?? ''),
    note: String(raw.note ?? ''),
    ticketCode: String(raw.ticketCode ?? `EF-${id.slice(-6).toUpperCase()}`),
    ticketQuantity,
    ticketType,
    ticketTierId: raw.ticketTierId ? String(raw.ticketTierId) : '',
    ticketTierName: raw.ticketTierName ? String(raw.ticketTierName) : '',
    unitPrice,
    totalAmount,
    paymentStatus: inferredPaymentStatus,
    paymentMethod: raw.paymentMethod ? String(raw.paymentMethod) : ticketType === 'paid' ? 'Chuyển khoản QR' : 'Miễn phí',
    transactionRef: raw.transactionRef ? String(raw.transactionRef) : '',
    paidAt: (raw.paidAt as string | null | undefined) ?? null,
    status,
    registeredAt: String(raw.registeredAt ?? new Date().toISOString()),
    checkedInAt: (raw.checkedInAt as string | null | undefined) ?? null,
    cancelledAt: (raw.cancelledAt as string | null | undefined) ?? null,
    cancelledBy: raw.cancelledBy ? String(raw.cancelledBy) : '',
  };
}

function mapFirebaseAuthError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes('auth/email-already-in-use')) {
    return 'Email này đã được đăng ký. Vui lòng đăng nhập.';
  }
  if (message.includes('auth/invalid-credential') || message.includes('auth/wrong-password')) {
    return 'Email hoặc mật khẩu không chính xác.';
  }
  if (message.includes('auth/user-not-found')) {
    return 'Không tìm thấy tài khoản với email này.';
  }
  if (message.includes('auth/weak-password')) {
    return 'Mật khẩu cần tối thiểu 6 ký tự.';
  }
  if (message.includes('auth/operation-not-allowed')) {
    return 'Phương thức đăng nhập Email/Password chưa được bật trong Firebase Console.';
  }
  if (message.includes('auth/invalid-email')) {
    return 'Địa chỉ email không hợp lệ.';
  }
  if (message.includes('auth/too-many-requests')) {
    return 'Bạn đã gửi quá nhiều yêu cầu liên tiếp. Vui lòng thử lại sau ít phút.';
  }
  if (message.includes('auth/network-request-failed')) {
    return 'Không thể kết nối máy chủ xác thực. Vui lòng kiểm tra kết nối mạng.';
  }
  return message || 'Đã xảy ra lỗi xác thực.';
}

export function subscribeAuthUser(
  callback: (user: AppUser | null) => void,
  onAccountLocked?: (message: string) => void
): () => void {
  const { auth: firebaseAuth, db: firestore } = requireFirebase();
  let unsubUserDoc: (() => void) | null = null;

  const unsubAuth = onAuthStateChanged(firebaseAuth, (fbUser) => {
    unsubUserDoc?.();
    unsubUserDoc = null;

    if (!fbUser) {
      callback(null);
      return;
    }

    const email = (fbUser.email || '').trim().toLowerCase();
    const fallbackRole = resolveUserRole(email);
    const fallbackProfile: AppUser = {
      uid: fbUser.uid,
      fullName: fbUser.displayName || email.split('@')[0] || 'Thành viên',
      email,
      phone: '',
      role: fallbackRole,
      status: 'active',
      createdAt: new Date().toISOString(),
    };

    const userRef = doc(firestore, 'users', fbUser.uid);
    unsubUserDoc = onSnapshot(
      userRef,
      async (snap) => {
        if (snap.exists()) {
          const normalized = normalizeUserDoc(fbUser.uid, snap.data() as Record<string, unknown>);
          if (normalized.status === 'locked' && !isAdminEmail(email)) {
            unsubUserDoc?.();
            unsubUserDoc = null;
            try {
              await signOut(firebaseAuth);
            } catch {
              // Ignore signOut error
            }
            callback(null);
            onAccountLocked?.(buildLockedAccountMessage(normalized.lockedReason));
            return;
          }

          if (isAdminEmail(email) && snap.data()?.role !== 'admin') {
            try {
              await setDoc(userRef, { role: 'admin' }, { merge: true });
            } catch {
              // Ignore if rules restrict profile update
            }
          }
          callback(normalized);
        } else {
          const profile: AppUser = sanitizeForFirestore({
            ...fallbackProfile,
            role: fallbackRole,
            status: 'active',
          });
          try {
            await setDoc(userRef, profile);
          } catch {
            // Ignore if Firestore rules restrict profile auto-write
          }
          callback(profile);
        }
      },
      () => {
        callback(fallbackProfile);
      }
    );
  });

  return () => {
    unsubUserDoc?.();
    unsubAuth();
  };
}

export async function registerAccount(params: {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  organization?: string;
}): Promise<AppUser> {
  const { auth: firebaseAuth, db: firestore } = requireFirebase();
  const email = params.email.trim().toLowerCase();
  const fullName = params.fullName.trim();
  const phone = params.phone.trim();
  const organization = params.organization?.trim() || '';

  if (!fullName || !email || params.password.length < 6) {
    throw new Error('Vui lòng nhập đầy đủ họ tên, email và mật khẩu từ 6 ký tự.');
  }

  try {
    const cred = await createUserWithEmailAndPassword(firebaseAuth, email, params.password);
    try {
      await updateProfile(cred.user, { displayName: fullName });
    } catch {
      // Non-fatal if displayName update fails silently
    }
    const role: UserRole = isAdminEmail(email) ? 'admin' : 'user';
    const profile: AppUser = {
      uid: cred.user.uid,
      fullName,
      email,
      phone,
      role,
      status: 'active',
      ...(organization ? { organization } : {}),
      createdAt: new Date().toISOString(),
    };
    try {
      await setDoc(doc(firestore, 'users', cred.user.uid), sanitizeForFirestore(profile));
    } catch (writeErr) {
      handleFirestoreError(writeErr, OperationType.CREATE, `users/${cred.user.uid}`, false);
    }
    return profile;
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function loginAccount(emailInput: string, password: string): Promise<AppUser> {
  const { auth: firebaseAuth, db: firestore } = requireFirebase();
  const email = emailInput.trim().toLowerCase();
  if (!email || !password) {
    throw new Error('Vui lòng nhập email và mật khẩu.');
  }

  try {
    const cred = await signInWithEmailAndPassword(firebaseAuth, email, password);
    const fallbackRole = resolveUserRole(email);
    const fallbackProfile: AppUser = {
      uid: cred.user.uid,
      fullName: email.split('@')[0],
      email,
      phone: '',
      role: fallbackRole,
      status: 'active',
      createdAt: new Date().toISOString(),
    };

    const userRef = doc(firestore, 'users', cred.user.uid);
    let userSnap;
    try {
      userSnap = await getDoc(userRef);
    } catch {
      return fallbackProfile;
    }

    if (userSnap.exists()) {
      const normalized = normalizeUserDoc(
        cred.user.uid,
        userSnap.data() as Record<string, unknown>
      );
      if (normalized.status === 'locked' && !isAdminEmail(email)) {
        try {
          await signOut(firebaseAuth);
        } catch {
          // Ignore signOut error
        }
        throw new Error(buildLockedAccountMessage(normalized.lockedReason));
      }
      if (isAdminEmail(email) && userSnap.data()?.role !== 'admin') {
        try {
          await setDoc(userRef, { role: 'admin' }, { merge: true });
        } catch {
          // Ignore
        }
      }
      return normalized;
    }

    const profile: AppUser = sanitizeForFirestore({
      ...fallbackProfile,
      role: fallbackRole,
      status: 'active',
    });
    try {
      await setDoc(userRef, profile);
    } catch {
      // Ignore
    }
    return profile;
  } catch (err) {
    if (err instanceof Error && err.message.includes('đã bị khóa')) {
      throw err;
    }
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function logoutAccount(): Promise<void> {
  const { auth: firebaseAuth } = requireFirebase();
  await signOut(firebaseAuth);
}

export async function sendPasswordReset(emailInput: string): Promise<void> {
  const { auth: firebaseAuth } = requireFirebase();
  const email = emailInput.trim().toLowerCase();
  if (!email) {
    throw new Error('Vui lòng nhập địa chỉ email đã đăng ký tài khoản.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Địa chỉ email chưa đúng định dạng.');
  }

  try {
    firebaseAuth.languageCode = 'vi';
    await sendPasswordResetEmail(firebaseAuth, email);
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function updateUserProfileInfo(params: {
  uid: string;
  fullName: string;
  phone: string;
}): Promise<{ fullName: string; phone: string }> {
  const { auth: firebaseAuth, db: firestore } = requireFirebase();
  const fbUser = firebaseAuth.currentUser;
  if (!fbUser || fbUser.uid !== params.uid) {
    throw new Error('Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại để cập nhật hồ sơ.');
  }

  const fullName = String(params.fullName ?? '').trim();
  const phone = String(params.phone ?? '').trim();

  if (!fullName) {
    throw new Error('Vui lòng nhập họ và tên hiển thị.');
  }

  if (phone) {
    const digitsCount = phone.replace(/[^\d]/g, '').length;
    if (digitsCount < 8 || digitsCount > 15) {
      throw new Error('Số điện thoại liên hệ chưa hợp lệ (cần từ 8 đến 15 chữ số).');
    }
  }

  try {
    await updateProfile(fbUser, { displayName: fullName });
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }

  const userRef = doc(firestore, 'users', fbUser.uid);
  const nowIso = new Date().toISOString();
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      await updateDoc(
        userRef,
        sanitizeForFirestore({
          fullName,
          phone,
          updatedAt: nowIso,
        })
      );
    } else {
      const email = (fbUser.email || '').trim().toLowerCase();
      await setDoc(
        userRef,
        sanitizeForFirestore({
          uid: fbUser.uid,
          email,
          fullName,
          phone,
          role: resolveUserRole(email),
          createdAt: nowIso,
          updatedAt: nowIso,
        })
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${fbUser.uid}`);
    throw err;
  }

  return { fullName, phone };
}

export async function changeUserPassword(params: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  const { auth: firebaseAuth } = requireFirebase();
  const fbUser = firebaseAuth.currentUser;
  if (!fbUser || !fbUser.email) {
    throw new Error('Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.');
  }

  if (!params.currentPassword) {
    throw new Error('Vui lòng nhập mật khẩu hiện tại.');
  }
  if (!params.newPassword || params.newPassword.length < 6) {
    throw new Error('Mật khẩu mới cần có tối thiểu 6 ký tự.');
  }
  if (params.newPassword === params.currentPassword) {
    throw new Error('Mật khẩu mới cần khác mật khẩu hiện tại.');
  }

  try {
    const credential = EmailAuthProvider.credential(fbUser.email, params.currentPassword);
    await reauthenticateWithCredential(fbUser, credential);
    await updatePassword(fbUser, params.newPassword);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (
      message.includes('auth/wrong-password') ||
      message.includes('auth/invalid-credential')
    ) {
      throw new Error('Mật khẩu hiện tại không chính xác. Vui lòng kiểm tra lại.');
    }
    if (message.includes('auth/weak-password')) {
      throw new Error('Mật khẩu mới quá yếu. Vui lòng chọn mật khẩu từ 6 ký tự trở lên.');
    }
    if (message.includes('auth/too-many-requests')) {
      throw new Error('Bạn đã thử quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.');
    }
    if (message.includes('auth/requires-recent-login')) {
      throw new Error(
        'Phiên đăng nhập đã hết hạn xác thực. Vui lòng đăng xuất và đăng nhập lại rồi thử lại.'
      );
    }
    if (message.includes('auth/network-request-failed')) {
      throw new Error('Lỗi kết nối mạng. Vui lòng kiểm tra đường truyền và thử lại.');
    }
    throw new Error(mapFirebaseAuthError(err));
  }
}

export function subscribePublicContact(
  callback: (contact: PublicContactInfo) => void
): () => void {
  const { db: firestore } = requireFirebase();
  const ref = doc(firestore, 'site_settings', 'public_contact');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const raw = snap.data() as Partial<PublicContactInfo>;
        callback({
          ...DEFAULT_PUBLIC_CONTACT,
          ...raw,
        });
      } else {
        callback(DEFAULT_PUBLIC_CONTACT);
      }
    },
    () => {
      // Gracefully keep default contact if unauthenticated rules block site_settings
      callback(DEFAULT_PUBLIC_CONTACT);
    }
  );
}

export async function updatePublicContact(
  input: Omit<PublicContactInfo, 'updatedAt'>
): Promise<PublicContactInfo> {
  const { db: firestore } = requireFirebase();
  const payload: PublicContactInfo = {
    organizationName: input.organizationName.trim() || DEFAULT_PUBLIC_CONTACT.organizationName,
    adminName: input.adminName.trim() || DEFAULT_PUBLIC_CONTACT.adminName,
    phone: input.phone.trim() || DEFAULT_PUBLIC_CONTACT.phone,
    hotline: input.hotline.trim() || DEFAULT_PUBLIC_CONTACT.hotline,
    email: input.email.trim() || DEFAULT_PUBLIC_CONTACT.email,
    officeAddress: input.officeAddress.trim() || DEFAULT_PUBLIC_CONTACT.officeAddress,
    workingHours: input.workingHours.trim() || DEFAULT_PUBLIC_CONTACT.workingHours,
    updatedAt: new Date().toISOString(),
  };

  try {
    await setDoc(
      doc(firestore, 'site_settings', 'public_contact'),
      sanitizeForFirestore(payload),
      { merge: true }
    );
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'site_settings/public_contact');
    throw err;
  }
}

export function subscribeEvents(
  callback: (events: EventItem[]) => void,
  onPermissionError?: (msg: string) => void
): () => void {
  const { db: firestore } = requireFirebase();
  const q = query(collection(firestore, 'events'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) =>
        normalizeEventDoc(d.id, d.data() as Record<string, unknown>)
      );
      callback(list);
    },
    (err) => {
      onPermissionError?.(
        err instanceof Error ? err.message : 'Không đủ quyền đọc collection events.'
      );
      callback([]);
    }
  );
}

export function subscribeRegistrations(
  options: { userId: string; role: UserRole },
  callback: (registrations: RegistrationItem[]) => void,
  onPermissionError?: (msg: string) => void
): () => void {
  const { db: firestore } = requireFirebase();
  const q =
    options.role === 'admin'
      ? query(collection(firestore, 'registrations'), orderBy('registeredAt', 'desc'))
      : query(collection(firestore, 'registrations'), where('userId', '==', options.userId));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => normalizeRegistrationDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.registeredAt.localeCompare(a.registeredAt));
      callback(list);
    },
    (err) => {
      onPermissionError?.(
        err instanceof Error ? err.message : 'Không đủ quyền đọc collection registrations.'
      );
      callback([]);
    }
  );
}

export function isEventOwnedByUser(
  ev: Pick<EventItem, 'clientUserId' | 'clientEmail'> | null | undefined,
  user: Pick<AppUser, 'uid' | 'email'> | null | undefined
): boolean {
  if (!ev || !user) return false;
  const emailLower = (user.email || '').trim().toLowerCase();
  const evEmailLower = (ev.clientEmail ?? '').trim().toLowerCase();
  return (
    (Boolean(ev.clientUserId) && ev.clientUserId === user.uid) ||
    (Boolean(emailLower) && Boolean(evEmailLower) && evEmailLower === emailLower)
  );
}

export function isApprovedOrganizerEvent(
  ev: Pick<EventItem, 'planningStatus'> | null | undefined
): boolean {
  return Boolean(ev && ev.planningStatus === 'confirmed');
}

export function subscribeEventRegistrationsForOrganizer(
  eventId: string,
  callback: (registrations: RegistrationItem[]) => void,
  onPermissionError?: (msg: string) => void
): () => void {
  const { db: firestore } = requireFirebase();
  const q = query(collection(firestore, 'registrations'), where('eventId', '==', eventId));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => normalizeRegistrationDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.registeredAt.localeCompare(a.registeredAt));
      callback(list);
    },
    (err) => {
      onPermissionError?.(
        err instanceof Error
          ? err.message
          : 'Không thể đọc danh sách người tham dự của sự kiện này trên Cloud Firestore.'
      );
      callback([]);
    }
  );
}

/**
 * Counts active (non-cancelled) registrations per event directly from Cloud Firestore `registrations`.
 * If Firestore Security Rules restrict cross-user reads on `registrations`, gracefully reports
 * `available = false` so the UI falls back to `event.registeredCount`.
 */
export function subscribeEventRegistrationCounts(
  callback: (
    counts: Record<string, number>,
    available: boolean,
    metricsByEvent?: Record<string, EventTicketMetrics>
  ) => void
): () => void {
  const { db: firestore } = requireFirebase();
  return onSnapshot(
    collection(firestore, 'registrations'),
    (snapshot) => {
      const counts: Record<string, number> = {};
      const metricsByEvent: Record<string, EventTicketMetrics> = {};
      snapshot.docs.forEach((d) => {
        const data = d.data() as Partial<RegistrationItem>;
        const eventId = String(data.eventId ?? '');
        if (!eventId) return;
        if (data.status !== 'cancelled') {
          const rawQty = Number(data.ticketQuantity ?? 1);
          const qty = Number.isFinite(rawQty) && rawQty > 0 ? Math.round(rawQty) : 1;
          const rawUnit = Number(data.unitPrice ?? 0);
          const unitPrice = Number.isFinite(rawUnit) && rawUnit > 0 ? Math.round(rawUnit) : 0;
          const rawTotal = Number(data.totalAmount ?? unitPrice * qty);
          const totalAmount =
            Number.isFinite(rawTotal) && rawTotal > 0 ? Math.round(rawTotal) : 0;
          const isPaidOrder =
            (data.ticketType === 'paid' || totalAmount > 0) &&
            data.paymentStatus !== 'pending' &&
            data.paymentStatus !== 'refunded';

          counts[eventId] = (counts[eventId] ?? 0) + qty;
          if (!metricsByEvent[eventId]) {
            metricsByEvent[eventId] = {
              totalTickets: 0,
              freeTickets: 0,
              paidTickets: 0,
              checkedInTickets: 0,
              grossRevenue: 0,
            };
          }
          metricsByEvent[eventId].totalTickets += qty;
          if (isRegistrationCheckedIn(data.status, data.checkedInAt)) {
            metricsByEvent[eventId].checkedInTickets += qty;
          }
          if (isPaidOrder) {
            metricsByEvent[eventId].paidTickets += qty;
            metricsByEvent[eventId].grossRevenue += totalAmount;
          } else {
            metricsByEvent[eventId].freeTickets += qty;
          }
        }
      });
      callback(counts, true, metricsByEvent);
    },
    () => {
      callback({}, false, {});
    }
  );
}

export function subscribeUsers(
  callback: (users: AppUser[]) => void,
  onPermissionError?: (msg: string) => void
): () => void {
  const { db: firestore } = requireFirebase();
  const q = query(collection(firestore, 'users'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) =>
        normalizeUserDoc(d.id, d.data() as Record<string, unknown>)
      );
      callback(list);
    },
    (err) => {
      onPermissionError?.(
        err instanceof Error ? err.message : 'Không đủ quyền đọc collection users.'
      );
      callback([]);
    }
  );
}

export async function updateUserRole(params: {
  uid: string;
  role: AssignableUserRole;
  actorUid?: string;
}): Promise<void> {
  const { db: firestore } = requireFirebase();
  const uid = String(params.uid ?? '').trim();
  if (!uid) {
    throw new Error('Thiếu mã định danh tài khoản.');
  }
  if (params.role !== 'user' && params.role !== 'admin') {
    throw new Error('Vai trò tài khoản không hợp lệ.');
  }
  const userRef = doc(firestore, 'users', uid);

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      throw new Error('Tài khoản người dùng không tồn tại trên Firestore.');
    }
    const current = normalizeUserDoc(uid, snap.data() as Record<string, unknown>);
    if (isAdminEmail(current.email) && params.role !== 'admin') {
      throw new Error('Không thể hạ quyền tài khoản Quản trị viên gốc của hệ thống.');
    }
    if (params.actorUid && params.actorUid === uid && params.role !== 'admin') {
      throw new Error('Bạn không thể tự hạ quyền Quản trị viên của chính mình.');
    }

    await updateDoc(
      userRef,
      sanitizeForFirestore({
        role: params.role,
        roles: [params.role],
        updatedAt: new Date().toISOString(),
      })
    );
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('không tồn tại') ||
        err.message.includes('Quản trị viên gốc') ||
        err.message.includes('chính mình'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    throw err;
  }
}

export async function updateUserAccountStatus(params: {
  uid: string;
  status: UserAccountStatus;
  reason?: string;
  actorUid?: string;
}): Promise<void> {
  const { db: firestore } = requireFirebase();
  const uid = String(params.uid ?? '').trim();
  if (!uid) {
    throw new Error('Thiếu mã định danh tài khoản.');
  }
  const userRef = doc(firestore, 'users', uid);
  const nowIso = new Date().toISOString();

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      throw new Error('Tài khoản người dùng không tồn tại trên Firestore.');
    }
    const current = normalizeUserDoc(uid, snap.data() as Record<string, unknown>);
    if (params.status === 'locked') {
      if (isAdminEmail(current.email)) {
        throw new Error('Không thể khóa tài khoản Quản trị viên gốc của hệ thống.');
      }
      if (params.actorUid && params.actorUid === uid) {
        throw new Error('Bạn không thể tự khóa tài khoản đang đăng nhập của chính mình.');
      }
    }

    const updates =
      params.status === 'locked'
        ? {
            status: 'locked' as UserAccountStatus,
            lockedReason: String(params.reason ?? '').trim(),
            lockedAt: nowIso,
            lockedBy: String(params.actorUid ?? '').trim(),
            updatedAt: nowIso,
          }
        : {
            status: 'active' as UserAccountStatus,
            lockedReason: '',
            lockedAt: '',
            lockedBy: '',
            updatedAt: nowIso,
          };

    await updateDoc(userRef, sanitizeForFirestore(updates));
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('không tồn tại') ||
        err.message.includes('Quản trị viên gốc') ||
        err.message.includes('chính mình'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    throw err;
  }
}

export function subscribeFeedbacks(
  callback: (feedbacks: FeedbackItem[]) => void,
  onPermissionError?: (msg: string) => void
): () => void {
  const { db: firestore } = requireFirebase();
  const q = query(collection(firestore, 'feedbacks'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as FeedbackItem);
      callback(list);
    },
    (err) => {
      onPermissionError?.(
        err instanceof Error ? err.message : 'Không đủ quyền đọc collection feedbacks.'
      );
      callback([]);
    }
  );
}

export async function createEvent(input: EventFormInput): Promise<EventItem> {
  const { db: firestore } = requireFirebase();
  const newId = `evt-${Date.now()}`;
  const nowIso = new Date().toISOString();
  const parsedMaxSlots = Number(input.maxSlots);
  const safeBannerUrl = String(input.bannerUrl ?? '').trim();
  const safeGalleryImages = normalizeGalleryImages(input.galleryImages);
  assertEventMediaSizeSafe(safeBannerUrl, safeGalleryImages);

  const resolvedTiers = resolveTicketTiersForSave(input.ticketTiers);
  const pricing =
    resolvedTiers && resolvedTiers.length > 0
      ? normalizeEventPricing({}, resolvedTiers)
      : resolveStrictEventPricing(input.ticketType, input.ticketPrice);
  const computedMaxSlots =
    resolvedTiers && resolvedTiers.length > 0
      ? resolvedTiers.reduce((acc, t) => acc + t.maxSlots, 0)
      : Number.isFinite(parsedMaxSlots) && parsedMaxSlots > 0
      ? Math.round(parsedMaxSlots)
      : 50;

  const eventDoc: EventItem = sanitizeForFirestore({
    id: newId,
    title: String(input.title ?? '').trim(),
    description: String(input.description ?? '').trim(),
    bannerUrl: safeBannerUrl,
    galleryImages: safeGalleryImages,
    location: String(input.location ?? '').trim(),
    startTime: toSafeIsoDate(input.startTime, nowIso),
    endTime: toSafeIsoDate(input.endTime, nowIso),
    maxSlots: computedMaxSlots,
    registeredCount: 0,
    checkedInCount: 0,
    ticketType: pricing.ticketType,
    ticketPrice: pricing.ticketPrice,
    ...(resolvedTiers ? { ticketTiers: resolvedTiers } : {}),
    platformFeePercent: pricing.platformFeePercent,
    platformFeeAmount: pricing.platformFeeAmount,
    status: input.status || 'upcoming',
    planningStatus: input.planningStatus || 'confirmed',
    rejectionReason: String(input.rejectionReason ?? '').trim(),
    isPublic: input.isPublic !== false,
    category: String(input.category || 'Hội thảo / Workshop'),
    organizer: String(input.organizer ?? '').trim() || 'EventFlow Enterprise',
    organizerVerified: input.organizerVerified !== false,
    featured: Boolean(input.featured),
    clientUserId: String(input.clientUserId ?? '').trim(),
    clientName: String(input.clientName ?? '').trim(),
    clientEmail: String(input.clientEmail ?? '').trim(),
    clientPhone: String(input.clientPhone ?? '').trim(),
    requestedServices: normalizeServiceRequests(input.requestedServices),
    invitedGuests: normalizeInvitedGuests(input.invitedGuests),
    speakers: (input.speakers || [])
      .filter((s) => s.name?.trim())
      .map((s) => ({
        name: s.name.trim(),
        role: String(s.role ?? '').trim(),
        company: String(s.company ?? '').trim(),
      })),
    agenda: (input.agenda || [])
      .filter((a) => a.time?.trim() || a.title?.trim())
      .map((a) => ({
        time: String(a.time ?? '').trim(),
        title: String(a.title ?? '').trim(),
        speaker: String(a.speaker ?? '').trim(),
      })),
    faqs: (input.faqs || [])
      .filter((f) => f.question?.trim() && f.answer?.trim())
      .map((f) => ({
        question: f.question.trim(),
        answer: f.answer.trim(),
      })),
    rules: String(input.rules ?? '').trim(),
    adminResponseNote: String(input.adminResponseNote ?? '').trim(),
    createdAt: nowIso,
  });

  try {
    await setDoc(doc(firestore, 'events', newId), sanitizeForFirestore(eventDoc));
    return eventDoc;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `events/${newId}`);
    throw err;
  }
}

export async function createOrganizerEventRequest(
  input: OrganizerEventRequestInput
): Promise<EventItem> {
  const { db: firestore } = requireFirebase();
  const newId = `evt-req-${Date.now()}`;
  const nowIso = new Date().toISOString();
  const parsedMaxSlots = Number(input.maxSlots);
  const safeClientName = String(input.clientName ?? '').trim() || 'Thành viên EventFlow';

  const safeBannerUrl = String(input.bannerUrl ?? '').trim();
  const safeGalleryImages = normalizeGalleryImages(input.galleryImages);
  assertEventMediaSizeSafe(safeBannerUrl, safeGalleryImages);
  const resolvedTiers = resolveTicketTiersForSave(input.ticketTiers);
  const pricing =
    resolvedTiers && resolvedTiers.length > 0
      ? normalizeEventPricing({}, resolvedTiers)
      : resolveStrictEventPricing(input.ticketType, input.ticketPrice);
  const computedMaxSlots =
    resolvedTiers && resolvedTiers.length > 0
      ? resolvedTiers.reduce((acc, t) => acc + t.maxSlots, 0)
      : Number.isFinite(parsedMaxSlots) && parsedMaxSlots > 0
      ? Math.round(parsedMaxSlots)
      : 60;

  const eventDoc: EventItem = sanitizeForFirestore({
    id: newId,
    title: String(input.title ?? '').trim(),
    description: String(input.description ?? '').trim(),
    bannerUrl: safeBannerUrl,
    galleryImages: safeGalleryImages,
    location: String(input.location ?? '').trim(),
    startTime: toSafeIsoDate(input.startTime, nowIso),
    endTime: toSafeIsoDate(input.endTime, nowIso),
    maxSlots: computedMaxSlots,
    registeredCount: 0,
    checkedInCount: 0,
    ticketType: pricing.ticketType,
    ticketPrice: pricing.ticketPrice,
    ...(resolvedTiers ? { ticketTiers: resolvedTiers } : {}),
    platformFeePercent: pricing.platformFeePercent,
    platformFeeAmount: pricing.platformFeeAmount,
    status: 'upcoming',
    planningStatus: 'pending_review',
    rejectionReason: '',
    isPublic: false,
    category: String(input.category || 'Hội thảo / Workshop'),
    organizer: String(input.organizerName ?? '').trim() || safeClientName,
    organizerVerified: false,
    featured: false,
    clientUserId: String(input.clientUserId ?? '').trim(),
    clientName: safeClientName,
    clientEmail: String(input.clientEmail ?? '').trim(),
    clientPhone: String(input.clientPhone ?? '').trim(),
    requestedServices: normalizeServiceRequests(input.requestedServices),
    invitedGuests: [],
    speakers: [],
    agenda: [
      { time: '08:30 - 09:00', title: 'Đón khách & Check-in QR', speaker: '' },
      { time: '09:00 - 11:30', title: 'Chương trình chính thức', speaker: '' },
    ],
    faqs: [],
    rules: 'Vui lòng mang theo mã QR xác nhận khi tham dự sự kiện.',
    adminResponseNote: '',
    createdAt: nowIso,
  });

  try {
    await setDoc(doc(firestore, 'events', newId), sanitizeForFirestore(eventDoc));
    return eventDoc;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `events/${newId}`);
    throw err;
  }
}

export async function updatePendingOrganizerEventRequest(
  eventId: string,
  clientUserId: string,
  input: OrganizerEventRequestInput
): Promise<void> {
  const { db: firestore } = requireFirebase();
  const eventRef = doc(firestore, 'events', eventId);
  const nowIso = new Date().toISOString();
  const parsedMaxSlots = Number(input.maxSlots);
  const safeClientName = String(input.clientName ?? '').trim() || 'Thành viên EventFlow';
  const safeBannerUrl = String(input.bannerUrl ?? '').trim();
  const safeGalleryImages = normalizeGalleryImages(input.galleryImages);
  assertEventMediaSizeSafe(safeBannerUrl, safeGalleryImages);
  const resolvedTiers = resolveTicketTiersForSave(input.ticketTiers);
  const pricing =
    resolvedTiers && resolvedTiers.length > 0
      ? normalizeEventPricing({}, resolvedTiers)
      : resolveStrictEventPricing(input.ticketType, input.ticketPrice);
  const computedMaxSlots =
    resolvedTiers && resolvedTiers.length > 0
      ? resolvedTiers.reduce((acc, t) => acc + t.maxSlots, 0)
      : Number.isFinite(parsedMaxSlots) && parsedMaxSlots > 0
      ? Math.round(parsedMaxSlots)
      : 60;

  try {
    const snap = await getDoc(eventRef);
    if (!snap.exists()) {
      throw new Error('Yêu cầu tổ chức sự kiện không tồn tại hoặc đã bị hủy.');
    }
    const current = snap.data() as EventItem;
    const ownerMatch =
      (current.clientUserId && current.clientUserId === clientUserId) ||
      (input.clientEmail &&
        current.clientEmail &&
        current.clientEmail.toLowerCase() === input.clientEmail.trim().toLowerCase());
    if (!ownerMatch) {
      throw new Error('Bạn không có quyền chỉnh sửa yêu cầu tổ chức này.');
    }
    const currentPlanning = current.planningStatus || 'pending_review';
    if (currentPlanning !== 'pending_review' && currentPlanning !== 'rejected') {
      throw new Error(
        'Yêu cầu này đã được Ban quản trị tiếp nhận xử lý nên không thể chỉnh sửa.'
      );
    }

    const updates = sanitizeForFirestore({
      title: String(input.title ?? '').trim(),
      description: String(input.description ?? '').trim(),
      bannerUrl: safeBannerUrl,
      galleryImages: safeGalleryImages,
      location: String(input.location ?? '').trim(),
      startTime: toSafeIsoDate(input.startTime, current.startTime || nowIso),
      endTime: toSafeIsoDate(input.endTime, current.endTime || nowIso),
      maxSlots: computedMaxSlots,
      ticketType: pricing.ticketType,
      ticketPrice: pricing.ticketPrice,
      ticketTiers: resolvedTiers ?? [],
      platformFeePercent: pricing.platformFeePercent,
      platformFeeAmount: pricing.platformFeeAmount,
      planningStatus: 'pending_review' as PlanningStatus,
      rejectionReason: '',
      category: String(input.category || 'Hội thảo / Workshop'),
      organizer: String(input.organizerName ?? '').trim() || safeClientName,
      clientName: safeClientName,
      clientPhone: String(input.clientPhone ?? '').trim(),
      requestedServices: normalizeServiceRequests(input.requestedServices),
      updatedAt: nowIso,
    });

    await updateDoc(eventRef, updates);
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('không tồn tại') ||
        err.message.includes('không có quyền') ||
        err.message.includes('tiếp nhận xử lý') ||
        err.message.includes('Giá vé') ||
        err.message.includes('Hạng vé') ||
        err.message.includes('dung lượng ảnh'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `events/${eventId}`);
  }
}

export async function cancelPendingOrganizerEventRequest(
  eventId: string,
  clientUserId: string,
  clientEmail?: string
): Promise<void> {
  const { db: firestore } = requireFirebase();
  const eventRef = doc(firestore, 'events', eventId);

  try {
    const snap = await getDoc(eventRef);
    if (!snap.exists()) {
      throw new Error('Yêu cầu tổ chức sự kiện không tồn tại hoặc đã bị hủy trước đó.');
    }
    const current = snap.data() as EventItem;
    const ownerMatch =
      (current.clientUserId && current.clientUserId === clientUserId) ||
      (clientEmail &&
        current.clientEmail &&
        current.clientEmail.toLowerCase() === clientEmail.trim().toLowerCase());
    if (!ownerMatch) {
      throw new Error('Bạn không có quyền hủy yêu cầu tổ chức này.');
    }
    if ((current.planningStatus || 'pending_review') !== 'pending_review') {
      throw new Error(
        'Yêu cầu này đã được Ban quản trị tiếp nhận xử lý nên không thể hủy trực tiếp.'
      );
    }

    await deleteDoc(eventRef);
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('không tồn tại') ||
        err.message.includes('không có quyền') ||
        err.message.includes('tiếp nhận xử lý'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.DELETE, `events/${eventId}`);
  }
}

export async function updateApprovedOrganizerEvent(
  eventId: string,
  currentUser: Pick<AppUser, 'uid' | 'email'>,
  input: OrganizerApprovedEventUpdateInput
): Promise<void> {
  const { db: firestore } = requireFirebase();
  const eventRef = doc(firestore, 'events', eventId);
  const nowIso = new Date().toISOString();
  const safeTitle = String(input.title ?? '').trim();
  const safeDescription = String(input.description ?? '').trim();
  const safeLocation = String(input.location ?? '').trim();
  const safeBannerUrl = String(input.bannerUrl ?? '').trim();
  const parsedMaxSlots = Number(input.maxSlots);

  if (!safeTitle || !safeDescription || !safeLocation) {
    throw new Error('Vui lòng nhập đầy đủ Tên sự kiện, Địa điểm và Mô tả.');
  }

  const startMs = new Date(input.startTime).getTime();
  const endMs = new Date(input.endTime).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    throw new Error('Thời gian kết thúc phải sau thời gian bắt đầu sự kiện.');
  }

  if (!Number.isFinite(parsedMaxSlots) || parsedMaxSlots < 1) {
    throw new Error('Quy mô số lượng vé phải lớn hơn 0.');
  }

  assertEventMediaSizeSafe(safeBannerUrl, []);

  try {
    const snap = await getDoc(eventRef);
    if (!snap.exists()) {
      throw new Error('Sự kiện không tồn tại hoặc đã bị xóa.');
    }
    const current = normalizeEventDoc(snap.id, snap.data() as Record<string, unknown>);
    if (!isEventOwnedByUser(current, currentUser)) {
      throw new Error('Bạn không có quyền chỉnh sửa sự kiện này.');
    }
    if (!isApprovedOrganizerEvent(current)) {
      throw new Error('Sự kiện chưa được Ban quản trị duyệt/xác nhận nên chưa thể vận hành.');
    }

    const roundedMaxSlots = Math.round(parsedMaxSlots);
    const currentRegistered = Math.max(0, Number(current.registeredCount || 0));
    if (roundedMaxSlots < currentRegistered) {
      throw new Error(
        `Không thể giảm quy mô xuống dưới số vé đã đăng ký hiện tại (${currentRegistered} vé).`
      );
    }

    const allowedStatuses = new Set(['ongoing', 'upcoming', 'paused', 'completed']);
    const nextStatus = allowedStatuses.has(input.status) ? input.status : current.status;

    let resolvedTiers: TicketTier[] | undefined;
    let clearTiers = false;
    if (input.ticketTiers !== undefined) {
      if (input.ticketTiers.length > 0) {
        resolvedTiers = resolveTicketTiersForSave(input.ticketTiers, current.ticketTiers);
      } else {
        clearTiers = true;
      }
    }

    const finalMaxSlots =
      resolvedTiers && resolvedTiers.length > 0
        ? resolvedTiers.reduce((acc, t) => acc + t.maxSlots, 0)
        : roundedMaxSlots;
    const nextPricing =
      resolvedTiers && resolvedTiers.length > 0
        ? normalizeEventPricing({}, resolvedTiers)
        : null;

    const updates = sanitizeForFirestore({
      title: safeTitle,
      description: safeDescription,
      bannerUrl: safeBannerUrl,
      location: safeLocation,
      startTime: toSafeIsoDate(input.startTime, current.startTime || nowIso),
      endTime: toSafeIsoDate(input.endTime, current.endTime || nowIso),
      maxSlots: finalMaxSlots,
      ...(resolvedTiers ? { ticketTiers: resolvedTiers } : clearTiers ? { ticketTiers: [] } : {}),
      ...(nextPricing
        ? {
            ticketType: nextPricing.ticketType,
            ticketPrice: nextPricing.ticketPrice,
            platformFeePercent: nextPricing.platformFeePercent,
            platformFeeAmount: nextPricing.platformFeeAmount,
          }
        : {}),
      status: nextStatus,
      ...(input.isPublic !== undefined ? { isPublic: Boolean(input.isPublic) } : {}),
      updatedAt: nowIso,
    });

    await updateDoc(eventRef, updates);
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('không tồn tại') ||
        err.message.includes('không có quyền') ||
        err.message.includes('chưa được Ban quản trị') ||
        err.message.includes('Không thể giảm') ||
        err.message.includes('Hạng vé') ||
        err.message.includes('Vui lòng') ||
        err.message.includes('Thời gian') ||
        err.message.includes('Quy mô') ||
        err.message.includes('dung lượng ảnh'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `events/${eventId}`);
  }
}

export async function duplicateEvent(source: EventItem): Promise<EventItem> {
  return createEvent({
    title: `${source.title} (Bản sao)`,
    description: source.description,
    bannerUrl: source.bannerUrl,
    galleryImages: source.galleryImages || [],
    location: source.location,
    startTime: source.startTime,
    endTime: source.endTime,
    maxSlots: source.maxSlots,
    ticketType: source.ticketType || 'free',
    ticketPrice: source.ticketPrice || 0,
    ...(source.ticketTiers && source.ticketTiers.length > 0
      ? {
          ticketTiers: source.ticketTiers.map((t) => ({
            ...t,
            soldCount: 0,
          })),
        }
      : {}),
    platformFeePercent: source.platformFeePercent,
    platformFeeAmount: source.platformFeeAmount,
    status: 'upcoming',
    planningStatus: 'planning',
    isPublic: false,
    category: source.category,
    organizer: source.organizer,
    organizerVerified: source.organizerVerified,
    featured: false,
    requestedServices: source.requestedServices.map((s) => ({
      ...s,
      id: `srv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      status: 'pending',
    })),
    invitedGuests: [],
    speakers: source.speakers,
    agenda: source.agenda,
    faqs: source.faqs || [],
    rules: source.rules,
  });
}

export async function updateEvent(id: string, input: Partial<EventFormInput>): Promise<void> {
  const { db: firestore } = requireFirebase();
  const safeGallery =
    input.galleryImages !== undefined
      ? normalizeGalleryImages(input.galleryImages)
      : undefined;
  if (input.bannerUrl !== undefined || safeGallery !== undefined) {
    assertEventMediaSizeSafe(
      String(input.bannerUrl ?? ''),
      safeGallery ?? []
    );
  }

  let resolvedTiers: TicketTier[] | undefined;
  let clearTiers = false;
  if (input.ticketTiers !== undefined) {
    if (input.ticketTiers.length > 0) {
      const existingSnap = await getDoc(doc(firestore, 'events', id));
      const existingData = existingSnap.exists() ? (existingSnap.data() as EventItem) : undefined;
      resolvedTiers = resolveTicketTiersForSave(input.ticketTiers, existingData?.ticketTiers);
    } else {
      clearTiers = true;
    }
  }

  const hasPricingUpdate =
    Boolean(resolvedTiers && resolvedTiers.length > 0) ||
    input.ticketType !== undefined ||
    input.ticketPrice !== undefined;
  const pricing = hasPricingUpdate
    ? resolvedTiers && resolvedTiers.length > 0
      ? normalizeEventPricing({}, resolvedTiers)
      : resolveStrictEventPricing(input.ticketType, input.ticketPrice)
    : null;

  const computedMaxSlots =
    resolvedTiers && resolvedTiers.length > 0
      ? resolvedTiers.reduce((acc, t) => acc + t.maxSlots, 0)
      : input.maxSlots !== undefined
      ? Number(input.maxSlots) || 50
      : undefined;

  const updates = sanitizeForFirestore<Record<string, unknown>>({
    ...(input.title !== undefined ? { title: input.title.trim() } : {}),
    ...(input.description !== undefined ? { description: input.description.trim() } : {}),
    ...(input.bannerUrl !== undefined ? { bannerUrl: input.bannerUrl.trim() } : {}),
    ...(safeGallery !== undefined ? { galleryImages: safeGallery } : {}),
    ...(input.location !== undefined ? { location: input.location.trim() } : {}),
    ...(input.startTime !== undefined ? { startTime: toSafeIsoDate(input.startTime) } : {}),
    ...(input.endTime !== undefined ? { endTime: toSafeIsoDate(input.endTime) } : {}),
    ...(computedMaxSlots !== undefined ? { maxSlots: computedMaxSlots } : {}),
    ...(resolvedTiers ? { ticketTiers: resolvedTiers } : clearTiers ? { ticketTiers: [] } : {}),
    ...(pricing
      ? {
          ticketType: pricing.ticketType,
          ticketPrice: pricing.ticketPrice,
          platformFeePercent: pricing.platformFeePercent,
          platformFeeAmount: pricing.platformFeeAmount,
        }
      : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
    ...(input.planningStatus !== undefined ? { planningStatus: input.planningStatus } : {}),
    ...(input.rejectionReason !== undefined ? { rejectionReason: input.rejectionReason.trim() } : {}),
    ...(input.isPublic !== undefined ? { isPublic: input.isPublic } : {}),
    ...(input.category !== undefined ? { category: input.category } : {}),
    ...(input.organizer !== undefined ? { organizer: input.organizer.trim() } : {}),
    ...(input.organizerVerified !== undefined
      ? { organizerVerified: input.organizerVerified }
      : {}),
    ...(input.featured !== undefined ? { featured: input.featured } : {}),
    ...(input.requestedServices !== undefined
      ? { requestedServices: normalizeServiceRequests(input.requestedServices) }
      : {}),
    ...(input.invitedGuests !== undefined
      ? { invitedGuests: normalizeInvitedGuests(input.invitedGuests) }
      : {}),
    ...(input.speakers !== undefined
      ? {
          speakers: input.speakers
            .filter((s) => s.name?.trim())
            .map((s) => ({
              name: s.name.trim(),
              role: String(s.role ?? '').trim(),
              company: String(s.company ?? '').trim(),
            })),
        }
      : {}),
    ...(input.agenda !== undefined
      ? {
          agenda: input.agenda
            .filter((a) => a.time?.trim() || a.title?.trim())
            .map((a) => ({
              time: String(a.time ?? '').trim(),
              title: String(a.title ?? '').trim(),
              speaker: String(a.speaker ?? '').trim(),
            })),
        }
      : {}),
    ...(input.faqs !== undefined
      ? {
          faqs: input.faqs
            .filter((f) => f.question?.trim() && f.answer?.trim())
            .map((f) => ({
              question: f.question.trim(),
              answer: f.answer.trim(),
            })),
        }
      : {}),
    ...(input.rules !== undefined ? { rules: input.rules.trim() } : {}),
    ...(input.adminResponseNote !== undefined
      ? { adminResponseNote: input.adminResponseNote.trim() }
      : {}),
    updatedAt: new Date().toISOString(),
  });

  try {
    await updateDoc(doc(firestore, 'events', id), sanitizeForFirestore(updates));
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `events/${id}`);
  }
}

export async function updateEventServices(
  eventId: string,
  requestedServices: EventServiceRequest[]
): Promise<void> {
  const { db: firestore } = requireFirebase();
  const safeServices = sanitizeForFirestore(normalizeServiceRequests(requestedServices));
  try {
    await updateDoc(doc(firestore, 'events', eventId), {
      requestedServices: safeServices,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `events/${eventId}`);
  }
}

export async function updateEventInvitedGuests(
  eventId: string,
  invitedGuests: EventGuest[]
): Promise<void> {
  const { db: firestore } = requireFirebase();
  const safeGuests = sanitizeForFirestore(normalizeInvitedGuests(invitedGuests));
  try {
    await updateDoc(doc(firestore, 'events', eventId), {
      invitedGuests: safeGuests,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `events/${eventId}`);
  }
}

export async function deleteEvent(id: string): Promise<void> {
  const { db: firestore } = requireFirebase();
  try {
    await deleteDoc(doc(firestore, 'events', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `events/${id}`);
  }
}

export async function createRegistration(input: RegistrationInput): Promise<RegistrationItem> {
  const { db: firestore } = requireFirebase();
  const newId = `reg-${Date.now()}`;
  const ticketCode = generateTicketCode();
  const nowIso = new Date().toISOString();
  const requestedQty = Number(input.ticketQuantity ?? 1);
  const safeQuantity =
    Number.isFinite(requestedQty) && requestedQty >= 1
      ? Math.min(10, Math.round(requestedQty))
      : 1;

  let createdRegDoc: RegistrationItem | null = null;

  try {
    const dupSnap = await getDocs(
      query(collection(firestore, 'registrations'), where('userId', '==', input.userId))
    );
    const alreadyRegistered = dupSnap.docs.some((d) => {
      const data = d.data() as RegistrationItem;
      return data.eventId === input.eventId && data.status !== 'cancelled';
    });
    if (alreadyRegistered) {
      throw new Error(
        'Bạn đã đăng ký sự kiện này trước đó rồi. Vui lòng kiểm tra mục Sự kiện đã đăng ký.'
      );
    }

    await runTransaction(firestore, async (transaction) => {
      const eventRef = doc(firestore, 'events', input.eventId);
      const eventSnap = await transaction.get(eventRef);
      if (!eventSnap.exists()) {
        throw new Error('Sự kiện không tồn tại hoặc đã bị xóa.');
      }
      const evData = eventSnap.data() as Record<string, unknown>;
      const status = evData.status as EventStatus;
      if (status === 'cancelled' || status === 'completed' || status === 'paused') {
        throw new Error('Sự kiện này hiện đang tạm đóng hoặc đã kết thúc đăng ký.');
      }

      const rawTiers = normalizeTicketTiers(evData.ticketTiers);
      let selectedTier: TicketTier | undefined;
      let updatedTiers: TicketTier[] | undefined;

      if (rawTiers.length > 0) {
        selectedTier = input.ticketTierId
          ? rawTiers.find((t) => t.id === input.ticketTierId)
          : rawTiers.find((t) => t.soldCount < t.maxSlots && isTierWithinSaleWindow(t).active) || rawTiers[0];

        if (!selectedTier) {
          throw new Error('Hạng vé bạn chọn không tồn tại hoặc đã ngừng phát hành.');
        }
        const saleWindow = isTierWithinSaleWindow(selectedTier);
        if (!saleWindow.active) {
          throw new Error(
            saleWindow.state === 'upcoming'
              ? `Hạng vé "${selectedTier.name}" chưa đến thời gian mở bán.`
              : `Hạng vé "${selectedTier.name}" đã kết thúc thời gian mở bán.`
          );
        }
        const tierRemaining = Math.max(0, selectedTier.maxSlots - selectedTier.soldCount);
        if (tierRemaining <= 0) {
          throw new Error(`Hạng vé "${selectedTier.name}" đã hết vé.`);
        }
        if (safeQuantity > tierRemaining) {
          throw new Error(
            `Hạng vé "${selectedTier.name}" chỉ còn ${tierRemaining} vé. Vui lòng giảm số lượng.`
          );
        }
        updatedTiers = rawTiers.map((t) =>
          t.id === selectedTier?.id ? { ...t, soldCount: t.soldCount + safeQuantity } : t
        );
      }

      const currentRegistered = Number(evData.registeredCount || 0);
      const maxSlots =
        rawTiers.length > 0
          ? rawTiers.reduce((acc, t) => acc + t.maxSlots, 0)
          : Number(evData.maxSlots || 0);
      if (currentRegistered >= maxSlots) {
        throw new Error('Rất tiếc, sự kiện đã hết chỗ trống.');
      }
      if (currentRegistered + safeQuantity > maxSlots) {
        const avail = Math.max(0, maxSlots - currentRegistered);
        throw new Error(
          `Số vé còn lại không đủ (${avail} vé). Vui lòng giảm số lượng vé cần đặt.`
        );
      }

      const pricing = normalizeEventPricing(evData, rawTiers);
      const unitPrice = selectedTier
        ? selectedTier.price
        : pricing.ticketType === 'paid' && pricing.ticketPrice > 0
        ? pricing.ticketPrice
        : 0;
      const isPaid = unitPrice > 0;
      const effectiveTicketType: TicketType = isPaid ? 'paid' : 'free';
      if (isPaid && !input.paymentConfirmed) {
        throw new Error(
          'Sự kiện có phí yêu cầu hoàn tất xác nhận thanh toán trước khi phát hành vé QR.'
        );
      }

      const totalAmount = unitPrice * safeQuantity;
      const paymentStatus: PaymentStatus = isPaid ? 'paid' : 'free';
      const paymentMethod = isPaid
        ? String(input.paymentMethod ?? '').trim() || 'Chuyển khoản QR (VietQR)'
        : 'Miễn phí';
      const transactionRef = isPaid
        ? String(input.transactionRef ?? '').trim() || generatePaymentReference()
        : '';

      const regDoc: RegistrationItem = sanitizeForFirestore({
        id: newId,
        eventId: String(input.eventId ?? '').trim(),
        eventTitle: String(input.eventTitle || evData.title || '').trim(),
        userId: String(input.userId ?? '').trim(),
        guestName: String(input.guestName ?? '').trim(),
        guestEmail: String(input.guestEmail ?? '').trim(),
        guestPhone: String(input.guestPhone ?? '').trim(),
        note: String(input.note ?? '').trim(),
        ticketCode,
        ticketQuantity: safeQuantity,
        ticketType: effectiveTicketType,
        ticketTierId: selectedTier?.id || input.ticketTierId || 'standard',
        ticketTierName:
          selectedTier?.name ||
          input.ticketTierName ||
          (isPaid ? 'Vé tiêu chuẩn' : 'Vé miễn phí'),
        unitPrice,
        totalAmount,
        paymentStatus,
        paymentMethod,
        transactionRef,
        paidAt: isPaid ? nowIso : null,
        status: 'confirmed',
        registeredAt: nowIso,
        checkedInAt: null,
        cancelledAt: null,
      });

      createdRegDoc = regDoc;
      transaction.update(
        eventRef,
        sanitizeForFirestore({
          registeredCount: currentRegistered + safeQuantity,
          ...(updatedTiers ? { ticketTiers: updatedTiers } : {}),
        })
      );
      transaction.set(doc(firestore, 'registrations', newId), regDoc);
      transaction.set(doc(firestore, 'tickets', newId), regDoc);
    });

    if (!createdRegDoc) {
      throw new Error('Không thể khởi tạo dữ liệu vé đăng ký.');
    }

    // Mark user's waitlist entry as converted if they registered from waitlist
    try {
      const waitlistSnap = await getDocs(
        query(collection(firestore, 'waitlist'), where('userId', '==', input.userId))
      );
      const matching = waitlistSnap.docs.filter((d) => {
        const w = d.data() as WaitlistEntry;
        return w.eventId === input.eventId && (w.status === 'waiting' || w.status === 'notified');
      });
      await Promise.all(
        matching.map((d) =>
          updateDoc(doc(firestore, 'waitlist', d.id), {
            status: 'converted',
          })
        )
      );
    } catch {
      // Non-fatal if waitlist conversion fails
    }

    return createdRegDoc;
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('đã đăng ký') ||
        err.message.includes('hết chỗ') ||
        err.message.includes('hết vé') ||
        err.message.includes('Hạng vé') ||
        err.message.includes('Số vé còn lại') ||
        err.message.includes('tạm đóng') ||
        err.message.includes('không tồn tại') ||
        err.message.includes('thanh toán'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, `registrations/${newId}`);
    throw err;
  }
}

async function promoteNextWaitlistUser(eventId: string, eventTitle: string): Promise<void> {
  const { db: firestore } = requireFirebase();
  try {
    const snap = await getDocs(
      query(collection(firestore, 'waitlist'), where('eventId', '==', eventId))
    );
    const waitingList = snap.docs
      .map((d) => ({ ...(d.data() as WaitlistEntry), id: d.id }))
      .filter((w) => w.status === 'waiting')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    const firstWaiting = waitingList[0];
    if (!firstWaiting) return;

    const nowIso = new Date().toISOString();
    await updateDoc(doc(firestore, 'waitlist', firstWaiting.id), {
      status: 'notified',
      notifiedAt: nowIso,
    });

    const notifId = `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const notif: UserNotification = sanitizeForFirestore({
      id: notifId,
      userId: firstWaiting.userId,
      eventId,
      eventTitle: eventTitle || firstWaiting.eventTitle,
      type: 'waitlist_spot_available',
      title: 'Có vé trống từ danh sách chờ!',
      message: `Sự kiện "${eventTitle || firstWaiting.eventTitle}" vừa có vé trống do người khác hủy vé. Bạn là người đầu tiên trong hàng chờ — hãy đặt vé ngay!`,
      read: false,
      createdAt: nowIso,
    });
    await setDoc(doc(firestore, 'notifications', notifId), notif);
  } catch {
    // Non-fatal if waitlist query/notification fails due to permissions
  }
}

export async function updateRegistrationStatus(
  registration: RegistrationItem,
  nextStatus: RegistrationStatus,
  actor?: { uid?: string; name?: string; email?: string; reason?: string }
): Promise<void> {
  const { db: firestore } = requireFirebase();
  const nowIso = new Date().toISOString();
  let transitionedToCancelled = false;

  try {
    await runTransaction(firestore, async (transaction) => {
      const regRef = doc(firestore, 'registrations', registration.id);
      const ticketRef = doc(firestore, 'tickets', registration.id);
      const eventRef = doc(firestore, 'events', registration.eventId);

      const regSnap = await transaction.get(regRef);
      const freshReg = regSnap.exists()
        ? normalizeRegistrationDoc(regSnap.id, regSnap.data() as Record<string, unknown>)
        : registration;

      const ticketQty = Math.max(1, Number(freshReg.ticketQuantity ?? 1));
      const wasActive = freshReg.status !== 'cancelled';
      const willBeActive = nextStatus !== 'cancelled';
      const regDelta = wasActive === willBeActive ? 0 : willBeActive ? ticketQty : -ticketQty;
      transitionedToCancelled = wasActive && nextStatus === 'cancelled';

      const wasCheckedIn = isRegistrationCheckedIn(freshReg.status);
      const willBeCheckedIn = isRegistrationCheckedIn(nextStatus);
      const checkInDelta = wasCheckedIn === willBeCheckedIn ? 0 : willBeCheckedIn ? 1 : -1;

      const checkedInAt = willBeCheckedIn
        ? freshReg.checkedInAt || nowIso
        : nextStatus === 'cancelled'
        ? null
        : freshReg.checkedInAt ?? null;

      const isPaidOrder =
        freshReg.ticketType === 'paid' || Number(freshReg.totalAmount ?? 0) > 0;
      const nextPaymentStatus: PaymentStatus | undefined = isPaidOrder
        ? nextStatus === 'cancelled'
          ? 'refunded'
          : 'paid'
        : freshReg.paymentStatus;

      const eventUpdates: Record<string, unknown> = {};
      if (regDelta !== 0 || checkInDelta !== 0) {
        const eventSnap = await transaction.get(eventRef);
        if (eventSnap.exists()) {
          const evData = eventSnap.data() as Record<string, unknown>;
          if (regDelta !== 0) {
            eventUpdates.registeredCount = Math.max(
              0,
              Number(evData.registeredCount || 0) + regDelta
            );
            const rawTiers = normalizeTicketTiers(evData.ticketTiers);
            if (rawTiers.length > 0 && freshReg.ticketTierId) {
              eventUpdates.ticketTiers = rawTiers.map((t) =>
                t.id === freshReg.ticketTierId
                  ? { ...t, soldCount: Math.max(0, t.soldCount + regDelta) }
                  : t
              );
            }
          }
          if (checkInDelta !== 0) {
            eventUpdates.checkedInCount = Math.max(
              0,
              Number(evData.checkedInCount || 0) + checkInDelta
            );
          }
        }
      }

      const regUpdates = sanitizeForFirestore({
        status: nextStatus,
        checkedInAt,
        ...(nextStatus === 'cancelled'
          ? {
              cancelledAt: nowIso,
              cancelledBy: actor?.uid || freshReg.userId,
            }
          : {
              cancelledAt: null,
            }),
        ...(nextPaymentStatus ? { paymentStatus: nextPaymentStatus } : {}),
      });

      transaction.update(regRef, regUpdates);
      transaction.set(
        ticketRef,
        sanitizeForFirestore({
          ...freshReg,
          ...regUpdates,
        }),
        { merge: true }
      );

      if (Object.keys(eventUpdates).length > 0) {
        transaction.update(eventRef, sanitizeForFirestore(eventUpdates));
      }
    });

    if (transitionedToCancelled) {
      await promoteNextWaitlistUser(registration.eventId, registration.eventTitle);
      if (actor?.uid) {
        await createAuditLog({
          actorUid: actor.uid,
          actorName: actor.name || 'Quản trị viên',
          actorEmail: actor.email || '',
          action: 'cancel_ticket',
          targetType: 'registration',
          targetId: registration.id,
          targetTitle: `${registration.ticketCode} · ${registration.guestName} (${registration.eventTitle})`,
          reason: actor.reason || 'Hủy vé và hoàn trả số lượng vé vào sự kiện',
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `registrations/${registration.id}`);
  }
}

export async function checkInByTicketCode(
  ticketCodeInput: string,
  registrations: RegistrationItem[]
): Promise<RegistrationItem> {
  const code = ticketCodeInput.trim().toUpperCase();
  if (!code) {
    throw new Error('Vui lòng nhập hoặc quét mã vé hợp lệ.');
  }
  const found = registrations.find(
    (r) => r.ticketCode.toUpperCase() === code || r.id.toUpperCase() === code
  );
  if (!found) {
    throw new Error(`Không tìm thấy mã xác nhận "${code}" trong sự kiện này.`);
  }
  if (found.status === 'cancelled') {
    throw new Error(`Mã ${found.ticketCode} (${found.guestName}) đã bị hủy trước đó.`);
  }
  if (isRegistrationCheckedIn(found.status, found.checkedInAt)) {
    throw new Error(`Mã ${found.ticketCode} (${found.guestName}) đã được check-in rồi.`);
  }

  await updateRegistrationStatus(found, 'checked_in');
  return {
    ...found,
    status: 'checked_in',
    checkedInAt: new Date().toISOString(),
  };
}

export function parseScannedQrInput(rawInput: string): {
  code: string;
  eventId?: string;
} {
  const trimmed = String(rawInput ?? '').trim();
  if (!trimmed) {
    return { code: '' };
  }
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as { ticketCode?: unknown; eventId?: unknown };
      if (parsed && typeof parsed === 'object') {
        const code = String(parsed.ticketCode ?? '')
          .trim()
          .toUpperCase();
        const eventId = parsed.eventId ? String(parsed.eventId).trim() : undefined;
        if (code) {
          return { code, eventId };
        }
      }
    } catch {
      // Fall back to treating rawInput as a plain ticket code
    }
  }
  return { code: trimmed.toUpperCase() };
}

export async function organizerCheckInByTicketCode(params: {
  event: EventItem;
  currentUser: Pick<AppUser, 'uid' | 'email'>;
  rawCodeInput: string;
  eventRegistrations: RegistrationItem[];
  allEvents?: EventItem[];
}): Promise<OrganizerCheckInResult> {
  const { event, currentUser, rawCodeInput, eventRegistrations, allEvents = [] } = params;
  const nowIso = new Date().toISOString();

  if (!isEventOwnedByUser(event, currentUser) || !isApprovedOrganizerEvent(event)) {
    throw new Error(
      'Bạn chỉ có thể check-in cho các sự kiện do chính mình tạo và đã được Admin duyệt.'
    );
  }

  const parsed = parseScannedQrInput(rawCodeInput);
  if (!parsed.code) {
    return {
      outcome: 'invalid',
      code: '',
      message: 'Vui lòng nhập hoặc quét mã vé hợp lệ (ví dụ: EF-XXXX-XXXX).',
      timestamp: nowIso,
    };
  }

  if (parsed.eventId && parsed.eventId !== event.id) {
    const otherEv = allEvents.find((e) => e.id === parsed.eventId);
    const otherTitle = otherEv?.title || `Sự kiện #${parsed.eventId.slice(0, 6)}`;
    return {
      outcome: 'wrong_event',
      code: parsed.code,
      otherEventTitle: otherTitle,
      message: `Vé ${parsed.code} thuộc về sự kiện "${otherTitle}", không hợp lệ cho sự kiện "${event.title}".`,
      timestamp: nowIso,
    };
  }

  let found = eventRegistrations.find(
    (r) => r.ticketCode.toUpperCase() === parsed.code || r.id.toUpperCase() === parsed.code
  );

  // Also check live Firestore directly in case local state hasn't received the latest registration yet
  if (!found) {
    try {
      const { db: firestore } = requireFirebase();
      const qSameEvent = query(
        collection(firestore, 'registrations'),
        where('eventId', '==', event.id),
        where('ticketCode', '==', parsed.code)
      );
      const snap = await getDocs(qSameEvent);
      if (!snap.empty) {
        const docSnap = snap.docs[0];
        found = normalizeRegistrationDoc(docSnap.id, docSnap.data() as Record<string, unknown>);
      }
    } catch {
      // Ignore query errors and continue checking local/cross-event fallback
    }
  }

  if (found) {
    if (found.eventId !== event.id) {
      const otherEv = allEvents.find((e) => e.id === found?.eventId);
      const otherTitle = otherEv?.title || found.eventTitle || 'sự kiện khác';
      return {
        outcome: 'wrong_event',
        code: found.ticketCode,
        registration: found,
        otherEventTitle: otherTitle,
        message: `Vé ${found.ticketCode} thuộc về sự kiện "${otherTitle}", không hợp lệ cho sự kiện này.`,
        timestamp: nowIso,
      };
    }

    if (found.status === 'cancelled') {
      return {
        outcome: 'cancelled',
        code: found.ticketCode,
        registration: found,
        message: `Vé ${found.ticketCode} (${found.guestName}) đã bị hủy trước đó và không còn hiệu lực.`,
        timestamp: nowIso,
      };
    }

    if (isRegistrationCheckedIn(found.status, found.checkedInAt)) {
      return {
        outcome: 'already_checked_in',
        code: found.ticketCode,
        registration: found,
        message: `Vé ${found.ticketCode} (${found.guestName}) đã được check-in trước đó.`,
        timestamp: nowIso,
      };
    }

    await updateRegistrationStatus(found, 'checked_in');
    const updatedReg: RegistrationItem = {
      ...found,
      status: 'checked_in',
      checkedInAt: nowIso,
    };
    return {
      outcome: 'success',
      code: updatedReg.ticketCode,
      registration: updatedReg,
      message: `Check-in thành công cho ${updatedReg.guestName} (${updatedReg.ticketCode}).`,
      timestamp: nowIso,
    };
  }

  // Check if ticketCode exists in another event to give a precise "sai sự kiện" response
  try {
    const { db: firestore } = requireFirebase();
    const qOther = query(
      collection(firestore, 'registrations'),
      where('ticketCode', '==', parsed.code)
    );
    const otherSnap = await getDocs(qOther);
    if (!otherSnap.empty) {
      const otherReg = normalizeRegistrationDoc(
        otherSnap.docs[0].id,
        otherSnap.docs[0].data() as Record<string, unknown>
      );
      const otherEv = allEvents.find((e) => e.id === otherReg.eventId);
      const otherTitle = otherEv?.title || otherReg.eventTitle || 'sự kiện khác';
      return {
        outcome: 'wrong_event',
        code: otherReg.ticketCode,
        registration: otherReg,
        otherEventTitle: otherTitle,
        message: `Vé ${otherReg.ticketCode} thuộc về sự kiện "${otherTitle}", không hợp lệ cho sự kiện "${event.title}".`,
        timestamp: nowIso,
      };
    }
  } catch {
    // Rules may restrict reading cross-event registrations; fall back safely to not_found
  }

  return {
    outcome: 'not_found',
    code: parsed.code,
    message: `Không tìm thấy mã vé "${parsed.code}" trong danh sách của sự kiện "${event.title}".`,
    timestamp: nowIso,
  };
}

export async function submitFeedback(params: {
  eventId: string;
  eventTitle: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
}): Promise<FeedbackItem> {
  const { db: firestore } = requireFirebase();
  const fbId = `fb-${params.eventId}-${params.userId}`;

  // Verify the user has actually checked into the event before accepting feedback
  const regSnap = await getDocs(
    query(collection(firestore, 'registrations'), where('userId', '==', params.userId))
  );
  const hasCheckedIn = regSnap.docs.some((d) => {
    const r = d.data() as Partial<RegistrationItem>;
    return (
      r.eventId === params.eventId &&
      isRegistrationCheckedIn(r.status, r.checkedInAt)
    );
  });
  if (!hasCheckedIn) {
    throw new Error(
      'Chỉ tài khoản đã check-in tham gia sự kiện thành công mới có thể gửi đánh giá.'
    );
  }

  const feedback: FeedbackItem = sanitizeForFirestore({
    id: fbId,
    eventId: params.eventId,
    eventTitle: params.eventTitle,
    userId: params.userId,
    userName: params.userName,
    rating: Math.min(5, Math.max(1, Math.round(params.rating))),
    comment: String(params.comment ?? '').trim(),
    createdAt: new Date().toISOString(),
  });

  try {
    await setDoc(doc(firestore, 'feedbacks', fbId), feedback);
    return feedback;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `feedbacks/${fbId}`);
    throw err;
  }
}

function normalizeContactInquiryDoc(
  id: string,
  raw: Record<string, unknown>
): ContactInquiry {
  const rawContact = String(raw.contactInfo ?? '').trim();
  const rawEmail = String(raw.email ?? '').trim();
  const rawPhone = String(raw.phone ?? '').trim();

  const inferredEmail =
    rawEmail || (rawContact.includes('@') ? rawContact : '');
  const inferredPhone =
    rawPhone || (!rawContact.includes('@') ? rawContact : '');
  const combinedContact =
    rawContact || [inferredPhone, inferredEmail].filter(Boolean).join(' · ');

  return {
    id,
    fullName: String(raw.fullName ?? '').trim(),
    email: inferredEmail,
    phone: inferredPhone,
    contactInfo: combinedContact,
    topic: String(raw.topic ?? '').trim() || 'Tư vấn tổ chức sự kiện / Dã ngoại',
    message: String(raw.message ?? '').trim(),
    status: (raw.status as ContactInquiryStatus) || 'new',
    userId: String(raw.userId ?? '').trim(),
    createdAt: String(raw.createdAt ?? new Date().toISOString()),
  };
}

export async function createContactInquiry(
  input: ContactInquiryInput
): Promise<ContactInquiry> {
  const { db: firestore } = requireFirebase();
  const inquiryId = `inq-${Date.now()}`;
  const cleanEmail = String(input.email ?? '').trim();
  const cleanPhone = String(input.phone ?? '').trim();
  const combinedContact =
    String(input.contactInfo ?? '').trim() ||
    [cleanPhone, cleanEmail].filter(Boolean).join(' · ');

  const docData: ContactInquiry = sanitizeForFirestore({
    id: inquiryId,
    fullName: String(input.fullName ?? '').trim(),
    email: cleanEmail,
    phone: cleanPhone,
    contactInfo: combinedContact,
    topic:
      String(input.topic ?? '').trim() ||
      'Tư vấn tổ chức sự kiện / Dã ngoại',
    message: String(input.message ?? '').trim(),
    status: 'new',
    userId: String(input.userId ?? '').trim(),
    createdAt: new Date().toISOString(),
  });

  try {
    await setDoc(doc(firestore, 'contact_inquiries', inquiryId), docData);
    return docData;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `contact_inquiries/${inquiryId}`);
    throw err;
  }
}

export function subscribeContactInquiries(
  callback: (inquiries: ContactInquiry[]) => void,
  onPermissionError?: (msg: string) => void
): () => void {
  const { db: firestore } = requireFirebase();
  const q = query(collection(firestore, 'contact_inquiries'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) =>
        normalizeContactInquiryDoc(d.id, d.data() as Record<string, unknown>)
      );
      callback(list);
    },
    (err) => {
      onPermissionError?.(
        err instanceof Error ? err.message : 'Không đủ quyền đọc collection contact_inquiries.'
      );
      callback([]);
    }
  );
}

export async function updateContactInquiryStatus(
  id: string,
  status: ContactInquiryStatus
): Promise<void> {
  const { db: firestore } = requireFirebase();
  try {
    await updateDoc(
      doc(firestore, 'contact_inquiries', id),
      sanitizeForFirestore({ status })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `contact_inquiries/${id}`);
  }
}

// =========================================================================
// WAITLIST, NOTIFICATIONS & AUDIT LOGS
// =========================================================================

export function subscribeUserWaitlist(
  userId: string,
  callback: (entries: WaitlistEntry[]) => void
): () => void {
  const { db: firestore } = requireFirebase();
  const q = query(collection(firestore, 'waitlist'), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => ({ ...(d.data() as WaitlistEntry), id: d.id }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callback(list);
    },
    () => callback([])
  );
}

export async function joinEventWaitlist(params: {
  event: EventItem;
  user: AppUser;
  ticketTierId?: string;
  ticketTierName?: string;
}): Promise<WaitlistEntry> {
  const { db: firestore } = requireFirebase();
  const { event, user, ticketTierId, ticketTierName } = params;

  const existingSnap = await getDocs(
    query(collection(firestore, 'waitlist'), where('userId', '==', user.uid))
  );
  const activeExisting = existingSnap.docs.find((d) => {
    const w = d.data() as WaitlistEntry;
    return w.eventId === event.id && (w.status === 'waiting' || w.status === 'notified');
  });
  if (activeExisting) {
    throw new Error('Bạn đã có tên trong danh sách chờ của sự kiện này rồi.');
  }

  const nowIso = new Date().toISOString();
  const entryId = `wl-${Date.now()}-${user.uid.slice(0, 6)}`;
  const entry: WaitlistEntry = sanitizeForFirestore({
    id: entryId,
    eventId: event.id,
    eventTitle: event.title,
    userId: user.uid,
    userName: user.fullName,
    userEmail: user.email,
    userPhone: user.phone || '',
    ...(ticketTierId ? { ticketTierId } : {}),
    ...(ticketTierName ? { ticketTierName } : {}),
    status: 'waiting',
    createdAt: nowIso,
    notifiedAt: null,
  });

  try {
    await setDoc(doc(firestore, 'waitlist', entryId), entry);
    return entry;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `waitlist/${entryId}`);
    throw err;
  }
}

export async function leaveEventWaitlist(waitlistId: string): Promise<void> {
  const { db: firestore } = requireFirebase();
  try {
    await updateDoc(doc(firestore, 'waitlist', waitlistId), {
      status: 'cancelled',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `waitlist/${waitlistId}`);
    throw err;
  }
}

export function subscribeUserNotifications(
  userId: string,
  callback: (items: UserNotification[]) => void
): () => void {
  const { db: firestore } = requireFirebase();
  const q = query(collection(firestore, 'notifications'), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => ({ ...(d.data() as UserNotification), id: d.id }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callback(list);
    },
    () => callback([])
  );
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const { db: firestore } = requireFirebase();
  try {
    await updateDoc(doc(firestore, 'notifications', notificationId), { read: true });
  } catch {
    // Non-fatal
  }
}

export async function markAllNotificationsRead(notifications: UserNotification[]): Promise<void> {
  const unread = notifications.filter((n) => !n.read);
  await Promise.all(unread.map((n) => markNotificationRead(n.id)));
}

export async function createAuditLog(
  input: Omit<AuditLogItem, 'id' | 'createdAt'>
): Promise<void> {
  const { db: firestore } = requireFirebase();
  const nowIso = new Date().toISOString();
  const logId = `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const docData: AuditLogItem = sanitizeForFirestore({
    id: logId,
    ...input,
    createdAt: nowIso,
  });
  try {
    await setDoc(doc(firestore, 'audit_logs', logId), docData);
  } catch {
    // Do not block primary admin mutation if audit_logs rule isn't deployed yet
  }
}

export function subscribeAuditLogs(
  callback: (logs: AuditLogItem[]) => void,
  onPermissionError?: (msg: string) => void
): () => void {
  const { db: firestore } = requireFirebase();
  const q = query(collection(firestore, 'audit_logs'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({ ...(d.data() as AuditLogItem), id: d.id }));
      callback(list);
    },
    (err) => {
      onPermissionError?.(
        err instanceof Error ? err.message : 'Không đủ quyền đọc nhật ký audit_logs.'
      );
      callback([]);
    }
  );
}

export async function moderateEventPlanningStatus(params: {
  event: EventItem;
  nextPlanningStatus: PlanningStatus;
  rejectionReason?: string;
  adminResponseNote?: string;
  actor: Pick<AppUser, 'uid' | 'fullName' | 'email'>;
}): Promise<void> {
  const { event, nextPlanningStatus, rejectionReason, adminResponseNote, actor } = params;
  const trimmedReason = String(rejectionReason ?? '').trim();
  const trimmedNote = String(adminResponseNote ?? trimmedReason).trim();

  if (nextPlanningStatus === 'rejected' && !trimmedReason) {
    throw new Error('Vui lòng nhập lý do từ chối yêu cầu tổ chức sự kiện.');
  }

  await updateEvent(event.id, {
    planningStatus: nextPlanningStatus,
    ...(nextPlanningStatus === 'rejected'
      ? { rejectionReason: trimmedReason, adminResponseNote: trimmedNote }
      : nextPlanningStatus === 'confirmed'
      ? { rejectionReason: '', ...(trimmedNote ? { adminResponseNote: trimmedNote } : {}) }
      : {}),
  });

  const action: AuditLogAction =
    nextPlanningStatus === 'rejected'
      ? 'reject_event'
      : nextPlanningStatus === 'confirmed'
      ? 'approve_event'
      : 'update_planning_status';

  await createAuditLog({
    actorUid: actor.uid,
    actorName: actor.fullName,
    actorEmail: actor.email,
    action,
    targetType: 'event',
    targetId: event.id,
    targetTitle: event.title,
    ...(trimmedReason ? { reason: trimmedReason } : {}),
    details: `Chuyển trạng thái phê duyệt sang "${nextPlanningStatus}"`,
  });

  if (event.clientUserId && (nextPlanningStatus === 'rejected' || nextPlanningStatus === 'confirmed')) {
    try {
      const { db: firestore } = requireFirebase();
      const nowIso = new Date().toISOString();
      const notifId = `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const notif: UserNotification = sanitizeForFirestore({
        id: notifId,
        userId: event.clientUserId,
        eventId: event.id,
        eventTitle: event.title,
        type: nextPlanningStatus === 'rejected' ? 'event_rejected' : 'event_approved',
        title:
          nextPlanningStatus === 'rejected'
            ? 'Yêu cầu tổ chức sự kiện bị từ chối'
            : 'Yêu cầu tổ chức sự kiện đã được duyệt!',
        message:
          nextPlanningStatus === 'rejected'
            ? `Sự kiện "${event.title}" cần điều chỉnh: ${trimmedReason}`
            : `Sự kiện "${event.title}" đã được Ban quản trị phê duyệt và sẵn sàng vận hành.`,
        read: false,
        createdAt: nowIso,
      });
      await setDoc(doc(firestore, 'notifications', notifId), notif);
    } catch {
      // Non-fatal
    }
  }
}

