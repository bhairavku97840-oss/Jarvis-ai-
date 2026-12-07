import React from 'react';
import {
  CheckSquare,
  FolderLock,
  Globe2,
  Languages,
  MessageSquareText,
  Mic,
  Settings,
} from 'lucide-react';
import type {ComingSoonFeature, LanguageCode} from '../types';
import {getLanguageByCode, getUICopy} from '../data/languages';
import {JarvisOrb} from './JarvisOrb';
import {ChatComposer} from './ChatComposer';

interface DashboardHomeProps {
  language: LanguageCode;
  displayName: string;
  draft: string;
  onChangeDraft: (val: string) => void;
  onSend: () => void;
  isLoading: boolean;
  isOnline: boolean;
  enterToSend: boolean;
  onOpenChat: () => void;
  onOpenVoice: () => void;
  onOpenTranslate: () => void;
  onOpenSettings: () => void;
  onOpenComingSoon: (id: ComingSoonFeature['id']) => void;
  geminiConfigured: boolean | null;
}

export const DashboardHome: React.FC<DashboardHomeProps> = ({
  language,
  displayName,
  draft,
  onChangeDraft,
  onSend,
  isLoading,
  isOnline,
  enterToSend,
  onOpenChat,
  onOpenVoice,
  onOpenTranslate,
  onOpenSettings,
  onOpenComingSoon,
  geminiConfigured,
}) => {
  const copy = getUICopy(language);
  const langMeta = getLanguageByCode(language);
  const isHi = language === 'hi';

  const quickActions = [
    {
      id: 'ask',
      title: copy.askAiTitle,
      desc: copy.askAiDesc,
      icon: MessageSquareText,
      active: true,
      meta: copy.activeLabel,
      onClick: onOpenChat,
    },
    {
      id: 'files',
      title: copy.myFilesTitle,
      desc: copy.myFilesDesc,
      icon: FolderLock,
      active: false,
      meta: `${copy.comingSoon} · Phase 4–5`,
      onClick: () => onOpenComingSoon('files'),
    },
    {
      id: 'research',
      title: copy.webResearchTitle,
      desc: copy.webResearchDesc,
      icon: Globe2,
      active: false,
      meta: `${copy.comingSoon} · Phase 6`,
      onClick: () => onOpenComingSoon('research'),
    },
    {
      id: 'translate',
      title: copy.translateTitle,
      desc: copy.translateDesc,
      icon: Languages,
      active: true,
      meta: copy.activeLabel,
      onClick: onOpenTranslate,
    },
    {
      id: 'tasks',
      title: copy.myTasksTitle,
      desc: copy.myTasksDesc,
      icon: CheckSquare,
      active: false,
      meta: `${copy.comingSoon} · Phase 6`,
      onClick: () => onOpenComingSoon('tasks'),
    },
    {
      id: 'settings',
      title: copy.settingsTitle,
      desc: copy.settingsDesc,
      icon: Settings,
      active: true,
      meta: copy.activeLabel,
      onClick: onOpenSettings,
    },
  ];

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6 sm:py-10">
      <div className="max-w-3xl mx-auto flex flex-col items-center">
        {/* Dominant focal anchor: animated circular AI orb */}
        <div className="mt-2 sm:mt-4 mb-5">
          <JarvisOrb
            size="lg"
            state={!isOnline ? 'offline' : isLoading ? 'thinking' : 'idle'}
          />
        </div>

        {/* Welcome message */}
        <div className="text-center max-w-2xl">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span>{displayName}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{langMeta.nativeName}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{copy.guestModeLabel}</span>
          </div>
          <h1
            className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white leading-[1.3]"
            style={{textWrap: 'balance'}}
          >
            {langMeta.welcomeGreeting}
          </h1>
          {geminiConfigured === false && (
            <p className="mt-3 text-xs text-amber-600 dark:text-amber-300">
              AI connection not configured. Please complete Gemini setup.
            </p>
          )}
          {/* Large primary Voice & Chat actions */}
          <div className="mt-5 flex items-center justify-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={onOpenVoice}
              className="h-11 px-5 rounded-xl bg-[#168BFF] hover:bg-[#1E94FF] text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer shadow-[0_0_24px_rgba(22,139,255,0.28)] transition-all whitespace-nowrap"
            >
              <Mic className="w-4 h-4" />
              <span>{isHi ? 'लाइव वॉइस शुरू करें' : 'Start Live Voice'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenChat}
              className="h-11 px-5 rounded-xl bg-white dark:bg-[#101827] border border-slate-200 dark:border-white/10 hover:border-[#168BFF]/60 text-slate-800 dark:text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
            >
              <MessageSquareText className="w-4 h-4 text-[#168BFF] dark:text-[#00D9FF]" />
              <span>{isHi ? 'टेक्स्ट चैट खोलें' : 'Open Chat'}</span>
            </button>
          </div>
        </div>

        {/* Primary chat input */}
        <div className="w-full mt-7">
          <ChatComposer
            language={language}
            value={draft}
            onChange={onChangeDraft}
            onSend={onSend}
            isLoading={isLoading}
            isOnline={isOnline}
            enterToSend={enterToSend}
            onOpenVoiceRoadmap={onOpenVoice}
          />
        </div>

        {/* Subtle quick starter suggestions */}
        <div className="w-full mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs">
          {copy.suggestedPrompts.slice(0, 3).map((prompt, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onChangeDraft(prompt)}
              className="text-slate-500 dark:text-slate-400 hover:text-[#168BFF] dark:hover:text-[#00D9FF] underline-offset-4 hover:underline transition-colors cursor-pointer text-start max-w-full truncate py-1"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Quick action cards (6 cards: 3 active, 3 honest Coming Soon) */}
        <section className="w-full mt-10 pt-8 border-t border-slate-200/80 dark:border-white/[0.07]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-sm font-semibold text-slate-800 dark:text-slate-200">
              {copy.quickActionsTitle}
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {isHi ? '3 सक्रिय · 3 आगामी' : '3 active · 3 upcoming'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
            {quickActions.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={card.onClick}
                  className={`group text-start rounded-2xl p-4 sm:p-5 border transition-colors cursor-pointer min-h-[116px] flex flex-col justify-between ${
                    card.active
                      ? 'bg-white dark:bg-[#101827] border-slate-200 dark:border-white/10 hover:border-[#168BFF] dark:hover:border-[#168BFF]/70'
                      : 'bg-slate-50/80 dark:bg-[#0D1320] border-slate-200/70 dark:border-white/[0.06] hover:border-slate-300 dark:hover:border-white/15 opacity-85 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Icon
                      className={`w-5 h-5 shrink-0 transition-colors ${
                        card.active
                          ? 'text-[#168BFF] dark:text-[#00D9FF]'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    />
                    <span
                      className={`text-[11px] font-medium truncate ${
                        card.active
                          ? 'text-[#168BFF] dark:text-[#00D9FF]'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {card.active ? card.meta : copy.comingSoon}
                    </span>
                  </div>

                  <div className="mt-4">
                    <div className="font-display text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                      {card.title}
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                      {card.desc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
