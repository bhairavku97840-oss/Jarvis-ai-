import React, {useRef, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Fingerprint,
  FolderOpen,
  Globe,
  History,
  ImagePlus,
  Loader2,
  Lock,
  OctagonX,
  Phone,
  Search,
  Send,
  Shield,
  Smartphone,
  Trash2,
} from 'lucide-react';
import type {LanguageCode} from '../types';

interface PhoneActionStep {
  actionType: string;
  title: string;
  description: string;
  requiresConfirmation: boolean;
  requiresBiometric: boolean;
  appName?: string;
  query?: string;
  url?: string;
  settingsTarget?: string;
  contactName?: string;
  phoneNumber?: string;
  messageBody?: string;
  hour?: number;
  minute?: number;
  durationSeconds?: number;
  label?: string;
  destination?: string;
  eventTitle?: string;
  preferenceKey?: string;
  preferenceValue?: string;
}

interface PhoneIntentPlan {
  isStopCommand: boolean;
  spokenReply: string;
  summary: string;
  steps: PhoneActionStep[];
  createdAt?: string;
}

interface LogItem {
  id: string;
  time: string;
  category: string;
  title: string;
  detail: string;
  status: 'planned' | 'stopped' | 'analyzed' | 'error';
}

interface PhoneControlViewProps {
  language: LanguageCode;
  isOnline: boolean;
  geminiConfigured: boolean;
  onOpenInstall: () => void;
  onEmergencyStop?: () => void;
}

const LOG_STORAGE_KEY = 'jarvis_phone_control_logs_v1';

function loadLogs(): LogItem[] {
  try {
    const raw = localStorage.getItem(LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 50) : [];
  } catch {
    return [];
  }
}

function getSafeHttpUrl(raw?: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Not an absolute URL
  }
  return null;
}

function buildSafeChromeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'https://www.google.com';
  const direct = getSafeHttpUrl(trimmed);
  if (direct) return direct;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(trimmed) && !/\s/.test(trimmed)) {
    const withHttps = getSafeHttpUrl(`https://${trimmed}`);
    if (withHttps) return withHttps;
  }
  return `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
}

function resolveStepWebUrl(step: PhoneActionStep): {url: string; labelHi: string; labelEn: string} | null {
  if (step.actionType === 'OPEN_BROWSER') {
    const safe = getSafeHttpUrl(step.url) || buildSafeChromeUrl(step.query || step.url || '');
    return {
      url: safe,
      labelHi: 'Chrome में खोलें',
      labelEn: 'Open in Chrome',
    };
  }
  if (step.actionType === 'OPEN_APP') {
    const app = (step.appName || '').trim();
    if (/chrome|क्रोम/i.test(app)) {
      const safe = getSafeHttpUrl(step.url) || (step.query ? buildSafeChromeUrl(step.query) : 'https://www.google.com');
      return {
        url: safe,
        labelHi: 'Chrome खोलें',
        labelEn: 'Open Chrome',
      };
    }
    if (/youtube|यूट्यूब/i.test(app)) {
      const safe = getSafeHttpUrl(step.url) || 'https://www.youtube.com';
      return {
        url: safe,
        labelHi: 'YouTube खोलें',
        labelEn: 'Open YouTube',
      };
    }
  }
  return null;
}

export const PhoneControlView: React.FC<PhoneControlViewProps> = ({
  language,
  isOnline,
  geminiConfigured,
  onOpenInstall,
  onEmergencyStop,
}) => {
  const isHi = language === 'hi';
  const [command, setCommand] = useState('');
  const [isPlanning, setIsPlanning] = useState(false);
  const [plan, setPlan] = useState<PhoneIntentPlan | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);

  const [screenQuestion, setScreenQuestion] = useState('');
  const [screenPreviewName, setScreenPreviewName] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [screenResult, setScreenResult] = useState<{explanation: string; privacyNotice: string} | null>(null);
  const [screenError, setScreenError] = useState<string | null>(null);

  const [logs, setLogs] = useState<LogItem[]>(() => loadLogs());
  const [chromeQuery, setChromeQuery] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const chromeLinkRef = useRef<HTMLAnchorElement | null>(null);
  const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
  const chromeTargetUrl = buildSafeChromeUrl(chromeQuery);
  const androidChromeIntentUrl = (() => {
    try {
      const parsed = new URL(chromeTargetUrl);
      const scheme = parsed.protocol.replace(':', '');
      const rest = `${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
      return `intent://${rest}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(chromeTargetUrl)};end`;
    } catch {
      return 'intent://www.google.com#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fwww.google.com;end';
    }
  })();

  const appendLog = (item: Omit<LogItem, 'id' | 'time'>) => {
    const next: LogItem = {
      ...item,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      time: new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit', second: '2-digit'}),
    };
    setLogs((prev) => {
      const updated = [next, ...prev].slice(0, 50);
      try {
        localStorage.setItem(LOG_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore quota errors
      }
      return updated;
    });
  };

  const clearLogs = () => {
    setLogs([]);
    try {
      localStorage.removeItem(LOG_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const handleEmergencyStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsPlanning(false);
    setIsAnalyzing(false);
    onEmergencyStop?.();
    appendLog({
      category: 'Security',
      title: isHi ? 'आपातकालीन STOP' : 'Master Emergency STOP',
      detail: isHi
        ? 'सभी सक्रिय AI अनुरोध और लंबित क्रियाएं तुरंत रद्द कर दी गई हैं।'
        : 'All active AI requests and pending command flows were cancelled immediately.',
      status: 'stopped',
    });
  };

  const runIntentPlanner = async (override?: string) => {
    const text = (override ?? command).trim();
    if (!text || isPlanning || !isOnline) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsPlanning(true);
    setPlanError(null);
    if (!override) setCommand('');

    try {
      const res = await fetch('/api/phone/intent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          command: text,
          language,
          availableApps: ['YouTube', 'WhatsApp', 'Chrome', 'Google Maps', 'Camera', 'Gallery', 'Calculator', 'Clock', 'Calendar', 'Settings'],
        }),
        signal: controller.signal,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Request failed (HTTP ${res.status})`);
      }

      const parsed = data as PhoneIntentPlan;
      setPlan(parsed);
      appendLog({
        category: 'Intent',
        title: text,
        detail: parsed.summary || parsed.spokenReply,
        status: parsed.isStopCommand ? 'stopped' : 'planned',
      });
    } catch (err) {
      if (controller.signal.aborted) return;
      const msg = err instanceof Error ? err.message : 'Unable to parse command.';
      setPlanError(msg);
      appendLog({category: 'Intent', title: text, detail: msg, status: 'error'});
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setIsPlanning(false);
    }
  };

  const handleScreenshotSelected = async (file: File | undefined) => {
    if (!file || isAnalyzing || !isOnline) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setScreenError(isHi ? 'केवल JPEG, PNG या WebP छवि चुनें।' : 'Please choose a JPEG, PNG, or WebP screenshot.');
      return;
    }
    if (file.size > 2.4 * 1024 * 1024) {
      setScreenError(isHi ? 'छवि 2.4 MB से छोटी होनी चाहिए।' : 'Screenshot must be smaller than 2.4 MB.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setScreenPreviewName(file.name);
    setScreenError(null);
    setScreenResult(null);
    setIsAnalyzing(true);

    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read selected image.'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/screen/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          imageBase64: dataUrl,
          mimeType: file.type,
          question: screenQuestion.trim() || undefined,
          language,
        }),
        signal: controller.signal,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Analysis failed (HTTP ${res.status})`);
      }

      setScreenResult({
        explanation: data.explanation,
        privacyNotice: data.privacyNotice,
      });
      appendLog({
        category: 'Screen AI',
        title: file.name,
        detail: String(data.explanation || '').slice(0, 140),
        status: 'analyzed',
      });
    } catch (err) {
      if (controller.signal.aborted) return;
      const msg = err instanceof Error ? err.message : 'Screen analysis failed.';
      setScreenError(msg);
      appendLog({category: 'Screen AI', title: file.name, detail: msg, status: 'error'});
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setIsAnalyzing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const sampleCommands = isHi
    ? [
        'Chrome खोलो',
        'Chrome on karo',
        'सुबह 7 बजे अलार्म लगाओ और YouTube खोलो',
        'राहुल को कॉल करो',
        'माँ को SMS तैयार करो कि मैं घर पहुँच रहा हूँ',
        'Wi-Fi बंद करो',
        'रुको',
      ]
    : [
        'Open Chrome',
        'Set a 7 AM alarm and open YouTube',
        'Call Rahul',
        'Prepare an SMS to Mom saying I reached safely',
        'Turn off Wi-Fi',
        'STOP',
      ];

  const androidModules = [
    {icon: Smartphone, title: isHi ? 'ऐप और नेविगेशन कंट्रोल' : 'App & Nav Control', desc: 'AppControlService · opt-in Accessibility (Home/Back/Recents)'},
    {icon: Phone, title: isHi ? 'कॉल, कॉन्टैक्ट्स और SMS' : 'Calls, Contacts & SMS', desc: 'READ_CONTACTS · ACTION_DIAL · confirmed SMS drafts · Sharesheet'},
    {icon: FolderOpen, title: isHi ? 'फ़ाइल मैनेजर (SAF)' : 'File Manager (SAF)', desc: 'SafFileManagerService · OpenDocumentTree · copy/move/rename/delete'},
    {icon: Shield, title: isHi ? 'सुरक्षा और स्क्रीन AI' : 'Security & Screen AI', desc: 'BiometricPrompt · single-frame MediaProjection · Activity Log'},
  ];

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
        {/* Top bar with honest context + Download ZIP + Emergency STOP */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-white/10">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
              {isHi ? 'Android फ़ोन कंट्रोल सिस्टम' : 'Android Phone Control System'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {isHi
                ? 'यहाँ से लाइव Gemini कमांड प्लानर और स्क्रीन AI बैकएंड टेस्ट करें, और पूर्ण नेटिव Kotlin + Jetpack Compose Android प्रोजेक्ट ZIP डाउनलोड करें।'
                : 'Test the live Gemini command planner and Screen AI backend here, and download the complete native Kotlin + Jetpack Compose Android Studio ZIP.'}
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            <a
              href="/api/android/export.zip"
              download="jarvis-ai-android-project.zip"
              className="h-10 px-4 rounded-xl bg-[#168BFF] hover:bg-[#1E94FF] text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>{isHi ? 'Android प्रोजेक्ट ZIP' : 'Download Android ZIP'}</span>
            </a>
            <button
              type="button"
              onClick={handleEmergencyStop}
              className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <OctagonX className="w-4 h-4" />
              <span>STOP</span>
            </button>
          </div>
        </div>

        {/* Honest sandbox disclaimer */}
        <div className="rounded-xl bg-slate-100 dark:bg-[#101827] border border-slate-200 dark:border-[#00D9FF]/25 px-4 py-3 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-[#00D9FF] shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            {isHi
              ? 'ब्राउज़र सीधे आपके Android फ़ोन के कॉल, SMS, अलार्म या सिस्टम सेटिंग्स नहीं चला सकता। वास्तविक डिवाइस कंट्रोल नेटिव /android Kotlin ऐप (APK) के भीतर चलता है। नीचे दिया गया प्लानर उसी असली बैकएंड API (/api/phone/intent और /api/screen/analyze) को कॉल करता है।'
              : 'Web browsers cannot execute Android intents directly. Real phone execution runs inside the native /android Kotlin app once built in Android Studio. Both testers below call the exact same live backend endpoints used by the APK.'}{' '}
            <button
              type="button"
              onClick={onOpenInstall}
              className="text-[#168BFF] dark:text-[#00D9FF] underline underline-offset-2 cursor-pointer"
            >
              {isHi ? 'APK बिल्ड निर्देश देखें' : 'View APK build steps'}
            </button>
          </div>
        </div>

        {/* Quick Chrome & Web Launcher */}
        <section className="rounded-2xl bg-white dark:bg-[#101827] border border-slate-200 dark:border-[#00D9FF]/25 p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#168BFF] dark:text-[#00D9FF] shrink-0" />
              <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                {isHi ? 'त्वरित Chrome और वेब लॉन्चर' : 'Quick Chrome & Web Launcher'}
              </h2>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <a
                href="https://www.google.com"
                target="_blank"
                rel="noopener noreferrer"
                className="h-8 px-3 rounded-lg bg-slate-100 dark:bg-[#080B12] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 transition-colors"
              >
                <Globe className="w-3.5 h-3.5 text-[#168BFF] dark:text-[#00D9FF]" />
                <span>Google</span>
                <ExternalLink className="w-3 h-3 opacity-60" />
              </a>
              <a
                href="https://www.youtube.com"
                target="_blank"
                rel="noopener noreferrer"
                className="h-8 px-3 rounded-lg bg-slate-100 dark:bg-[#080B12] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 transition-colors"
              >
                <span>YouTube</span>
                <ExternalLink className="w-3 h-3 opacity-60" />
              </a>
              {isAndroid && (
                <a
                  href={androidChromeIntentUrl}
                  rel="noopener noreferrer"
                  className="h-8 px-3 rounded-lg bg-[#00D9FF]/15 hover:bg-[#00D9FF]/25 border border-[#00D9FF]/40 text-xs font-medium text-[#0284C7] dark:text-[#00D9FF] inline-flex items-center gap-1.5 transition-colors"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>{isHi ? 'Android Chrome ऐप' : 'Android Chrome App'}</span>
                </a>
              )}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              chromeLinkRef.current?.click();
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={chromeQuery}
                onChange={(e) => setChromeQuery(e.target.value)}
                placeholder={
                  isHi
                    ? 'Google पर कुछ खोजें या वेबसाइट URL लिखें (खाली छोड़ें = Google)...'
                    : 'Search Google or enter a website URL (leave blank for Google)...'
                }
                className="w-full h-10 pl-9 pr-3.5 rounded-xl bg-slate-100 dark:bg-[#080B12] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#168BFF]"
              />
            </div>
            <a
              ref={chromeLinkRef}
              href={chromeTargetUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                appendLog({
                  category: 'Chrome',
                  title: chromeQuery.trim() || 'Google Chrome',
                  detail: chromeTargetUrl,
                  status: 'planned',
                });
              }}
              className="h-10 px-4 rounded-xl bg-[#168BFF] hover:bg-[#1E94FF] text-white text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors shrink-0 whitespace-nowrap"
            >
              <ExternalLink className="w-4 h-4" />
              <span>{isHi ? 'Chrome में खोलें' : 'Open in Chrome'}</span>
            </a>
          </form>
        </section>

        {/* Two-column live backend testers */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Live Gemini Intent Planner */}
          <section className="rounded-2xl bg-white dark:bg-[#101827] border border-slate-200 dark:border-white/10 p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {isHi ? '1. लाइव Gemini कमांड प्लानर' : '1. Live Gemini Intent Planner'}
              </h2>
              <span className="font-mono text-[11px] text-[#168BFF] dark:text-[#00D9FF]">/api/phone/intent</span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runIntentPlanner();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                placeholder={
                  isHi
                    ? 'हिन्दी या English में फ़ोन कमांड लिखें...'
                    : 'Type a Hindi or English phone command...'
                }
                disabled={!isOnline || !geminiConfigured}
                className="flex-1 h-10 px-3.5 rounded-xl bg-slate-100 dark:bg-[#080B12] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#168BFF]"
              />
              <button
                type="submit"
                disabled={!command.trim() || isPlanning || !isOnline || !geminiConfigured}
                className="h-10 px-4 rounded-xl bg-[#168BFF] hover:bg-[#1E94FF] disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                {isPlanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>{isHi ? 'प्लान करें' : 'Plan'}</span>
              </button>
            </form>

            <div className="flex flex-wrap gap-1.5">
              {sampleCommands.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={isPlanning || !isOnline || !geminiConfigured}
                  onClick={() => void runIntentPlanner(s)}
                  className="text-[11px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:border-[#168BFF]/50 text-slate-600 dark:text-slate-300 cursor-pointer text-start transition-colors"
                >
                  {s}
                </button>
              ))}
            </div>

            {planError && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-600 dark:text-red-300">
                {planError}
              </div>
            )}

            {plan && (
              <div className="rounded-xl bg-slate-50 dark:bg-[#080B12] border border-slate-200 dark:border-white/10 p-4 space-y-3">
                <div className="text-xs font-medium text-[#168BFF] dark:text-[#00D9FF]">
                  {plan.spokenReply}
                </div>
                <div className="space-y-2">
                  {plan.steps.map((step, i) => {
                    const webAction = resolveStepWebUrl(step);
                    return (
                      <div
                        key={`${step.actionType}-${i}`}
                        className="rounded-lg bg-white dark:bg-[#101827] border border-slate-200 dark:border-white/10 p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {i + 1}. {step.title || step.actionType}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            {step.actionType}
                          </span>
                        </div>
                        {step.description && (
                          <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{step.description}</p>
                        )}
                        <div className="flex items-center justify-between gap-3 pt-1 flex-wrap text-[11px]">
                          <div className="flex items-center gap-3 flex-wrap">
                            {step.requiresConfirmation ? (
                              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-300">
                                <Shield className="w-3 h-3" />
                                {isHi ? 'पुष्टि आवश्यक' : 'Confirmation required'}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="w-3 h-3" />
                                {isHi ? 'सुरक्षित एक्शन' : 'Standard Android intent'}
                              </span>
                            )}
                            {step.requiresBiometric && (
                              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-300">
                                <Fingerprint className="w-3 h-3" />
                                Biometric / PIN
                              </span>
                            )}
                          </div>
                          {webAction && (
                            <a
                              href={webAction.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="h-7 px-2.5 rounded-lg bg-[#168BFF] hover:bg-[#1E94FF] text-white text-[11px] font-medium inline-flex items-center gap-1 transition-colors"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>{isHi ? webAction.labelHi : webAction.labelEn}</span>
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* Live Screen Assistant Analyzer */}
          <section className="rounded-2xl bg-white dark:bg-[#101827] border border-slate-200 dark:border-white/10 p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {isHi ? '2. स्क्रीन असिस्टेंट (विज़न AI)' : '2. Screen Assistant (Vision AI)'}
              </h2>
              <span className="font-mono text-[11px] text-[#168BFF] dark:text-[#00D9FF]">/api/screen/analyze</span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {isHi
                ? 'Android ऐप में यह MediaProjection से आपकी सहमति के बाद 1 फ़्रेम लेता है। यहाँ टेस्ट करने के लिए कोई स्क्रीनशॉट चुनें — पासवर्ड, PIN या OTP कभी नहीं पढ़े जाते।'
                : 'On Android, MediaProjection captures one consented frame with a visible notification and immediately stops. Select a screenshot here to test the privacy-filtered analyzer.'}
            </p>

            <input
              type="text"
              value={screenQuestion}
              onChange={(e) => setScreenQuestion(e.target.value)}
              placeholder={
                isHi ? 'वैकल्पिक प्रश्न (उदा. यह स्क्रीन समझाएं)' : 'Optional question (e.g. Explain this screen)'
              }
              className="w-full h-10 px-3.5 rounded-xl bg-slate-100 dark:bg-[#080B12] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#168BFF]"
            />

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => void handleScreenshotSelected(e.target.files?.[0])}
            />

            <button
              type="button"
              disabled={isAnalyzing || !isOnline || !geminiConfigured}
              onClick={() => fileInputRef.current?.click()}
              className="h-11 px-4 rounded-xl border border-dashed border-slate-300 dark:border-white/20 hover:border-[#00D9FF]/60 text-sm font-medium text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#00D9FF]" />
                  <span>{isHi ? 'विश्लेषण जारी है...' : 'Analyzing screenshot...'}</span>
                </>
              ) : (
                <>
                  <ImagePlus className="w-4 h-4 text-[#168BFF] dark:text-[#00D9FF]" />
                  <span>
                    {screenPreviewName
                      ? `${isHi ? 'दूसरा स्क्रीनशॉट चुनें' : 'Choose another screenshot'} (${screenPreviewName})`
                      : isHi
                        ? 'सहमति से स्क्रीनशॉट अपलोड करें (≤ 2.4 MB)'
                        : 'Select screenshot to analyze (≤ 2.4 MB)'}
                  </span>
                </>
              )}
            </button>

            {screenError && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-600 dark:text-red-300">
                {screenError}
              </div>
            )}

            {screenResult && (
              <div className="rounded-xl bg-slate-50 dark:bg-[#080B12] border border-slate-200 dark:border-white/10 p-4 space-y-2.5">
                <p className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                  {screenResult.explanation}
                </p>
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>{screenResult.privacyNotice}</span>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Native Android modular service architecture overview */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {androidModules.map((mod) => {
            const Icon = mod.icon;
            return (
              <div
                key={mod.title}
                className="rounded-xl bg-white dark:bg-[#101827] border border-slate-200 dark:border-white/10 p-4 space-y-1.5"
              >
                <Icon className="w-4 h-4 text-[#168BFF] dark:text-[#00D9FF]" />
                <div className="text-xs font-semibold text-slate-900 dark:text-white">{mod.title}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">{mod.desc}</div>
              </div>
            );
          })}
        </section>

        {/* Local clearable Activity History */}
        <section className="rounded-2xl bg-white dark:bg-[#101827] border border-slate-200 dark:border-white/10 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#168BFF] dark:text-[#00D9FF]" />
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {isHi ? 'गतिविधि इतिहास (लोकल)' : 'Activity History (Local)'}
              </h2>
              <span className="font-mono text-xs text-slate-400">{logs.length}</span>
            </div>
            {logs.length > 0 && (
              <button
                type="button"
                onClick={clearLogs}
                className="text-xs text-red-500 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isHi ? 'साफ़ करें' : 'Clear'}</span>
              </button>
            )}
          </div>

          {logs.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
              {isHi
                ? 'अभी कोई कमांड या स्क्रीन विश्लेषण दर्ज नहीं हुआ है।'
                : 'No commands or screen analyses recorded in this browser yet.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-white/5 max-h-64 overflow-y-auto">
              {logs.map((item) => (
                <div key={item.id} className="py-2.5 text-xs flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 dark:text-white truncate">
                      <span className="text-[#168BFF] dark:text-[#00D9FF] me-1.5">[{item.category}]</span>
                      {item.title}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 truncate mt-0.5">{item.detail}</div>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400 shrink-0">{item.time}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
