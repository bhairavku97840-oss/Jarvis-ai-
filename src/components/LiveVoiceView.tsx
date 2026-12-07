import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  AlertCircle,
  Mic,
  MicOff,
  PhoneOff,
  RefreshCw,
  ShieldCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {LanguageCode} from '../types';
import {getLanguageByCode} from '../data/languages';
import {JarvisOrb} from './JarvisOrb';

interface LiveVoiceViewProps {
  language: LanguageCode;
  displayName: string;
  isOnline: boolean;
  liveVoiceReady: boolean;
  onSaveTranscriptTurn?: (userText: string, assistantText: string) => void;
}

type SessionState = 'idle' | 'connecting' | 'listening' | 'speaking' | 'error';

interface TranscriptLine {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const VOICE_OPTIONS = [
  {id: 'Zephyr', label: 'Zephyr · Warm & clear'},
  {id: 'Puck', label: 'Puck · Friendly & brisk'},
  {id: 'Kore', label: 'Kore · Calm & studio'},
  {id: 'Charon', label: 'Charon · Deep & steady'},
  {id: 'Fenrir', label: 'Fenrir · Rich & resonant'},
];

function float32ToPcm16Base64(float32: Float32Array): string {
  const pcm = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(pcm.buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function downsampleTo16k(input: Float32Array, inputRate: number): Float32Array {
  if (inputRate === 16000) return input;
  const ratio = inputRate / 16000;
  const newLength = Math.max(1, Math.round(input.length / ratio));
  const result = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += input[j];
      count++;
    }
    result[i] = count > 0 ? sum / count : input[Math.min(start, input.length - 1)];
  }
  return result;
}

function base64Pcm24kToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

export const LiveVoiceView: React.FC<LiveVoiceViewProps> = ({
  language,
  displayName,
  isOnline,
  liveVoiceReady,
  onSaveTranscriptTurn,
}) => {
  const isHi = language === 'hi';
  const langMeta = getLanguageByCode(language);

  const [sessionState, setSessionState] = useState<SessionState>('idle');
  const [voice, setVoice] = useState('Zephyr');
  const [muted, setMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);
  const [liveUserDraft, setLiveUserDraft] = useState('');
  const [liveAiDraft, setLiveAiDraft] = useState('');

  // Refs avoid stale closures inside onaudioprocess & WebSocket callbacks
  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef(0);
  const mutedRef = useRef(false);
  const speakerMutedRef = useRef(false);
  const userDraftRef = useRef('');
  const aiDraftRef = useRef('');
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    speakerMutedRef.current = speakerMuted;
  }, [speakerMuted]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({behavior: 'smooth', block: 'end'});
  }, [transcript.length, liveUserDraft, liveAiDraft]);

  const stopPlaybackQueue = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Already stopped
      }
    }
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }, []);

  const teardownSession = useCallback(
    (nextState: SessionState = 'idle') => {
      stopPlaybackQueue();

      if (processorRef.current) {
        processorRef.current.onaudioprocess = null;
        try {
          processorRef.current.disconnect();
        } catch {
          // Ignore
        }
        processorRef.current = null;
      }

      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }

      if (inputCtxRef.current) {
        void inputCtxRef.current.close().catch(() => undefined);
        inputCtxRef.current = null;
      }

      if (outputCtxRef.current) {
        void outputCtxRef.current.close().catch(() => undefined);
        outputCtxRef.current = null;
      }

      if (wsRef.current) {
        const ws = wsRef.current;
        wsRef.current = null;
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close(1000, 'Ended by user');
        }
      }

      setMicLevel(0);
      setSessionState(nextState);
    },
    [stopPlaybackQueue],
  );

  // Stop microphone automatically on unmount or when tab is hidden for privacy
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && wsRef.current) {
        setMuted(true);
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({type: 'audioStreamEnd'}));
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      teardownSession('idle');
    };
  }, [teardownSession]);

  const schedulePcm24kPlayback = useCallback((base64: string) => {
    const ctx = outputCtxRef.current;
    if (!ctx || speakerMutedRef.current) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }

    const samples = base64Pcm24kToFloat32(base64);
    if (samples.length === 0) return;

    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.015, nextStartTimeRef.current);
    nextStartTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.add(source);
    setSessionState('speaking');

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0 && wsRef.current?.readyState === WebSocket.OPEN) {
        setSessionState('listening');
      }
    };

    source.start(startAt);
  }, []);

  const flushCompletedTurn = useCallback(() => {
    const u = userDraftRef.current.trim();
    const a = aiDraftRef.current.trim();
    if (u || a) {
      setTranscript((prev) => {
        const next = [...prev];
        if (u) next.push({id: `u-${Date.now()}-${Math.random()}`, role: 'user', text: u});
        if (a) next.push({id: `a-${Date.now()}-${Math.random()}`, role: 'assistant', text: a});
        return next.slice(-40);
      });
      if (u && a && onSaveTranscriptTurn) {
        onSaveTranscriptTurn(u, a);
      }
    }
    userDraftRef.current = '';
    aiDraftRef.current = '';
    setLiveUserDraft('');
    setLiveAiDraft('');
  }, [onSaveTranscriptTurn]);

  const startSession = useCallback(async () => {
    setErrorMessage(null);
    if (!isOnline) {
      setErrorMessage(
        isHi
          ? 'इंटरनेट कनेक्शन उपलब्ध नहीं है। कृपया पहले ऑनलाइन आएं।'
          : 'You are offline. Reconnect to start a live voice session.',
      );
      setSessionState('error');
      return;
    }
    if (!liveVoiceReady) {
      setErrorMessage('AI connection not configured. Please complete Gemini setup.');
      setSessionState('error');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMessage(
        isHi
          ? 'यह ब्राउज़र माइक्रोफ़ोन एक्सेस का समर्थन नहीं करता।'
          : 'Microphone access is not supported in this browser context.',
      );
      setSessionState('error');
      return;
    }

    teardownSession('connecting');
    setMuted(false);
    mutedRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      const inputCtx = new AudioContext({sampleRate: 16000});
      const outputCtx = new AudioContext({sampleRate: 24000});
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = new URLSearchParams({
        lang: language,
        voice,
      });
      if (displayName && displayName !== 'Guest User') {
        qs.set('name', displayName);
      }
      const ws = new WebSocket(`${proto}//${window.location.host}/api/live?${qs.toString()}`);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        let msg: {type?: string; data?: string; text?: string; error?: string};
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }

        if (msg.type === 'ready') {
          setSessionState('listening');
          const source = inputCtx.createMediaStreamSource(stream);
          const processor = inputCtx.createScriptProcessor(4096, 1, 1);
          processorRef.current = processor;

          // Keep graph active without echoing raw mic back to speakers
          const silentGain = inputCtx.createGain();
          silentGain.gain.value = 0;
          source.connect(processor);
          processor.connect(silentGain);
          silentGain.connect(inputCtx.destination);

          processor.onaudioprocess = (e) => {
            if (ws.readyState !== WebSocket.OPEN) return;
            const channel = e.inputBuffer.getChannelData(0);

            if (mutedRef.current) {
              setMicLevel(0);
              return;
            }

            let sumSq = 0;
            for (let i = 0; i < channel.length; i++) {
              sumSq += channel[i] * channel[i];
            }
            const rms = Math.sqrt(sumSq / channel.length);
            setMicLevel(Math.min(1, rms * 5.5));

            const pcm16k = downsampleTo16k(channel, inputCtx.sampleRate);
            const base64 = float32ToPcm16Base64(pcm16k);
            ws.send(JSON.stringify({type: 'audio', data: base64}));
          };
        } else if (msg.type === 'audio' && msg.data) {
          schedulePcm24kPlayback(msg.data);
        } else if (msg.type === 'inputTranscript' && msg.text) {
          userDraftRef.current += msg.text;
          setLiveUserDraft(userDraftRef.current);
        } else if (msg.type === 'outputTranscript' && msg.text) {
          aiDraftRef.current += msg.text;
          setLiveAiDraft(aiDraftRef.current);
        } else if (msg.type === 'interrupted') {
          stopPlaybackQueue();
          if (ws.readyState === WebSocket.OPEN) {
            setSessionState('listening');
          }
        } else if (msg.type === 'turnComplete') {
          flushCompletedTurn();
        } else if (msg.type === 'error') {
          setErrorMessage(
            msg.error ||
              (isHi ? 'वॉइस कनेक्शन में त्रुटि आई।' : 'Live voice connection error.'),
          );
          teardownSession('error');
        } else if (msg.type === 'closed') {
          flushCompletedTurn();
          teardownSession('idle');
        }
      };

      ws.onerror = () => {
        setErrorMessage(
          isHi
            ? 'लाइव वॉइस सर्वर से कनेक्शन स्थापित नहीं हो सका। पुनः प्रयास करें।'
            : 'Could not connect to the live voice server. Tap Reconnect to try again.',
        );
        teardownSession('error');
      };

      ws.onclose = (evt) => {
        if (wsRef.current === ws) {
          flushCompletedTurn();
          if (evt.code !== 1000 && evt.code !== 1005) {
            setErrorMessage(
              isHi
                ? 'वॉइस सत्र डिस्कनेक्ट हो गया। जारी रखने के लिए पुनः कनेक्ट करें।'
                : 'Voice session disconnected. Tap Reconnect to continue.',
            );
            teardownSession('error');
          } else {
            teardownSession('idle');
          }
        }
      };
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setErrorMessage(
          isHi
            ? 'माइक्रोफ़ोन की अनुमति अस्वीकार की गई। ब्राउज़र सेटिंग्स में माइक्रोफ़ोन सक्षम करें।'
            : 'Microphone permission was denied. Allow microphone access in browser settings and try again.',
        );
      } else if (name === 'NotFoundError') {
        setErrorMessage(
          isHi ? 'कोई माइक्रोफ़ोन डिवाइस नहीं मिला।' : 'No microphone was detected on this device.',
        );
      } else {
        setErrorMessage(
          isHi
            ? 'माइक्रोफ़ोन शुरू नहीं किया जा सका। कृपया पुनः प्रयास करें।'
            : 'Unable to initialize microphone audio. Please retry.',
        );
      }
      teardownSession('error');
    }
  }, [
    displayName,
    flushCompletedTurn,
    isHi,
    isOnline,
    language,
    liveVoiceReady,
    schedulePcm24kPlayback,
    stopPlaybackQueue,
    teardownSession,
    voice,
  ]);

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      if (next && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({type: 'audioStreamEnd'}));
      }
      return next;
    });
  };

  const toggleSpeaker = () => {
    setSpeakerMuted((prev) => {
      const next = !prev;
      if (next) stopPlaybackQueue();
      return next;
    });
  };

  const isActive =
    sessionState === 'connecting' ||
    sessionState === 'listening' ||
    sessionState === 'speaking';

  const statusText =
    sessionState === 'connecting'
      ? isHi
        ? 'Gemini Live से जुड़ रहा है...'
        : 'Connecting to Gemini Live...'
      : sessionState === 'speaking'
        ? isHi
          ? 'JARVIS बोल रहा है · बीच में बोलकर रोक सकते हैं'
          : 'JARVIS is speaking · Speak anytime to interrupt'
        : sessionState === 'listening'
          ? muted
            ? isHi
              ? 'माइक्रोफ़ोन म्यूट है'
              : 'Microphone muted'
            : isHi
              ? 'सुन रहा है · हिन्दी, English या किसी भी भाषा में बोलें'
              : 'Listening · Speak naturally in Hindi, English, or any language'
          : sessionState === 'error'
            ? isHi
              ? 'कनेक्शन रुका हुआ है'
              : 'Connection interrupted'
            : isHi
              ? 'शुरू करने के लिए नीचे माइक बटन दबाएं'
              : 'Tap the microphone button below to begin';

  return (
    <div className="h-full flex flex-col overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-2xl w-full mx-auto flex-1 flex flex-col items-center justify-between gap-6">
        {/* Top voice selector & status */}
        <div className="w-full flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-900 dark:text-white">Gemini Live API</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{langMeta.nativeName}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">16kHz / 24kHz PCM</span>
          </div>

          <select
            value={voice}
            disabled={isActive}
            onChange={(e) => setVoice(e.target.value)}
            aria-label="Assistant voice"
            className="h-9 px-3 rounded-xl bg-white dark:bg-[#101827] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-900 dark:text-white focus:border-[#168BFF] focus:outline-none disabled:opacity-50 cursor-pointer"
          >
            {VOICE_OPTIONS.map((v) => (
              <option key={v.id} value={v.id} className="bg-white dark:bg-[#101827]">
                {v.label}
              </option>
            ))}
          </select>
        </div>

        {/* Center reactive orb + live status */}
        <div className="flex flex-col items-center text-center my-2">
          <div
            className="transition-transform duration-100"
            style={{
              transform:
                sessionState === 'listening' && !muted
                  ? `scale(${1 + micLevel * 0.12})`
                  : 'scale(1)',
            }}
          >
            <JarvisOrb
              size="lg"
              state={
                !isOnline || sessionState === 'error'
                  ? 'offline'
                  : sessionState === 'speaking' || sessionState === 'connecting'
                    ? 'responding'
                    : 'idle'
              }
            />
          </div>

          <h1 className="mt-5 font-display text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white">
            {isHi ? 'JARVIS रियल-टाइम वॉइस' : 'JARVIS Live Voice'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md">
            {statusText}
          </p>

          {/* Subtle reactive audio level bar when listening */}
          {sessionState === 'listening' && (
            <div className="mt-4 flex items-center gap-1.5 h-6" aria-hidden="true">
              {[0.4, 0.7, 1, 0.85, 0.55, 0.9, 0.65, 0.35].map((weight, i) => {
                const h = muted ? 4 : Math.max(4, Math.min(24, 4 + micLevel * weight * 28));
                return (
                  <span
                    key={i}
                    className="w-1 rounded-full bg-[#00D9FF] transition-[height] duration-75"
                    style={{height: `${h}px`, opacity: muted ? 0.25 : 0.9}}
                  />
                );
              })}
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mt-4 max-w-md rounded-xl border border-red-300 dark:border-red-500/35 bg-red-50 dark:bg-red-500/10 px-4 py-3 text-xs text-red-800 dark:text-red-200 flex items-start gap-2.5 text-start"
            >
              <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{errorMessage}</span>
            </div>
          )}
        </div>

        {/* Live transcript feed */}
        <div className="w-full rounded-2xl bg-white dark:bg-[#101827] border border-slate-200 dark:border-white/10 p-4 min-h-[120px] max-h-[220px] overflow-y-auto space-y-2.5 text-sm">
          {transcript.length === 0 && !liveUserDraft && !liveAiDraft ? (
            <div className="h-full py-5 text-center text-xs text-slate-400 dark:text-slate-500">
              {isHi
                ? 'लाइव बातचीत का ट्रांसक्रिप्ट यहाँ दिखाई देगा।'
                : 'Live speech transcript will appear here once you speak.'}
            </div>
          ) : (
            <>
              {transcript.map((line) => (
                <div key={line.id} className="leading-relaxed">
                  <span
                    className={`text-xs font-semibold me-2 ${
                      line.role === 'user'
                        ? 'text-slate-500 dark:text-slate-400'
                        : 'text-[#168BFF] dark:text-[#00D9FF]'
                    }`}
                  >
                    {line.role === 'user' ? displayName : 'JARVIS'}:
                  </span>
                  <span className="text-slate-800 dark:text-slate-100">{line.text}</span>
                </div>
              ))}
              {liveUserDraft && (
                <div className="leading-relaxed opacity-85">
                  <span className="text-xs font-semibold me-2 text-slate-500 dark:text-slate-400">
                    {displayName}:
                  </span>
                  <span className="text-slate-700 dark:text-slate-200">{liveUserDraft}</span>
                </div>
              )}
              {liveAiDraft && (
                <div className="leading-relaxed opacity-95">
                  <span className="text-xs font-semibold me-2 text-[#168BFF] dark:text-[#00D9FF]">
                    JARVIS:
                  </span>
                  <span className="text-slate-900 dark:text-white">{liveAiDraft}</span>
                </div>
              )}
              <div ref={transcriptEndRef} />
            </>
          )}
        </div>

        {/* Controls */}
        <div className="w-full flex flex-col items-center gap-3 pb-2">
          {!isActive ? (
            <button
              type="button"
              onClick={() => void startSession()}
              disabled={!isOnline}
              className="h-14 px-8 rounded-2xl bg-[#168BFF] hover:bg-[#1E94FF] disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center gap-3 cursor-pointer shadow-[0_0_32px_rgba(22,139,255,0.35)] transition-all"
            >
              <Mic className="w-5 h-5" />
              <span>
                {sessionState === 'error'
                  ? isHi
                    ? 'पुनः कनेक्ट करें'
                    : 'Reconnect Voice'
                  : isHi
                    ? 'वॉइस बातचीत शुरू करें'
                    : 'Start Live Voice'}
              </span>
            </button>
          ) : (
            <div className="flex items-center justify-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
                className={`h-12 px-4 rounded-xl border text-xs font-medium inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  muted
                    ? 'bg-amber-500/15 border-amber-400/40 text-amber-700 dark:text-amber-300'
                    : 'bg-white dark:bg-[#101827] border-slate-200 dark:border-white/10 text-slate-800 dark:text-white hover:border-[#168BFF]'
                }`}
              >
                {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[#00D9FF]" />}
                <span>{muted ? (isHi ? 'अनम्यूट' : 'Unmute') : isHi ? 'म्यूट' : 'Mute'}</span>
              </button>

              <button
                type="button"
                onClick={toggleSpeaker}
                aria-label={speakerMuted ? 'Unmute speaker' : 'Mute speaker'}
                className={`h-12 px-4 rounded-xl border text-xs font-medium inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  speakerMuted
                    ? 'bg-slate-200 dark:bg-white/10 border-slate-300 dark:border-white/20 text-slate-600 dark:text-slate-300'
                    : 'bg-white dark:bg-[#101827] border-slate-200 dark:border-white/10 text-slate-800 dark:text-white hover:border-[#168BFF]'
                }`}
              >
                {speakerMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                <span>{isHi ? 'स्पीकर' : 'Audio'}</span>
              </button>

              <button
                type="button"
                onClick={() => void startSession()}
                aria-label="Reconnect voice session"
                className="h-12 px-4 rounded-xl border bg-white dark:bg-[#101827] border-slate-200 dark:border-white/10 text-xs font-medium text-slate-800 dark:text-white hover:border-[#168BFF] inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                <span>{isHi ? 'रीकनेक्ट' : 'Reconnect'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  flushCompletedTurn();
                  teardownSession('idle');
                }}
                aria-label="End conversation"
                className="h-12 px-5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <PhoneOff className="w-4 h-4" />
                <span>{isHi ? 'समाप्त करें' : 'End'}</span>
              </button>
            </div>
          )}

          <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 text-center">
            <ShieldCheck className="w-3.5 h-3.5 text-[#168BFF] dark:text-[#00D9FF] shrink-0" />
            <span>
              {isHi
                ? 'माइक्रोफ़ोन केवल आपके शुरू करने पर चलता है और टैब छिपने पर अपने आप म्यूट हो जाता है।'
                : 'Microphone activates only when started and auto-mutes if you switch apps/tabs.'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
