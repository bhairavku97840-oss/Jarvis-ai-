import React, {useEffect, useRef, useState} from 'react';
import {ArrowUp, Info, Languages, Mic, Square, X} from 'lucide-react';
import type {LanguageCode} from '../types';
import {LANGUAGES, getUICopy} from '../data/languages';

interface ChatComposerProps {
  language: LanguageCode;
  value: string;
  onChange: (val: string) => void;
  onSend: () => void;
  onStop?: () => void;
  isLoading: boolean;
  isOnline: boolean;
  enterToSend: boolean;
  mode?: 'chat' | 'translate';
  targetLanguage?: LanguageCode;
  onChangeTargetLanguage?: (code: LanguageCode) => void;
  autoFocus?: boolean;
  onOpenVoiceRoadmap?: () => void;
}

const MAX_CHARS = 8000;

export const ChatComposer: React.FC<ChatComposerProps> = ({
  language,
  value,
  onChange,
  onSend,
  onStop,
  isLoading,
  isOnline,
  enterToSend,
  mode = 'chat',
  targetLanguage = 'en',
  onChangeTargetLanguage,
  autoFocus = false,
  onOpenVoiceRoadmap,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [showMicNotice, setShowMicNotice] = useState(false);
  const copy = getUICopy(language);
  const isHi = language === 'hi';

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, 168);
    el.style.height = `${Math.max(44, nextHeight)}px`;
  }, [value]);

  useEffect(() => {
    if (autoFocus) {
      textareaRef.current?.focus();
    }
  }, [autoFocus]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && enterToSend) {
      e.preventDefault();
      if (!isLoading && value.trim() && isOnline) {
        onSend();
      }
    }
  };

  const canSend = !isLoading && value.trim().length > 0 && value.length <= MAX_CHARS && isOnline;

  return (
    <div className="w-full">
      {showMicNotice && (
        <div
          role="status"
          className="mb-2.5 rounded-xl border border-[#168BFF]/30 bg-[#168BFF]/[0.08] dark:bg-[#101827] px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200 flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2 leading-relaxed">
            <Info className="w-4 h-4 text-[#168BFF] dark:text-[#00D9FF] shrink-0 mt-0.5" />
            <div>
              <span>{copy.micNotice}</span>
              {onOpenVoiceRoadmap && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMicNotice(false);
                    onOpenVoiceRoadmap();
                  }}
                  className="ms-2 text-[#168BFF] dark:text-[#00D9FF] font-medium hover:underline cursor-pointer"
                >
                  {isHi ? 'Phase 2 विवरण' : 'View Phase 2 details'}
                </button>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowMicNotice(false)}
            aria-label="Dismiss notice"
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer shrink-0 p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="rounded-2xl bg-white dark:bg-[#101827] border border-slate-200 dark:border-white/[0.12] focus-within:border-[#168BFF] dark:focus-within:border-[#168BFF] transition-colors shadow-sm dark:shadow-[0_0_32px_rgba(22,139,255,0.08)]">
        {mode === 'translate' && onChangeTargetLanguage && (
          <div className="flex items-center justify-between gap-2 px-4 py-2 border-b border-slate-200/80 dark:border-white/[0.08] text-xs">
            <div className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <Languages className="w-3.5 h-3.5 text-[#168BFF] dark:text-[#00D9FF]" />
              <span>{isHi ? 'लक्ष्य भाषा:' : 'Translate into:'}</span>
            </div>
            <select
              value={targetLanguage}
              onChange={(e) => onChangeTargetLanguage(e.target.value as LanguageCode)}
              aria-label="Target translation language"
              className="bg-slate-100 dark:bg-[#080B12] border border-slate-200 dark:border-white/10 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-[#168BFF] cursor-pointer"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="bg-white dark:bg-[#101827]">
                  {l.nativeName} ({l.name})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex items-end gap-2 p-2.5 sm:p-3">
          {/* Microphone button (UI preview only in Phase 1) */}
          <button
            type="button"
            onClick={() => setShowMicNotice((v) => !v)}
            title={copy.micTooltip}
            aria-label={copy.micTooltip}
            className="shrink-0 w-11 h-11 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] hover:border-[#168BFF]/50 text-slate-500 dark:text-slate-400 hover:text-[#168BFF] dark:hover:text-[#00D9FF] flex items-center justify-center transition-colors cursor-pointer relative"
          >
            <Mic className="w-[18px] h-[18px]" />
          </button>

          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={!isOnline}
            maxLength={MAX_CHARS + 200}
            placeholder={
              !isOnline
                ? isHi
                  ? 'ऑफ़लाइन — संदेश भेजने के लिए इंटरनेट कनेक्ट करें...'
                  : 'Offline — reconnect to send a message...'
                : mode === 'translate'
                  ? isHi
                    ? 'अनुवाद करने के लिए टेक्स्ट यहाँ लिखें या पेस्ट करें...'
                    : 'Type or paste text to translate...'
                  : copy.inputPlaceholder
            }
            className="flex-1 min-h-[44px] max-h-[168px] py-2.5 px-1.5 bg-transparent resize-none text-[15px] leading-relaxed text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none disabled:opacity-50"
          />

          {isLoading ? (
            <button
              type="button"
              onClick={onStop}
              aria-label={copy.stop}
              title={copy.stop}
              className="shrink-0 w-11 h-11 rounded-xl bg-red-500/90 hover:bg-red-500 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <Square className="w-4 h-4 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSend}
              disabled={!canSend}
              aria-label={copy.send}
              title={copy.send}
              className="shrink-0 w-11 h-11 rounded-xl bg-[#168BFF] hover:bg-[#1E94FF] disabled:bg-slate-200 dark:disabled:bg-white/[0.06] disabled:text-slate-400 dark:disabled:text-slate-600 text-white flex items-center justify-center transition-all cursor-pointer disabled:cursor-not-allowed"
            >
              <ArrowUp className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 px-4 pb-2.5 text-[11px] text-slate-400 dark:text-slate-500">
          <span className="truncate">
            {isHi
              ? 'रियल-टाइम वॉइस के लिए माइक टैप करें · महत्वपूर्ण जानकारी सत्यापित करें'
              : 'Tap mic for real-time Gemini Live voice · Verify important responses'}
          </span>
          {value.length > 6000 && (
            <span
              className={`font-mono tabular-nums shrink-0 ${
                value.length > MAX_CHARS ? 'text-red-400' : 'text-amber-400'
              }`}
            >
              {value.length}/{MAX_CHARS}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
