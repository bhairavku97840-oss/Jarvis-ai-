export type LanguageCode =
  | 'hi'
  | 'en'
  | 'ur'
  | 'bn'
  | 'ta'
  | 'te'
  | 'mr'
  | 'gu'
  | 'pa'
  | 'ml'
  | 'kn'
  | 'fr'
  | 'es'
  | 'ar'
  | 'de'
  | 'ja'
  | 'pt';

export interface LanguageOption {
  code: LanguageCode;
  name: string;
  nativeName: string;
  dir: 'ltr' | 'rtl';
  region: string;
  welcomeGreeting: string;
  voicePhaseNote: string;
}

export type ThemeMode = 'dark' | 'light';

export type MessageRole = 'user' | 'assistant';

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  timestamp: string;
  error?: boolean;
  mode?: 'chat' | 'translate';
  targetLanguage?: LanguageCode;
}

export interface Conversation {
  id: string;
  title: string;
  language: LanguageCode;
  createdAt: string;
  updatedAt: string;
  messageCount?: number;
  messages: ChatMessage[];
}

export interface UserPreferences {
  displayName: string;
  preferredLanguage: LanguageCode;
  theme: ThemeMode;
  notificationsEnabled: boolean;
  saveLocalHistory: boolean;
  enterToSend: boolean;
  showRightPanel: boolean;
  updatedAt: string;
}

export interface ServerStatus {
  geminiConfigured: boolean;
  liveVoiceReady?: boolean;
  phoneControlReady?: boolean;
  screenAssistantReady?: boolean;
  androidProjectReady?: boolean;
  androidZipUrl?: string;
  wsPath?: string;
  availableVoices?: string[];
  firebaseConnected: boolean;
  firebaseStatusNote: string;
  firebaseProjectId?: string;
  firebaseDatabaseId?: string;
  firebaseMissingFields?: string[];
  phase: number;
  rateLimitPerMinute: number;
  supportedLanguagesCount: number;
}

export type AuthScreen = 'welcome' | 'login' | 'register' | 'forgot';

export type WorkspaceView = 'dashboard' | 'control' | 'chat' | 'voice' | 'translate' | 'settings' | 'install';

export interface ComingSoonFeature {
  id: 'files' | 'research' | 'tasks' | 'voice' | 'vision' | 'devices';
  titleEn: string;
  titleHi: string;
  phaseLabel: string;
  summaryEn: string;
  summaryHi: string;
  requirements: string[];
}
