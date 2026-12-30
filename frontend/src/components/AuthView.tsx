'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { LEVELS } from '../lib/futa-data';

type AuthScreenMode = 'LOGIN' | 'REGISTER' | 'VERIFY_OTP' | 'FORGOT_PASSWORD' | 'RESET_PASSWORD';

interface AuthBackgroundSlide {
  id: string;
  label: string;
  gradientClass: string;
  accentOverlay: React.ReactNode;
}

const AUTH_BG_SLIDES: AuthBackgroundSlide[] = [
  {
    id: 'circuit',
    label: 'Technology & Engineering',
    gradientClass: 'bg-gradient-to-br from-[#020617] via-[#0a1445] to-[#1e1b4b]',
    accentOverlay: (
      <svg
        className="h-full w-full opacity-45"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <path
          d="M-40 260H320L420 180H620M-40 290H340L440 210H680M-40 320H300L400 240H560M-40 520H280L380 440H620M-40 550H260L360 470H520"
          stroke="#38bdf8"
          strokeWidth="2"
        />
        <path
          d="M1480 220H1120L1020 300H840M1480 260H1100L1000 340H860M1480 540H1080L980 460H820M1480 590H1140L1040 510H900M1480 680H1180L1060 580H940"
          stroke="#60a5fa"
          strokeWidth="2"
        />
        <circle cx="620" cy="180" r="6" fill="#38bdf8" />
        <circle cx="680" cy="210" r="5" fill="#7dd3fc" />
        <circle cx="840" cy="300" r="6" fill="#60a5fa" />
        <circle cx="820" cy="460" r="7" fill="#38bdf8" />
        <circle cx="940" cy="580" r="5" fill="#a78bfa" />
        <circle cx="520" cy="470" r="6" fill="#818cf8" />
        <circle cx="260" cy="180" r="140" fill="#1d4ed8" fillOpacity="0.18" />
        <circle cx="1180" cy="640" r="180" fill="#4f46e5" fillOpacity="0.2" />
      </svg>
    ),
  },
  {
    id: 'science',
    label: 'Science & Innovation',
    gradientClass: 'bg-gradient-to-br from-[#0f172a] via-[#1e3a8a] to-[#312e81]',
    accentOverlay: (
      <svg
        className="h-full w-full opacity-35"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <circle cx="260" cy="360" r="220" stroke="#93c5fd" strokeWidth="1.5" strokeDasharray="6 6" />
        <circle cx="260" cy="360" r="150" stroke="#bae6fd" strokeWidth="1" />
        <circle cx="260" cy="360" r="80" stroke="#e0f2fe" strokeWidth="1" />
        <circle cx="1180" cy="460" r="260" stroke="#c4b5fd" strokeWidth="1.5" />
        <circle cx="1180" cy="460" r="180" stroke="#93c5fd" strokeWidth="1" strokeDasharray="8 6" />
        <circle cx="1180" cy="460" r="95" fill="#60a5fa" fillOpacity="0.14" />
        <circle cx="480" cy="210" r="16" fill="#7dd3fc" fillOpacity="0.4" />
        <circle cx="980" cy="680" r="22" fill="#a78bfa" fillOpacity="0.35" />
        <path d="M260 360L480 210M1180 460L980 680" stroke="#bae6fd" strokeWidth="1.5" />
      </svg>
    ),
  },
  {
    id: 'academic',
    label: 'Academic Excellence',
    gradientClass: 'bg-gradient-to-br from-[#2e1065] via-[#4c1d95] to-[#1e1b4b]',
    accentOverlay: (
      <svg
        className="h-full w-full opacity-30"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <pattern id="auth-grid" width="60" height="60" patternUnits="userSpaceOnUse">
            <path d="M 60 0 L 0 0 0 60" fill="none" stroke="#c4b5fd" strokeWidth="0.7" />
          </pattern>
        </defs>
        <rect width="1440" height="900" fill="url(#auth-grid)" />
        <circle cx="240" cy="700" r="260" fill="#7c3aed" fillOpacity="0.35" />
        <circle cx="1220" cy="200" r="280" fill="#2563eb" fillOpacity="0.28" />
      </svg>
    ),
  },
  {
    id: 'emerald',
    label: 'Study Smarter',
    gradientClass: 'bg-gradient-to-br from-[#022c22] via-[#064e3b] to-[#1e1b4b]',
    accentOverlay: (
      <svg
        className="h-full w-full opacity-30"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <path
          d="M-50 680C260 520 520 760 860 580C1140 430 1300 490 1500 320"
          stroke="#34d399"
          strokeWidth="2.5"
        />
        <path
          d="M-50 740C280 580 560 820 900 630C1180 480 1320 540 1500 380"
          stroke="#6ee7b7"
          strokeWidth="1.5"
        />
        <circle cx="320" cy="220" r="190" fill="#10b981" fillOpacity="0.16" />
        <circle cx="1160" cy="680" r="210" fill="#4f46e5" fillOpacity="0.25" />
      </svg>
    ),
  },
];

export function AuthView() {
  const {
    schools,
    login,
    register,
    verifyOtp,
    resendOtp,
    googleSignIn,
    forgotPassword,
    resetPassword,
    pendingVerificationEmail,
  } = usePlatform();

  const [mode, setMode] = useState<AuthScreenMode>(
    pendingVerificationEmail ? 'VERIFY_OTP' : 'LOGIN',
  );

  const [name, setName] = useState('');
  const [email, setEmail] = useState(pendingVerificationEmail || '');
  const [matricNumber, setMatricNumber] = useState('');
  const [schoolId, setSchoolId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [level, setLevel] = useState<200 | 300 | 400 | 500>(200);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [activeSlide, setActiveSlide] = useState(0);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Rotate auth background smoothly every 6 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % AUTH_BG_SLIDES.length);
    }, 6000);
    return () => clearInterval(interval);
  }, []);

  // Sync default school & department once schools are loaded from backend
  useEffect(() => {
    if (schools.length > 0 && !schoolId) {
      const firstWithDepts =
        schools.find((s) => s.departments && s.departments.length > 0) || schools[0];
      setSchoolId(firstWithDepts.id);
      setDepartmentId(firstWithDepts.departments?.[0]?.id || '');
    }
  }, [schools, schoolId]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const selectedSchool = schools.find((s) => s.id === schoolId) || schools[0];

  const handleSchoolChange = (nextSchoolId: string) => {
    setSchoolId(nextSchoolId);
    const sch = schools.find((s) => s.id === nextSchoolId);
    setDepartmentId(sch?.departments?.[0]?.id || '');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    setIsSubmitting(true);
    const res = await login(email, password);
    setIsSubmitting(false);

    if (!res.success) {
      if (res.needsOtp) {
        setMode('VERIFY_OTP');
      }
      setStatusMessage({ type: 'error', text: res.message || 'Sign in failed.' });
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    if (!departmentId) {
      setStatusMessage({
        type: 'error',
        text: 'Please select a valid School and Department.',
      });
      return;
    }
    if (password.length < 8) {
      setStatusMessage({ type: 'error', text: 'Password must be at least 8 characters long.' });
      return;
    }

    setIsSubmitting(true);
    const res = await register({
      name,
      email,
      matricNumber,
      schoolId,
      departmentId,
      level,
      password,
    });
    setIsSubmitting(false);

    if (!res.success) {
      setStatusMessage({ type: 'error', text: res.message });
      return;
    }
    setCooldownSeconds(60);
    setMode('VERIFY_OTP');
    setStatusMessage({ type: 'success', text: res.message });
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    setIsSubmitting(true);
    const res = await verifyOtp(email, otpCode);
    setIsSubmitting(false);
    if (!res.success) {
      setStatusMessage({ type: 'error', text: res.message });
    }
  };

  const handleResendOtp = async () => {
    setStatusMessage(null);
    const res = await resendOtp(email);
    if (!res.success) {
      setStatusMessage({ type: 'error', text: res.message });
      return;
    }
    setCooldownSeconds(60);
    setStatusMessage({ type: 'success', text: res.message });
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    setIsSubmitting(true);
    const res = await forgotPassword(email);
    setIsSubmitting(false);
    if (!res.success) {
      setStatusMessage({ type: 'error', text: res.message });
      return;
    }
    setCooldownSeconds(60);
    setMode('RESET_PASSWORD');
    setStatusMessage({ type: 'success', text: res.message });
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    setIsSubmitting(true);
    const res = await resetPassword(email, otpCode, newPassword);
    setIsSubmitting(false);
    if (!res.success) {
      setStatusMessage({ type: 'error', text: res.message });
      return;
    }
    setMode('LOGIN');
    setStatusMessage({ type: 'success', text: res.message });
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-10">
      {/* Rotating Full-Screen Background Slides */}
      {AUTH_BG_SLIDES.map((slide, idx) => (
        <div
          key={slide.id}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 transition-opacity duration-1000 ease-in-out ${
            slide.gradientClass
          } ${idx === activeSlide ? 'opacity-100' : 'opacity-0'}`}
        >
          {slide.accentOverlay}
        </div>
      ))}

      {/* Subtle Dark Vignette for Crisp Card Contrast */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-slate-950/25 backdrop-blur-[1px]"
      />

      {/* Brand Header */}
      <div className="relative z-10 mb-6 flex items-center gap-3 text-white">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-white shadow-lg ring-1 ring-white/25 backdrop-blur-md">
          <GraduationCap className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-white drop-shadow-sm">
            FUTA Digital Past Questions
          </h1>
          <p className="text-xs text-white/80">
            Federal University of Technology Akure • Academic Repository
          </p>
        </div>
      </div>

      <div className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-white/20 bg-white shadow-2xl">
        {/* Header Banner */}
        <div className="bg-gradient-to-r from-futa-950 via-futa-900 to-indigo-950 px-6 py-6 text-white">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-0.5 text-xs font-semibold text-futa-100">
            <ShieldCheck className="h-3.5 w-3.5" /> FUTA Academic Portal
          </span>
          <h2 className="mt-2 text-xl font-extrabold">
            {mode === 'LOGIN' && 'Sign In to Your Account'}
            {mode === 'REGISTER' && 'Create Student Account (200L–500L)'}
            {mode === 'VERIFY_OTP' && 'Verify Your Email Address'}
            {mode === 'FORGOT_PASSWORD' && 'Forgot Your Password?'}
            {mode === 'RESET_PASSWORD' && 'Set a New Password'}
          </h2>
        </div>

        <div className="space-y-5 p-6">
          {/* Status Alert */}
          {statusMessage && (
            <div
              className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs font-medium ${
                statusMessage.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              {statusMessage.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              )}
              <span>{statusMessage.text}</span>
            </div>
          )}

          {/* Mode Tabs (Sign In / Sign Up) */}
          {(mode === 'LOGIN' || mode === 'REGISTER') && (
            <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('LOGIN');
                  setStatusMessage(null);
                }}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  mode === 'LOGIN' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('REGISTER');
                  setStatusMessage(null);
                }}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  mode === 'REGISTER' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {/* LOGIN FORM */}
          {mode === 'LOGIN' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Email Address
                </label>
                <div className="relative mt-1">
                  <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@futa.edu.ng"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm focus:border-futa-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setMode('FORGOT_PASSWORD')}
                    className="text-xs font-semibold text-futa-700 hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative mt-1">
                  <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-10 text-sm focus:border-futa-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-2.5 rounded-md p-0.5 text-slate-400 transition hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-futa-700 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-futa-800 disabled:opacity-50"
              >
                {isSubmitting ? 'Signing In...' : 'Sign In'}
                <ArrowRight className="h-4 w-4" />
              </button>

              {process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID && (
                <>
                  <div className="relative py-1 text-center">
                    <span className="bg-white px-2 text-xs text-slate-400">or continue with</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => googleSignIn()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <UserCheck className="h-4 w-4 text-futa-700" />
                    Continue with Google
                  </button>
                </>
              )}
            </form>
          )}

          {/* REGISTER FORM */}
          {mode === 'REGISTER' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Full Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your full name"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-futa-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Matric Number
                  </label>
                  <input
                    type="text"
                    required
                    value={matricNumber}
                    onChange={(e) => setMatricNumber(e.target.value)}
                    placeholder="e.g. CSC/21/0412"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm uppercase focus:border-futa-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@futa.edu.ng"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-futa-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">School</label>
                  <select
                    value={schoolId}
                    onChange={(e) => handleSchoolChange(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-futa-600 focus:outline-none"
                  >
                    {schools.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Department</label>
                  <select
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-futa-600 focus:outline-none"
                  >
                    {(selectedSchool?.departments || []).length === 0 ? (
                      <option value="">Pending Departments</option>
                    ) : (
                      (selectedSchool?.departments || []).map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.code})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Current Level (200 to 500 Level)
                </label>
                <div className="mt-1 grid grid-cols-4 gap-2">
                  {LEVELS.map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setLevel(lvl)}
                      className={`rounded-xl border py-2 text-xs font-bold transition ${
                        level === lvl
                          ? 'border-futa-700 bg-futa-700 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {lvl}L
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Password (min 8 characters)
                </label>
                <div className="relative mt-1">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="w-full rounded-xl border border-slate-300 py-2 pl-3 pr-10 text-sm focus:border-futa-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-2 rounded-md p-0.5 text-slate-400 transition hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-xl bg-futa-700 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-futa-800 disabled:opacity-50"
              >
                {isSubmitting ? 'Creating Account...' : 'Create Account & Send OTP'}
              </button>
            </form>
          )}

          {/* VERIFY 6-DIGIT EMAIL OTP */}
          {mode === 'VERIFY_OTP' && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <p className="text-xs text-slate-600">
                Enter the 6-digit verification code emailed to <strong>{email}</strong>. The code
                expires in 10 minutes.
              </p>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  6-Digit Verification Code
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.5em] text-futa-900 focus:border-futa-600 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-xl bg-futa-700 py-2.5 text-sm font-bold text-white hover:bg-futa-800 disabled:opacity-50"
              >
                {isSubmitting ? 'Verifying...' : 'Verify Email & Continue'}
              </button>

              <div className="flex items-center justify-between pt-2 text-xs">
                <button
                  type="button"
                  disabled={cooldownSeconds > 0}
                  onClick={handleResendOtp}
                  className="inline-flex items-center gap-1.5 font-semibold text-futa-700 disabled:text-slate-400"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {cooldownSeconds > 0
                    ? `Resend OTP in ${cooldownSeconds}s`
                    : 'Resend 6-Digit OTP'}
                </button>

                <button
                  type="button"
                  onClick={() => setMode('LOGIN')}
                  className="text-slate-500 hover:underline"
                >
                  Back to Sign In
                </button>
              </div>
            </form>
          )}

          {/* FORGOT PASSWORD */}
          {mode === 'FORGOT_PASSWORD' && (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <p className="text-xs text-slate-600">
                Enter your registered email address to receive a 6-digit password reset code.
              </p>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@futa.edu.ng"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-futa-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-futa-700 py-2.5 text-sm font-bold text-white hover:bg-futa-800 disabled:opacity-50"
              >
                <KeyRound className="h-4 w-4" />
                {isSubmitting ? 'Sending...' : 'Send Password Reset Code'}
              </button>
              <button
                type="button"
                onClick={() => setMode('LOGIN')}
                className="w-full text-center text-xs font-medium text-slate-500 hover:underline"
              >
                Back to Sign In
              </button>
            </form>
          )}

          {/* RESET PASSWORD */}
          {mode === 'RESET_PASSWORD' && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  6-Digit Reset Code
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-lg font-bold tracking-widest"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  New Password
                </label>
                <div className="relative mt-1">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-3.5 pr-10 text-sm focus:border-futa-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-2.5 rounded-md p-0.5 text-slate-400 transition hover:text-slate-700"
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-xl bg-futa-700 py-2.5 text-sm font-bold text-white hover:bg-futa-800 disabled:opacity-50"
              >
                {isSubmitting ? 'Saving...' : 'Save New Password'}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Slide Indicator Dots & Footer */}
      <div className="relative z-10 mt-6 flex flex-col items-center gap-2 text-center">
        <div className="flex items-center gap-2">
          {AUTH_BG_SLIDES.map((slide, idx) => (
            <button
              key={slide.id}
              type="button"
              onClick={() => setActiveSlide(idx)}
              aria-label={`Show ${slide.label} background`}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                idx === activeSlide ? 'w-6 bg-white' : 'w-1.5 bg-white/40 hover:bg-white/70'
              }`}
            />
          ))}
        </div>
        <p className="text-[11px] text-white/75">
          {new Date().getFullYear()} © FUTA StudyHub • Built for Students
        </p>
      </div>
    </div>
  );
}
