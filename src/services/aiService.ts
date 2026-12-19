// ========================================================
// AMPLOFY AI CLIENT SERVICE
// High-performance streaming client with AbortController,
// SSE parsing, fallback handling, and prompt discovery
// ========================================================

import { generateDomainAnswer, SUGGESTED_PROMPT_CATEGORIES } from '@/server/aiDomainEngine';

export interface AISource {
  title: string;
  url: string;
  badge?: string;
}

export interface AIAction {
  label: string;
  action: string;
  url?: string;
}

export interface ClientChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  sources?: AISource[];
  suggestedActions?: AIAction[];
  error?: boolean;
}

export interface AIConversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ClientChatMessage[];
}

export interface StreamCallbacks {
  onChunk: (chunk: string) => void;
  onSources?: (sources: AISource[]) => void;
  onActions?: (actions: AIAction[]) => void;
  onDone?: () => void;
  onError?: (err: Error) => void;
}

export interface AIHealthStatus {
  status: string;
  provider: 'gemini' | 'openai' | 'amplofy-knowledge-engine' | string;
  model: string;
  streamingSupported: boolean;
  knowledgeBaseCount: number;
}

export interface PromptCategory {
  title: string;
  prompts: string[];
}

/**
 * Fetch AI System Health & Configured Provider
 */
export async function fetchAIHealth(): Promise<AIHealthStatus | null> {
  try {
    const res = await fetch('/api/ai/health');
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      return await res.json();
    }
  } catch {
    // Static deployment fallback
  }
  return {
    status: 'healthy',
    provider: 'amplofy-knowledge-engine',
    model: 'amplofy-domain-engine-v1',
    streamingSupported: true,
    knowledgeBaseCount: 8,
  };
}

/**
 * Fetch Suggested Platform Prompts
 */
export async function fetchSuggestedPrompts(): Promise<PromptCategory[]> {
  try {
    const res = await fetch('/api/ai/suggested-prompts');
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      const data = await res.json();
      if (Array.isArray(data.categories) && data.categories.length > 0) {
        return data.categories;
      }
    }
  } catch {
    // Static deployment fallback
  }
  return SUGGESTED_PROMPT_CATEGORIES;
}

/**
 * Stream local domain intelligence answer smoothly when no backend AI endpoint is active
 */
async function streamDomainFallback(
  userQuery: string,
  callbacks: StreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const answer = generateDomainAnswer(userQuery);
  const words = answer.text.split(/(\s+)/);
  for (let i = 0; i < words.length; i += 4) {
    if (signal?.aborted) {
      callbacks.onDone?.();
      return;
    }
    callbacks.onChunk(words.slice(i, i + 4).join(''));
    await new Promise((r) => setTimeout(r, 12));
  }
  if (answer.sources.length > 0) callbacks.onSources?.(answer.sources);
  if (answer.suggestedActions.length > 0) callbacks.onActions?.(answer.suggestedActions);
  callbacks.onDone?.();
}

/**
 * Stream Chat Message with Server-Sent Events (SSE) and AbortController
 */
export async function streamAIChat(
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>,
  conversationId: string,
  callbacks: StreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
  try {
    const response = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify({
        messages,
        conversationId,
        stream: true,
      }),
      signal,
    });

    const ct = response.headers.get('content-type') || '';
    // On static hosts (Vercel SPA rewrite), /api/ai/chat returns index.html (text/html) or 404/405
    if (!response.ok || (!ct.includes('text/event-stream') && !ct.includes('application/json'))) {
      await streamDomainFallback(lastUser, callbacks, signal);
      return;
    }

    if (!response.body) {
      throw new Error('Response body is missing or unsupported');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      if (signal?.aborted) {
        reader.cancel();
        break;
      }

      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith('data: ')) {
          const payload = trimmed.slice(6).trim();
          if (payload === '[DONE]') {
            callbacks.onDone?.();
            return;
          }

          try {
            const parsed = JSON.parse(payload);

            if (parsed.type === 'chunk' && parsed.text) {
              callbacks.onChunk(parsed.text);
            } else if (parsed.type === 'sources' && parsed.sources) {
              callbacks.onSources?.(parsed.sources);
            } else if (parsed.type === 'actions' && parsed.actions) {
              callbacks.onActions?.(parsed.actions);
            } else if (parsed.type === 'done') {
              callbacks.onDone?.();
              return;
            } else if (parsed.type === 'error' && parsed.error) {
              callbacks.onError?.(new Error(parsed.error));
              return;
            }
          } catch {
            // Buffer fragment, ignore parse failure
          }
        }
      }
    }

    callbacks.onDone?.();
  } catch {
    if (signal?.aborted) {
      callbacks.onDone?.();
      return;
    }
    await streamDomainFallback(lastUser, callbacks, signal);
  }
}
