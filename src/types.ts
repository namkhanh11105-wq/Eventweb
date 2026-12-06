export type UserRole = 'admin' | 'user';
export type AssignableUserRole = 'user' | 'admin';
export type UserAccountStatus = 'active' | 'locked';

export interface AppUser {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  roles?: UserRole[];
  status?: UserAccountStatus;
  lockedReason?: string;
  lockedAt?: string;
  lockedBy?: string;
  organization?: string;
  createdAt: string;
  updatedAt?: string;
}

export type EventCategory =
  | 'Hoạt động ngoại khóa / Teambuilding'
  | 'Hội thảo / Workshop'
  | 'Tiệc Gala / Ra mắt sản phẩm'
  | 'Đào tạo nội bộ'
  | 'Sự kiện văn hóa / Nghệ thuật / Ca nhạc'
  | 'Hoạt động tình nguyện / Cộng đồng'
  | 'Khác';

export type EventStatus = 'ongoing' | 'upcoming' | 'paused' | 'completed' | 'cancelled';

export type PlanningStatus = 'pending_review' | 'planning' | 'confirmed' | 'rejected';

export type ServiceRequestStatus =
  | 'pending'
  | 'approved'
  | 'in_progress'
  | 'completed'
  | 'rejected';

export interface EventServiceRequest {
  id: string;
  serviceKey: string;
  serviceName: string;
  quantityOrScope?: string;
  clientNote?: string;
  adminNote?: string;
  status: ServiceRequestStatus;
}

export type GuestCategory = 'VIP' | 'Đại biểu' | 'Diễn giả' | 'Khách mời';
export type GuestRsvpStatus = 'invited' | 'confirmed' | 'checked_in' | 'declined';

export interface EventGuest {
  id: string;
  fullName: string;
  title?: string;
  organization?: string;
  email?: string;
  phone?: string;
  guestType: GuestCategory;
  rsvpStatus: GuestRsvpStatus;
  note?: string;
}

export interface AgendaItem {
  time: string;
  title: string;
  speaker?: string;
}

export interface SpeakerInfo {
  name: string;
  role: string;
  company?: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface EventGalleryImage {
  id: string;
  url: string;
  caption: string;
}

export type TicketType = 'free' | 'paid';
export type PaymentStatus = 'free' | 'paid' | 'pending' | 'refunded';

export interface TicketTier {
  id: string;
  name: string;
  price: number;
  maxSlots: number;
  soldCount: number;
  saleStartTime?: string;
  saleEndTime?: string;
  description?: string;
}

export interface EventItem {
  id: string;
  title: string;
  description: string;
  bannerUrl: string;
  galleryImages?: EventGalleryImage[];
  location: string;
  startTime: string;
  endTime: string;
  maxSlots: number;
  registeredCount: number;
  checkedInCount?: number;
  ticketType?: TicketType;
  ticketPrice?: number;
  ticketTiers?: TicketTier[];
  platformFeePercent?: number;
  platformFeeAmount?: number;
  status: EventStatus;
  planningStatus: PlanningStatus;
  rejectionReason?: string;
  isPublic: boolean;
  category: EventCategory | string;
  organizer: string;
  organizerVerified?: boolean;
  featured?: boolean;
  clientUserId?: string;
  clientName?: string;
  clientEmail?: string;
  clientPhone?: string;
  requestedServices: EventServiceRequest[];
  invitedGuests: EventGuest[];
  speakers: SpeakerInfo[];
  agenda: AgendaItem[];
  faqs?: FaqItem[];
  rules: string;
  adminResponseNote?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface PreselectedServiceBooking {
  serviceKeys: string[];
  suggestedCategory?: EventCategory | string;
  packageTitle?: string;
}

export type RegistrationStatus = 'pending' | 'confirmed' | 'attended' | 'checked_in' | 'cancelled';

export interface RegistrationItem {
  id: string;
  eventId: string;
  eventTitle: string;
  userId: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  note: string;
  ticketCode: string;
  ticketQuantity?: number;
  ticketType?: TicketType;
  ticketTierId?: string;
  ticketTierName?: string;
  unitPrice?: number;
  totalAmount?: number;
  paymentStatus?: PaymentStatus;
  paymentMethod?: string;
  transactionRef?: string;
  paidAt?: string | null;
  status: RegistrationStatus;
  registeredAt: string;
  checkedInAt?: string | null;
  cancelledAt?: string | null;
  cancelledBy?: string;
}

export interface EventTicketMetrics {
  totalTickets: number;
  freeTickets: number;
  paidTickets: number;
  checkedInTickets: number;
  grossRevenue: number;
}

export interface FeedbackItem {
  id: string;
  eventId: string;
  eventTitle: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface PublicContactInfo {
  organizationName: string;
  adminName: string;
  phone: string;
  hotline: string;
  email: string;
  officeAddress: string;
  workingHours: string;
  updatedAt: string;
}

export interface EventFormInput {
  title: string;
  description: string;
  bannerUrl: string;
  galleryImages?: EventGalleryImage[];
  location: string;
  startTime: string;
  endTime: string;
  maxSlots: number;
  ticketType?: TicketType;
  ticketPrice?: number;
  ticketTiers?: TicketTier[];
  platformFeePercent?: number;
  platformFeeAmount?: number;
  status: EventStatus;
  planningStatus?: PlanningStatus;
  rejectionReason?: string;
  isPublic?: boolean;
  category: EventCategory | string;
  organizer: string;
  organizerVerified?: boolean;
  featured?: boolean;
  clientUserId?: string;
  clientName?: string;
  clientEmail?: string;
  clientPhone?: string;
  requestedServices?: EventServiceRequest[];
  invitedGuests?: EventGuest[];
  speakers: SpeakerInfo[];
  agenda: AgendaItem[];
  faqs: FaqItem[];
  rules: string;
  adminResponseNote?: string;
  updatedAt?: string;
}

export interface OrganizerEventRequestInput {
  title: string;
  category: EventCategory | string;
  startTime: string;
  endTime: string;
  location: string;
  maxSlots: number;
  ticketType?: TicketType;
  ticketPrice?: number;
  ticketTiers?: TicketTier[];
  platformFeePercent?: number;
  platformFeeAmount?: number;
  description: string;
  bannerUrl: string;
  galleryImages?: EventGalleryImage[];
  organizerName: string;
  clientUserId: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  requestedServices: EventServiceRequest[];
}

export interface RegistrationInput {
  eventId: string;
  eventTitle: string;
  userId: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  note: string;
  ticketQuantity?: number;
  ticketTierId?: string;
  ticketTierName?: string;
  paymentConfirmed?: boolean;
  paymentMethod?: string;
  transactionRef?: string;
}

export type PublicPage = 'discover' | 'services' | 'contact' | 'tickets' | 'event_detail';

export type ContactInquiryStatus = 'new' | 'reviewed' | 'resolved';

export interface ContactInquiry {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  contactInfo: string;
  topic: string;
  message: string;
  status: ContactInquiryStatus;
  userId?: string;
  createdAt: string;
}

export interface ContactInquiryInput {
  fullName: string;
  email: string;
  phone: string;
  contactInfo?: string;
  topic: string;
  message: string;
  userId?: string;
}

export type MyEventsTab = 'registered' | 'requests' | 'managing';

export interface OrganizerApprovedEventUpdateInput {
  title: string;
  description: string;
  bannerUrl: string;
  location: string;
  startTime: string;
  endTime: string;
  maxSlots: number;
  ticketTiers?: TicketTier[];
  status: 'ongoing' | 'upcoming' | 'paused' | 'completed';
  isPublic?: boolean;
}

export type OrganizerCheckInOutcome =
  | 'success'
  | 'already_checked_in'
  | 'wrong_event'
  | 'cancelled'
  | 'not_found'
  | 'invalid';

export interface OrganizerCheckInResult {
  outcome: OrganizerCheckInOutcome;
  code: string;
  message: string;
  registration?: RegistrationItem;
  otherEventTitle?: string;
  timestamp: string;
}

export type WaitlistStatus = 'waiting' | 'notified' | 'converted' | 'cancelled';

export interface WaitlistEntry {
  id: string;
  eventId: string;
  eventTitle: string;
  userId: string;
  userName: string;
  userEmail: string;
  userPhone: string;
  ticketTierId?: string;
  ticketTierName?: string;
  status: WaitlistStatus;
  createdAt: string;
  notifiedAt?: string | null;
}

export type NotificationType = 'waitlist_spot_available' | 'event_rejected' | 'event_approved' | 'system';

export interface UserNotification {
  id: string;
  userId: string;
  eventId?: string;
  eventTitle?: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export type AuditLogAction =
  | 'approve_event'
  | 'reject_event'
  | 'update_planning_status'
  | 'cancel_ticket'
  | 'update_user_role'
  | 'update_user_status';

export interface AuditLogItem {
  id: string;
  actorUid: string;
  actorName: string;
  actorEmail: string;
  action: AuditLogAction;
  targetType: 'event' | 'registration' | 'user';
  targetId: string;
  targetTitle: string;
  reason?: string;
  details?: string;
  createdAt: string;
}


