import React, {useEffect, useRef, useState} from 'react';
import {AlertCircle, Check, Copy, Plus, RotateCcw, Trash2, User} from 'lucide-react';
import type {Conversation, LanguageCode} from '../types';
import {getLanguageByCode, getUICopy} from '../data/languages';
import {JarvisOrb} from './JarvisOrb';
import {SafeMarkdown} from './SafeMarkdown';
import {ChatComposer} from './ChatComposer';

interface ChatViewProps {
  conversation: Conversation | null;
  language: LanguageCode;
  displayName: string;
  draft: string;
  onChangeDraft: (val: string) => void;
  onSend: () => void;
  onStop: () => void;
  onRetryLast: () => void;
  onNewChat: () => void;
  onRequestDelete: (id: string) => void;
  isLoading: boolean;
  isOnline: boolean;
  enterToSend: boolean;
  mode: 'chat' | 'translate';
  targetLanguage: LanguageCode;
  onChangeTargetLanguage: (code: LanguageCode) => void;
  onOpenVoiceRoadmap: () => void;
}

function formatTime(iso: string, lang: LanguageCode): string {
  try {
    return new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export const ChatView: React.FC<ChatViewProps> = ({
  conversation,
  language,
  displayName,
  draft,
  onChangeDraft,
  onSend,
  onStop,
  onRetryLast,
  onNewChat,
  onRequestDelete,
  isLoading,
  isOnline,
  enterToSend,
  mode,
  targetLanguage,
  onChangeTargetLanguage,
  onOpenVoiceRoadmap,
}) => {
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copy = getUICopy(language);
  const isHi = language === 'hi';
  const langMeta = getLanguageByCode(language);
  const messages = conversation?.messages ?? [];

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({behavior: 'smooth', block: 'end'});
  }, [messages.length, messages[messages.length - 1]?.content]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Compact conversation toolbar */}
      {conversation && (
        <div className="shrink-0 px-4 sm:px-6 h-12 border-b border-slate-200/80 dark:border-white/[0.06] flex items-center justify-between gap-4">
          <div className="min-w-0 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
              {conversation.title}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums shrink-0">
              {messages.length} {isHi ? 'संदेश' : messages.length === 1 ? 'msg' : 'msgs'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onNewChat}
              title={copy.newChat}
              className="h-8 px-2.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{copy.newChat}</span>
            </button>
            <button
              type="button"
              onClick={() => onRequestDelete(conversation.id)}
              title={copy.deleteChat}
              aria-label={copy.deleteChat}
              className="w-8 h-8 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 inline-flex items-center justify-center cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Scrollable transcript */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="max-w-3xl mx-auto">
          {messages.length === 0 ? (
            <div className="py-12 sm:py-16 flex flex-col items-center text-center">
              <JarvisOrb size="md" state={!isOnline ? 'offline' : 'idle'} />
              <h2 className="mt-6 font-display text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white max-w-lg">
                {mode === 'translate'
                  ? isHi
                    ? 'JARVIS AI बहुभाषी अनुवादक'
                    : 'JARVIS AI Translator'
                  : isHi
                    ? 'नई बातचीत शुरू करें'
                    : 'Start a new conversation'}
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md leading-relaxed">
                {mode === 'translate'
                  ? isHi
                    ? 'नीचे लक्ष्य भाषा चुनें और कोई भी वाक्य या पैराग्राफ़ लिखें — 17+ भाषाओं में सटीक अनुवाद प्राप्त करें।'
                    : 'Choose a target language below and paste any phrase or paragraph for natural translation.'
                  : langMeta.welcomeGreeting}
              </p>

              {mode === 'chat' && (
                <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-2xl text-start">
                  {copy.suggestedPrompts.map((prompt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onChangeDraft(prompt)}
                      className="p-3.5 rounded-xl bg-white dark:bg-[#101827] border border-slate-200 dark:border-white/10 hover:border-[#168BFF]/60 text-xs sm:text-[13px] text-slate-700 dark:text-slate-200 leading-relaxed transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {messages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const isLastAssistantLoading =
                  !isUser && isLoading && idx === messages.length - 1 && msg.content === '';

                return (
                  <article
                    key={msg.id}
                    className={`flex gap-3 sm:gap-4 ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && (
                      <div className="shrink-0 mt-1">
                        <JarvisOrb
                          size="xs"
                          state={
                            isLoading && idx === messages.length - 1
                              ? 'responding'
                              : msg.error
                                ? 'offline'
                                : 'idle'
                          }
                        />
                      </div>
                    )}

                    <div
                      className={`min-w-0 ${
                        isUser ? 'max-w-[85%] sm:max-w-[75%]' : 'flex-1 max-w-full'
                      }`}
                    >
                      <div
                        className={`flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mb-1.5 ${
                          isUser ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {isUser ? displayName : 'JARVIS AI'}
                        </span>
                        {msg.mode === 'translate' && msg.targetLanguage && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              {isHi ? 'अनुवाद → ' : 'Translate → '}
                              {getLanguageByCode(msg.targetLanguage).nativeName}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <time className="font-mono tabular-nums">
                          {formatTime(msg.timestamp, language)}
                        </time>
                      </div>

                      {isUser ? (
                        <div className="rounded-2xl rounded-te-md bg-[#168BFF] text-white px-4 py-3 text-[15px] leading-[1.65] whitespace-pre-wrap break-words">
                          {msg.content}
                        </div>
                      ) : msg.error ? (
                        <div
                          role="alert"
                          className="rounded-2xl border border-red-300 dark:border-red-500/35 bg-red-50 dark:bg-red-500/[0.08] px-4 py-3.5 text-sm text-red-800 dark:text-red-200 space-y-2.5"
                        >
                          <div className="flex items-start gap-2.5">
                            <AlertCircle className="w-4 h-4 text-red-500 dark:text-red-400 shrink-0 mt-0.5" />
                            <span className="leading-relaxed">{msg.content}</span>
                          </div>
                          {idx === messages.length - 1 && !isLoading && (
                            <button
                              type="button"
                              onClick={onRetryLast}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 dark:text-red-200 hover:underline cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>{isHi ? 'पुनः प्रयास करें' : 'Retry message'}</span>
                            </button>
                          )}
                        </div>
                      ) : isLastAssistantLoading ? (
                        <div className="rounded-2xl bg-white dark:bg-[#101827] border border-slate-200 dark:border-white/[0.08] px-4 py-4 inline-flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                          <div className="flex items-center gap-1 h-4" aria-hidden="true">
                            {[0, 1, 2, 3].map((b) => (
                              <span
                                key={b}
                                className="jarvis-wave-bar w-0.5 h-3.5 rounded-full bg-[#168BFF] dark:bg-[#00D9FF]"
                                style={{animationDelay: `${b * 0.16}s`}}
                              />
                            ))}
                          </div>
                          <span>{isHi ? 'JARVIS AI सोच रहा है...' : 'JARVIS AI is responding...'}</span>
                        </div>
                      ) : (
                        <div className="rounded-2xl rounded-ts-md bg-white dark:bg-[#101827] border border-slate-200 dark:border-white/[0.08] px-4 sm:px-5 py-3.5">
                          <SafeMarkdown content={msg.content} />
                          {!(isLoading && idx === messages.length - 1) && (
                            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-end gap-3">
                              <button
                                type="button"
                                onClick={() => handleCopy(msg.id, msg.content)}
                                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-[#168BFF] dark:hover:text-[#00D9FF] transition-colors cursor-pointer py-1"
                              >
                                {copiedId === msg.id ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-[#00D9FF]" />
                                    <span>{copy.copied}</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>{copy.copy}</span>
                                  </>
                                )}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {isUser && (
                      <div className="shrink-0 mt-1 w-8 h-8 rounded-full bg-slate-200 dark:bg-white/10 border border-slate-300/60 dark:border-white/10 flex items-center justify-center text-slate-700 dark:text-slate-200">
                        <User className="w-4 h-4" />
                      </div>
                    )}
                  </article>
                );
              })}
              <div ref={scrollEndRef} />
            </div>
          )}
        </div>
      </div>

      {/* Pinned composer at bottom of workspace */}
      <div className="shrink-0 px-4 sm:px-6 pt-2 pb-4 border-t border-slate-200/60 dark:border-white/[0.06] bg-[#F5F7FB]/90 dark:bg-[#080B12]/90 backdrop-blur-md">
        <div className="max-w-3xl mx-auto">
          <ChatComposer
            language={language}
            value={draft}
            onChange={onChangeDraft}
            onSend={onSend}
            onStop={onStop}
            isLoading={isLoading}
            isOnline={isOnline}
            enterToSend={enterToSend}
            mode={mode}
            targetLanguage={targetLanguage}
            onChangeTargetLanguage={onChangeTargetLanguage}
            autoFocus
            onOpenVoiceRoadmap={onOpenVoiceRoadmap}
          />
        </div>
      </div>
    </div>
  );
};
