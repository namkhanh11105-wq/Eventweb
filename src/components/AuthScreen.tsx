import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  Phone,
  QrCode,
  Ticket,
  User,
} from 'lucide-react';
import { loginAccount, registerAccount, sendPasswordReset } from '../services/dataService';
import type { AppTheme } from './AmbientBackground';
import { BrandLogo } from './BrandLogo';
import { triggerPageProgress } from './MotionPrimitives';
import { ThemeControls } from './ThemeControls';
import type { PublicContactInfo } from '../types';

interface AuthScreenProps {
  mode: 'login' | 'register';
  publicContact: PublicContactInfo;
  theme: AppTheme;
  ambientEnabled: boolean;
  onToggleTheme: () => void;
  onToggleAmbient: () => void;
  onSwitchMode: (nextMode: 'login' | 'register') => void;
  onSuccess: (message: string) => void;
  onBackPublic: () => void;
}

export function AuthScreen({
  mode,
  publicContact,
  theme,
  ambientEnabled,
  onToggleTheme,
  onToggleAmbient,
  onSwitchMode,
  onSuccess,
  onBackPublic,
}: AuthScreenProps) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [organization, setOrganization] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetSending, setResetSending] = useState(false);
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null);
  const [isSwitching, setIsSwitching] = useState(false);
  const switchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setError(null);
    setResetSuccessMsg(null);
    if (mode !== 'login') {
      setForgotMode(false);
    }
  }, [mode]);

  useEffect(() => {
    return () => {
      if (switchTimerRef.current !== null) {
        window.clearTimeout(switchTimerRef.current);
      }
    };
  }, []);

  function handleSmoothSwitchMode(nextMode: 'login' | 'register') {
    if (nextMode === mode) return;
    triggerPageProgress();

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      setError(null);
      onSwitchMode(nextMode);
      return;
    }

    if (switchTimerRef.current !== null) {
      window.clearTimeout(switchTimerRef.current);
    }

    setIsSwitching(true);
    switchTimerRef.current = window.setTimeout(() => {
      setError(null);
      onSwitchMode(nextMode);
      setIsSwitching(false);
      switchTimerRef.current = null;
    }, 140);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const user = await loginAccount(email, password);
        onSuccess(
          user.role === 'admin'
            ? `Chào mừng Quản trị viên ${user.fullName}.`
            : `Chào mừng ${user.fullName} quay trở lại.`
        );
      } else {
        const user = await registerAccount({
          fullName,
          email,
          phone,
          password,
          organization,
        });
        onSuccess(
          user.role === 'admin'
            ? 'Đăng ký thành công tài khoản Quản trị viên.'
            : 'Đăng ký tài khoản thành công. Bạn có thể tham gia hoặc gửi yêu cầu tổ chức sự kiện ngay.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xử lý yêu cầu.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotSubmit(e: FormEvent) {
    e.preventDefault();
    if (resetSending) return;
    setError(null);
    setResetSuccessMsg(null);
    setResetSending(true);
    try {
      await sendPasswordReset(email);
      setResetSuccessMsg(
        `Đã gửi liên kết đặt lại mật khẩu tới email ${email.trim().toLowerCase()}. Vui lòng kiểm tra Hộp thư đến (hoặc thư mục Spam / Quảng cáo) để tạo mật khẩu mới.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể gửi email đặt lại mật khẩu.'
      );
    } finally {
      setResetSending(false);
    }
  }

  const inputClass =
    'w-full h-11 pl-10 pr-3.5 text-sm bg-white border border-slate-200/90 rounded-xl text-slate-900 placeholder:text-slate-400 transition-all duration-150 focus:outline-none focus:border-slate-900 focus:ring-4 focus:ring-slate-900/5 dark:bg-slate-950/75 dark:border-white/15 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-indigo-400 dark:focus:ring-indigo-500/20';

  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-transparent flex flex-col justify-between px-4 py-6 sm:px-6 sm:py-8">
      {/* Ambient Drifting Mesh Gradient Blobs (Light Mode only; Dark Mode uses AmbientBackground Milky Way) */}
      <div
        aria-hidden="true"
        className="ef-blob-drift-a dark:hidden pointer-events-none absolute -top-32 -left-24 h-[28rem] w-[28rem] rounded-full bg-gradient-to-br from-rose-200/55 via-orange-100/55 to-amber-100/40 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="ef-blob-drift-b dark:hidden pointer-events-none absolute -bottom-36 -right-24 h-[30rem] w-[30rem] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(199, 210, 254, 0.45) 0%, rgba(224, 242, 254, 0.3) 50%, transparent 72%)',
        }}
      />
      <div
        aria-hidden="true"
        className="dark:hidden pointer-events-none absolute top-1/2 left-1/2 h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          background: 'radial-gradient(circle, rgba(255, 237, 213, 0.4) 0%, transparent 70%)',
        }}
      />

      {/* Subtle Floating Background Event Cards & Icons */}
      <div aria-hidden="true" className="hidden md:block pointer-events-none select-none">
        <div
          style={{ '--ef-rot': '-7deg', animationDelay: '0ms' } as CSSProperties}
          className="ef-float-a absolute top-24 left-[6%] lg:left-[10%] w-44 rounded-2xl border border-white/90 bg-white/85 dark:border-white/15 dark:bg-slate-900/90 p-2 shadow-[0_14px_34px_-12px_rgba(15,23,42,0.12)] dark:shadow-slate-950/60 opacity-85"
        >
          <div className="aspect-[16/10] w-full overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
            <img
              src="/src/assets/images/event_design_workshop_1795132977362.jpg"
              alt=""
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="px-1 pt-2 pb-0.5">
            <div className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">Design Workshop</div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">Thứ Bảy · 14:00</div>
          </div>
        </div>

        <div
          style={{ '--ef-rot': '6deg', animationDelay: '400ms' } as CSSProperties}
          className="ef-float-b absolute top-28 right-[6%] lg:right-[10%] w-44 rounded-2xl border border-white/90 bg-white/85 dark:border-white/15 dark:bg-slate-900/90 p-2 shadow-[0_14px_34px_-12px_rgba(15,23,42,0.12)] dark:shadow-slate-950/60 opacity-85"
        >
          <div className="aspect-[16/10] w-full overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
            <img
              src="/src/assets/images/event_music_festival_1795132976683.jpg"
              alt=""
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="px-1 pt-2 pb-0.5">
            <div className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">Live Acoustic Night</div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">Sân khấu mở · 19:30</div>
          </div>
        </div>

        <div
          style={{ '--ef-rot': '5deg', animationDelay: '700ms' } as CSSProperties}
          className="ef-float-c absolute bottom-24 left-[8%] lg:left-[13%] flex items-center gap-2.5 rounded-2xl border border-white/90 bg-white/90 dark:border-white/15 dark:bg-slate-900/90 px-3.5 py-2.5 shadow-[0_14px_30px_-12px_rgba(15,23,42,0.1)] dark:shadow-slate-950/60 opacity-80"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-rose-500 dark:bg-rose-500/20 dark:text-rose-300">
            <QrCode className="h-4 w-4" />
          </span>
          <div>
            <div className="text-[11px] font-bold text-slate-800 dark:text-slate-100">Check-in QR</div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">Tức thì &lt; 2 giây</div>
          </div>
        </div>

        <div
          style={{ '--ef-rot': '-5deg', animationDelay: '950ms' } as CSSProperties}
          className="ef-float-a absolute bottom-24 right-[8%] lg:right-[13%] flex items-center gap-2.5 rounded-2xl border border-white/90 bg-white/80 dark:border-white/15 dark:bg-slate-900/80 px-3.5 py-2.5 shadow-[0_14px_30px_-12px_rgba(15,23,42,0.1)] dark:shadow-slate-950/60 backdrop-blur-md opacity-80"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-50 text-orange-500 dark:bg-orange-500/20 dark:text-orange-300">
            <Ticket className="h-4 w-4" />
          </span>
          <div>
            <div className="text-[11px] font-bold text-slate-800 dark:text-slate-100">E-Ticket trực tuyến</div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">Đồng bộ Firestore</div>
          </div>
        </div>
      </div>

      {/* Top Minimal Brand Header -> Click to return Home + Discreet ThemeControls */}
      <header className="relative z-10 max-w-6xl mx-auto w-full flex items-center justify-between sm:justify-center">
        <button
          type="button"
          onClick={onBackPublic}
          className="inline-flex items-center rounded-full border border-slate-200/80 bg-white/85 dark:border-white/15 dark:bg-slate-900/80 px-3.5 py-1.5 shadow-xs backdrop-blur-md transition-all duration-150 hover:-translate-y-0.5 hover:border-slate-300 hover:bg-white dark:hover:bg-slate-800/90 cursor-pointer"
        >
          <BrandLogo size={28} textClassName="text-[15px]" />
        </button>

        <div className="sm:absolute sm:right-0 sm:top-1/2 sm:-translate-y-1/2">
          <ThemeControls
            theme={theme}
            ambientEnabled={ambientEnabled}
            onToggleTheme={onToggleTheme}
            onToggleAmbient={onToggleAmbient}
          />
        </div>
      </header>

      {/* Centered Single Auth Card */}
      <main className="relative z-10 my-6 sm:my-8 flex items-center justify-center">
        <div
          className={`w-full transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
            mode === 'register' ? 'max-w-[29rem]' : 'max-w-[26rem]'
          } ${
            isSwitching
              ? 'opacity-0 scale-[0.982] pointer-events-none'
              : 'opacity-100'
          }`}
        >
          <div
            key={`${mode}-${forgotMode ? 'forgot' : 'form'}`}
            className="animate-ef-page-enter rounded-3xl border border-slate-200/85 bg-white/95 dark:border-white/15 dark:bg-slate-900/80 dark:backdrop-blur-xl p-5 sm:p-8 shadow-[0_24px_60px_-18px_rgba(15,23,42,0.12)] dark:shadow-[0_24px_60px_-18px_rgba(2,6,23,0.75)] backdrop-blur-md"
          >
            {/* Card Header */}
            <div className="text-center">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {forgotMode
                  ? 'Khôi phục mật khẩu'
                  : mode === 'login'
                  ? 'Đăng nhập EventFlow'
                  : 'Tạo tài khoản mới'}
              </h1>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                {forgotMode
                  ? 'Nhập email tài khoản EventFlow để nhận liên kết đặt lại mật khẩu qua Firebase.'
                  : mode === 'login'
                  ? 'Truy cập sự kiện đã đăng ký, mã QR và yêu cầu tổ chức sự kiện.'
                  : 'Một tài khoản thống nhất để vừa tham gia vừa đặt tổ chức sự kiện.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-500/35 dark:bg-rose-500/15 px-4 py-3 text-xs sm:text-sm text-rose-800 dark:text-rose-200 animate-ef-fade-in"
              >
                {error}
              </div>
            )}

            {resetSuccessMsg && (
              <div
                role="status"
                className="mt-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-500/35 dark:bg-emerald-500/15 px-4 py-3 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200 animate-ef-fade-in"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{resetSuccessMsg}</span>
              </div>
            )}

            {forgotMode ? (
              <form onSubmit={handleForgotSubmit} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="auth-reset-email"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Email đã đăng ký
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth-reset-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.vn"
                      className={inputClass}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={resetSending}
                  className="ef-btn-tactile w-full h-11 inline-flex items-center justify-center gap-2 px-5 text-sm font-semibold text-white bg-slate-950 hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 disabled:opacity-60 rounded-full shadow-sm transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 cursor-pointer"
                >
                  {resetSending && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {resetSending ? 'Đang gửi email...' : 'Gửi liên kết đặt lại mật khẩu'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setResetSuccessMsg(null);
                    setForgotMode(false);
                  }}
                  className="w-full h-10 inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Quay lại đăng nhập</span>
                </button>
              </form>
            ) : (
              <>
                <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                  {mode === 'register' && (
                    <>
                      {/* Full Name & Phone */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label
                            htmlFor="auth-fullname"
                            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                          >
                            Họ và tên
                          </label>
                          <div className="relative">
                            <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              id="auth-fullname"
                              type="text"
                              required
                              value={fullName}
                              onChange={(e) => setFullName(e.target.value)}
                              placeholder="Nguyễn Văn An"
                              className={inputClass}
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="auth-phone"
                            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                          >
                            Số điện thoại
                          </label>
                          <div className="relative">
                            <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              id="auth-phone"
                              type="tel"
                              required
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              placeholder="0901 234 567"
                              className={inputClass}
                            />
                          </div>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="auth-org"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                        >
                          Đơn vị / Công ty (tùy chọn)
                        </label>
                        <div className="relative">
                          <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            id="auth-org"
                            type="text"
                            value={organization}
                            onChange={(e) => setOrganization(e.target.value)}
                            placeholder="Công ty / Tổ chức của bạn..."
                            className={inputClass}
                          />
                        </div>
                      </div>
                    </>
                  )}

                  {/* Email */}
                  <div>
                    <label
                      htmlFor="auth-email"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Email
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="auth-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@company.vn"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  {/* Password */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label
                        htmlFor="auth-password"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Mật khẩu
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setError(null);
                            setResetSuccessMsg(null);
                            setForgotMode(true);
                          }}
                          className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 dark:text-indigo-400 dark:hover:text-indigo-300 transition-colors cursor-pointer"
                        >
                          Quên mật khẩu?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="auth-password"
                        type="password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Tối thiểu 6 ký tự"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="ef-btn-tactile w-full h-11 inline-flex items-center justify-center gap-2 px-5 text-sm font-semibold text-white bg-slate-950 hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 disabled:opacity-60 rounded-full shadow-sm transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 cursor-pointer"
                  >
                    <span>
                      {submitting
                        ? 'Đang xác thực...'
                        : mode === 'login'
                        ? 'Đăng nhập'
                        : 'Hoàn tất đăng ký'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                {/* Footer Page Switch Link */}
                <div className="mt-6 pt-5 border-t border-slate-100 dark:border-white/10 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {mode === 'login' ? (
                    <>
                      <span>Chưa có tài khoản? </span>
                      <button
                        type="button"
                        onClick={() => handleSmoothSwitchMode('register')}
                        className="font-semibold text-slate-900 hover:text-rose-600 dark:text-white dark:hover:text-indigo-300 underline underline-offset-4 transition-colors cursor-pointer"
                      >
                        Đăng ký ngay
                      </button>
                    </>
                  ) : (
                    <>
                      <span>Đã có tài khoản? </span>
                      <button
                        type="button"
                        onClick={() => handleSmoothSwitchMode('login')}
                        className="font-semibold text-slate-900 hover:text-rose-600 dark:text-white dark:hover:text-indigo-300 underline underline-offset-4 transition-colors cursor-pointer"
                      >
                        Đăng nhập
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </main>

      {/* Quiet Support Line */}
      <footer className="relative z-10 text-center text-[11px] text-slate-400 dark:text-slate-400/90">
        <span>Hỗ trợ nhanh: {publicContact.phone} · {publicContact.email}</span>
      </footer>
    </div>
  );
}
