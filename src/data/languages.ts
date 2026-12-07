import type {LanguageCode, LanguageOption, ComingSoonFeature} from '../types';

export const LANGUAGES: LanguageOption[] = [
  {
    code: 'hi',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    dir: 'ltr',
    region: 'India (Default)',
    welcomeGreeting:
      'नमस्ते! मैं आपका JARVIS AI असिस्टेंट हूँ। बताइए, मैं आपकी क्या मदद कर सकता हूँ?',
    voicePhaseNote: 'Text active in Phase 1 · Voice planned in Phase 2',
  },
  {
    code: 'en',
    name: 'English',
    nativeName: 'English',
    dir: 'ltr',
    region: 'Global',
    welcomeGreeting:
      'Hello! I am your JARVIS AI assistant. How can I help you today?',
    voicePhaseNote: 'Text active in Phase 1 · Voice planned in Phase 2',
  },
  {
    code: 'ur',
    name: 'Urdu',
    nativeName: 'اردو',
    dir: 'rtl',
    region: 'South Asia · RTL',
    welcomeGreeting:
      'السلام علیکم! میں آپ کا JARVIS AI اسسٹنٹ ہوں۔ بتائیے، میں آپ کی کیا مدد کر سکتا ہوں؟',
    voicePhaseNote: 'RTL text active in Phase 1 · Voice support varies in Phase 2',
  },
  {
    code: 'bn',
    name: 'Bengali',
    nativeName: 'বাংলা',
    dir: 'ltr',
    region: 'India / Bangladesh',
    welcomeGreeting:
      'নমস্কার! আমি আপনার JARVIS AI অ্যাসিস্ট্যান্ট। বলুন, আজ কীভাবে সাহায্য করতে পারি?',
    voicePhaseNote: 'Text active in Phase 1 · Voice planned in Phase 2',
  },
  {
    code: 'ta',
    name: 'Tamil',
    nativeName: 'தமிழ்',
    dir: 'ltr',
    region: 'India / Global',
    welcomeGreeting:
      'வணக்கம்! நான் உங்கள் JARVIS AI உதவியாளர். இன்று நான் உங்களுக்கு எவ்வாறு உதவ முடியும்?',
    voicePhaseNote: 'Text active in Phase 1 · Voice planned in Phase 2',
  },
  {
    code: 'te',
    name: 'Telugu',
    nativeName: 'తెలుగు',
    dir: 'ltr',
    region: 'India',
    welcomeGreeting:
      'నమస్కారం! నేను మీ JARVIS AI అసిస్టెంట్. ఈరోజు నేను మీకు ఎలా సహాయపడగలను?',
    voicePhaseNote: 'Text active in Phase 1 · Voice planned in Phase 2',
  },
  {
    code: 'mr',
    name: 'Marathi',
    nativeName: 'मराठी',
    dir: 'ltr',
    region: 'India',
    welcomeGreeting:
      'नमस्कार! मी तुमचा JARVIS AI असिस्टंट आहे. सांगा, मी तुम्हाला काय मदत करू शकतो?',
    voicePhaseNote: 'Text active in Phase 1 · Voice planned in Phase 2',
  },
  {
    code: 'gu',
    name: 'Gujarati',
    nativeName: 'ગુજરાતી',
    dir: 'ltr',
    region: 'India',
    welcomeGreeting:
      'નમસ્તે! હું તમારો JARVIS AI આસિસ્ટન્ટ છું. કહો, આજે હું તમને કેવી રીતે મદદ કરી શકું?',
    voicePhaseNote: 'Text active in Phase 1 · Voice planned in Phase 2',
  },
  {
    code: 'pa',
    name: 'Punjabi',
    nativeName: 'ਪੰਜਾਬੀ',
    dir: 'ltr',
    region: 'India / Global',
    welcomeGreeting:
      'ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ ਤੁਹਾਡਾ JARVIS AI ਅਸਿਸਟੈਂਟ ਹਾਂ। ਦੱਸੋ, ਮੈਂ ਤੁਹਾਡੀ ਕੀ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ?',
    voicePhaseNote: 'Text active in Phase 1 · Voice planned in Phase 2',
  },
  {
    code: 'ml',
    name: 'Malayalam',
    nativeName: 'മലയാളം',
    dir: 'ltr',
    region: 'India',
    welcomeGreeting:
      'നമസ്കാരം! ഞാൻ നിങ്ങളുടെ JARVIS AI അസിസ്റ്റന്റാണ്. ഇന്ന് ഞാൻ എങ്ങനെ സഹായിക്കാം?',
    voicePhaseNote: 'Text active in Phase 1 · Voice planned in Phase 2',
  },
  {
    code: 'kn',
    name: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    dir: 'ltr',
    region: 'India',
    welcomeGreeting:
      'ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ JARVIS AI ಅಸಿಸ್ಟೆಂಟ್. ಇಂದು ನಾನು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು?',
    voicePhaseNote: 'Text active in Phase 1 · Voice planned in Phase 2',
  },
  {
    code: 'fr',
    name: 'French',
    nativeName: 'Français',
    dir: 'ltr',
    region: 'Global',
    welcomeGreeting:
      'Bonjour ! Je suis JARVIS AI, votre assistant personnel. Comment puis-je vous aider ?',
    voicePhaseNote: 'Text active in Phase 1 · Voice planned in Phase 2',
  },
  {
    code: 'es',
    name: 'Spanish',
    nativeName: 'Español',
    dir: 'ltr',
    region: 'Global',
    welcomeGreeting:
      '¡Hola! Soy tu asistente JARVIS AI. ¿En qué puedo ayudarte hoy?',
    voicePhaseNote: 'Text active in Phase 1 · Voice planned in Phase 2',
  },
  {
    code: 'ar',
    name: 'Arabic',
    nativeName: 'العربية',
    dir: 'rtl',
    region: 'MENA · RTL',
    welcomeGreeting:
      'مرحباً! أنا مساعدك الشخصي JARVIS AI. كيف يمكنني مساعدتك اليوم؟',
    voicePhaseNote: 'RTL text active in Phase 1 · Voice planned in Phase 2',
  },
  {
    code: 'de',
    name: 'German',
    nativeName: 'Deutsch',
    dir: 'ltr',
    region: 'Other supported',
    welcomeGreeting:
      'Hallo! Ich bin JARVIS AI, Ihr persönlicher Assistent. Wie kann ich helfen?',
    voicePhaseNote: 'Text active in Phase 1 · Voice planned in Phase 2',
  },
  {
    code: 'ja',
    name: 'Japanese',
    nativeName: '日本語',
    dir: 'ltr',
    region: 'Other supported',
    welcomeGreeting:
      'こんにちは！JARVIS AIアシスタントです。今日はどのようなご用件でしょうか？',
    voicePhaseNote: 'Text active in Phase 1 · Voice planned in Phase 2',
  },
  {
    code: 'pt',
    name: 'Portuguese',
    nativeName: 'Português',
    dir: 'ltr',
    region: 'Other supported',
    welcomeGreeting:
      'Olá! Sou o seu assistente JARVIS AI. Como posso ajudar hoje?',
    voicePhaseNote: 'Text active in Phase 1 · Voice planned in Phase 2',
  },
];

export function getLanguageByCode(code: LanguageCode): LanguageOption {
  return LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];
}

export interface UICopy {
  tagline: string;
  navHome: string;
  navChat: string;
  navTranslate: string;
  navSettings: string;
  navInstall: string;
  newChat: string;
  searchChats: string;
  recentChats: string;
  noChatsYet: string;
  noChatsHint: string;
  inputPlaceholder: string;
  send: string;
  stop: string;
  copy: string;
  copied: string;
  deleteChat: string;
  deleteConfirmTitle: string;
  deleteConfirmBody: string;
  cancel: string;
  confirmDelete: string;
  micTooltip: string;
  micNotice: string;
  quickActionsTitle: string;
  askAiTitle: string;
  askAiDesc: string;
  myFilesTitle: string;
  myFilesDesc: string;
  webResearchTitle: string;
  webResearchDesc: string;
  translateTitle: string;
  translateDesc: string;
  myTasksTitle: string;
  myTasksDesc: string;
  settingsTitle: string;
  settingsDesc: string;
  comingSoon: string;
  activeLabel: string;
  guestModeLabel: string;
  aiReady: string;
  aiOffline: string;
  aiNotConfigured: string;
  logout: string;
  saveChanges: string;
  saved: string;
  suggestedPrompts: string[];
}

const HI_COPY: UICopy = {
  tagline: 'आपका व्यक्तिगत इंटेलिजेंट असिस्टेंट',
  navHome: 'डैशबोर्ड',
  navChat: 'चैट',
  navTranslate: 'अनुवाद',
  navSettings: 'सेटिंग्स',
  navInstall: 'ऐप इंस्टॉल',
  newChat: 'नई चैट',
  searchChats: 'चैट खोजें...',
  recentChats: 'हाल की बातचीत',
  noChatsYet: 'अभी कोई बातचीत नहीं है',
  noChatsHint: 'नीचे कोई प्रश्न लिखें या नई चैट शुरू करें।',
  inputPlaceholder: 'JARVIS AI से कुछ भी पूछें (हिन्दी, English या किसी भी भाषा में)...',
  send: 'भेजें',
  stop: 'रोकें',
  copy: 'कॉपी',
  copied: 'कॉपी हो गया',
  deleteChat: 'चैट हटाएं',
  deleteConfirmTitle: 'क्या आप यह बातचीत हटाना चाहते हैं?',
  deleteConfirmBody: 'यह चैट और इसके सभी संदेश इस डिवाइस से स्थायी रूप से हट जाएंगे।',
  cancel: 'रद्द करें',
  confirmDelete: 'हाँ, हटाएं',
  micTooltip: 'वॉइस असिस्टेंट — Phase 2 में जल्द आ रहा है',
  micNotice:
    'Phase 1 में माइक्रोफ़ोन बटन केवल UI प्रीव्यू है। रियल-टाइम Gemini Live वॉइस बातचीत Phase 2 में जोड़ी जाएगी। कृपया अभी टेक्स्ट द्वारा पूछें।',
  quickActionsTitle: 'त्वरित कार्य',
  askAiTitle: 'AI से पूछें',
  askAiDesc: 'ज्ञान, कोडिंग, गणित और लेखन सहायता',
  myFilesTitle: 'मेरी फ़ाइलें',
  myFilesDesc: 'सुरक्षित दस्तावेज़ व फ़ोल्डर प्रबंधन',
  webResearchTitle: 'वेब रिसर्च',
  webResearchDesc: 'स्रोत सहित ताज़ा जानकारी खोज',
  translateTitle: 'अनुवाद करें',
  translateDesc: '17+ भाषाओं में सटीक अनुवाद',
  myTasksTitle: 'मेरे कार्य',
  myTasksDesc: 'नोट्स, रिमाइंडर और ऑटोमेशन',
  settingsTitle: 'सेटिंग्स',
  settingsDesc: 'प्रोफ़ाइल, भाषा, थीम और गोपनीयता',
  comingSoon: 'Coming Soon',
  activeLabel: 'सक्रिय',
  guestModeLabel: 'लोकल गेस्ट मोड',
  aiReady: 'AI कनेक्टेड',
  aiOffline: 'ऑफ़लाइन',
  aiNotConfigured: 'AI कॉन्फ़िगर नहीं',
  logout: 'बाहर निकलें',
  saveChanges: 'परिवर्तन सहेजें',
  saved: 'सहेजा गया',
  suggestedPrompts: [
    'क्वांटम कंप्यूटिंग को आसान हिन्दी में समझाएं',
    'दैनिक कार्य योजना बनाने का एक अच्छा टेम्पलेट दें',
    'एक पेशेवर अवकाश ईमेल हिन्दी में लिखें',
    'Python में बाइनरी सर्च का साफ उदाहरण दें',
  ],
};

const EN_COPY: UICopy = {
  tagline: 'Your Personal Intelligent Assistant',
  navHome: 'Dashboard',
  navChat: 'Chat',
  navTranslate: 'Translate',
  navSettings: 'Settings',
  navInstall: 'Install App',
  newChat: 'New chat',
  searchChats: 'Search conversations...',
  recentChats: 'Recent conversations',
  noChatsYet: 'No conversations yet',
  noChatsHint: 'Type a message below or start a new chat.',
  inputPlaceholder: 'Ask JARVIS AI anything in Hindi, English, or any supported language...',
  send: 'Send',
  stop: 'Stop',
  copy: 'Copy',
  copied: 'Copied',
  deleteChat: 'Delete conversation',
  deleteConfirmTitle: 'Delete this conversation?',
  deleteConfirmBody: 'This conversation and all of its messages will be permanently removed from this device.',
  cancel: 'Cancel',
  confirmDelete: 'Delete',
  micTooltip: 'Voice assistant — Coming Soon in Phase 2',
  micNotice:
    'The microphone button is a UI preview in Phase 1. Real-time two-way Gemini Live voice arrives in Phase 2. Please use text input for now.',
  quickActionsTitle: 'Quick actions',
  askAiTitle: 'Ask AI',
  askAiDesc: 'Reasoning, coding, math, and writing',
  myFilesTitle: 'My Files',
  myFilesDesc: 'Authorized document and folder tools',
  webResearchTitle: 'Web Research',
  webResearchDesc: 'Grounded search with cited sources',
  translateTitle: 'Translate',
  translateDesc: 'Natural translation across 17+ languages',
  myTasksTitle: 'My Tasks',
  myTasksDesc: 'Notes, reminders, and workflows',
  settingsTitle: 'Settings',
  settingsDesc: 'Profile, language, theme, and privacy',
  comingSoon: 'Coming Soon',
  activeLabel: 'Ready',
  guestModeLabel: 'Local Guest Mode',
  aiReady: 'AI Connected',
  aiOffline: 'Offline',
  aiNotConfigured: 'AI Not Configured',
  logout: 'Sign out',
  saveChanges: 'Save changes',
  saved: 'Saved',
  suggestedPrompts: [
    'Explain how transformers work in simple terms',
    'Draft a concise morning productivity plan',
    'Write a polite follow-up email for a project update',
    'Show a clean TypeScript debounce helper function',
  ],
};

export function getUICopy(code: LanguageCode): UICopy {
  return code === 'hi' ? HI_COPY : EN_COPY;
}

export const COMING_SOON_FEATURES: Record<ComingSoonFeature['id'], ComingSoonFeature> = {
  files: {
    id: 'files',
    titleEn: 'My Files — Voice & Local File Manager',
    titleHi: 'मेरी फ़ाइलें — सुरक्षित फ़ाइल मैनेजर',
    phaseLabel: 'Coming Soon · Phases 4 & 5',
    summaryEn:
      'Permission-based document reading, folder organization, PDF summarization, renaming, and confirmed deletion are not active in Phase 1.',
    summaryHi:
      'अनुमति-आधारित फ़ाइल पढ़ना, फ़ोल्डर बनाना, PDF सारांश और पुष्टि के साथ डिलीट करने की सुविधा Phase 1 में सक्रिय नहीं है।',
    requirements: [
      'Android Storage Access Framework (SAF) native adapter (Phase 4)',
      'Windows Tauri local desktop companion agent with allowlisted paths (Phase 5)',
      'Explicit confirmation flow before any file deletion or move',
    ],
  },
  research: {
    id: 'research',
    titleEn: 'Web Research & Source Grounding',
    titleHi: 'वेब रिसर्च और स्रोत सत्यापन',
    phaseLabel: 'Coming Soon · Phase 6',
    summaryEn:
      'Live web search grounding, URL summarization, and verified source citation cards will be connected in Phase 6. Phase 1 chat does not browse the live internet.',
    summaryHi:
      'लाइव वेब सर्च, वेबसाइट सारांश और प्रमाणित स्रोत लिंक Phase 6 में जोड़े जाएंगे। Phase 1 चैट लाइव इंटरनेट ब्राउज़ नहीं करता।',
    requirements: [
      'Server-side Google Search grounding tool configuration',
      'Citation rendering with current vs. estimated fact labels',
      'Optional search history synced to user profile',
    ],
  },
  tasks: {
    id: 'tasks',
    titleEn: 'My Tasks, Reminders & Automation',
    titleHi: 'मेरे कार्य, रिमाइंडर और ऑटोमेशन',
    phaseLabel: 'Coming Soon · Phase 6',
    summaryEn:
      'Structured reminders, notes, task checklists, email drafting integrations, and calendar workflows are scheduled for Phase 6.',
    summaryHi:
      'रिमाइंडर, नोट्स, कार्य सूची, ईमेल और कैलेंडर ऑटोमेशन Phase 6 में उपलब्ध होंगे।',
    requirements: [
      'Firebase Firestore persistence for cross-device tasks & reminders',
      'Google Workspace OAuth for optional Gmail & Calendar assistance',
      'Approval prompts before sending external messages or emails',
    ],
  },
  voice: {
    id: 'voice',
    titleEn: 'Real-Time Two-Way Voice (Gemini Live API)',
    titleHi: 'रियल-टाइम वॉइस असिस्टेंट (Gemini Live API)',
    phaseLabel: 'Coming Soon · Phase 2',
    summaryEn:
      'Low-latency speech-to-speech dialogue, interruption support, automatic Hindi/multilingual language detection, push-to-talk, and selectable voices arrive in Phase 2.',
    summaryHi:
      'दो-तरफ़ा प्राकृतिक आवाज़ बातचीत, बीच में टोकने की सुविधा, स्वचालित भाषा पहचान और पुश-टू-टॉक Phase 2 में जोड़े जाएंगे।',
    requirements: [
      'Browser microphone permission requested only when activated',
      'Server-side WebSocket bridge to Gemini Live API (16kHz in / 24kHz out PCM)',
      'Clear indicator whenever microphone input is live (never secret recording)',
    ],
  },
  vision: {
    id: 'vision',
    titleEn: 'Smart Screen Vision',
    titleHi: 'स्मार्ट स्क्रीन विज़न',
    phaseLabel: 'Coming Soon · Phase 6',
    summaryEn:
      'Permission-gated screen sharing and screenshot explanation to troubleshoot errors and guide step-by-step navigation.',
    summaryHi:
      'उपयोगकर्ता अनुमति के साथ स्क्रीनशॉट या चयनित स्क्रीन पढ़ना और समस्या समाधान।',
    requirements: [
      'Explicit per-session screen capture permission',
      'Desktop companion window selection or browser getDisplayMedia API',
    ],
  },
  devices: {
    id: 'devices',
    titleEn: 'Connected Devices & Cloud Sync',
    titleHi: 'जुड़े हुए डिवाइस और क्लाउड सिंक',
    phaseLabel: 'Coming Soon · Phase 7',
    summaryEn:
      'Cross-device sync across Android, Windows, and Web requires Firebase Authentication and Cloud Firestore.',
    summaryHi:
      'Android, Windows और Web के बीच सुरक्षित सिंकिंग के लिए Firebase Authentication और Cloud Firestore आवश्यक है।',
    requirements: [
      'Enable Firebase project provisioning and security rules',
      'Register companion devices under authenticated user UID',
    ],
  },
};
