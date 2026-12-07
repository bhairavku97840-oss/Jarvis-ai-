import type {ChatMessage, LanguageCode, ServerStatus} from '../types';

export async function fetchServerStatus(): Promise<ServerStatus> {
  const res = await fetch('/api/status', {
    method: 'GET',
    headers: {Accept: 'application/json'},
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error('Unable to read backend status.');
  }
  return (await res.json()) as ServerStatus;
}

export interface StreamChatParams {
  message: string;
  history: ChatMessage[];
  language: LanguageCode;
  mode?: 'chat' | 'translate';
  targetLanguage?: LanguageCode;
  userDisplayName?: string;
  signal?: AbortSignal;
  onChunk: (delta: string) => void;
}

export async function streamChatReply(params: StreamChatParams): Promise<string> {
  const cleanHistory = params.history
    .filter((m) => !m.error && m.content.trim().length > 0)
    .slice(-20)
    .map((m) => ({
      role: m.role,
      content: m.content,
    }));

  const body = JSON.stringify({
    message: params.message,
    history: cleanHistory,
    language: params.language,
    mode: params.mode ?? 'chat',
    targetLanguage: params.targetLanguage,
    userDisplayName: params.userDisplayName,
  });

  const res = await fetch('/api/chat/stream', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body,
    signal: params.signal,
    cache: 'no-store',
  });

  if (!res.ok) {
    let errorMessage = 'Unable to get a response from JARVIS AI.';
    try {
      const data = (await res.json()) as {error?: string};
      if (data?.error) errorMessage = data.error;
    } catch {
      // Fall back to default message
    }
    throw new Error(errorMessage);
  }

  const contentType = res.headers.get('content-type') || '';
  if (!res.body || !contentType.includes('text/event-stream')) {
    const data = (await res.json()) as {reply?: string; error?: string};
    if (data.error) throw new Error(data.error);
    const reply = data.reply ?? '';
    if (reply) params.onChunk(reply);
    return reply;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let accumulated = '';

  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, {stream: true});

    const lines = buffer.split('\n\n');
    buffer = lines.pop() ?? '';

    for (const block of lines) {
      const trimmed = block.trim();
      if (!trimmed.startsWith('data:')) continue;
      const jsonStr = trimmed.slice(5).trim();
      if (!jsonStr) continue;

      let evt: {type?: string; text?: string; error?: string};
      try {
        evt = JSON.parse(jsonStr);
      } catch {
        continue;
      }

      if (evt.type === 'chunk' && typeof evt.text === 'string') {
        accumulated += evt.text;
        params.onChunk(evt.text);
      } else if (evt.type === 'error') {
        throw new Error(evt.error || 'AI service returned an error.');
      }
    }
  }

  return accumulated;
}
