import React from 'react';
import {
  CheckCircle2,
  Clock,
  Cloud,
  CloudOff,
  Loader2,
  ShieldCheck,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type {ComingSoonFeature, LanguageCode, ServerStatus} from '../types';
import {getLanguageByCode} from '../data/languages';
import {useFirebase} from '../contexts/FirebaseContext';
import {PWAInstallButton} from './PWAInstallPanel';

interface RightInfoPanelProps {
  language: LanguageCode;
  displayName: string;
  serverStatus: ServerStatus | null;
  isOnline: boolean;
  conversationCount: number;
  onClose: () => void;
  onOpenInstallGuide: () => void;
  onOpenComingSoon: (id: ComingSoonFeature['id']) => void;
}

export const RightInfoPanel: React.FC<RightInfoPanelProps> = ({
  language,
  displayName,
  serverStatus,
  isOnline,
  conversationCount,
  onClose,
  onOpenInstallGuide,
  onOpenComingSoon,
}) => {
  const {user, isEmailVerified, firestoreStatus, syncStatus, configValidation} = useFirebase();
  const isHi = language === 'hi';
  const langMeta = getLanguageByCode(language);

  const cloudActive = Boolean(user && isEmailVerified && firestoreStatus === 'connected' && isOnline);
  const cloudConfigured = configValidation.isValid && firestoreStatus === 'connected';

  const roadmap: {phase: string; label: string; done?: boolean; id?: ComingSoonFeature['id']}[] = [
    {
      phase: 'Phase 1',
      label: isHi ? 'PWA, UI, सेटिंग्स व टेक्स्ट चैट' : 'PWA, UI, settings & text chat',
      done: true,
    },
    {
      phase: 'Phase 2',
      label: isHi ? 'रियल-टाइम वॉइस (Gemini Live)' : 'Real-time voice (Gemini Live)',
      done: true,
    },
    {
      phase: 'Phase 3',
      label: isHi ? 'Firebase Auth व Firestore सिंक' : 'Firebase Auth & Firestore sync',
      done: configValidation.isValid,
      id: configValidation.isValid ? undefined : 'devices',
    },
    {
      phase: 'Phase 4–5',
      label: isHi ? 'Android फ़ोन कंट्रोल प्रोजेक्ट' : 'Native Android phone control',
      done: Boolean(serverStatus?.androidProjectReady),
      id: serverStatus?.androidProjectReady ? undefined : 'files',
    },
    {
      phase: 'Phase 6',
      label: isHi ? 'वेब रिसर्च, स्क्रीन विज़न व कार्य' : 'Web research, vision & tasks',
      id: 'research',
    },
  ];

  return (
    <aside className="hidden xl:flex flex-col w-72 shrink-0 border-s border-slate-200 dark:border-white/[0.08] bg-white/70 dark:bg-[#0B101B] h-full overflow-y-auto">
      <div className="h-[60px] px-5 border-b border-slate-200/80 dark:border-white/[0.06] flex items-center justify-between shrink-0">
        <span className="font-display text-sm font-semibold text-slate-900 dark:text-white">
          {isHi ? 'असिस्टेंट जानकारी' : 'Assistant Info'}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Hide assistant panel"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-5 space-y-6 text-xs flex-1">
        {/* Session summary */}
        <section className="space-y-2.5">
          <h3 className="font-medium text-slate-500 dark:text-slate-400">
            {isHi ? 'सक्रिय सत्र' : 'Active session'}
          </h3>
          <div className="space-y-2 text-slate-700 dark:text-slate-300">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">{isHi ? 'उपयोगकर्ता' : 'Profile'}</span>
              <span className="font-medium text-slate-900 dark:text-white truncate max-w-[140px]">
                {displayName}
              </span>
            </div>
            {user?.email && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">{isHi ? 'ईमेल' : 'Email'}</span>
                <span className="font-mono text-[11px] text-slate-700 dark:text-slate-300 truncate max-w-[140px]">
                  {user.email}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">{isHi ? 'मोड' : 'Mode'}</span>
              <span className="font-medium text-slate-900 dark:text-white">
                {user
                  ? isEmailVerified
                    ? isHi
                      ? 'Firebase क्लाउड'
                      : 'Firebase Cloud'
                    : isHi
                      ? 'सत्यापन लंबित'
                      : 'Verify Email'
                  : isHi
                    ? 'लोकल गेस्ट'
                    : 'Local Guest'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">{isHi ? 'भाषा' : 'Language'}</span>
              <span className="font-medium text-slate-900 dark:text-white">
                {langMeta.nativeName} · {langMeta.dir.toUpperCase()}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">{isHi ? 'सहेजी गई चैट' : 'Saved chats'}</span>
              <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                {conversationCount}
              </span>
            </div>
          </div>
        </section>

        {/* Real connection statuses */}
        <section className="pt-5 border-t border-slate-200/80 dark:border-white/[0.06] space-y-3">
          <h3 className="font-medium text-slate-500 dark:text-slate-400">
            {isHi ? 'कनेक्शन स्थिति' : 'Service status'}
          </h3>
          <div className="space-y-2.5">
            <div className="flex items-start gap-2.5">
              {isOnline ? (
                <Wifi className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              ) : (
                <WifiOff className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-medium text-slate-900 dark:text-white">
                  {isOnline ? (isHi ? 'इंटरनेट ऑनलाइन' : 'Network online') : isHi ? 'ऑफ़लाइन' : 'Offline'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isHi ? 'ब्राउज़र कनेक्टिविटी' : 'Live browser connectivity'}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <ShieldCheck
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  serverStatus?.geminiConfigured ? 'text-[#168BFF] dark:text-[#00D9FF]' : 'text-amber-500'
                }`}
              />
              <div>
                <div className="font-medium text-slate-900 dark:text-white">
                  {serverStatus === null
                    ? isHi
                      ? 'Gemini जाँच जारी'
                      : 'Checking Gemini API'
                    : serverStatus.geminiConfigured
                      ? isHi
                        ? 'Gemini बैकएंड सक्रिय'
                        : 'Gemini backend ready'
                      : isHi
                        ? 'Gemini कॉन्फ़िगर नहीं'
                        : 'Gemini not configured'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isHi ? 'केवल सर्वर-साइड API कॉल' : 'Server-side proxy · rate limited'}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              {firestoreStatus === 'checking' || syncStatus === 'syncing' ? (
                <Loader2 className="w-4 h-4 text-[#168BFF] dark:text-[#00D9FF] animate-spin shrink-0 mt-0.5" />
              ) : cloudActive || cloudConfigured ? (
                <Cloud className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              ) : (
                <CloudOff className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-medium text-slate-900 dark:text-white">
                  {!configValidation.isValid
                    ? isHi
                      ? 'Firebase कॉन्फ़िगर नहीं'
                      : 'Firebase unconfigured'
                    : firestoreStatus === 'checking'
                      ? isHi
                        ? 'Firebase जाँच जारी'
                        : 'Checking Firebase'
                      : firestoreStatus === 'offline' || !isOnline
                        ? isHi
                          ? 'Firestore ऑफ़लाइन कैश'
                          : 'Firestore offline cache'
                        : user && isEmailVerified
                          ? syncStatus === 'syncing'
                            ? isHi
                              ? 'क्लाउड सिंक जारी...'
                              : 'Syncing to cloud...'
                            : isHi
                              ? 'Firestore रियल-टाइम सिंक'
                              : 'Firestore live sync active'
                          : user && !isEmailVerified
                            ? isHi
                              ? 'ईमेल सत्यापन शेष'
                              : 'Email verification pending'
                            : isHi
                              ? 'Firebase तैयार (गेस्ट मोड)'
                              : 'Firebase ready (Guest mode)'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {!configValidation.isValid
                    ? isHi
                      ? 'लोकल स्टोरेज में सुरक्षित रूप से सहेजा जा रहा है।'
                      : 'Saving locally until Firebase config is added.'
                    : firestoreStatus === 'offline' || !isOnline
                      ? isHi
                        ? 'ऑनलाइन होते ही स्वचालित सिंक होगा।'
                        : 'Auto-syncs automatically once back online.'
                      : user && isEmailVerified
                        ? isHi
                          ? 'आपकी चैट सुरक्षित रूप से क्लाउड में सिंक हो रही हैं।'
                          : 'Private conversations synced across devices.'
                        : user && !isEmailVerified
                          ? isHi
                            ? 'क्लाउड सिंक के लिए अपना ईमेल लिंक सत्यापित करें।'
                            : 'Verify your email link to enable cloud sync.'
                          : isHi
                            ? 'क्लाउड सिंक के लिए लॉगिन करें; अभी चैट लोकल हैं।'
                            : 'Sign in anytime for cloud sync; guest chats stay local.'}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Honest roadmap */}
        <section className="pt-5 border-t border-slate-200/80 dark:border-white/[0.06] space-y-2.5">
          <h3 className="font-medium text-slate-500 dark:text-slate-400">
            {isHi ? 'विकास चरण (Roadmap)' : 'Phase roadmap'}
          </h3>
          <div className="space-y-2">
            {roadmap.map((item) => {
              const row = (
                <div className="flex items-start gap-2 text-start">
                  {item.done ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" />
                  )}
                  <div className="leading-snug">
                    <div
                      className={`font-medium ${
                        item.done
                          ? 'text-slate-900 dark:text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {item.phase}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {item.label}
                    </div>
                  </div>
                </div>
              );

              return item.id ? (
                <button
                  key={item.phase}
                  type="button"
                  onClick={() => onOpenComingSoon(item.id!)}
                  className="w-full p-1.5 -mx-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
                >
                  {row}
                </button>
              ) : (
                <div key={item.phase} className="p-1.5 -mx-1.5">
                  {row}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* PWA Install trigger */}
      <div className="p-4 border-t border-slate-200/80 dark:border-white/[0.06] shrink-0">
        <PWAInstallButton language={language} onOpenGuide={onOpenInstallGuide} />
      </div>
    </aside>
  );
};
