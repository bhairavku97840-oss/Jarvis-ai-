import React, {useState} from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Laptop,
  Shield,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import type {LanguageCode} from '../types';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {useOnlineStatus} from '../hooks/useOnlineStatus';

export const OfflineBanner: React.FC<{language: LanguageCode}> = ({language}) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  const isHi = language === 'hi';
  return (
    <div
      role="status"
      className="bg-amber-500/15 border-b border-amber-400/30 text-amber-800 dark:text-amber-200 px-4 py-2 text-xs flex items-center justify-center gap-2"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>
        {isHi
          ? 'आप अभी ऑफ़लाइन हैं — नए संदेश भेजने के लिए इंटरनेट कनेक्शन आवश्यक है।'
          : 'You are offline — reconnect to send messages. Cached app shell is active.'}
      </span>
    </div>
  );
};

export const PWAInstallButton: React.FC<{
  language: LanguageCode;
  onOpenGuide: () => void;
  compact?: boolean;
}> = ({language, onOpenGuide, compact = false}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const isHi = language === 'hi';

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[#168BFF] hover:bg-[#1E94FF] text-white font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          compact ? 'px-3 h-9 text-xs' : 'px-4 h-10 text-sm w-full'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{isHi ? 'ऐप इंस्टॉल करें' : 'Install App'}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpenGuide}
      className={`inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 hover:border-[#168BFF]/50 text-slate-700 dark:text-slate-200 font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
        compact ? 'px-3 h-9 text-xs' : 'px-4 h-10 text-sm w-full'
      }`}
    >
      <Download className="w-4 h-4 text-[#168BFF] dark:text-[#00D9FF] shrink-0" />
      <span>
        {isIOS
          ? isHi
            ? 'iOS पर जोड़ें'
            : 'Install on iOS'
          : isHi
            ? 'इंस्टॉल गाइड'
            : 'Install Guide'}
      </span>
    </button>
  );
};

export const PWAInstallView: React.FC<{language: LanguageCode}> = ({language}) => {
  const {isInstallable, isInstalled, install} = usePWAInstall();
  const [installResult, setInstallResult] = useState<'idle' | 'accepted' | 'dismissed'>('idle');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const isHi = language === 'hi';

  const currentUrl =
    typeof window !== 'undefined' && /^https?:$/i.test(window.location.protocol)
      ? window.location.origin
      : 'https://ais-dev-iitcg5po352rlfivw54rns-667658617866.asia-east1.run.app';

  const isAndroidBrowser =
    typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);

  const androidChromeIntentHref =
    typeof window !== 'undefined' && window.location.protocol === 'https:'
      ? `intent://${window.location.host}${window.location.pathname}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(currentUrl)};end`
      : currentUrl;

  const handleInstall = async () => {
    const ok = await install();
    setInstallResult(ok ? 'accepted' : 'dismissed');
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setCopiedUrl(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-8 py-6 sm:py-10 space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white">
          {isHi ? 'JARVIS AI ऐप इंस्टॉल करें (PWA)' : 'Install JARVIS AI App (PWA)'}
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          {isHi
            ? 'Android फ़ोन, टैबलेट और Windows कंप्यूटर पर इसे एक स्वतंत्र ऐप की तरह इंस्टॉल करें। कोई भारी डाउनलोड आवश्यक नहीं है।'
            : 'Install JARVIS AI as a standalone app on Android phones, tablets, and Windows desktops directly from your browser.'}
        </p>
      </div>

      {/* Live install status card + 1-tap Open in Chrome */}
      <div className="rounded-2xl bg-white dark:bg-[#101827] border border-slate-200 dark:border-white/10 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              {isInstalled ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  <span>{isHi ? 'ऐप पहले से इंस्टॉल है' : 'Running as installed app'}</span>
                </>
              ) : isInstallable ? (
                <>
                  <Download className="w-4 h-4 text-[#168BFF] dark:text-[#00D9FF]" />
                  <span>{isHi ? 'यह ब्राउज़र वन-क्लिक इंस्टॉल का समर्थन करता है' : 'Ready for one-click install'}</span>
                </>
              ) : (
                <>
                  <Smartphone className="w-4 h-4 text-[#168BFF] dark:text-[#00D9FF]" />
                  <span>{isHi ? 'सीधे Google Chrome में खोलें' : 'Open directly in Google Chrome'}</span>
                </>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {isInstalled
                ? isHi
                  ? 'आप JARVIS AI को स्टैंडअलोन मोड में उपयोग कर रहे हैं।'
                  : 'You are viewing JARVIS AI in standalone window mode.'
                : isInstallable
                  ? isHi
                    ? 'होम स्क्रीन या डेस्कटॉप पर जोड़ने के लिए बटन दबाएं।'
                    : 'Click the button to pin JARVIS AI to your home screen or taskbar.'
                  : isHi
                    ? 'Google लॉगिन, माइक और 1-क्लिक इंस्टॉल के लिए नीचे से JARVIS AI को सीधे Chrome टैब में खोलें।'
                    : 'Open JARVIS AI in a top-level Chrome tab for Google Sign-In popups, microphone access, and one-click install.'}
            </p>
            {installResult === 'dismissed' && (
              <p className="text-xs text-amber-600 dark:text-amber-400 pt-1">
                {isHi ? 'इंस्टॉल रद्द किया गया। आप कभी भी पुनः प्रयास कर सकते हैं।' : 'Install prompt dismissed. You can retry anytime.'}
              </p>
            )}
          </div>

          {isInstallable && !isInstalled && (
            <button
              type="button"
              onClick={handleInstall}
              className="h-11 px-5 rounded-xl bg-[#168BFF] hover:bg-[#1E94FF] text-white text-sm font-medium inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{isHi ? 'अभी इंस्टॉल करें' : 'Install now'}</span>
            </button>
          )}
        </div>

        {/* One-tap Open in Chrome + Copy URL bar */}
        <div className="pt-3 border-t border-slate-200/80 dark:border-white/[0.08] flex flex-wrap items-center gap-2.5">
          <a
            href={currentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="h-10 px-4 rounded-xl bg-[#168BFF] hover:bg-[#1E94FF] text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Globe className="w-4 h-4 shrink-0" />
            <span>{isHi ? 'नए Chrome टैब में खोलें' : 'Open in Chrome tab'}</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-85" />
          </a>

          {isAndroidBrowser && (
            <a
              href={androidChromeIntentHref}
              className="h-10 px-4 rounded-xl border border-[#168BFF]/40 bg-[#168BFF]/10 hover:bg-[#168BFF]/15 text-[#168BFF] dark:text-[#00D9FF] text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Smartphone className="w-4 h-4 shrink-0" />
              <span>{isHi ? 'Android Chrome ऐप में खोलें' : 'Launch Chrome App'}</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => void handleCopyUrl()}
            className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-white/10 hover:border-[#168BFF]/50 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedUrl ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                <span>{isHi ? 'लिंक कॉपी हुआ' : 'Link copied'}</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>{isHi ? 'Chrome लिंक कॉपी करें' : 'Copy Chrome link'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Platform guides */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-white dark:bg-[#101827] border border-slate-200 dark:border-white/10 p-6">
          <div className="flex items-center gap-2.5 mb-3">
            <Smartphone className="w-5 h-5 text-[#168BFF] dark:text-[#00D9FF]" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {isHi ? 'Android (Google Chrome)' : 'Android (Google Chrome)'}
            </h2>
          </div>
          <ol className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300 list-decimal ps-5 leading-relaxed">
            <li>
              {isHi
                ? 'Google Chrome में इस ऐप का URL खोलें।'
                : 'Open the JARVIS AI URL in Google Chrome.'}
            </li>
            <li>
              {isHi
                ? 'ऊपर दाईं ओर तीन-डॉट मेन्यू (⋮) पर टैप करें।'
                : 'Tap the three-dot menu (⋮) in the top-right corner.'}
            </li>
            <li>
              {isHi
                ? '"Add to Home screen" या "Install app" चुनें।'
                : 'Choose "Install app" or "Add to Home screen".'}
            </li>
            <li>
              {isHi
                ? 'पुष्टि करें — JARVIS AI आपके ऐप ड्रॉअर में जुड़ जाएगा।'
                : 'Confirm — JARVIS AI appears with its own icon and full-screen view.'}
            </li>
          </ol>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#101827] border border-slate-200 dark:border-white/10 p-6">
          <div className="flex items-center gap-2.5 mb-3">
            <Laptop className="w-5 h-5 text-[#168BFF] dark:text-[#00D9FF]" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {isHi ? 'Windows (Chrome / Microsoft Edge)' : 'Windows (Chrome / Microsoft Edge)'}
            </h2>
          </div>
          <ol className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300 list-decimal ps-5 leading-relaxed">
            <li>
              {isHi
                ? 'Chrome या Edge में JARVIS AI का लिंक खोलें।'
                : 'Open the live JARVIS AI link in Chrome or Microsoft Edge.'}
            </li>
            <li>
              {isHi
                ? 'एड्रेस बार के दाईं ओर इंस्टॉल आइकन पर क्लिक करें।'
                : 'Click the Install App icon on the right side of the address bar.'}
            </li>
            <li>
              {isHi
                ? 'या मेन्यू से Apps → "Install JARVIS AI" चुनें।'
                : 'Or open the browser menu → Apps / Cast, save, and share → Install.'}
            </li>
            <li>
              {isHi
                ? 'त्वरित एक्सेस के लिए इसे Windows टास्कबार में पिन करें।'
                : 'Optionally pin JARVIS AI to your Windows taskbar or Start menu.'}
            </li>
          </ol>
        </div>
      </div>

      {/* iOS Safari + Privacy & Assets */}
      <div className="rounded-2xl bg-white dark:bg-[#101827] border border-slate-200 dark:border-white/10 p-6 space-y-5">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {isHi ? 'iPhone / iPad (Safari)' : 'iPhone / iPad (Safari)'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {isHi
              ? 'Safari में Share बटन पर टैप करें → नीचे स्क्रॉल करें → "Add to Home Screen" चुनें → "Add" पर टैप करें।'
              : 'In Safari, tap the Share button → scroll down and choose "Add to Home Screen" → tap "Add".'}
          </p>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-white/10 flex items-start gap-3">
          <Shield className="w-5 h-5 text-[#168BFF] dark:text-[#00D9FF] shrink-0 mt-0.5" />
          <div className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed space-y-1">
            <div className="font-medium text-slate-900 dark:text-slate-200">
              {isHi ? 'कैशिंग और गोपनीयता सुरक्षा' : 'Service worker cache privacy'}
            </div>
            <p>
              {isHi
                ? 'सर्विस वर्कर केवल स्थिर UI फ़ाइलों (JS, CSS, आइकन, फ़ॉन्ट) को कैश करता है। सभी /api/* कॉल NetworkOnly हैं — निजी चैट संदेश या टोकन सार्वजनिक कैश में कभी नहीं रखे जाते।'
                : 'Only static app shell assets are precached. All /api/* endpoints use NetworkOnly caching so private chat replies and tokens are never stored in public service worker caches.'}
            </p>
            <p className="font-mono text-[11px] text-slate-500 pt-1">
              Icons configured: /pwa-192x192.png · /pwa-512x512.png · /pwa-maskable-512x512.png · /apple-touch-icon.png · /icon.svg
            </p>
          </div>
        </div>
      </div>

      {/* Native Android Kotlin + Jetpack Compose Export */}
      <div className="rounded-2xl bg-white dark:bg-[#101827] border border-[#168BFF]/30 p-6 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {isHi
                ? 'नेटिव Android प्रोजेक्ट (Kotlin + Jetpack Compose)'
                : 'Native Android Project (Kotlin + Jetpack Compose)'}
            </h2>
            <p className="font-mono text-[11px] text-[#168BFF] dark:text-[#00D9FF] mt-0.5">
              com.jarvisai.assistant · v2.0.0 · API 26–35 · Debug/Release APK + AAB · /android
            </p>
          </div>
          <a
            href="/api/android/export.zip"
            download="jarvis-ai-android-project.zip"
            className="h-10 px-4 rounded-xl bg-[#168BFF] hover:bg-[#1E94FF] text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>{isHi ? 'प्रोजेक्ट ZIP डाउनलोड करें' : 'Download Project ZIP'}</span>
          </a>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {isHi
            ? 'पूर्ण नेटिव Android Studio प्रोजेक्ट (कोई WebView नहीं) — Adaptive + Monochrome आइकन, AndroidX Splash Screen, वॉइस कमांड और Gemini Live 2-वे ऑडियो, इंस्टॉल ऐप्स/यूटिलिटी कंट्रोल, कॉन्टैक्ट्स और पुष्टि-आधारित कॉल/SMS, बैटरी/नेटवर्क स्थिति, Storage Access Framework फ़ाइल मैनेजर, सिंगल-फ़्रेम MediaProjection स्क्रीन असिस्टेंट, अलार्म/टाइमर/कैलेंडर/मैप्स ऑटोमेशन, वैकल्पिक नेविगेशन Accessibility, BiometricPrompt सुरक्षा, गतिविधि लॉग और मास्टर STOP बटन।'
            : 'Complete standalone Android Studio project (zero WebViews) with adaptive + Android 13 monochrome icons, official AndroidX splash screen, release signing hooks, GitHub Actions APK/AAB workflow, Gemini Live voice & SpeechRecognizer commands, app/utility control, confirmed call & SMS drafts, Sharesheet, live battery/network status, SAF file manager, single-frame MediaProjection screen assistant, alarm/timer/calendar/maps automation, opt-in navigation AccessibilityService, BiometricPrompt guard, activity history, and master STOP button.'}
        </p>
        <ol className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400 list-decimal ps-5 leading-relaxed">
          <li>
            {isHi
              ? 'ऊपर से jarvis-ai-android-project.zip डाउनलोड करें, अनज़िप करें और Android Studio (Ladybug या नया, JDK 17) में खोलें।'
              : 'Download and unzip jarvis-ai-android-project.zip above, then open the folder in Android Studio (Ladybug or newer, JDK 17).'}
          </li>
          <li>
            {isHi
              ? 'local.properties.example को local.properties में कॉपी करें और BACKEND_BASE_URL=https://your-server-url सेट करें (एम्युलेटर के लिए डिफ़ॉल्ट http://10.0.2.2:3000; APK में कोई Gemini API कुंजी न डालें)।'
              : 'Copy local.properties.example to local.properties and set BACKEND_BASE_URL=https://your-server-url (defaults to http://10.0.2.2:3000 for emulator; never place a Gemini API key in the APK).'}
          </li>
          <li>
            {isHi
              ? 'Debug APK के लिए Build → Build APK(s) (या gradle assembleDebug) चलाएं। साइन्ड Release APK या Google Play AAB के लिए keystore.properties.example से keystore.properties बनाएं और gradle assembleRelease / gradle bundleRelease चलाएं।'
              : 'For a Debug APK, use Build → Build Bundle(s) / APK(s) → Build APK(s) (or gradle assembleDebug). For a signed Release APK or Google Play AAB, configure keystore.properties from keystore.properties.example and run gradle assembleRelease or gradle bundleRelease.'}
          </li>
          <li>
            {isHi
              ? 'बना हुआ app-debug.apk (या साइन्ड app-release.apk) अपने Android फ़ोन में कॉपी करें, "Install unknown apps" चालू करें और इंस्टॉल करें — या शामिल .github/workflows/build-apk.yml से GitHub Actions में सीधे APK/AAB बनाएं।'
              : 'Transfer app-debug.apk (or signed app-release.apk) to your Android phone, allow "Install unknown apps", and tap to install — or push the folder to GitHub to build APKs and AAB automatically via .github/workflows/build-apk.yml.'}
          </li>
        </ol>
      </div>
    </div>
  );
};
