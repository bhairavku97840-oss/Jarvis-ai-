import 'dotenv/config';
import express from 'express';
import type {Request, Response, NextFunction} from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import zlib from 'zlib';
import {fileURLToPath} from 'url';
import {GoogleGenAI, Modality, ThinkingLevel, Type} from '@google/genai';
import type {LiveServerMessage} from '@google/genai';
import {WebSocketServer} from 'ws';
import type {WebSocket as WsSocket, RawData} from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const GEMINI_MODEL = 'gemini-4-hydrogen';
const GEMINI_LIVE_MODEL = 'gemini-4-live';
const ALLOWED_VOICES = new Set(['Zephyr', 'Puck', 'Charon', 'Kore', 'Fenrir']);
const MAX_LIVE_SESSIONS_PER_IP = 3;
const LIVE_IDLE_TIMEOUT_MS = 10 * 60 * 1000;

const MAX_MESSAGE_LENGTH = 8000;
const MAX_HISTORY_ITEMS = 24;
const MAX_NAME_LENGTH = 60;

const ALLOWED_LANGUAGES: Record<string, string> = {
  hi: 'Hindi (हिन्दी)',
  en: 'English',
  ur: 'Urdu (اردو)',
  bn: 'Bengali (বাংলা)',
  ta: 'Tamil (தமிழ்)',
  te: 'Telugu (తెలుగు)',
  mr: 'Marathi (मराठी)',
  gu: 'Gujarati (ગુજરાતી)',
  pa: 'Punjabi (ਪੰਜਾਬੀ)',
  ml: 'Malayalam (മലയാളം)',
  kn: 'Kannada (ಕನ್ನಡ)',
  fr: 'French (Français)',
  es: 'Spanish (Español)',
  ar: 'Arabic (العربية)',
  de: 'German (Deutsch)',
  ja: 'Japanese (日本語)',
  pt: 'Portuguese (Português)',
};

function getGeminiApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY' || key.length < 10) {
    return null;
  }
  return key;
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Dedicated module-scope v1beta client for Gemini Live API (SDK 3.x defaults to v1).
const initialLiveKey = getGeminiApiKey();
const liveAi: GoogleGenAI | null = initialLiveKey
  ? new GoogleGenAI({
      apiKey: initialLiveKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const activeLiveSessionsByIp = new Map<string, number>();

function buildLiveVoiceInstruction(languageLabel: string, userDisplayName?: string): string {
  const nameNote = userDisplayName
    ? `Address the user as "${userDisplayName}" when natural.`
    : '';
  return [
    'You are JARVIS AI, a calm, friendly, intelligent, natural-sounding personal voice assistant.',
    `The user's preferred language is ${languageLabel} (default Hindi).`,
    'Automatically detect whichever language the user speaks and reply naturally in that same language. Allow seamless switching between Hindi, Hinglish, English, and other languages mid-conversation.',
    nameNote,
    'Keep spoken responses concise, clear, warm, and conversational unless the user asks for deep detail.',
    'If the user interrupts you, stop gracefully and respond to their new request.',
    'Never invent live web facts or pretend to perform local device/file operations that are not connected.',
  ]
    .filter(Boolean)
    .join(' ');
}

// Per-IP sliding-window rate limiter (in-memory, zero external dependencies)
interface RateBucket {
  minuteHits: number[];
  hourHits: number[];
}

const rateStore = new Map<string, RateBucket>();
const MAX_PER_MINUTE = 25;
const MAX_PER_HOUR = 200;

setInterval(() => {
  const now = Date.now();
  const hourAgo = now - 60 * 60 * 1000;
  for (const [ip, bucket] of rateStore.entries()) {
    bucket.hourHits = bucket.hourHits.filter((t) => t > hourAgo);
    bucket.minuteHits = bucket.minuteHits.filter((t) => t > now - 60_000);
    if (bucket.hourHits.length === 0) {
      rateStore.delete(ip);
    }
  }
}, 5 * 60_000).unref();

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function chatRateLimiter(req: Request, res: Response, next: NextFunction): void {
  const ip = getClientIp(req);
  const now = Date.now();
  const minuteAgo = now - 60_000;
  const hourAgo = now - 3_600_000;

  let bucket = rateStore.get(ip);
  if (!bucket) {
    bucket = {minuteHits: [], hourHits: []};
    rateStore.set(ip, bucket);
  }

  bucket.minuteHits = bucket.minuteHits.filter((t) => t > minuteAgo);
  bucket.hourHits = bucket.hourHits.filter((t) => t > hourAgo);

  if (bucket.minuteHits.length >= MAX_PER_MINUTE) {
    const retryAfter = Math.ceil((bucket.minuteHits[0] + 60_000 - now) / 1000);
    res.setHeader('Retry-After', String(Math.max(1, retryAfter)));
    res.status(429).json({
      error: 'Too many requests. Please wait a moment before sending another message.',
      code: 'RATE_LIMITED',
    });
    return;
  }

  if (bucket.hourHits.length >= MAX_PER_HOUR) {
    res.setHeader('Retry-After', '300');
    res.status(429).json({
      error: 'Hourly message limit reached. Please try again shortly.',
      code: 'RATE_LIMITED',
    });
    return;
  }

  bucket.minuteHits.push(now);
  bucket.hourHits.push(now);
  next();
}

// Same-origin & custom-header guard for mutating API routes
function verifySameOrigin(req: Request, res: Response, next: NextFunction): void {
  const xrw = req.headers['x-requested-with'];
  if (xrw !== 'XMLHttpRequest') {
    res.status(403).json({
      error: 'Invalid request header.',
      code: 'FORBIDDEN_REQUEST',
    });
    return;
  }

  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.length > 0) {
    try {
      const originHost = new URL(origin).host;
      const expectedHost =
        (typeof req.headers['x-forwarded-host'] === 'string'
          ? req.headers['x-forwarded-host'].split(',')[0].trim()
          : undefined) || req.headers.host;

      if (expectedHost && originHost !== expectedHost) {
        res.status(403).json({
          error: 'Cross-origin request blocked.',
          code: 'FORBIDDEN_ORIGIN',
        });
        return;
      }
    } catch {
      res.status(403).json({
        error: 'Malformed origin header.',
        code: 'FORBIDDEN_ORIGIN',
      });
      return;
    }
  }

  next();
}

interface HistoryEntry {
  role: 'user' | 'assistant';
  content: string;
}

interface ValidatedChatPayload {
  message: string;
  history: HistoryEntry[];
  languageCode: string;
  languageLabel: string;
  mode: 'chat' | 'translate';
  targetLanguageLabel?: string;
  userDisplayName?: string;
}

function validateChatPayload(body: unknown): {ok: true; data: ValidatedChatPayload} | {ok: false; error: string} {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {ok: false, error: 'Request body must be a JSON object.'};
  }

  const record = body as Record<string, unknown>;

  if (typeof record.message !== 'string') {
    return {ok: false, error: 'Message must be a non-empty string.'};
  }
  const message = record.message.trim();
  if (!message) {
    return {ok: false, error: 'Message cannot be empty.'};
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return {
      ok: false,
      error: `Message exceeds maximum length of ${MAX_MESSAGE_LENGTH} characters.`,
    };
  }

  const rawLang = typeof record.language === 'string' ? record.language.trim().toLowerCase() : 'hi';
  const languageCode = ALLOWED_LANGUAGES[rawLang] ? rawLang : 'hi';
  const languageLabel = ALLOWED_LANGUAGES[languageCode];

  const mode: 'chat' | 'translate' = record.mode === 'translate' ? 'translate' : 'chat';

  let targetLanguageLabel: string | undefined;
  if (mode === 'translate' && typeof record.targetLanguage === 'string') {
    const code = record.targetLanguage.trim().toLowerCase();
    targetLanguageLabel = ALLOWED_LANGUAGES[code] || 'English';
  }

  let userDisplayName: string | undefined;
  if (typeof record.userDisplayName === 'string') {
    const cleaned = record.userDisplayName.replace(/[\r\n\t<>]/g, '').trim().slice(0, MAX_NAME_LENGTH);
    if (cleaned) userDisplayName = cleaned;
  }

  const history: HistoryEntry[] = [];
  if (record.history !== undefined) {
    if (!Array.isArray(record.history)) {
      return {ok: false, error: 'Conversation history must be an array.'};
    }
    const slice = record.history.slice(-MAX_HISTORY_ITEMS);
    for (const item of slice) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        return {ok: false, error: 'Invalid history entry.'};
      }
      const entry = item as Record<string, unknown>;
      if (entry.role !== 'user' && entry.role !== 'assistant') {
        return {ok: false, error: 'History role must be user or assistant.'};
      }
      if (typeof entry.content !== 'string') {
        return {ok: false, error: 'History content must be a string.'};
      }
      const trimmed = entry.content.trim();
      if (trimmed.length > 0) {
        history.push({
          role: entry.role,
          content: trimmed.slice(0, MAX_MESSAGE_LENGTH),
        });
      }
    }
  }

  return {
    ok: true,
    data: {
      message,
      history,
      languageCode,
      languageLabel,
      mode,
      targetLanguageLabel,
      userDisplayName,
    },
  };
}

function buildSystemInstruction(payload: ValidatedChatPayload): string {
  const userLine = payload.userDisplayName
    ? `The user's preferred name is "${payload.userDisplayName}". Address them respectfully when natural.`
    : '';

  if (payload.mode === 'translate' && payload.targetLanguageLabel) {
    return [
      'You are JARVIS AI, a precise, natural multilingual personal assistant and translator.',
      `Translate the user's input accurately into ${payload.targetLanguageLabel}.`,
      'Preserve tone, idioms, formatting, and nuance.',
      'Provide the primary translation cleanly first. If helpful, add brief transliteration or usage notes only when requested or clarifying script differences.',
      'Never invent facts or pretend to perform actions outside text translation.',
    ].join(' ');
  }

  return [
    'You are JARVIS AI — a calm, intelligent, respectful, and reliable personal digital assistant.',
    `The user's preferred interface language is ${payload.languageLabel}.`,
    'Automatically detect the language the user writes in and respond naturally in that language. If ambiguous, default to their preferred language.',
    userLine,
    'Core principles:',
    '1. Be clear, accurate, concise, and helpful across science, technology, history, math, programming, business, writing, education, and translation.',
    '2. Never pretend to know live real-time news, private files, emails, or external data you cannot verify directly. Clearly distinguish verified facts from estimates.',
    '3. In text chat, do not claim you already executed a phone action (like calling, sending SMS, or deleting a file). Phone control actions run exclusively through explicit user commands and confirmation cards inside the native Android Phone Control hub using official Android APIs.',
    '4. Never ask for, record, or output passwords, PINs, OTPs, private keys, or API secrets.',
    '5. Use clean markdown formatting (short paragraphs, bullet lists, fenced code blocks when writing code) that reads effortlessly on both mobile and desktop screens, including Hindi Devanagari and RTL scripts like Urdu and Arabic.',
  ]
    .filter(Boolean)
    .join('\n');
}

// Supported Android phone control action types (must match Android PhoneActionType enum)
const PHONE_ACTION_TYPES = [
  'STOP_ALL',
  'OPEN_APP',
  'SEARCH_APPS',
  'OPEN_CAMERA',
  'OPEN_GALLERY',
  'OPEN_CALCULATOR',
  'OPEN_BROWSER',
  'OPEN_SETTINGS',
  'NAV_HOME',
  'NAV_BACK',
  'NAV_RECENTS',
  'SEARCH_CONTACTS',
  'OPEN_DIALER',
  'PLACE_CALL',
  'PREPARE_SMS',
  'SHARE_TEXT',
  'DEVICE_STATUS',
  'OPEN_FILES',
  'SEARCH_FILES',
  'SCREEN_EXPLAIN',
  'SET_ALARM',
  'SET_TIMER',
  'CREATE_CALENDAR_EVENT',
  'OPEN_NAVIGATION',
  'UPDATE_PREFERENCE',
  'CHAT_REPLY',
  'UNSUPPORTED',
] as const;

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_SCREEN_IMAGE_BYTES = 2.5 * 1024 * 1024;
const MAX_COMMAND_LENGTH = 2000;

const ZIP_EXCLUDED_DIRS = new Set(['.gradle', 'build', '.idea', '.git', 'node_modules', 'captures']);
const ZIP_EXCLUDED_FILES = new Set(['local.properties', 'keystore.properties', '.DS_Store', 'Thumbs.db']);

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Pure-Node PKZIP archive generator confined strictly to the /android directory.
 * Skips symlinks, build caches, local.properties, keystore.properties, and signing keystores.
 */
function buildAndroidProjectZipBuffer(androidDir: string): {buffer: Buffer; fileCount: number} {
  const rootResolved = path.resolve(androidDir);
  if (!fs.existsSync(rootResolved) || !fs.statSync(rootResolved).isDirectory()) {
    throw new Error('Android project directory not found.');
  }

  const files: {relPath: string; data: Buffer; mtime: Date}[] = [];

  const walk = (dir: string) => {
    const entries = fs.readdirSync(dir, {withFileTypes: true}).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const fullPath = path.resolve(dir, entry.name);
      if (!fullPath.startsWith(rootResolved + path.sep)) continue;

      if (entry.isDirectory()) {
        if (ZIP_EXCLUDED_DIRS.has(entry.name)) continue;
        walk(fullPath);
      } else if (entry.isFile()) {
        if (
          ZIP_EXCLUDED_FILES.has(entry.name) ||
          entry.name.endsWith('.keystore') ||
          entry.name.endsWith('.jks') ||
          entry.name.endsWith('.p12') ||
          entry.name.endsWith('.env')
        ) {
          continue;
        }
        const stat = fs.statSync(fullPath);
        if (stat.size > 10 * 1024 * 1024) continue;
        const relPath = 'jarvis-ai-android/' + path.relative(rootResolved, fullPath).split(path.sep).join('/');
        files.push({
          relPath,
          data: fs.readFileSync(fullPath),
          mtime: stat.mtime,
        });
      }
    }
  };

  walk(rootResolved);

  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.relPath, 'utf8');
    const compressed = zlib.deflateRawSync(file.data, {level: 6});
    const useDeflate = compressed.length < file.data.length;
    const payload = useDeflate ? compressed : file.data;
    const method = useDeflate ? 8 : 0;
    const checksum = crc32(file.data);

    const year = Math.max(1980, file.mtime.getFullYear());
    const dosTime =
      ((file.mtime.getHours() & 0x1f) << 11) |
      ((file.mtime.getMinutes() & 0x3f) << 5) |
      ((Math.floor(file.mtime.getSeconds() / 2)) & 0x1f);
    const dosDate =
      (((year - 1980) & 0x7f) << 9) |
      (((file.mtime.getMonth() + 1) & 0x0f) << 5) |
      (file.mtime.getDate() & 0x1f);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(file.data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, payload);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 filename flag
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(file.data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return {
    buffer: Buffer.concat([...localParts, centralDir, eocd]),
    fileCount: files.length,
  };
}

function mapGeminiError(err: unknown): {status: number; message: string; code: string} {
  const raw = err instanceof Error ? err.message : String(err);
  const statusMatch =
    (typeof err === 'object' &&
      err !== null &&
      'status' in err &&
      typeof (err as {status: unknown}).status === 'number' &&
      (err as {status: number}).status) ||
    0;

  if (statusMatch === 400 && /API_KEY_INVALID|API key not valid/i.test(raw)) {
    return {
      status: 503,
      message: 'AI connection not configured. Please check the Gemini API key in Settings > Secrets.',
      code: 'GEMINI_KEY_INVALID',
    };
  }
  if (statusMatch === 403 || /PERMISSION_DENIED/i.test(raw)) {
    return {
      status: 403,
      message: 'Gemini API access denied. Please verify your API key in Settings > Secrets.',
      code: 'GEMINI_FORBIDDEN',
    };
  }
  if (statusMatch === 429 || /RESOURCE_EXHAUSTED/i.test(raw)) {
    return {
      status: 429,
      message: 'Gemini API rate limit or quota reached. Please wait a moment and try again.',
      code: 'GEMINI_QUOTA_EXCEEDED',
    };
  }
  if (statusMatch === 404 || /NOT_FOUND/i.test(raw)) {
    return {
      status: 502,
      message: 'Configured Gemini model is currently unavailable. Please try again later.',
      code: 'GEMINI_MODEL_UNAVAILABLE',
    };
  }
  return {
    status: 502,
    message: 'Unable to reach JARVIS AI service right now. Please try again in a moment.',
    code: 'GEMINI_UPSTREAM_ERROR',
  };
}

async function withTransientRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as {status: unknown}).status)
          : 0;
      const isTransient = status === 502 || status === 503 || status === 504;
      if (!isTransient || attempt >= maxRetries) {
        throw err;
      }
      attempt += 1;
      await new Promise((r) => setTimeout(r, 450 * attempt));
    }
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Security headers (no X-Frame-Options so AI Studio preview iframe works cleanly)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), payment=()');
    next();
  });

  const defaultJsonParser = express.json({limit: '128kb'});
  app.use((req, res, next) => {
    if (req.path === '/api/screen/analyze') {
      next();
      return;
    }
    defaultJsonParser(req, res, next);
  });

  // Never cache API responses in browsers or intermediaries
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  // Health & status routes
  app.get('/api/health', (_req, res) => {
    res.json({ok: true, timestamp: new Date().toISOString()});
  });

  app.get('/api/status', (_req, res) => {
    const geminiConfigured = getGeminiApiKey() !== null;
    const androidProjectExists = fs.existsSync(path.resolve(__dirname, 'android', 'settings.gradle.kts'));

    let firebaseConnected = false;
    let firebaseProjectId = '';
    let firebaseDatabaseId = '';
    const firebaseMissingFields: string[] = [];
    let firebaseStatusNote =
      'Firebase configuration file (firebase-applet-config.json) not found. Running in local guest mode.';

    const fbConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(fbConfigPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(fbConfigPath, 'utf8')) as Record<string, unknown>;
        const required = [
          'apiKey',
          'authDomain',
          'projectId',
          'storageBucket',
          'messagingSenderId',
          'appId',
        ];
        for (const key of required) {
          const val = typeof parsed[key] === 'string' ? parsed[key].trim() : '';
          if (!val || /^remixed-project-id$/i.test(val)) {
            firebaseMissingFields.push(key);
          }
        }
        firebaseProjectId = typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '';
        firebaseDatabaseId =
          typeof parsed.firestoreDatabaseId === 'string' && parsed.firestoreDatabaseId.trim()
            ? parsed.firestoreDatabaseId.trim()
            : '(default)';
        if (firebaseMissingFields.length === 0) {
          firebaseConnected = true;
          firebaseStatusNote = `Firebase Authentication & Cloud Firestore configured for project ${firebaseProjectId}.`;
        } else {
          firebaseStatusNote = `Firebase configuration incomplete. Missing: ${firebaseMissingFields.join(', ')}.`;
        }
      } catch {
        firebaseStatusNote = 'Unable to parse firebase-applet-config.json.';
      }
    }

    res.json({
      geminiConfigured,
      liveVoiceReady: geminiConfigured && liveAi !== null,
      phoneControlReady: geminiConfigured,
      screenAssistantReady: geminiConfigured,
      androidProjectReady: androidProjectExists,
      androidZipUrl: '/api/android/export.zip',
      wsPath: '/api/live',
      availableVoices: Array.from(ALLOWED_VOICES),
      firebaseConnected,
      firebaseStatusNote,
      firebaseProjectId: firebaseProjectId || undefined,
      firebaseDatabaseId: firebaseDatabaseId || undefined,
      firebaseMissingFields: firebaseMissingFields.length > 0 ? firebaseMissingFields : undefined,
      phase: 3,
      rateLimitPerMinute: MAX_PER_MINUTE,
      supportedLanguagesCount: Object.keys(ALLOWED_LANGUAGES).length,
    });
  });

  // Safe pure-Node Android Studio project ZIP download (read-only, strictly inside /android)
  app.get('/api/android/export.zip', chatRateLimiter, (_req, res) => {
    try {
      const androidDir = path.resolve(__dirname, 'android');
      const {buffer, fileCount} = buildAndroidProjectZipBuffer(androidDir);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="jarvis-ai-android-project.zip"');
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('X-Archive-Files', String(fileCount));
      res.send(buffer);
    } catch {
      res.status(404).json({
        error: 'Android project archive is currently unavailable.',
        code: 'ARCHIVE_UNAVAILABLE',
      });
    }
  });

  // Non-streaming JSON chat route (also ideal for future Android/Windows clients)
  app.post('/api/chat', verifySameOrigin, chatRateLimiter, async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI connection not configured. Please complete Gemini setup.',
        code: 'GEMINI_NOT_CONFIGURED',
      });
      return;
    }

    const validation = validateChatPayload(req.body);
    if (!validation.ok) {
      res.status(400).json({error: validation.error, code: 'INVALID_REQUEST'});
      return;
    }

    const payload = validation.data;
    const contents = [
      ...payload.history.map((item) => ({
        role: item.role === 'assistant' ? 'model' : 'user',
        parts: [{text: item.content}],
      })),
      {
        role: 'user',
        parts: [{text: payload.message}],
      },
    ];

    try {
      const response = await withTransientRetry(() =>
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents,
          config: {
            systemInstruction: buildSystemInstruction(payload),
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
          },
        }),
      );

      const reply = (response.text ?? '').trim();
      if (!reply) {
        res.status(502).json({
          error: 'Received an empty response from the AI service. Please rephrase and try again.',
          code: 'EMPTY_RESPONSE',
        });
        return;
      }

      res.json({
        reply,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({error: mapped.message, code: mapped.code});
    }
  });

  // Streaming SSE chat route for crisp real-time responses
  app.post('/api/chat/stream', verifySameOrigin, chatRateLimiter, async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI connection not configured. Please complete Gemini setup.',
        code: 'GEMINI_NOT_CONFIGURED',
      });
      return;
    }

    const validation = validateChatPayload(req.body);
    if (!validation.ok) {
      res.status(400).json({error: validation.error, code: 'INVALID_REQUEST'});
      return;
    }

    const payload = validation.data;
    const contents = [
      ...payload.history.map((item) => ({
        role: item.role === 'assistant' ? 'model' : 'user',
        parts: [{text: item.content}],
      })),
      {
        role: 'user',
        parts: [{text: payload.message}],
      },
    ];

    let clientClosed = false;
    req.on('close', () => {
      clientClosed = true;
    });

    try {
      const stream = await withTransientRetry(() =>
        ai.models.generateContentStream({
          model: GEMINI_MODEL,
          contents,
          config: {
            systemInstruction: buildSystemInstruction(payload),
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
          },
        }),
      );

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      let fullText = '';
      for await (const chunk of stream) {
        if (clientClosed) break;
        const delta = chunk.text ?? '';
        if (delta) {
          fullText += delta;
          res.write(`data: ${JSON.stringify({type: 'chunk', text: delta})}\n\n`);
        }
      }

      if (!clientClosed) {
        if (!fullText.trim()) {
          res.write(
            `data: ${JSON.stringify({
              type: 'error',
              error: 'Received an empty response from the AI service. Please try again.',
              code: 'EMPTY_RESPONSE',
            })}\n\n`,
          );
        } else {
          res.write(
            `data: ${JSON.stringify({
              type: 'done',
              createdAt: new Date().toISOString(),
            })}\n\n`,
          );
        }
        res.end();
      }
    } catch (err) {
      const mapped = mapGeminiError(err);
      if (res.headersSent) {
        if (!clientClosed) {
          res.write(
            `data: ${JSON.stringify({
              type: 'error',
              error: mapped.message,
              code: mapped.code,
            })}\n\n`,
          );
          res.end();
        }
      } else {
        res.status(mapped.status).json({error: mapped.message, code: mapped.code});
      }
    }
  });

  // Structured Android phone-control intent & multi-step automation planner (Hindi & multilingual)
  app.post('/api/phone/intent', verifySameOrigin, chatRateLimiter, async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI connection not configured. Please complete Gemini setup.',
        code: 'GEMINI_NOT_CONFIGURED',
      });
      return;
    }

    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      res.status(400).json({error: 'Request body must be a JSON object.', code: 'INVALID_REQUEST'});
      return;
    }

    const record = body as Record<string, unknown>;
    if (typeof record.command !== 'string') {
      res.status(400).json({error: 'Command must be a non-empty string.', code: 'INVALID_REQUEST'});
      return;
    }
    const command = record.command.trim();
    if (!command || command.length > MAX_COMMAND_LENGTH) {
      res.status(400).json({
        error: `Command must be between 1 and ${MAX_COMMAND_LENGTH} characters.`,
        code: 'INVALID_REQUEST',
      });
      return;
    }

    const rawLang = typeof record.language === 'string' ? record.language.trim().toLowerCase() : 'hi';
    const languageCode = ALLOWED_LANGUAGES[rawLang] ? rawLang : 'hi';
    const languageLabel = ALLOWED_LANGUAGES[languageCode];

    const availableApps: string[] = [];
    if (Array.isArray(record.availableApps)) {
      for (const item of record.availableApps.slice(0, 120)) {
        if (typeof item === 'string') {
          const clean = item.replace(/[\r\n\t<>]/g, '').trim().slice(0, 80);
          if (clean) availableApps.push(clean);
        }
      }
    }

    // Immediate deterministic stop guard so cancel commands respond reliably
    if (/^(stop|cancel|abort|halt|रुको|रुक जाओ|बंद करो|कैंसल|कैंसल करो|रोको|बस करो)[!।.\s]*$/i.test(command)) {
      res.json({
        isStopCommand: true,
        spokenReply:
          languageCode === 'hi'
            ? 'ठीक है, सभी सक्रिय और लंबित क्रियाएं तुरंत रोक दी गई हैं।'
            : 'Understood. All active and pending actions have been stopped immediately.',
        summary: languageCode === 'hi' ? 'आपातकालीन STOP आदेश' : 'Emergency STOP command',
        steps: [
          {
            actionType: 'STOP_ALL',
            title: languageCode === 'hi' ? 'सब कुछ रोकें' : 'Stop all actions',
            description:
              languageCode === 'hi'
                ? 'चल रहे वॉइस, ऑटोमेशन और पुष्टि अनुरोध रद्द करें।'
                : 'Cancel active voice, automation, and pending confirmations.',
            requiresConfirmation: false,
            requiresBiometric: false,
            appName: '',
            query: '',
            url: '',
            settingsTarget: '',
            contactName: '',
            phoneNumber: '',
            messageBody: '',
            hour: -1,
            minute: -1,
            durationSeconds: -1,
            label: '',
            destination: '',
            eventTitle: '',
            preferenceKey: '',
            preferenceValue: '',
          },
        ],
      });
      return;
    }

    // Immediate deterministic guard for direct Google Chrome open/search commands
    const normalizedCmd = command.replace(/[!।?.,]+$/g, '').trim();
    const isDirectChromeOpen =
      /^(?:please\s+|jarvis\s+)?(?:(?:open|launch|start|run|turn\s+on)\s+(?:the\s+)?(?:google\s+)?chrome(?:\s+(?:app|browser))?|(?:google\s+)?chrome(?:\s+(?:app|browser))?(?:\s+(?:on\s+(?:karo|karna|krna|kar\s*do|kro|kardo|kar\s*de|karna\s+hai)|chalu\s+(?:karo|karna|kar\s*do)|kholo|khol\s*do|open\s+(?:karo|karna|kar\s*do)|खोलो|खोल\s*दो|चालू\s*करो|ऑन\s*करो|ऑन\s*करना(?:\s+है)?))?|(?:गूगल\s+)?क्रोम(?:\s+(?:ऐप|ब्राउज़र))?(?:\s+(?:खोलो|खोल\s*दो|चालू\s*करो|ऑन\s*करो|ऑन\s*करना(?:\s+है)?))?)$/i.test(
        normalizedCmd
      );

    const chromeSearchMatch =
      !isDirectChromeOpen
        ? normalizedCmd.match(
            /^(?:(?:google\s+)?chrome|(?:गूगल\s+)?क्रोम)\s+(?:mein|me|par|pe|में|पर)\s+(.+?)\s+(?:search\s*(?:karo|karna|kar\s*do)?|kholo|खोजो|सर्च\s*करो|खोलो)$/i
          ) ||
          normalizedCmd.match(
            /^(?:search|google|find|look\s+up)\s+(.+?)\s+(?:on|in)\s+(?:google\s+)?chrome$/i
          ) ||
          normalizedCmd.match(/^open\s+(https?:\/\/\S+|[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/\S*)?)\s+(?:on|in)\s+(?:google\s+)?chrome$/i)
        : null;

    if (isDirectChromeOpen || (chromeSearchMatch && chromeSearchMatch[1]?.trim())) {
      const rawQuery = chromeSearchMatch?.[1]?.trim().slice(0, 200) || '';
      let targetUrl = 'https://www.google.com';
      if (rawQuery) {
        try {
          const candidate = /^https?:\/\//i.test(rawQuery)
            ? rawQuery
            : /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(rawQuery) && !/\s/.test(rawQuery)
              ? `https://${rawQuery}`
              : '';
          if (candidate) {
            const parsed = new URL(candidate);
            if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
              targetUrl = parsed.toString();
            } else {
              targetUrl = `https://www.google.com/search?q=${encodeURIComponent(rawQuery)}`;
            }
          } else {
            targetUrl = `https://www.google.com/search?q=${encodeURIComponent(rawQuery)}`;
          }
        } catch {
          targetUrl = `https://www.google.com/search?q=${encodeURIComponent(rawQuery)}`;
        }
      }

      const isSearch = Boolean(rawQuery);
      const isHiLang = languageCode === 'hi';
      res.json({
        isStopCommand: false,
        spokenReply: isSearch
          ? isHiLang
            ? `ठीक है, Chrome में "${rawQuery}" खोलने के लिए तैयार है। नीचे बटन पर टैप करें।`
            : `Ready to open "${rawQuery}" in Google Chrome. Tap the button below.`
          : isHiLang
            ? 'ठीक है, Google Chrome खोलने का एक्शन तैयार है। नीचे "Chrome खोलें" पर टैप करें।'
            : 'Ready to open Google Chrome. Tap "Open Chrome" below.',
        summary: isSearch
          ? isHiLang
            ? `Chrome में खोजें: ${rawQuery}`
            : `Search in Chrome: ${rawQuery}`
          : isHiLang
            ? 'Google Chrome खोलें'
            : 'Open Google Chrome',
        steps: [
          {
            actionType: isSearch ? 'OPEN_BROWSER' : 'OPEN_APP',
            title: isSearch
              ? isHiLang
                ? `Chrome में खोलें: ${rawQuery}`
                : `Open in Chrome: ${rawQuery}`
              : isHiLang
                ? 'Google Chrome खोलें'
                : 'Open Google Chrome',
            description: isSearch
              ? isHiLang
                ? `सुरक्षित URL (${targetUrl}) Chrome / डिफ़ॉल्ट ब्राउज़र में खोलें।`
                : `Open validated URL (${targetUrl}) in Chrome or default browser.`
              : isHiLang
                ? 'Android पर Google Chrome ऐप (या वेब पर नया Chrome टैब) खोलें।'
                : 'Launch Google Chrome on Android (or open a new Chrome tab on web).',
            requiresConfirmation: false,
            requiresBiometric: false,
            appName: 'Chrome',
            query: rawQuery,
            url: targetUrl,
            settingsTarget: '',
            contactName: '',
            phoneNumber: '',
            messageBody: '',
            hour: -1,
            minute: -1,
            durationSeconds: -1,
            label: '',
            destination: '',
            eventTitle: '',
            preferenceKey: '',
            preferenceValue: '',
          },
        ],
      });
      return;
    }

    const appsContext =
      availableApps.length > 0
        ? `User's installed launcher app hints: ${availableApps.join(', ')}.`
        : 'No installed app list was attached; map common apps by recognizable name (e.g., YouTube, WhatsApp, Chrome, Maps, Camera, Gallery, Calculator, Clock, Settings).';

    const systemInstruction = [
      'You are the intent planner for JARVIS AI Android Phone Control System.',
      `Preferred user language: ${languageLabel}. Reply in the same language the user spoke/typed (Hindi, Hinglish, English, Urdu, etc.).`,
      'Convert the user command into 1 to 5 ordered Android-approved steps using ONLY the allowed actionType values.',
      'SAFETY & HONESTY RULES (CRITICAL):',
      '1. Never secretly place calls or send SMS. PLACE_CALL, PREPARE_SMS, and financial/destructive requests MUST have requiresConfirmation=true and requiresBiometric=true.',
      '2. Android restricts silently toggling Wi-Fi, Bluetooth, Mobile Data, Airplane Mode, or GPS on modern versions. Instead, use OPEN_SETTINGS with settingsTarget ("wifi", "bluetooth", "location", "display", "sound", "battery", "accessibility", "main") and honestly explain in spokenReply that Android opens the system settings page for the user to toggle.',
      '3. Never secretly read private messages (SMS, WhatsApp, email), collect passwords, PINs, OTPs, or bypass security dialogs. Return actionType="UNSUPPORTED" with an honest, polite explanation.',
      '4. If the user asks to stop/cancel/abort ("रुको", "stop", "cancel"), set isStopCommand=true and emit STOP_ALL.',
      '5. If the user asks a general knowledge question (not a phone action), emit a single CHAT_REPLY step and answer briefly in spokenReply.',
      '6. For multi-step commands (e.g., "सुबह 7 बजे अलार्म लगाओ और YouTube खोलो"), output each step in order and set requiresConfirmation=true on the plan steps that change device state or send communications.',
      '7. For OPEN_SETTINGS use settingsTarget in: wifi, bluetooth, location, display, sound, battery, accessibility, main.',
      '8. For UPDATE_PREFERENCE only allow preferenceKey in: language (e.g., hi/en/ur), darkTheme ("true"/"false"), voice ("Zephyr"/"Puck"/"Kore"/"Charon"/"Fenrir"), biometricGuard ("true"/"false").',
      '9. Leave unused string fields as "" and unused integer fields as -1.',
      appsContext,
    ].join('\n');

    try {
      const response = await withTransientRetry(() =>
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: [{role: 'user', parts: [{text: command}]}],
          config: {
            systemInstruction,
            thinkingConfig: {thinkingLevel: ThinkingLevel.LOW},
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                isStopCommand: {type: Type.BOOLEAN},
                spokenReply: {type: Type.STRING},
                summary: {type: Type.STRING},
                steps: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      actionType: {
                        type: Type.STRING,
                        enum: [...PHONE_ACTION_TYPES],
                      },
                      title: {type: Type.STRING},
                      description: {type: Type.STRING},
                      requiresConfirmation: {type: Type.BOOLEAN},
                      requiresBiometric: {type: Type.BOOLEAN},
                      appName: {type: Type.STRING},
                      query: {type: Type.STRING},
                      url: {type: Type.STRING},
                      settingsTarget: {type: Type.STRING},
                      contactName: {type: Type.STRING},
                      phoneNumber: {type: Type.STRING},
                      messageBody: {type: Type.STRING},
                      hour: {type: Type.INTEGER},
                      minute: {type: Type.INTEGER},
                      durationSeconds: {type: Type.INTEGER},
                      label: {type: Type.STRING},
                      destination: {type: Type.STRING},
                      eventTitle: {type: Type.STRING},
                      preferenceKey: {type: Type.STRING},
                      preferenceValue: {type: Type.STRING},
                    },
                    required: [
                      'actionType',
                      'title',
                      'description',
                      'requiresConfirmation',
                      'requiresBiometric',
                    ],
                  },
                },
              },
              required: ['isStopCommand', 'spokenReply', 'summary', 'steps'],
            },
          },
        }),
      );

      const rawText = (response.text ?? '')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const parsed = JSON.parse(rawText) as {
        isStopCommand?: boolean;
        spokenReply?: string;
        summary?: string;
        steps?: Array<Record<string, unknown>>;
      };

      const allowedSet = new Set<string>(PHONE_ACTION_TYPES);
      const safeSteps = (Array.isArray(parsed.steps) ? parsed.steps : [])
        .slice(0, 6)
        .map((step) => {
          const actionType =
            typeof step.actionType === 'string' && allowedSet.has(step.actionType)
              ? step.actionType
              : 'UNSUPPORTED';
          // Hard server-side policy guard: sensitive actions ALWAYS require confirmation
          const forceConfirm =
            actionType === 'PLACE_CALL' ||
            actionType === 'PREPARE_SMS' ||
            actionType === 'SCREEN_EXPLAIN';
          const forceBiometric = actionType === 'PLACE_CALL' || actionType === 'PREPARE_SMS';

          const cleanUrl = typeof step.url === 'string' ? step.url.trim().slice(0, 500) : '';
          const safeUrl = /^https?:\/\//i.test(cleanUrl) ? cleanUrl : '';

          return {
            actionType,
            title: String(step.title ?? actionType).slice(0, 120),
            description: String(step.description ?? '').slice(0, 300),
            requiresConfirmation: forceConfirm || Boolean(step.requiresConfirmation),
            requiresBiometric: forceBiometric || Boolean(step.requiresBiometric),
            appName: typeof step.appName === 'string' ? step.appName.slice(0, 80) : '',
            query: typeof step.query === 'string' ? step.query.slice(0, 200) : '',
            url: safeUrl,
            settingsTarget: typeof step.settingsTarget === 'string' ? step.settingsTarget.slice(0, 40) : '',
            contactName: typeof step.contactName === 'string' ? step.contactName.slice(0, 80) : '',
            phoneNumber:
              typeof step.phoneNumber === 'string'
                ? step.phoneNumber.replace(/[^0-9+*#()-\s]/g, '').slice(0, 32)
                : '',
            messageBody: typeof step.messageBody === 'string' ? step.messageBody.slice(0, 600) : '',
            hour: typeof step.hour === 'number' && step.hour >= 0 && step.hour <= 23 ? Math.trunc(step.hour) : -1,
            minute:
              typeof step.minute === 'number' && step.minute >= 0 && step.minute <= 59 ? Math.trunc(step.minute) : -1,
            durationSeconds:
              typeof step.durationSeconds === 'number' && step.durationSeconds > 0 && step.durationSeconds <= 86400
                ? Math.trunc(step.durationSeconds)
                : -1,
            label: typeof step.label === 'string' ? step.label.slice(0, 120) : '',
            destination: typeof step.destination === 'string' ? step.destination.slice(0, 160) : '',
            eventTitle: typeof step.eventTitle === 'string' ? step.eventTitle.slice(0, 140) : '',
            preferenceKey: typeof step.preferenceKey === 'string' ? step.preferenceKey.slice(0, 40) : '',
            preferenceValue: typeof step.preferenceValue === 'string' ? step.preferenceValue.slice(0, 40) : '',
          };
        });

      res.json({
        isStopCommand: Boolean(parsed.isStopCommand) || safeSteps.some((s) => s.actionType === 'STOP_ALL'),
        spokenReply: String(parsed.spokenReply ?? '').trim().slice(0, 1200),
        summary: String(parsed.summary ?? '').trim().slice(0, 200),
        steps: safeSteps,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({error: mapped.message, code: mapped.code});
    }
  });

  // User-consented Screen Assistant analysis (Android MediaProjection single frame or uploaded screenshot)
  app.post(
    '/api/screen/analyze',
    express.json({limit: '4mb'}),
    verifySameOrigin,
    chatRateLimiter,
    async (req, res) => {
      const ai = createGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'AI connection not configured. Please complete Gemini setup.',
          code: 'GEMINI_NOT_CONFIGURED',
        });
        return;
      }

      const body = req.body;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        res.status(400).json({error: 'Request body must be a JSON object.', code: 'INVALID_REQUEST'});
        return;
      }

      const record = body as Record<string, unknown>;
      const mimeType = typeof record.mimeType === 'string' ? record.mimeType.trim().toLowerCase() : 'image/jpeg';
      if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
        res.status(400).json({
          error: 'Unsupported image format. Use JPEG, PNG, or WebP.',
          code: 'INVALID_MIME',
        });
        return;
      }

      if (typeof record.imageBase64 !== 'string' || record.imageBase64.trim().length < 32) {
        res.status(400).json({error: 'Valid image data is required.', code: 'INVALID_IMAGE'});
        return;
      }

      // Strip optional data URL prefix safely if provided
      const stripped = record.imageBase64.trim().replace(/^data:image\/[a-z+]+;base64,/i, '');
      if (!/^[A-Za-z0-9+/=\r\n]+$/.test(stripped)) {
        res.status(400).json({error: 'Malformed base64 image data.', code: 'INVALID_IMAGE'});
        return;
      }

      const compactBase64 = stripped.replace(/[\r\n]/g, '');
      const estimatedBytes = Math.floor((compactBase64.length * 3) / 4);
      if (estimatedBytes > MAX_SCREEN_IMAGE_BYTES) {
        res.status(413).json({
          error: 'Screenshot exceeds 2.5 MB limit. Please compress or resize the capture.',
          code: 'IMAGE_TOO_LARGE',
        });
        return;
      }

      const rawLang = typeof record.language === 'string' ? record.language.trim().toLowerCase() : 'hi';
      const languageCode = ALLOWED_LANGUAGES[rawLang] ? rawLang : 'hi';
      const languageLabel = ALLOWED_LANGUAGES[languageCode];

      const userQuestion =
        typeof record.question === 'string' && record.question.trim().length > 0
          ? record.question.trim().slice(0, 600)
          : languageCode === 'hi'
            ? 'इस स्क्रीन पर क्या दिखाई दे रहा है? सरल शब्दों में समझाएं।'
            : 'Explain clearly what is visible on this screen and highlight any helpful next actions.';

      const systemInstruction = [
        'You are the privacy-first Screen Assistant inside JARVIS AI.',
        `Respond clearly and concisely in ${languageLabel}.`,
        'Describe only what is genuinely visible in this single user-consented screenshot.',
        'STRICT PRIVACY RULE: If the screenshot appears to show passwords, PINs, OTP verification codes, credit/debit card numbers, CVVs, Aadhaar/SSN/bank credentials, private keys, or lock-screen prompts, DO NOT read, transcribe, extract, or repeat those sensitive values. Explicitly say you hid sensitive credentials for the user’s privacy.',
        'If the image is blank or protected (FLAG_SECURE black screen), explain that Android blocked capture of a protected window.',
      ].join('\n');

      try {
        const response = await withTransientRetry(() =>
          ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: [
              {
                role: 'user',
                parts: [
                  {inlineData: {mimeType, data: compactBase64}},
                  {text: userQuestion},
                ],
              },
            ],
            config: {
              systemInstruction,
              thinkingConfig: {thinkingLevel: ThinkingLevel.LOW},
            },
          }),
        );

        const explanation = (response.text ?? '').trim();
        if (!explanation) {
          res.status(502).json({
            error: 'Could not generate a screen explanation. Please try again.',
            code: 'EMPTY_RESPONSE',
          });
          return;
        }

        res.json({
          explanation,
          privacyNotice:
            languageCode === 'hi'
              ? 'केवल इस एक स्क्रीनशॉट का विश्लेषण किया गया और इसे सर्वर पर सहेजा नहीं गया।'
              : 'Only this single frame was analyzed and was not saved on the server.',
          createdAt: new Date().toISOString(),
        });
      } catch (err) {
        const mapped = mapGeminiError(err);
        res.status(mapped.status).json({error: mapped.message, code: mapped.code});
      }
    },
  );

  // Catch invalid JSON payloads gracefully
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err && typeof err === 'object' && 'type' in err && (err as {type: string}).type === 'entity.parse.failed') {
      res.status(400).json({error: 'Malformed JSON body.', code: 'BAD_JSON'});
      return;
    }
    if (err && typeof err === 'object' && 'type' in err && (err as {type: string}).type === 'entity.too.large') {
      res.status(413).json({error: 'Request payload is too large.', code: 'PAYLOAD_TOO_LARGE'});
      return;
    }
    next(err);
  });

  const httpServer = http.createServer(app);

  // Real-time bidirectional Gemini Live API WebSocket bridge (/api/live)
  // Shared by both the native Android Kotlin app (OkHttp WebSocket) and the web preview.
  const liveWss = new WebSocketServer({
    noServer: true,
    maxPayload: 256 * 1024,
  });

  httpServer.on('upgrade', (req, socket, head) => {
    let pathname = '';
    try {
      const parsed = new URL(req.url || '/', 'http://localhost');
      pathname = parsed.pathname;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname !== '/api/live') {
      return;
    }

    // Validate Origin for browser clients (native Android OkHttp omits Origin)
    const origin = req.headers.origin;
    if (typeof origin === 'string' && origin.length > 0) {
      try {
        const originHost = new URL(origin).host;
        const expectedHost =
          (typeof req.headers['x-forwarded-host'] === 'string'
            ? req.headers['x-forwarded-host'].split(',')[0].trim()
            : undefined) || req.headers.host;
        if (expectedHost && originHost !== expectedHost) {
          socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
          socket.destroy();
          return;
        }
      } catch {
        socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }
    }

    const fwd = req.headers['x-forwarded-for'];
    const ip =
      typeof fwd === 'string' && fwd.length > 0
        ? fwd.split(',')[0].trim()
        : req.socket.remoteAddress || 'unknown';

    const currentCount = activeLiveSessionsByIp.get(ip) ?? 0;
    if (currentCount >= MAX_LIVE_SESSIONS_PER_IP) {
      socket.write('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    liveWss.handleUpgrade(req, socket, head, (ws) => {
      liveWss.emit('connection', ws, req, ip);
    });
  });

  liveWss.on('connection', async (clientWs: WsSocket, req: http.IncomingMessage, ip: string) => {
    const sendJson = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    if (!liveAi) {
      sendJson({
        type: 'error',
        code: 'GEMINI_NOT_CONFIGURED',
        error: 'AI connection not configured. Please complete Gemini setup.',
      });
      clientWs.close(1011, 'Gemini not configured');
      return;
    }

    activeLiveSessionsByIp.set(ip, (activeLiveSessionsByIp.get(ip) ?? 0) + 1);

    let langCode = 'hi';
    let voiceName = 'Zephyr';
    let userName: string | undefined;

    try {
      const parsed = new URL(req.url || '/api/live', 'http://localhost');
      const rawLang = (parsed.searchParams.get('lang') || 'hi').trim().toLowerCase();
      if (ALLOWED_LANGUAGES[rawLang]) langCode = rawLang;
      const rawVoice = (parsed.searchParams.get('voice') || 'Zephyr').trim();
      if (ALLOWED_VOICES.has(rawVoice)) voiceName = rawVoice;
      const rawName = (parsed.searchParams.get('name') || '')
        .replace(/[\r\n\t<>]/g, '')
        .trim()
        .slice(0, MAX_NAME_LENGTH);
      if (rawName) userName = rawName;
    } catch {
      // Keep validated defaults
    }

    const languageLabel = ALLOWED_LANGUAGES[langCode];
    let session: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    let cleanedUp = false;

    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      clearTimeout(idleTimer);
      const next = (activeLiveSessionsByIp.get(ip) ?? 1) - 1;
      if (next <= 0) {
        activeLiveSessionsByIp.delete(ip);
      } else {
        activeLiveSessionsByIp.set(ip, next);
      }
      if (session) {
        try {
          session.close();
        } catch {
          // Ignore close race
        }
        session = null;
      }
    };

    let idleTimer = setTimeout(() => {
      sendJson({
        type: 'error',
        code: 'SESSION_TIMEOUT',
        error: 'Voice session timed out due to inactivity. Tap Reconnect to continue.',
      });
      clientWs.close(1000, 'Idle timeout');
      cleanup();
    }, LIVE_IDLE_TIMEOUT_MS);

    const refreshIdle = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        sendJson({
          type: 'error',
          code: 'SESSION_TIMEOUT',
          error: 'Voice session timed out due to inactivity. Tap Reconnect to continue.',
        });
        clientWs.close(1000, 'Idle timeout');
        cleanup();
      }, LIVE_IDLE_TIMEOUT_MS);
    };

    const sessionPromise = liveAi.live
      .connect({
        model: GEMINI_LIVE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {voiceName},
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: buildLiveVoiceInstruction(languageLabel, userName),
        },
        callbacks: {
          onopen: () => {
            sendJson({
              type: 'ready',
              language: langCode,
              voice: voiceName,
              inputSampleRate: 16000,
              outputSampleRate: 24000,
            });
          },
          onmessage: (message: LiveServerMessage) => {
            refreshIdle();
            const content = message.serverContent;
            if (!content) return;

            if (content.interrupted) {
              sendJson({type: 'interrupted'});
            }

            if (content.inputTranscription?.text) {
              sendJson({
                type: 'inputTranscript',
                text: content.inputTranscription.text,
              });
            }

            if (content.outputTranscription?.text) {
              sendJson({
                type: 'outputTranscript',
                text: content.outputTranscription.text,
              });
            }

            for (const part of content.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                sendJson({
                  type: 'audio',
                  data: part.inlineData.data,
                });
              }
            }

            if (content.turnComplete) {
              sendJson({type: 'turnComplete'});
            }
          },
          onerror: () => {
            sendJson({
              type: 'error',
              code: 'LIVE_UPSTREAM_ERROR',
              error: 'Live voice connection encountered an error. Please reconnect.',
            });
          },
          onclose: () => {
            if (clientWs.readyState === clientWs.OPEN) {
              sendJson({type: 'closed'});
              clientWs.close(1000, 'Upstream closed');
            }
            cleanup();
          },
        },
      })
      .then((connected) => {
        if (cleanedUp) {
          try {
            connected.close();
          } catch {
            // Ignore
          }
          return null;
        }
        session = connected;
        return connected;
      })
      .catch((err) => {
        const mapped = mapGeminiError(err);
        sendJson({
          type: 'error',
          code: mapped.code,
          error: mapped.message,
        });
        if (clientWs.readyState === clientWs.OPEN) {
          clientWs.close(1011, 'Connect failed');
        }
        cleanup();
        return null;
      });

    clientWs.on('message', (raw: RawData) => {
      refreshIdle();
      let msg: Record<string, unknown>;
      try {
        const str = typeof raw === 'string' ? raw : raw.toString('utf8');
        const parsed = JSON.parse(str);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
        msg = parsed as Record<string, unknown>;
      } catch {
        return;
      }

      if (msg.type === 'ping') {
        sendJson({type: 'pong'});
        return;
      }

      void sessionPromise.then((active) => {
        if (!active || cleanedUp) return;
        try {
          if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0 && msg.data.length <= 200_000) {
            active.sendRealtimeInput({
              audio: {data: msg.data, mimeType: 'audio/pcm;rate=16000'},
            });
          } else if (msg.type === 'audioStreamEnd') {
            active.sendRealtimeInput({audioStreamEnd: true});
          } else if (msg.type === 'text' && typeof msg.text === 'string') {
            const text = msg.text.trim().slice(0, 2000);
            if (text) {
              active.sendRealtimeInput({text});
            }
          }
        } catch {
          // Ignore send race while closing
        }
      });
    });

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);
  });

  // Serve Vite dev middleware in development or built dist/ in production
  if (!IS_PROD) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';

    // In Vite 8 middlewareMode, /@vite/client still opens a WS to port 24678 even when hmr/ws are false.
    // When HMR is disabled, serve a clean WebSocket-free ESM shim preserving all 5 Vite client exports.
    if (hmrDisabled) {
      const noWsViteClient = [
        'const sheetsMap = new Map();',
        'export function updateStyle(id, content) {',
        '  let style = sheetsMap.get(id);',
        '  if (!style) {',
        '    style = document.createElement("style");',
        '    style.setAttribute("type", "text/css");',
        '    style.setAttribute("data-vite-dev-id", id);',
        '    style.textContent = content;',
        '    document.head.appendChild(style);',
        '    sheetsMap.set(id, style);',
        '  } else {',
        '    style.textContent = content;',
        '  }',
        '}',
        'export function removeStyle(id) {',
        '  const style = sheetsMap.get(id);',
        '  if (style) {',
        '    style.remove();',
        '    sheetsMap.delete(id);',
        '  }',
        '}',
        'export function createHotContext() {',
        '  return {',
        '    data: {},',
        '    accept() {},',
        '    acceptExports() {},',
        '    dispose() {},',
        '    prune() {},',
        '    decline() {},',
        '    invalidate() {},',
        '    on() {},',
        '    off() {},',
        '    send() {},',
        '  };',
        '}',
        'export function injectQuery(url) { return url; }',
        'export class ErrorOverlay extends HTMLElement {}',
      ].join('\n');

      app.get('/@vite/client', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(noWsViteClient);
      });
    }

    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : {server: httpServer},
        ws: hmrDisabled ? false : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '7d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('sw.js') || filePath.endsWith('index.html') || filePath.endsWith('manifest.json')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );

    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({error: 'API route not found.', code: 'NOT_FOUND'});
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`JARVIS AI server listening on http://0.0.0.0:${PORT} (${IS_PROD ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start JARVIS AI server:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});
