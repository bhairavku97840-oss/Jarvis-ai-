import React, {useState} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  Globe,
  Info,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  User,
} from 'lucide-react';
import type {AuthScreen, LanguageCode} from '../types';
import {LANGUAGES, getLanguageByCode} from '../data/languages';
import {useFirebase} from '../contexts/FirebaseContext';
import {getFirebaseConsoleUrl, mapFirebaseAuthError} from '../firebase';
import {JarvisOrb} from './JarvisOrb';

const BACKDROP_URL = '/src/assets/images/jarvis_welcome_backdrop_1796638029025.jpg';

interface AuthFlowProps {
  language: LanguageCode;
  onChangeLanguage: (code: LanguageCode) => void;
  onContinueAsGuest: (displayName?: string) => void;
  geminiConfigured: boolean | null;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export const AuthFlow: React.FC<AuthFlowProps> = ({
  language,
  onChangeLanguage,
  onContinueAsGuest,
  geminiConfigured,
}) => {
  const {
    configValidation,
    firestoreStatus,
    firestoreDetail,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    sendPasswordReset,
    retestConnection,
  } = useFirebase();

  const [screen, setScreen] = useState<AuthScreen>('welcome');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [retesting, setRetesting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [showConsoleLink, setShowConsoleLink] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const isHi = language === 'hi';
  const langMeta = getLanguageByCode(language);
  const isFirebaseReady = configValidation.isValid && firestoreStatus === 'connected';
  const isFirebaseChecking = configValidation.isValid && firestoreStatus === 'checking';
  const isFirebaseUnavailable =
    !configValidation.isValid || firestoreStatus === 'offline' || firestoreStatus === 'error';

  const switchScreen = (next: AuthScreen) => {
    setScreen(next);
    setFormError(null);
    setSuccessNotice(null);
    setShowConsoleLink(false);
    setPassword('');
    setConfirmPassword('');
  };

  const handleRetest = async () => {
    setRetesting(true);
    try {
      await retestConnection();
    } finally {
      setRetesting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (submitting) return;
    setFormError(null);
    setSuccessNotice(null);
    setShowConsoleLink(false);

    if (!configValidation.isValid) {
      setFormError(
        isHi
          ? 'Firebase कॉन्फ़िगरेशन अधूरा है। कृपया नीचे लोकल गेस्ट मोड का उपयोग करें।'
          : 'Firebase configuration is incomplete. Please continue in Local Guest Mode below.',
      );
      return;
    }

    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setFormError(mapFirebaseAuthError(err, isHi));
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);
    setSuccessNotice(null);
    setShowConsoleLink(false);

    if (!isValidEmail(email)) {
      setFormError(isHi ? 'कृपया एक मान्य ईमेल पता दर्ज करें।' : 'Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setFormError(
        isHi ? 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।' : 'Password must be at least 6 characters.',
      );
      return;
    }

    setSubmitting(true);
    try {
      await signInWithEmail(email, password);
      setPassword('');
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as {code: unknown}).code)
          : '';
      if (code === 'auth/operation-not-allowed') {
        setShowConsoleLink(true);
      }
      setFormError(mapFirebaseAuthError(err, isHi));
      setPassword('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);
    setSuccessNotice(null);
    setShowConsoleLink(false);

    if (displayName.trim().length < 2) {
      setFormError(
        isHi
          ? 'कृपया अपना नाम दर्ज करें (कम से कम 2 अक्षर)।'
          : 'Please enter your name (at least 2 characters).',
      );
      return;
    }
    if (!isValidEmail(email)) {
      setFormError(isHi ? 'कृपया एक मान्य ईमेल पता दर्ज करें।' : 'Please enter a valid email address.');
      return;
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setFormError(
        isHi
          ? 'मज़बूत पासवर्ड के लिए कम से कम 8 अक्षर, एक लेटर और एक अंक शामिल करें।'
          : 'Use at least 8 characters including a letter and a number.',
      );
      return;
    }
    if (password !== confirmPassword) {
      setFormError(isHi ? 'दोनों पासवर्ड मेल नहीं खाते।' : 'Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await registerWithEmail(displayName, email, password);
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as {code: unknown}).code)
          : '';
      if (code === 'auth/operation-not-allowed') {
        setShowConsoleLink(true);
      }
      setFormError(mapFirebaseAuthError(err, isHi));
      setPassword('');
      setConfirmPassword('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);
    setSuccessNotice(null);
    setShowConsoleLink(false);

    if (!isValidEmail(email)) {
      setFormError(isHi ? 'कृपया एक मान्य ईमेल पता दर्ज करें।' : 'Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      await sendPasswordReset(email);
      setSuccessNotice(
        isHi
          ? `${email.trim()} पर पासवर्ड रीसेट लिंक भेज दिया गया है (यदि यह ईमेल पंजीकृत है)। अपना इनबॉक्स व स्पैम फ़ोल्डर जांचें।`
          : `Password reset email sent to ${email.trim()} (if an account exists). Please check your inbox and spam folder.`,
      );
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as {code: unknown}).code)
          : '';
      if (code === 'auth/operation-not-allowed') {
        setShowConsoleLink(true);
      }
      setFormError(mapFirebaseAuthError(err, isHi));
    } finally {
      setSubmitting(false);
    }
  };

  const renderGoogleButton = (className = 'w-full h-11') => (
    <button
      type="button"
      disabled={submitting || !configValidation.isValid}
      onClick={() => void handleGoogleSignIn()}
      className={`${className} rounded-xl bg-white/[0.06] hover:bg-white/[0.11] disabled:opacity-50 border border-white/15 text-sm font-medium text-white inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:cursor-not-allowed`}
    >
      {submitting ? (
        <Loader2 className="w-4 h-4 animate-spin text-[#00D9FF]" />
      ) : (
        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
          />
        </svg>
      )}
      <span>{isHi ? 'Google से जारी रखें' : 'Continue with Google'}</span>
    </button>
  );

  return (
    <div
      dir={langMeta.dir}
      className="min-h-screen bg-[#080B12] text-[#F1F5F9] flex flex-col lg:grid lg:grid-cols-12"
    >
      {/* Left cinematic optical showcase (desktop 7 cols, compact top banner on mobile) */}
      <div className="relative lg:col-span-7 overflow-hidden bg-[#080B12] flex flex-col justify-between p-6 sm:p-10 lg:p-14 border-b lg:border-b-0 lg:border-e border-white/[0.08]">
        {!imgFailed ? (
          <img
            src={BACKDROP_URL}
            alt="Precision electric blue optical lens rings in deep space"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none select-none"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#080B12] via-[#0E1A30] to-[#080B12] pointer-events-none" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#080B12] via-[#080B12]/55 to-[#080B12]/70 pointer-events-none" />

        {/* Top brand mark */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <JarvisOrb size="xs" />
            <span className="font-display text-lg font-semibold tracking-tight text-white whitespace-nowrap">
              JARVIS AI
            </span>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-300 bg-[#101827]/80 backdrop-blur-md border border-white/10 rounded-lg px-2.5 py-1.5">
            <Globe className="w-3.5 h-3.5 text-[#00D9FF] shrink-0" />
            <span className="sr-only">Language</span>
            <select
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
              className="bg-transparent text-slate-100 text-xs font-medium focus:outline-none cursor-pointer"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="bg-[#101827] text-slate-100">
                  {l.nativeName} ({l.name})
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Hero statement */}
        <div className="relative z-10 my-10 lg:my-0 max-w-xl">
          <div className="text-xs text-[#00D9FF] font-medium tracking-wide mb-3">
            {isHi
              ? 'JARVIS AI · लाइव वॉइस, चैट और क्लाउड सिंक'
              : 'JARVIS AI · Live Voice, Chat & Cloud Sync'}
          </div>
          <h1
            className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight text-white leading-[1.15]"
            style={{textWrap: 'balance'}}
          >
            {isHi
              ? 'आपका व्यक्तिगत इंटेलिजेंट असिस्टेंट'
              : 'Your personal intelligent assistant, built with clarity.'}
          </h1>
          <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed max-w-lg">
            {langMeta.welcomeGreeting}
          </p>

          <div className="mt-8 pt-6 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-5 text-xs">
            <div>
              <div className="text-white font-medium mb-1">
                {isHi ? '17+ भाषाएं' : '17+ Languages'}
              </div>
              <div className="text-slate-400 leading-relaxed">
                {isHi
                  ? 'हिन्दी डिफ़ॉल्ट, Urdu व Arabic RTL सपोर्ट'
                  : 'Hindi default with Unicode & RTL script support'}
              </div>
            </div>
            <div>
              <div className="text-white font-medium mb-1">
                {isHi ? 'सुरक्षित बैकएंड' : 'Server-Side AI'}
              </div>
              <div className="text-slate-400 leading-relaxed">
                {geminiConfigured === false
                  ? isHi
                    ? 'Gemini कुंजी सेटअप शेष'
                    : 'Gemini API setup required'
                  : isHi
                    ? 'Gemini API सुरक्षित सर्वर रूट द्वारा'
                    : 'Gemini API key isolated strictly on server'}
              </div>
            </div>
            <div>
              <div className="text-white font-medium mb-1">
                {isHi ? 'Firebase क्लाउड सिंक' : 'Firebase Cloud Sync'}
              </div>
              <div className="text-slate-400 leading-relaxed">
                {isFirebaseReady
                  ? isHi
                    ? 'सुरक्षित अकाउंट और रियल-टाइम Firestore इतिहास'
                    : 'Private accounts with real-time Firestore history'
                  : isHi
                    ? 'Android, Tablet व Windows PWA सपोर्ट'
                    : 'Works across Android, tablet, and Windows'}
              </div>
            </div>
          </div>
        </div>

        {/* Quiet bottom line */}
        <div className="relative z-10 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
          <span>JARVIS AI</span>
          <span aria-hidden="true">·</span>
          <span>
            {geminiConfigured === true
              ? isHi
                ? 'Gemini सर्वर तैयार'
                : 'Gemini server ready'
              : geminiConfigured === false
                ? isHi
                  ? 'Gemini सेटअप आवश्यक'
                  : 'Gemini setup needed'
                : isHi
                  ? 'सर्वर स्थिति जाँच जारी'
                  : 'Checking server status'}
          </span>
          <span aria-hidden="true">·</span>
          <span
            className={`inline-flex items-center gap-1.5 ${
              isFirebaseReady
                ? 'text-emerald-400'
                : isFirebaseChecking
                  ? 'text-slate-300'
                  : 'text-amber-300'
            }`}
          >
            {isFirebaseReady ? (
              <>
                <Cloud className="w-3.5 h-3.5" />
                <span>{isHi ? 'Firebase कनेक्टेड' : 'Firebase connected'}</span>
              </>
            ) : isFirebaseChecking ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{isHi ? 'Firebase जाँच...' : 'Checking Firebase...'}</span>
              </>
            ) : (
              <>
                <CloudOff className="w-3.5 h-3.5" />
                <span>{isHi ? 'Firebase ऑफ़लाइन' : 'Firebase unavailable'}</span>
              </>
            )}
          </span>
        </div>
      </div>

      {/* Right auth panel (5 cols) */}
      <div className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10 lg:p-12 bg-[#080B12]">
        <div className="w-full max-w-md">
          {/* Show warning ONLY when Firebase is genuinely missing config or offline/error */}
          {isFirebaseUnavailable && (
            <div className="mb-6 rounded-xl border border-amber-400/25 bg-amber-500/[0.06] px-4 py-3 text-xs text-amber-200/95 leading-relaxed flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-medium text-amber-100">
                    {!configValidation.isValid
                      ? isHi
                        ? 'Firebase कॉन्फ़िगरेशन अधूरा: '
                        : 'Firebase config incomplete: '
                      : firestoreStatus === 'offline'
                        ? isHi
                          ? 'Firebase ऑफ़लाइन: '
                          : 'Firebase offline: '
                        : isHi
                          ? 'Firebase कनेक्शन त्रुटि: '
                          : 'Firebase connection notice: '}
                  </span>
                  {!configValidation.isValid
                    ? isHi
                      ? `आवश्यक फ़ील्ड गायब हैं (${[
                          ...configValidation.missingFields,
                          ...configValidation.invalidFields,
                        ].join(', ')})। आप नीचे लोकल गेस्ट मोड का उपयोग कर सकते हैं।`
                      : `Missing fields: ${[
                          ...configValidation.missingFields,
                          ...configValidation.invalidFields,
                        ].join(', ')}. Local Guest Mode remains available below.`
                    : firestoreDetail ||
                      (isHi
                        ? 'नेटवर्क वापस आने पर स्वचालित रीकनेक्ट होगा। अभी आप लोकल गेस्ट मोड में चैट जारी रख सकते हैं।'
                        : 'Will reconnect automatically when online. You can use Local Guest Mode below anytime.')}
                </div>
              </div>
              {configValidation.isValid && (
                <button
                  type="button"
                  onClick={() => void handleRetest()}
                  disabled={retesting}
                  title={isHi ? 'पुनः जाँचें' : 'Retry connection'}
                  className="p-1.5 rounded-lg hover:bg-amber-400/15 text-amber-200 shrink-0 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${retesting ? 'animate-spin' : ''}`} />
                </button>
              )}
            </div>
          )}

          {screen === 'welcome' && (
            <div className="rounded-2xl bg-[#101827]/90 border border-white/10 p-6 sm:p-8">
              <div className="flex justify-center mb-5">
                <JarvisOrb size="md" />
              </div>
              <h2 className="font-display text-2xl font-semibold text-white text-center">
                {isHi ? 'JARVIS AI में स्वागत है' : 'Welcome to JARVIS AI'}
              </h2>
              <p className="mt-2 text-sm text-slate-400 text-center leading-relaxed">
                {isFirebaseReady
                  ? isHi
                    ? 'क्लाउड सिंक के लिए साइन इन करें या सीधे लोकल गेस्ट मोड में शुरू करें।'
                    : 'Sign in for private cross-device chat sync, or continue in Local Guest Mode.'
                  : isHi
                    ? 'शुरू करने के लिए नीचे विकल्प चुनें।'
                    : 'Choose how to continue below.'}
              </p>

              {formError && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-red-400/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Primary Firebase Auth options when connected */}
              {configValidation.isValid && (
                <div className="mt-6 space-y-3">
                  {renderGoogleButton('w-full h-11')}
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => switchScreen('login')}
                      className="h-11 rounded-xl bg-[#168BFF] hover:bg-[#1E94FF] disabled:opacity-50 text-sm font-medium text-white transition-colors cursor-pointer whitespace-nowrap shadow-[0_0_24px_rgba(22,139,255,0.22)]"
                    >
                      {isHi ? 'ईमेल लॉगिन' : 'Email Log in'}
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => switchScreen('register')}
                      className="h-11 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] disabled:opacity-50 border border-white/10 text-sm font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {isHi ? 'अकाउंट बनाएं' : 'Create account'}
                    </button>
                  </div>
                  {isFirebaseReady && (
                    <p className="text-[11px] text-emerald-400/90 text-center flex items-center justify-center gap-1.5 pt-0.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {isHi
                          ? 'Firebase Auth व Cloud Firestore सुरक्षित रूप से कनेक्टेड हैं'
                          : 'Firebase Auth & Cloud Firestore connected'}
                      </span>
                    </p>
                  )}
                </div>
              )}

              <div className="my-6 flex items-center gap-3 text-xs text-slate-500">
                <div className="h-px flex-1 bg-white/10" />
                <span>{isHi ? 'या लोकल गेस्ट मोड' : 'or Local Guest Mode'}</span>
                <div className="h-px flex-1 bg-white/10" />
              </div>

              {/* Local Guest Mode (always available, even offline) */}
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="guest-name"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    {isHi ? 'आपका नाम (वैकल्पिक)' : 'Display name (optional)'}
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="guest-name"
                      type="text"
                      maxLength={60}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder={isHi ? 'उदा. आरव शर्मा' : 'e.g. Aarav Sharma'}
                      className="w-full h-11 ps-10 pe-3.5 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:border-[#168BFF] focus:outline-none transition-colors"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onContinueAsGuest(displayName.trim() || undefined)}
                  className={`w-full h-11 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.99] ${
                    configValidation.isValid
                      ? 'bg-white/[0.05] hover:bg-white/[0.09] border border-white/12 text-slate-100'
                      : 'bg-[#168BFF] hover:bg-[#1E94FF] text-white shadow-[0_0_24px_rgba(22,139,255,0.28)]'
                  }`}
                >
                  <span>{isHi ? 'लोकल गेस्ट मोड में शुरू करें' : 'Continue in Local Guest Mode'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <p className="text-[11px] text-slate-400 text-center">
                  {isHi
                    ? 'बातचीत केवल इसी ब्राउज़र में सहेजी जाएगी (बिना क्लाउड सिंक)।'
                    : 'Saves conversations locally in this browser only — no account required.'}
                </p>
              </div>
            </div>
          )}

          {screen !== 'welcome' && (
            <div className="rounded-2xl bg-[#101827]/90 border border-white/10 p-6 sm:p-8">
              <button
                type="button"
                onClick={() => switchScreen('welcome')}
                className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors mb-5 cursor-pointer min-h-[32px]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{isHi ? 'वापस जाएं' : 'Back to welcome'}</span>
              </button>

              <h2 className="font-display text-2xl font-semibold text-white">
                {screen === 'login' && (isHi ? 'अकाउंट में लॉगिन करें' : 'Log in to JARVIS AI')}
                {screen === 'register' && (isHi ? 'नया अकाउंट बनाएं' : 'Create an account')}
                {screen === 'forgot' && (isHi ? 'पासवर्ड रीसेट करें' : 'Reset password')}
              </h2>
              <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                {screen === 'login' &&
                  (isHi
                    ? 'Firebase Authentication के लिए ईमेल व पासवर्ड या Google का उपयोग करें।'
                    : 'Sign in with Google or your email & password to sync chats across devices.')}
                {screen === 'register' &&
                  (isHi
                    ? 'नया Firebase अकाउंट बनाएं। साइन-अप के बाद सत्यापन ईमेल भेजा जाएगा।'
                    : 'Create your private account. A verification link will be emailed automatically.')}
                {screen === 'forgot' &&
                  (isHi
                    ? 'अपना पंजीकृत ईमेल दर्ज करें ताकि Firebase रीसेट लिंक भेजा जा सके।'
                    : 'Enter your registered email address to receive a password reset link.')}
              </p>

              {(screen === 'login' || screen === 'register') && (
                <>
                  <div className="mt-5">{renderGoogleButton('w-full h-11')}</div>

                  <div className="my-5 flex items-center gap-3 text-xs text-slate-500">
                    <div className="h-px flex-1 bg-white/10" />
                    <span>{isHi ? 'या ईमेल द्वारा' : 'or with email'}</span>
                    <div className="h-px flex-1 bg-white/10" />
                  </div>
                </>
              )}

              {formError && (
                <div
                  role="alert"
                  className="mb-4 rounded-xl border border-red-400/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200 space-y-2"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{formError}</span>
                  </div>
                  {showConsoleLink && (
                    <a
                      href={getFirebaseConsoleUrl('auth')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block text-[11px] text-[#00D9FF] hover:underline ps-6"
                    >
                      {isHi
                        ? 'Firebase Console → Sign-in method खोलें ↗'
                        : 'Open Firebase Console → Sign-in method ↗'}
                    </a>
                  )}
                </div>
              )}

              {successNotice && (
                <div
                  role="status"
                  className="mb-4 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-3 text-xs text-emerald-100 flex items-start gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{successNotice}</span>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  if (screen === 'login') void handleLoginSubmit(e);
                  else if (screen === 'register') void handleRegisterSubmit(e);
                  else void handleForgotSubmit(e);
                }}
                noValidate
                className="space-y-4 mt-4"
              >
                {screen === 'register' && (
                  <div>
                    <label htmlFor="auth-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                      {isHi ? 'पूरा नाम' : 'Display name'}
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-name"
                        type="text"
                        required
                        disabled={submitting}
                        maxLength={60}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder={isHi ? 'आपका नाम' : 'Your name'}
                        className="w-full h-11 ps-10 pe-3.5 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:border-[#168BFF] focus:outline-none disabled:opacity-60"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                    {isHi ? 'ईमेल पता' : 'Email address'}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-email"
                      type="email"
                      required
                      disabled={submitting}
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full h-11 ps-10 pe-3.5 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:border-[#168BFF] focus:outline-none disabled:opacity-60"
                    />
                  </div>
                </div>

                {(screen === 'login' || screen === 'register') && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="auth-pass" className="text-xs font-medium text-slate-300">
                        {isHi ? 'पासवर्ड' : 'Password'}
                      </label>
                      {screen === 'login' && (
                        <button
                          type="button"
                          onClick={() => switchScreen('forgot')}
                          className="text-xs text-[#00D9FF] hover:underline cursor-pointer"
                        >
                          {isHi ? 'पासवर्ड भूल गए?' : 'Forgot password?'}
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-pass"
                        type={showPassword ? 'text' : 'password'}
                        required
                        disabled={submitting}
                        autoComplete={screen === 'login' ? 'current-password' : 'new-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={screen === 'register' ? 'Min. 8 chars, letters & numbers' : '••••••••'}
                        className="w-full h-11 ps-10 pe-11 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:border-[#168BFF] focus:outline-none disabled:opacity-60"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute end-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {screen === 'register' && (
                  <div>
                    <label htmlFor="auth-confirm" className="block text-xs font-medium text-slate-300 mb-1.5">
                      {isHi ? 'पासवर्ड की पुष्टि करें' : 'Confirm password'}
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-confirm"
                        type={showPassword ? 'text' : 'password'}
                        required
                        disabled={submitting}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full h-11 ps-10 pe-3.5 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:border-[#168BFF] focus:outline-none disabled:opacity-60"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || !configValidation.isValid}
                  className="w-full h-11 rounded-xl bg-[#168BFF] hover:bg-[#1E94FF] disabled:opacity-50 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {screen === 'login' && (isHi ? 'लॉगिन करें' : 'Log in')}
                    {screen === 'register' && (isHi ? 'अकाउंट बनाएं' : 'Create account')}
                    {screen === 'forgot' && (isHi ? 'रीसेट लिंक भेजें' : 'Send reset link')}
                  </span>
                </button>
              </form>

              <div className="mt-5 pt-4 border-t border-white/10 space-y-2.5 text-center text-xs text-slate-400">
                <div>
                  {screen === 'login' ? (
                    <>
                      {isHi ? 'नए उपयोगकर्ता हैं?' : 'New to JARVIS AI?'}{' '}
                      <button
                        type="button"
                        onClick={() => switchScreen('register')}
                        className="text-[#00D9FF] hover:underline font-medium cursor-pointer"
                      >
                        {isHi ? 'अकाउंट बनाएं' : 'Create account'}
                      </button>
                    </>
                  ) : (
                    <>
                      {isHi ? 'पहले से अकाउंट है?' : 'Already have an account?'}{' '}
                      <button
                        type="button"
                        onClick={() => switchScreen('login')}
                        className="text-[#00D9FF] hover:underline font-medium cursor-pointer"
                      >
                        {isHi ? 'लॉगिन करें' : 'Log in'}
                      </button>
                    </>
                  )}
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => onContinueAsGuest(displayName.trim() || undefined)}
                    className="text-[11px] text-slate-400 hover:text-slate-200 underline cursor-pointer"
                  >
                    {isHi ? 'बिना अकाउंट लोकल गेस्ट मोड में जारी रखें' : 'Continue in Local Guest Mode instead'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
