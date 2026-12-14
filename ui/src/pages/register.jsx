import React, { useState } from 'react';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  User,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ShieldCheck,
  Loader2,
  KeyRound,
  ArrowLeft,
  Layers,
  Phone,
  Building2,
  Briefcase,
  MessageSquare,
  CalendarCheck,
  ChevronDown
} from 'lucide-react';

/**
 * Main Portal Component
 * Features:
 * - Split-screen responsive layout (Plum #401457 brand panel + crisp White form panel)
 * - Toggle between 'signin', 'reservation', and 'forgot' (Password Reset) views
 * - Real-time inline validation & feedback banners
 * - Complete Reservation form with 2-column paired fields & confirmation summary view
 */
export default function App() {
  // Navigation state: 'signin' | 'reservation' | 'forgot'
  const [authMode, setAuthMode] = useState('signin');

  // Sign In / Forgot Password field states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  // Reservation form field states
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [resEmail, setResEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [profession, setProfession] = useState('');
  const [serviceInterest, setServiceInterest] = useState('');
  const [message, setMessage] = useState('');

  // Validation & UI status states
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null); // { type: 'success' | 'error', text: string }
  const [authenticatedUser, setAuthenticatedUser] = useState(null);
  const [reservationSummary, setReservationSummary] = useState(null);

  const serviceOptions = [
    'Monthly Tax Compliance',
    'Annual Tax on Income Declaration (TOI)',
    'Annual ACAR Filing',
    'Monthly Bookkeeping',
    'Tax Dispute',
    'Apply License to Ministry of Health',
    'Apply for Visa Extension',
    'Company Registration',
    'Apply for QIP',
    'Other Services: Please leave in Message Box Blow.',
  ];

  // Clear errors and status messages when switching modes
  const switchMode = (newMode) => {
    setAuthMode(newMode);
    setErrors({});
    setTouched({});
    setStatusMessage(null);
    setShowPassword(false);
  };

  // Validate individual fields across both Sign In and Reservation modes
  const validateField = (name, value) => {
    switch (name) {
      case 'email':
        if (!value.trim()) return 'Email address is required';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
          return 'Please enter a valid email address';
        }
        return '';
      case 'password':
        if (authMode !== 'signin') return '';
        if (!value) return 'Password is required';
        if (value.length < 8) return 'Password must be at least 8 characters';
        return '';
      case 'firstName':
        if (!value.trim()) return 'First name is required';
        return '';
      case 'lastName':
        if (!value.trim()) return 'Last name is required';
        return '';
      case 'resEmail':
        if (!value.trim()) return 'Email address is required';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
          return 'Please enter a valid email address';
        }
        return '';
      case 'phoneNumber':
        if (!value.trim()) return 'Phone number is required';
        if (!/^[+\d\s().-]{7,20}$/.test(value.trim())) {
          return 'Please enter a valid phone number';
        }
        return '';
      case 'serviceInterest':
        if (!value) return 'Please select a service';
        return '';
      default:
        return '';
    }
  };

  // Handle input blur for instant field feedback
  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const fieldValues = {
      email,
      password,
      firstName,
      lastName,
      resEmail,
      phoneNumber,
      companyName,
      profession,
      serviceInterest,
      message
    };
    const errorMsg = validateField(field, fieldValues[field] ?? '');
    setErrors((prev) => ({ ...prev, [field]: errorMsg }));
  };

  // Handle live input changes and clear error if resolved
  const handleChange = (field, value) => {
    switch (field) {
      case 'email':
        setEmail(value);
        break;
      case 'password':
        setPassword(value);
        break;
      case 'firstName':
        setFirstName(value);
        break;
      case 'lastName':
        setLastName(value);
        break;
      case 'resEmail':
        setResEmail(value);
        break;
      case 'phoneNumber':
        setPhoneNumber(value);
        break;
      case 'companyName':
        setCompanyName(value);
        break;
      case 'profession':
        setProfession(value);
        break;
      case 'serviceInterest':
        setServiceInterest(value);
        break;
      case 'message':
        setMessage(value);
        break;
      default:
        break;
    }

    if (touched[field]) {
      const errorMsg = validateField(field, value);
      setErrors((prev) => ({ ...prev, [field]: errorMsg }));
    }
    if (statusMessage) setStatusMessage(null);
  };

  // Primary Form Submission Handler
  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatusMessage(null);

    if (authMode === 'reservation') {
      const resErrors = {
        firstName: validateField('firstName', firstName),
        lastName: validateField('lastName', lastName),
        resEmail: validateField('resEmail', resEmail),
        phoneNumber: validateField('phoneNumber', phoneNumber),
        serviceInterest: validateField('serviceInterest', serviceInterest)
      };

      setErrors(resErrors);
      setTouched({
        firstName: true,
        lastName: true,
        resEmail: true,
        phoneNumber: true,
        serviceInterest: true
      });

      if (
        resErrors.firstName ||
        resErrors.lastName ||
        resErrors.resEmail ||
        resErrors.phoneNumber ||
        resErrors.serviceInterest
      ) {
        return;
      }

      setIsLoading(true);
      try {
        await new Promise((resolve) => setTimeout(resolve, 1200));
        setReservationSummary({
          fullName: `${firstName.trim()} ${lastName.trim()}`,
          email: resEmail.trim(),
          phoneNumber: phoneNumber.trim(),
          companyName: companyName.trim() || 'Not specified',
          profession: profession.trim() || 'Not specified',
          serviceInterest,
          message: message.trim()
        });
      } catch (err) {
        setStatusMessage({
          type: 'error',
          text: 'Could not submit your reservation. Please try again.'
        });
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // Validate Sign In or Forgot Password fields
    const emailError = validateField('email', email);
    const passwordError = authMode === 'signin' ? validateField('password', password) : '';

    setErrors({ email: emailError, password: passwordError });
    setTouched({ email: true, password: true });

    if (emailError || passwordError) {
      return;
    }

    setIsLoading(true);

    try {
      await new Promise((resolve) => setTimeout(resolve, 1200));

      if (authMode === 'forgot') {
        setStatusMessage({
          type: 'success',
          text: `Password reset instructions have been sent to ${email}.`
        });
      } else {
        const displayName = email.split('@')[0].replace(/[._-]/g, ' ');
        setAuthenticatedUser({
          name: displayName,
          email: email,
          method: 'Email & Password'
        });
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: 'An unexpected error occurred. Please try again.'
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Sign out handler for authenticated preview state
  const handleSignOut = () => {
    setAuthenticatedUser(null);
    setPassword('');
    setStatusMessage(null);
    setAuthMode('signin');
  };

  // Reset reservation form for submitting another or returning
  const handleResetReservation = (targetMode = 'reservation') => {
    setReservationSummary(null);
    setFirstName('');
    setLastName('');
    setResEmail('');
    setPhoneNumber('');
    setCompanyName('');
    setProfession('');
    setServiceInterest('');
    setMessage('');
    setErrors({});
    setTouched({});
    setStatusMessage(null);
    setAuthMode(targetMode);
  };

  return (
    <div className="min-h-screen w-full bg-[#F8F6FA] flex items-center justify-center p-4 sm:p-6 lg:p-8 font-sans text-slate-900 selection:bg-[#401457] selection:text-white">
      {/* Main Split-Screen Card Container */}
      <div className="w-full max-w-6xl bg-white rounded-3xl shadow-[0_24px_60px_-15px_rgba(64,20,87,0.16)] border border-[#401457]/10 overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[660px]">
        
        {/* LEFT PANEL: Deep Plum (#401457) Brand Identity & Value Proposition */}
        <div className="lg:col-span-5 bg-[#401457] text-white p-8 sm:p-10 lg:p-12 flex flex-col justify-between relative overflow-hidden">
          {/* Subtle Decorative Ambient Glows & Geometric Rings */}
          <div
            className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-purple-400/15 blur-3xl pointer-events-none"
            aria-hidden="true"
          />
          <div
            className="absolute -bottom-32 -left-20 w-80 h-80 rounded-full bg-fuchsia-400/15 blur-3xl pointer-events-none"
            aria-hidden="true"
          />
          <div
            className="absolute top-1/2 right-0 translate-x-1/2 -translate-y-1/2 w-96 h-96 rounded-full border border-white/10 pointer-events-none"
            aria-hidden="true"
          />
          <div
            className="absolute top-1/2 right-0 translate-x-1/3 -translate-y-1/2 w-64 h-64 rounded-full border border-white/10 pointer-events-none"
            aria-hidden="true"
          />

          {/* Top Brand Logo */}
          <div className="relative z-10">
            <div className="inline-flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur-md border border-white/20 flex items-center justify-center shadow-inner">
                <Layers className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-bold tracking-tight text-white">
                ShalomSolution<span className="text-purple-300 font-normal">.com.kh</span>
              </span>
            </div>
          </div>

          {/* Center Editorial Copy */}
          <div className="relative z-10 my-10 lg:my-0 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-medium text-purple-100">
              <Sparkles className="w-3.5 h-3.5 text-purple-300" />
              <span>
                {authMode === 'reservation'
                  ? 'Tailored Advisory & Solutions'
                  : 'Enterprise-Grade Workspace'}
              </span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-[1.15] text-white">
              {authMode === 'reservation'
                ? 'Reserve your dedicated consultation.'
                : authMode === 'forgot'
                ? 'Recover access to your workspace.'
                : 'Welcome back to your command center.'}
            </h1>

            <p className="text-purple-100/80 text-sm sm:text-base leading-relaxed">
              {authMode === 'reservation'
                ? 'Tell us about your organization and goals. Our specialists will prepare a customized roadmap ahead of your session.'
                : 'Streamline your team’s workflows, monitor real-time analytics, and collaborate securely in one unified platform.'}
            </p>

            {/* Feature Highlights */}
            <div className="pt-2 space-y-3">
              <div className="flex items-center gap-3 text-sm text-purple-100/90">
                <div className="w-6 h-6 rounded-full bg-white/10 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5 text-purple-200" />
                </div>
                <span>SOC2 Type II certified & end-to-end encrypted</span>
              </div>
              <div className="flex items-center gap-3 text-sm text-purple-100/90">
                <div className="w-6 h-6 rounded-full bg-white/10 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5 text-purple-200" />
                </div>
                <span>
                  {authMode === 'reservation'
                    ? 'Response guaranteed within 1 business day'
                    : 'Single sign-on & instant workspace provisioning'}
                </span>
              </div>
            </div>
          </div>

          {/* Bottom Testimonial / Social Proof Card */}
          <div className="relative z-10 pt-6 border-t border-white/15">
            <p className="text-xs sm:text-sm text-purple-100/90 italic leading-relaxed">
              “Shalom Solution transformed how our product and engineering teams ship releases. The interface is effortless.”
            </p>
            <div className="mt-3 flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-purple-300 to-white text-[#401457] font-bold text-xs flex items-center justify-center">
                EL
              </div>
              <div>
                <p className="text-xs font-semibold text-white">Elena Rostova</p>
                <p className="text-[11px] text-purple-200/75">VP of Product, Lumina Labs</p>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT PANEL: Crisp White (#FFFFFF) Sign In & Reservation Form */}
        <div className="lg:col-span-7 bg-white p-6 sm:p-10 lg:p-12 flex flex-col justify-center">
          {authenticatedUser ? (
            /* Authenticated Sign-In Success View */
            <div className="max-w-md mx-auto w-full text-center space-y-6 py-8">
              <div className="w-16 h-16 rounded-2xl bg-[#401457]/10 text-[#401457] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-9 h-9" />
              </div>

              <div className="space-y-2">
                <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-purple-100 text-[#401457]">
                  Authenticated via {authenticatedUser.method}
                </span>
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 capitalize">
                  Welcome, {authenticatedUser.name}!
                </h2>
                <p className="text-sm text-slate-500">
                  Signed in as <span className="font-medium text-slate-700">{authenticatedUser.email}</span>
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-[#FAF8FC] border border-[#401457]/10 text-left space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Session Status</span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    Active
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Persistence</span>
                  <span className="font-medium text-slate-700">
                    {rememberMe ? '30-Day Session Token' : 'Session Only'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSignOut}
                className="w-full py-3 px-4 rounded-xl bg-[#401457] hover:bg-[#531b70] active:bg-[#310e43] text-white font-semibold text-sm shadow-lg shadow-[#401457]/20 transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Sign out & return to login</span>
              </button>
            </div>
          ) : reservationSummary ? (
            /* Reservation Confirmation Summary View */
            <div className="max-w-lg mx-auto w-full space-y-6 py-4">
              <div className="text-center space-y-2">
                <div className="w-16 h-16 rounded-2xl bg-[#401457]/10 text-[#401457] flex items-center justify-center mx-auto mb-3">
                  <CalendarCheck className="w-9 h-9" />
                </div>
                <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-purple-100 text-[#401457]">
                  Reservation Confirmed
                </span>
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
                  Thank you, {reservationSummary.fullName}!
                </h2>
                <p className="text-sm text-slate-500">
                  We have received your request and sent a confirmation to{' '}
                  <span className="font-medium text-slate-700">{reservationSummary.email}</span>.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-[#FAF8FC] border border-[#401457]/15 space-y-3 text-xs sm:text-sm">
                <div className="flex items-center justify-between border-b border-[#401457]/10 pb-2.5">
                  <span className="text-slate-500">Service Selected</span>
                  <span className="font-semibold text-[#401457]">
                    {reservationSummary.serviceInterest}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                      Phone Number
                    </p>
                    <p className="font-medium text-slate-800 mt-0.5">
                      {reservationSummary.phoneNumber}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                      Company
                    </p>
                    <p className="font-medium text-slate-800 mt-0.5">
                      {reservationSummary.companyName}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                      Profession
                    </p>
                    <p className="font-medium text-slate-800 mt-0.5">
                      {reservationSummary.profession}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                      Reference ID
                    </p>
                    <p className="font-mono font-medium text-slate-800 mt-0.5">
                      #VSP-{Math.floor(100000 + Math.random() * 900000)}
                    </p>
                  </div>
                </div>
                {reservationSummary.message && (
                  <div className="pt-2 border-t border-[#401457]/10">
                    <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                      Project Notes
                    </p>
                    <p className="text-slate-700 mt-1 leading-relaxed">
                      {reservationSummary.message}
                    </p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  //onClick={() => handleResetReservation('reservation')}
                  onClick={() => navigate('/home')}
                  className="py-3 px-4 rounded-xl border border-[#401457]/25 text-[#401457] hover:bg-[#FAF8FC] font-semibold text-sm transition-all duration-200 cursor-pointer"
                >
                  Submit Another
                </button>
                <button
                  type="button"
                  onClick={() => handleResetReservation('signin')}
                  className="py-3 px-4 rounded-xl bg-[#401457] hover:bg-[#531b70] text-white font-semibold text-sm shadow-lg shadow-[#401457]/20 transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Back to Sign In</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            /* Main Auth / Reservation Form Container */
            <div
              className={`mx-auto w-full transition-all duration-200 ${
                authMode === 'reservation' ? 'max-w-xl' : 'max-w-md'
              }`}
            >
              {/* Top Mode Switcher Pill (Sign In / Make a Reservation) */}
              {authMode !== 'forgot' && (
                <div className="flex p-1 rounded-xl bg-[#F4EFF8] border border-[#401457]/10 mb-7">
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all duration-200 cursor-pointer ${
                      authMode === 'signin'
                        ? 'bg-white text-[#401457] shadow-sm'
                        : 'text-slate-600 hover:text-[#401457]'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('reservation')}
                    className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all duration-200 cursor-pointer ${
                      authMode === 'reservation'
                        ? 'bg-white text-[#401457] shadow-sm'
                        : 'text-slate-600 hover:text-[#401457]'
                    }`}
                  >
                    Make a Reservation
                  </button>
                </div>
              )}

              {/* Header Title & Subtitle */}
              <div className="mb-6">
                {authMode === 'forgot' && (
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#401457] hover:text-[#5c1e7d] mb-4 cursor-pointer group"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
                    <span>Back to Sign In</span>
                  </button>
                )}

                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                  {authMode === 'signin'
                    ? 'Sign in to Shalom Solution'
                    : authMode === 'reservation'
                    ? 'Book a Consultation'
                    : 'Reset your password'}
                </h2>
                <p className="text-sm text-slate-500 mt-1.5">
                  {authMode === 'signin'
                    ? 'Enter your credentials to access your account.'
                    : authMode === 'reservation'
                    ? 'Complete the reservation details below and our team will reach out.'
                    : 'Enter your email and we’ll send you a recovery link.'}
                </p>
              </div>

              {/* Global Feedback Alert Banner */}
              {statusMessage && (
                <div
                  role="alert"
                  className={`mb-6 p-3.5 rounded-xl border flex items-start gap-3 text-sm ${
                    statusMessage.type === 'success'
                      ? 'bg-purple-50/80 border-[#401457]/20 text-[#401457]'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  {statusMessage.type === 'success' ? (
                    <CheckCircle2 className="w-5 h-5 text-[#401457] shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <span className="leading-snug">{statusMessage.text}</span>
                </div>
              )}

              {/* Form */}
              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                {authMode === 'reservation' ? (
                  <>
                    {/* Row 1: First Name & Last Name */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="firstName"
                          className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5"
                        >
                          First Name <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                            <User
                              className={`w-4 h-4 transition-colors ${
                                errors.firstName && touched.firstName
                                  ? 'text-rose-500'
                                  : 'text-slate-400'
                              }`}
                            />
                          </div>
                          <input
                            id="firstName"
                            type="text"
                            autoComplete="given-name"
                            value={firstName}
                            onChange={(e) => handleChange('firstName', e.target.value)}
                            onBlur={() => handleBlur('firstName')}
                            placeholder="Ros"
                            className={`w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border rounded-xl transition-all duration-200 outline-none ${
                              errors.firstName && touched.firstName
                                ? 'border-rose-400 focus:ring-4 focus:ring-rose-500/10'
                                : 'border-slate-200 hover:border-[#401457]/40 focus:border-[#401457] focus:ring-4 focus:ring-[#401457]/10'
                            }`}
                          />
                        </div>
                        {errors.firstName && touched.firstName && (
                          <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{errors.firstName}</span>
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="lastName"
                          className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5"
                        >
                          Last Name <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                            <User
                              className={`w-4 h-4 transition-colors ${
                                errors.lastName && touched.lastName
                                  ? 'text-rose-500'
                                  : 'text-slate-400'
                              }`}
                            />
                          </div>
                          <input
                            id="lastName"
                            type="text"
                            autoComplete="family-name"
                            value={lastName}
                            onChange={(e) => handleChange('lastName', e.target.value)}
                            onBlur={() => handleBlur('lastName')}
                            placeholder="Someta"
                            className={`w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border rounded-xl transition-all duration-200 outline-none ${
                              errors.lastName && touched.lastName
                                ? 'border-rose-400 focus:ring-4 focus:ring-rose-500/10'
                                : 'border-slate-200 hover:border-[#401457]/40 focus:border-[#401457] focus:ring-4 focus:ring-[#401457]/10'
                            }`}
                          />
                        </div>
                        {errors.lastName && touched.lastName && (
                          <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{errors.lastName}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Row 2: Email & Phone Number */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="resEmail"
                          className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5"
                        >
                          Email <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                            <Mail
                              className={`w-4 h-4 transition-colors ${
                                errors.resEmail && touched.resEmail
                                  ? 'text-rose-500'
                                  : 'text-slate-400'
                              }`}
                            />
                          </div>
                          <input
                            id="resEmail"
                            type="email"
                            autoComplete="email"
                            value={resEmail}
                            onChange={(e) => handleChange('resEmail', e.target.value)}
                            onBlur={() => handleBlur('resEmail')}
                            placeholder="someta@example.com"
                            className={`w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border rounded-xl transition-all duration-200 outline-none ${
                              errors.resEmail && touched.resEmail
                                ? 'border-rose-400 focus:ring-4 focus:ring-rose-500/10'
                                : 'border-slate-200 hover:border-[#401457]/40 focus:border-[#401457] focus:ring-4 focus:ring-[#401457]/10'
                            }`}
                          />
                        </div>
                        {errors.resEmail && touched.resEmail && (
                          <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{errors.resEmail}</span>
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="phoneNumber"
                          className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5"
                        >
                          Phone Number <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                            <Phone
                              className={`w-4 h-4 transition-colors ${
                                errors.phoneNumber && touched.phoneNumber
                                  ? 'text-rose-500'
                                  : 'text-slate-400'
                              }`}
                            />
                          </div>
                          <input
                            id="phoneNumber"
                            type="tel"
                            autoComplete="tel"
                            value={phoneNumber}
                            onChange={(e) => handleChange('phoneNumber', e.target.value)}
                            onBlur={() => handleBlur('phoneNumber')}
                            placeholder="+855 123-456-789"
                            className={`w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border rounded-xl transition-all duration-200 outline-none ${
                              errors.phoneNumber && touched.phoneNumber
                                ? 'border-rose-400 focus:ring-4 focus:ring-rose-500/10'
                                : 'border-slate-200 hover:border-[#401457]/40 focus:border-[#401457] focus:ring-4 focus:ring-[#401457]/10'
                            }`}
                          />
                        </div>
                        {errors.phoneNumber && touched.phoneNumber && (
                          <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{errors.phoneNumber}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Row 3: Company Name & Profession */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="companyName"
                          className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5"
                        >
                          Company Name
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                            <Building2 className="w-4 h-4 text-slate-400" />
                          </div>
                          <input
                            id="companyName"
                            type="text"
                            autoComplete="organization"
                            value={companyName}
                            onChange={(e) => handleChange('companyName', e.target.value)}
                            placeholder="Shalom Solution"
                            className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-200 hover:border-[#401457]/40 focus:border-[#401457] focus:ring-4 focus:ring-[#401457]/10 rounded-xl transition-all duration-200 outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="profession"
                          className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5"
                        >
                          Profession
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                            <Briefcase className="w-4 h-4 text-slate-400" />
                          </div>
                          <input
                            id="profession"
                            type="text"
                            autoComplete="organization-title"
                            value={profession}
                            onChange={(e) => handleChange('profession', e.target.value)}
                            placeholder="Product Director"
                            className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-200 hover:border-[#401457]/40 focus:border-[#401457] focus:ring-4 focus:ring-[#401457]/10 rounded-xl transition-all duration-200 outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Row 4: Which service are you interested in? */}
                    <div>
                      <label
                        htmlFor="serviceInterest"
                        className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5"
                      >
                        Which service are you interested in? <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <select
                          id="serviceInterest"
                          value={serviceInterest}
                          onChange={(e) => handleChange('serviceInterest', e.target.value)}
                          onBlur={() => handleBlur('serviceInterest')}
                          className={`w-full appearance-none pl-3.5 pr-10 py-2.5 text-sm bg-white border rounded-xl transition-all duration-200 outline-none cursor-pointer ${
                            !serviceInterest ? 'text-slate-400' : 'text-slate-900'
                          } ${
                            errors.serviceInterest && touched.serviceInterest
                              ? 'border-rose-400 focus:ring-4 focus:ring-rose-500/10'
                              : 'border-slate-200 hover:border-[#401457]/40 focus:border-[#401457] focus:ring-4 focus:ring-[#401457]/10'
                          }`}
                        >
                          <option value="" disabled>
                            Select a service...
                          </option>
                          {serviceOptions.map((service) => (
                            <option key={service} value={service} className="text-slate-900">
                              {service}
                            </option>
                          ))}
                        </select>
                        <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none">
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        </div>
                      </div>
                      {errors.serviceInterest && touched.serviceInterest && (
                        <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{errors.serviceInterest}</span>
                        </p>
                      )}
                    </div>

                    {/* Row 5: Message */}
                    <div>
                      <label
                        htmlFor="message"
                        className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5"
                      >
                        Message
                      </label>
                      <div className="relative">
                        <div className="absolute top-3 left-3.5 pointer-events-none">
                          <MessageSquare className="w-4 h-4 text-slate-400" />
                        </div>
                        <textarea
                          id="message"
                          rows={3}
                          value={message}
                          onChange={(e) => handleChange('message', e.target.value)}
                          placeholder="Tell us about your project timeline, team size, or specific requirements..."
                          className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-200 hover:border-[#401457]/40 focus:border-[#401457] focus:ring-4 focus:ring-[#401457]/10 rounded-xl transition-all duration-200 outline-none resize-none"
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    {/* Sign In / Forgot Password: Email Address Input */}
                    <div>
                      <label
                        htmlFor="email"
                        className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5"
                      >
                        Email Address
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                          <Mail
                            className={`w-4 h-4 transition-colors ${
                              errors.email && touched.email ? 'text-rose-500' : 'text-slate-400'
                            }`}
                          />
                        </div>
                        <input
                          id="email"
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => handleChange('email', e.target.value)}
                          onBlur={() => handleBlur('email')}
                          placeholder="someta@example.com"
                          className={`w-full pl-10 pr-4 py-2.5 text-sm bg-white border rounded-xl transition-all duration-200 outline-none ${
                            errors.email && touched.email
                              ? 'border-rose-400 focus:ring-4 focus:ring-rose-500/10'
                              : 'border-slate-200 hover:border-[#401457]/40 focus:border-[#401457] focus:ring-4 focus:ring-[#401457]/10'
                          }`}
                        />
                      </div>
                      {errors.email && touched.email && (
                        <p className="mt-1.5 text-xs text-rose-600 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{errors.email}</span>
                        </p>
                      )}
                    </div>

                    {/* Sign In: Password Input */}
                    {authMode === 'signin' && (
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label
                            htmlFor="password"
                            className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
                          >
                            Password
                          </label>
                          <button
                            type="button"
                            onClick={() => switchMode('forgot')}
                            className="text-xs font-semibold text-[#401457] hover:text-[#632086] hover:underline transition-colors cursor-pointer"
                          >
                            Forgot password?
                          </button>
                        </div>

                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                            <Lock
                              className={`w-4 h-4 transition-colors ${
                                errors.password && touched.password
                                  ? 'text-rose-500'
                                  : 'text-slate-400'
                              }`}
                            />
                          </div>
                          <input
                            id="password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="current-password"
                            value={password}
                            onChange={(e) => handleChange('password', e.target.value)}
                            onBlur={() => handleBlur('password')}
                            placeholder="••••••••"
                            className={`w-full pl-10 pr-11 py-2.5 text-sm bg-white border rounded-xl transition-all duration-200 outline-none ${
                              errors.password && touched.password
                                ? 'border-rose-400 focus:ring-4 focus:ring-rose-500/10'
                                : 'border-slate-200 hover:border-[#401457]/40 focus:border-[#401457] focus:ring-4 focus:ring-[#401457]/10'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-[#401457] transition-colors cursor-pointer"
                          >
                            {showPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>

                        {errors.password && touched.password && (
                          <p className="mt-1.5 text-xs text-rose-600 flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{errors.password}</span>
                          </p>
                        )}
                      </div>
                    )}

                    {/* Sign In: Remember Me Checkbox */}
                    {authMode === 'signin' && (
                      <div className="flex items-center justify-between pt-1">
                        <label className="inline-flex items-center gap-2.5 cursor-pointer select-none group">
                          <div className="relative flex items-center justify-center">
                            <input
                              type="checkbox"
                              checked={rememberMe}
                              onChange={(e) => setRememberMe(e.target.checked)}
                              className="peer sr-only"
                            />
                            <div className="w-4 h-4 rounded border border-slate-300 bg-white peer-checked:bg-[#401457] peer-checked:border-[#401457] peer-focus-visible:ring-4 peer-focus-visible:ring-[#401457]/20 transition-all flex items-center justify-center">
                              <svg
                                className={`w-3 h-3 text-white transition-transform duration-150 ${
                                  rememberMe ? 'scale-100' : 'scale-0'
                                }`}
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                strokeWidth={3}
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  d="M5 13l4 4L19 7"
                                />
                              </svg>
                            </div>
                          </div>
                          <span className="text-xs font-medium text-slate-600 group-hover:text-slate-900 transition-colors">
                            Remember me for 30 days
                          </span>
                        </label>
                      </div>
                    )}
                  </>
                )}

                {/* Primary Submit CTA Button */}
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full mt-2 py-3 px-4 rounded-xl bg-[#401457] hover:bg-[#531b70] active:bg-[#310e43] disabled:opacity-70 disabled:cursor-not-allowed text-white font-semibold text-sm shadow-lg shadow-[#401457]/25 hover:shadow-[#401457]/35 transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer group"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>
                        {authMode === 'signin'
                          ? 'Signing in...'
                          : authMode === 'reservation'
                          ? 'Submitting Reservation...'
                          : 'Sending link...'}
                      </span>
                    </>
                  ) : (
                    <>
                      {authMode === 'forgot' && <KeyRound className="w-4 h-4" />}
                      {authMode === 'reservation' && <CalendarCheck className="w-4 h-4" />}
                      <span>
                        {authMode === 'signin'
                          ? 'Sign In'
                          : authMode === 'reservation'
                          ? 'Submit Reservation'
                          : 'Send Reset Link'}
                      </span>
                      {authMode === 'signin' && (
                        <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                      )}
                    </>
                  )}
                </button>
              </form>

              {/* Bottom Toggle Link */}
              <p className="mt-6 text-center text-xs sm:text-sm text-slate-500">
                {authMode === 'signin' ? (
                  <>
                    Need a tailored consultation?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('reservation')}
                      className="font-semibold text-[#401457] hover:text-[#632086] hover:underline transition-colors cursor-pointer"
                    >
                      Make a reservation
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('signin')}
                      className="font-semibold text-[#401457] hover:text-[#632086] hover:underline transition-colors cursor-pointer"
                    >
                      Sign in
                    </button>
                  </>
                )}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
