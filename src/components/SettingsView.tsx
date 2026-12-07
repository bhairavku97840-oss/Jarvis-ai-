import React, {useEffect, useState} from 'react';
import {
  Bell,
  Check,
  CheckCircle2,
  Cloud,
  CloudOff,
  CloudUpload,
  Database,
  Download,
  Globe,
  Loader2,
  LogIn,
  LogOut,
  MailCheck,
  Moon,
  RefreshCw,
  Shield,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import type {LanguageCode, ServerStatus, UserPreferences} from '../types';
import {LANGUAGES, getLanguageByCode, getUICopy} from '../data/languages';
import {useFirebase} from '../contexts/FirebaseContext';

interface SettingsViewProps {
  preferences: UserPreferences;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  conversationCount: number;
  messageCount: number;
  localGuestCount: number;
  onSyncLocalChatsToCloud: () => Promise<number>;
  onExportConversations: () => void | Promise<void>;
  onRequestClearConversations: () => void;
  onLogout: () => void;
  serverStatus: ServerStatus | null;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  preferences,
  onUpdatePreferences,
  conversationCount,
  messageCount,
  localGuestCount,
  onSyncLocalChatsToCloud,
  onExportConversations,
  onRequestClearConversations,
  onLogout,
  serverStatus,
}) => {
  const {
    user,
    isEmailVerified,
    canSyncFirestore,
    configValidation,
    firestoreStatus,
    firestoreDetail,
    syncStatus,
    resendVerificationEmail,
    refreshAuthUser,
    updateAuthDisplayName,
    retestConnection,
  } = useFirebase();

  const [nameInput, setNameInput] = useState(preferences.displayName);
  const [savedBanner, setSavedBanner] = useState(false);
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);
  const [verifyFeedback, setVerifyFeedback] = useState<string | null>(null);
  const [syncingLocal, setSyncingLocal] = useState(false);
  const [syncLocalFeedback, setSyncLocalFeedback] = useState<string | null>(null);
  const [retesting, setRetesting] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setNameInput(preferences.displayName);
  }, [preferences.displayName]);

  const isHi = preferences.preferredLanguage === 'hi';
  const copy = getUICopy(preferences.preferredLanguage);
  const currentLang = getLanguageByCode(preferences.preferredLanguage);

  const providerLabel = user?.providerData?.some((p) => p.providerId === 'google.com')
    ? 'Google'
    : user?.providerData?.some((p) => p.providerId === 'password')
      ? isHi
        ? 'ईमेल और पासवर्ड'
        : 'Email & Password'
      : 'Firebase Auth';

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const fallback = user?.email?.split('@')[0] || 'Guest User';
    const cleaned = nameInput.trim().slice(0, 60) || fallback;
    setNameInput(cleaned);
    onUpdatePreferences({displayName: cleaned});
    if (user) {
      try {
        await updateAuthDisplayName(cleaned);
      } catch {
        // Non-fatal: Firestore & local preferences still save
      }
    }
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2000);
  };

  const handleResendVerification = async () => {
    setVerifyFeedback(null);
    try {
      await resendVerificationEmail();
      setVerifyFeedback(
        isHi
          ? 'सत्यापन ईमेल पुनः भेज दिया गया है। अपना इनबॉक्स व स्पैम फ़ोल्डर जांचें।'
          : 'Verification email resent. Check your inbox and spam folder.',
      );
    } catch {
      setVerifyFeedback(
        isHi
          ? 'ईमेल भेजने में समस्या आई। कुछ समय बाद प्रयास करें।'
          : 'Could not resend email right now. Please wait a moment and try again.',
      );
    }
  };

  const handleCheckVerified = async () => {
    setVerifyFeedback(null);
    try {
      const ok = await refreshAuthUser();
      setVerifyFeedback(
        ok
          ? isHi
            ? 'ईमेल सत्यापित हो गया! क्लाउड सिंक अब सक्रिय है।'
            : 'Email verified! Real-time Cloud Firestore sync is now active.'
          : isHi
            ? 'ईमेल अभी सत्यापित नहीं हुआ है। कृपया लिंक पर क्लिक करें फिर पुनः जाँचें।'
            : 'Email is not verified yet. Please click the link in your inbox and retry.',
      );
    } catch {
      setVerifyFeedback(
        isHi ? 'सत्यापन स्थिति जाँचने में त्रुटि आई।' : 'Could not refresh verification status.',
      );
    }
  };

  const handleSyncLocal = async () => {
    if (syncingLocal) return;
    setSyncingLocal(true);
    setSyncLocalFeedback(null);
    try {
      const uploaded = await onSyncLocalChatsToCloud();
      setSyncLocalFeedback(
        uploaded > 0
          ? isHi
            ? `${uploaded} लोकल बातचीत सुरक्षित रूप से क्लाउड में सिंक हो गईं।`
            : `Synced ${uploaded} local conversation(s) to Cloud Firestore.`
          : isHi
            ? 'सभी लोकल बातचीत पहले से क्लाउड में सिंक हैं।'
            : 'All local conversations are already synced to the cloud.',
      );
    } catch {
      setSyncLocalFeedback(
        isHi
          ? 'क्लाउड सिंक में त्रुटि आई। ऑनलाइन होने पर पुनः प्रयास करें।'
          : 'Unable to sync local chats right now. Please retry when online.',
      );
    } finally {
      setSyncingLocal(false);
    }
  };

  const handleRetest = async () => {
    setRetesting(true);
    try {
      await retestConnection();
    } finally {
      setRetesting(false);
    }
  };

  const handleToggleNotifications = async () => {
    setNotifFeedback(null);
    if (preferences.notificationsEnabled) {
      onUpdatePreferences({notificationsEnabled: false});
      return;
    }
    if (typeof Notification === 'undefined') {
      setNotifFeedback(
        isHi
          ? 'यह ब्राउज़र डेस्कटॉप/पुश नोटिफिकेशन का समर्थन नहीं करता।'
          : 'This browser does not support notifications.',
      );
      return;
    }
    if (Notification.permission === 'granted') {
      onUpdatePreferences({notificationsEnabled: true});
      return;
    }
    if (Notification.permission === 'denied') {
      setNotifFeedback(
        isHi
          ? 'ब्राउज़र सेटिंग्स में नोटिफिकेशन ब्लॉक हैं। कृपया वहाँ से अनुमति दें।'
          : 'Notifications are blocked in your browser site settings.',
      );
      return;
    }
    try {
      const result = await Notification.requestPermission();
      if (result === 'granted') {
        onUpdatePreferences({notificationsEnabled: true});
      } else {
        setNotifFeedback(
          isHi ? 'नोटिफिकेशन अनुमति नहीं दी गई।' : 'Notification permission was not granted.',
        );
      }
    } catch {
      setNotifFeedback(
        isHi ? 'नोटिफिकेशन अनुमति अनुरोध विफल रहा।' : 'Unable to request notification permission.',
      );
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-8 py-6 sm:py-10 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white">
          {isHi ? 'सेटिंग्स और प्रोफ़ाइल' : 'Settings & Profile'}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          {isHi
            ? 'भाषा, थीम, प्रोफ़ाइल नाम, गोपनीयता और अकाउंट स्थिति प्रबंधित करें।'
            : 'Manage your display name, language, appearance, privacy controls, and connection status.'}
        </p>
      </div>

      {/* User profile */}
      <section className="rounded-2xl bg-white dark:bg-[#101827] border border-slate-200 dark:border-white/10 p-6 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <User className="w-4 h-4 text-[#168BFF] dark:text-[#00D9FF]" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {isHi ? 'उपयोगकर्ता प्रोफ़ाइल' : 'User Profile'}
            </h2>
          </div>
          {user && (
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                isEmailVerified
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-300'
              }`}
            >
              {isEmailVerified ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{isHi ? `सत्यापित (${providerLabel})` : `Verified (${providerLabel})`}</span>
                </>
              ) : (
                <>
                  <MailCheck className="w-3.5 h-3.5" />
                  <span>{isHi ? 'ईमेल सत्यापन लंबित' : 'Verification pending'}</span>
                </>
              )}
            </span>
          )}
        </div>

        {user && (
          <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-slate-50 dark:bg-[#080B12] border border-slate-200/80 dark:border-white/[0.08]">
            {user.photoURL && !avatarFailed ? (
              <img
                src={user.photoURL}
                alt={preferences.displayName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-11 h-11 rounded-full object-cover shrink-0 border border-white/10"
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-[#168BFF]/15 text-[#168BFF] dark:text-[#00D9FF] flex items-center justify-center shrink-0">
                <User className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {preferences.displayName}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 truncate">{user.email}</div>
              <div className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                UID: {user.uid}
              </div>
            </div>
          </div>
        )}

        {user && !isEmailVerified && (
          <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:text-amber-100 space-y-2.5">
            <p className="leading-relaxed">
              {isHi
                ? `Cloud Firestore सिंक सक्रिय करने के लिए ${user.email} पर भेजे गए सत्यापन लिंक पर क्लिक करें।`
                : `Verify the link sent to ${user.email} to unlock real-time Cloud Firestore sync.`}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleResendVerification()}
                className="h-8 px-3 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-xs font-medium cursor-pointer"
              >
                {isHi ? 'ईमेल पुनः भेजें' : 'Resend email'}
              </button>
              <button
                type="button"
                onClick={() => void handleCheckVerified()}
                className="h-8 px-3 rounded-lg bg-[#168BFF] hover:bg-[#1E94FF] text-white text-xs font-medium cursor-pointer"
              >
                {isHi ? 'सत्यापन जाँचें' : "I've verified — refresh"}
              </button>
            </div>
            {verifyFeedback && <div className="text-[11px] opacity-90">{verifyFeedback}</div>}
          </div>
        )}

        <form onSubmit={(e) => void handleSaveName(e)} className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1">
              <label
                htmlFor="settings-display-name"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
              >
                {isHi ? 'प्रदर्शन नाम (Display name)' : 'Display name'}
              </label>
              <input
                id="settings-display-name"
                type="text"
                maxLength={60}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-[#080B12] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:border-[#168BFF] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="h-11 px-5 rounded-xl bg-[#168BFF] hover:bg-[#1E94FF] text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 transition-colors"
            >
              {savedBanner ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>{copy.saved}</span>
                </>
              ) : (
                <span>{copy.saveChanges}</span>
              )}
            </button>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {canSyncFirestore
              ? isHi
                ? 'सेशन मोड: Firebase अकाउंट · आपकी प्रोफ़ाइल और प्राथमिकताएं Cloud Firestore में सिंक होती हैं।'
                : 'Session mode: Firebase Account · Profile & preferences sync securely with Cloud Firestore.'
              : user
                ? isHi
                  ? 'सेशन मोड: Firebase अकाउंट (ईमेल सत्यापन शेष) · सत्यापन के बाद क्लाउड सिंक चालू होगा।'
                  : 'Session mode: Firebase Account (verification pending) · Cloud sync begins once verified.'
                : isHi
                  ? 'सेशन मोड: लोकल गेस्ट · यह नाम केवल इस ब्राउज़र में सहेजा जाता है। क्लाउड सिंक के लिए नीचे लॉगिन करें।'
                  : 'Session mode: Local Guest · Saved on this browser only. Sign in below to enable cloud sync.'}
          </p>
        </form>
      </section>

      {/* Language & Script */}
      <section className="rounded-2xl bg-white dark:bg-[#101827] border border-slate-200 dark:border-white/10 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Globe className="w-4 h-4 text-[#168BFF] dark:text-[#00D9FF]" />
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {isHi ? 'पसंदीदा भाषा (डिफ़ॉल्ट: हिन्दी)' : 'Preferred Language (Default: Hindi)'}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
          <div>
            <label
              htmlFor="settings-language"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
            >
              {isHi ? 'भाषा चुनें' : 'Select language'}
            </label>
            <select
              id="settings-language"
              value={preferences.preferredLanguage}
              onChange={(e) =>
                onUpdatePreferences({preferredLanguage: e.target.value as LanguageCode})
              }
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-[#080B12] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:border-[#168BFF] focus:outline-none cursor-pointer"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="bg-white dark:bg-[#101827]">
                  {l.nativeName} — {l.name} ({l.region})
                </option>
              ))}
            </select>
          </div>

          <div className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed sm:pt-5">
            <div>
              {isHi ? 'दिशा: ' : 'Text direction: '}
              <span className="font-mono text-slate-700 dark:text-slate-200">
                {currentLang.dir.toUpperCase()}
              </span>
              {currentLang.dir === 'rtl' && ' (Right-to-Left active)'}
            </div>
            <div className="mt-0.5">{currentLang.voicePhaseNote}</div>
          </div>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed pt-2 border-t border-slate-200/80 dark:border-white/[0.08]">
          {isHi
            ? 'नोट: JARVIS AI आपकी लिखी और बोली गई भाषा अपने आप पहचान लेता है। उर्दू और अरबी के लिए RTL लेआउट स्वचालित रूप से सक्रिय होता है।'
            : 'JARVIS AI automatically detects your written and spoken language and switches to RTL layout for Urdu and Arabic.'}
        </p>
      </section>

      {/* Appearance & Behavior */}
      <section className="rounded-2xl bg-white dark:bg-[#101827] border border-slate-200 dark:border-white/10 p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          {preferences.theme === 'dark' ? (
            <Moon className="w-4 h-4 text-[#00D9FF]" />
          ) : (
            <Sun className="w-4 h-4 text-[#168BFF]" />
          )}
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {isHi ? 'थीम और चैट व्यवहार' : 'Theme & Preferences'}
          </h2>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">
              {isHi ? 'इंटरफ़ेस थीम' : 'Appearance'}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {isHi ? 'डीप ब्लैक नेवी (डिफ़ॉल्ट) या लाइट मोड' : 'Deep space dark (default) or crisp light mode'}
            </div>
          </div>
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#080B12] border border-slate-200 dark:border-white/10 self-start">
            <button
              type="button"
              onClick={() => onUpdatePreferences({theme: 'dark'})}
              className={`px-3.5 h-9 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                preferences.theme === 'dark'
                  ? 'bg-[#168BFF] text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>{isHi ? 'डार्क' : 'Dark'}</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdatePreferences({theme: 'light'})}
              className={`px-3.5 h-9 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                preferences.theme === 'light'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>{isHi ? 'लाइट' : 'Light'}</span>
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white flex items-center gap-2">
              <Bell className="w-4 h-4 text-slate-400" />
              <span>{isHi ? 'नोटिफिकेशन प्राथमिकता' : 'Browser notifications'}</span>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isHi
                ? 'भविष्य के रिमाइंडर और अलर्ट के लिए ब्राउज़र अनुमति'
                : 'Allow browser alerts for future reminders and updates'}
            </div>
            {notifFeedback && (
              <div className="text-xs text-amber-600 dark:text-amber-400 mt-1">{notifFeedback}</div>
            )}
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={preferences.notificationsEnabled}
            onClick={() => void handleToggleNotifications()}
            className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
              preferences.notificationsEnabled
                ? 'bg-[#168BFF]'
                : 'bg-slate-300 dark:bg-white/15'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                preferences.notificationsEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="pt-4 border-t border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">
              {isHi ? 'Enter दबाने पर संदेश भेजें' : 'Press Enter to send'}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isHi ? 'नई लाइन के लिए Shift+Enter उपयोग करें' : 'Use Shift+Enter to insert a line break'}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={preferences.enterToSend}
            onClick={() => onUpdatePreferences({enterToSend: !preferences.enterToSend})}
            className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
              preferences.enterToSend ? 'bg-[#168BFF]' : 'bg-slate-300 dark:bg-white/15'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                preferences.enterToSend ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Privacy & Data */}
      <section className="rounded-2xl bg-white dark:bg-[#101827] border border-slate-200 dark:border-white/10 p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <Shield className="w-4 h-4 text-[#168BFF] dark:text-[#00D9FF]" />
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {isHi ? 'गोपनीयता और डेटा नियंत्रण' : 'Privacy & Data Controls'}
          </h2>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">
              {isHi ? 'इस डिवाइस पर गेस्ट चैट इतिहास सहेजें' : 'Save guest conversation history on this device'}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isHi
                ? 'गेस्ट मोड की चैट के लिए। पासवर्ड कभी लोकल या Firestore में सहेजे नहीं जाते।'
                : 'Applies to Local Guest Mode. Passwords and secrets are never stored in Firestore or browser storage.'}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={preferences.saveLocalHistory}
            onClick={() => onUpdatePreferences({saveLocalHistory: !preferences.saveLocalHistory})}
            className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
              preferences.saveLocalHistory ? 'bg-[#168BFF]' : 'bg-slate-300 dark:bg-white/15'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                preferences.saveLocalHistory ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {canSyncFirestore && localGuestCount > 0 && (
          <div className="rounded-xl border border-[#168BFF]/30 bg-[#168BFF]/[0.06] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
              <div className="font-medium">
                {isHi
                  ? `${localGuestCount} लोकल गेस्ट बातचीत मिलीं`
                  : `${localGuestCount} local guest conversation(s) available`}
              </div>
              <div className="text-slate-500 dark:text-slate-400">
                {isHi
                  ? 'इन्हें बिना डुप्लिकेट के अपने निजी Cloud Firestore अकाउंट में सिंक करें।'
                  : 'Merge them safely into your private Cloud Firestore account (duplicate-safe).'}
              </div>
              {syncLocalFeedback && (
                <div className="mt-1 text-[#168BFF] dark:text-[#00D9FF]">{syncLocalFeedback}</div>
              )}
            </div>
            <button
              type="button"
              disabled={syncingLocal}
              onClick={() => void handleSyncLocal()}
              className="h-9 px-3.5 rounded-lg bg-[#168BFF] hover:bg-[#1E94FF] disabled:opacity-50 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              {syncingLocal ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CloudUpload className="w-3.5 h-3.5" />
              )}
              <span>{isHi ? 'क्लाउड में सिंक करें' : 'Sync to cloud'}</span>
            </button>
          </div>
        )}

        <div className="pt-4 border-t border-slate-200/80 dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
            {conversationCount} {isHi ? 'बातचीत' : 'conversations'} · {messageCount}{' '}
            {isHi ? 'संदेश' : 'messages'}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void onExportConversations()}
              disabled={conversationCount === 0}
              className="h-10 px-4 rounded-xl border border-slate-200 dark:border-white/10 hover:border-[#168BFF]/50 disabled:opacity-40 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isHi ? 'JSON एक्सपोर्ट करें' : 'Export JSON'}</span>
            </button>
            <button
              type="button"
              onClick={onRequestClearConversations}
              disabled={conversationCount === 0}
              className="h-10 px-4 rounded-xl border border-red-300 dark:border-red-500/30 hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-40 text-xs font-medium text-red-600 dark:text-red-400 inline-flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isHi ? 'सभी चैट हटाएं' : 'Clear all chats'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Account & Backend Status */}
      <section className="rounded-2xl bg-white dark:bg-[#101827] border border-slate-200 dark:border-white/10 p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Database className="w-4 h-4 text-[#168BFF] dark:text-[#00D9FF]" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {isHi ? 'अकाउंट और क्लाउड कनेक्शन स्थिति' : 'Account & Cloud Connection'}
            </h2>
          </div>
          {configValidation.isValid && (
            <button
              type="button"
              onClick={() => void handleRetest()}
              disabled={retesting}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/10 hover:border-[#168BFF]/50 text-[11px] font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${retesting ? 'animate-spin' : ''}`} />
              <span>{isHi ? 'जाँचें' : 'Test'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1">
            <div className="text-slate-500 dark:text-slate-400">Firebase Auth & Firestore</div>
            <div
              className={`font-medium inline-flex items-center gap-1.5 ${
                firestoreStatus === 'connected'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : firestoreStatus === 'checking'
                    ? 'text-slate-500 dark:text-slate-300'
                    : 'text-amber-600 dark:text-amber-300'
              }`}
            >
              {firestoreStatus === 'connected' ? (
                <Cloud className="w-3.5 h-3.5" />
              ) : firestoreStatus === 'checking' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CloudOff className="w-3.5 h-3.5" />
              )}
              <span>
                {!configValidation.isValid
                  ? isHi
                    ? 'कॉन्फ़िगरेशन अधूरा'
                    : 'Configuration incomplete'
                  : firestoreStatus === 'connected'
                    ? user && isEmailVerified
                      ? syncStatus === 'syncing'
                        ? isHi
                          ? 'कनेक्टेड (सिंक जारी...)'
                          : 'Connected (Syncing...)'
                        : isHi
                          ? 'कनेक्टेड (रियल-टाइम सिंक सक्रिय)'
                          : 'Connected (Live sync active)'
                      : isHi
                        ? 'कनेक्टेड (लॉगिन के लिए तैयार)'
                        : 'Connected (Ready for sign-in)'
                    : firestoreStatus === 'checking'
                      ? isHi
                        ? 'जाँच जारी...'
                        : 'Checking connection...'
                      : firestoreStatus === 'offline'
                        ? isHi
                          ? 'ऑफ़लाइन (कैश सक्रिय)'
                          : 'Offline (IndexedDB cache active)'
                        : isHi
                          ? 'कनेक्शन त्रुटि'
                          : 'Connection error'}
              </span>
            </div>
            {configValidation.projectId && (
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                {configValidation.projectId} · {configValidation.firestoreDatabaseId}
              </p>
            )}
            {firestoreDetail && firestoreStatus !== 'connected' && (
              <p className="text-[11px] text-amber-600 dark:text-amber-300 leading-relaxed">
                {firestoreDetail}
              </p>
            )}
            <code className="block font-mono text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed pt-0.5">
              users/&#123;uid&#125;/conversations/&#123;id&#125;/messages/&#123;id&#125;
            </code>
          </div>

          <div className="space-y-1">
            <div className="text-slate-500 dark:text-slate-400">Gemini Backend API</div>
            <div
              className={`font-medium ${
                serverStatus?.geminiConfigured
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-300'
              }`}
            >
              {serverStatus === null
                ? isHi
                  ? 'जाँच जारी...'
                  : 'Checking...'
                : serverStatus.geminiConfigured
                  ? isHi
                    ? 'सर्वर पर कॉन्फ़िगर है'
                    : 'Configured on server'
                  : isHi
                    ? 'कॉन्फ़िगर नहीं है'
                    : 'Not configured'}
            </div>
            <p className="text-slate-500 dark:text-slate-400 leading-relaxed pt-0.5">
              {isHi
                ? 'API कुंजी केवल सर्वर पर सुरक्षित रहती है और कभी ब्राउज़र को नहीं भेजी जाती।'
                : 'API credentials are kept strictly server-side behind validated, rate-limited endpoints.'}
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between gap-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {user
              ? isHi
                ? `${user.email} से साइन आउट करें`
                : `Sign out of ${user.email}`
              : isHi
                ? 'क्लाउड सिंक के लिए Firebase अकाउंट से लॉगिन करें'
                : 'Sign in with a Firebase account to sync chats across devices'}
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="h-10 px-4 rounded-xl border border-slate-200 dark:border-white/10 hover:border-red-400/50 hover:text-red-600 dark:hover:text-red-400 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 transition-colors cursor-pointer shrink-0"
          >
            {user ? (
              <>
                <LogOut className="w-3.5 h-3.5" />
                <span>{copy.logout}</span>
              </>
            ) : (
              <>
                <LogIn className="w-3.5 h-3.5" />
                <span>{isHi ? 'लॉगिन / अकाउंट' : 'Sign in'}</span>
              </>
            )}
          </button>
        </div>
      </section>
    </div>
  );
};
