// ========================================================
// AMPLOFY AI CONTEXT & STATE MANAGER
// Persistent multi-conversation management, streaming lifecycle,
// AbortController handling, and prompt dispatching
// ========================================================

import React, { createContext, useContext, useState, useEffect, useRef, useCallback, type ReactNode } from 'react';
import {
  type ClientChatMessage,
  type AIConversation,
  type AIHealthStatus,
  type PromptCategory,
  fetchAIHealth,
  fetchSuggestedPrompts,
  streamAIChat,
} from '@/services/aiService';
import { useApp } from '@/context/AppContext';

interface AIContextValue {
  isOpen: boolean;
  setIsOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  isExpanded: boolean;
  setIsExpanded: (expanded: boolean | ((prev: boolean) => boolean)) => void;
  conversations: AIConversation[];
  currentConversationId: string;
  currentConversation: AIConversation | null;
  messages: ClientChatMessage[];
  isStreaming: boolean;
  healthStatus: AIHealthStatus | null;
  suggestedPrompts: PromptCategory[];
  sendMessage: (content: string) => Promise<void>;
  stopGeneration: () => void;
  regenerateLastResponse: () => Promise<void>;
  startNewConversation: () => string;
  switchConversation: (id: string) => void;
  deleteConversation: (id: string) => void;
  renameConversation: (id: string, newTitle: string) => void;
  clearCurrentConversation: () => void;
  openWithPrompt: (prompt: string) => void;
}

const AIContext = createContext<AIContextValue | undefined>(undefined);

const STORAGE_KEY_PREFIX = 'amplofy_ai_conversations_v2';

function generateId(): string {
  return 'conv_' + Math.random().toString(36).substring(2, 11) + '_' + Date.now().toString(36);
}

function createDefaultConversation(): AIConversation {
  const convId = generateId();
  return {
    id: convId,
    title: 'Welcome to Amplofy AI',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    messages: [
      {
        id: 'msg_welcome_' + Date.now(),
        role: 'assistant',
        content: `👋 **Welcome to Amplofy AI Copilot!**

I'm your intelligent campus marketplace guide. I can help you:
- **Hire verified student talent** across Web Dev, Design, Tutoring, and Photo/Film with **0% platform fee**.
- **Discover student-founded ventures** in the **[Startups Directory](/startups)**.
- **Find co-founders & collaborators** in the **[Looking For Hub](/looking-for)**.
- **Understand Razorpay Escrow** and secure milestone checkout protection.

How can I assist your campus project or startup journey today?`,
        timestamp: Date.now(),
        suggestedActions: [
          { label: 'Explore Services', action: 'navigate', url: '/services' },
          { label: 'Browse Startups', action: 'navigate', url: '/startups' },
          { label: 'Find Co-founders', action: 'navigate', url: '/looking-for' },
        ],
      },
    ],
  };
}

export function AIProvider({ children }: { children: ReactNode }) {
  const { currentUser } = useApp();
  const userId = currentUser?.id || 'guest';
  const storageKey = `${STORAGE_KEY_PREFIX}_${userId}`;

  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [conversations, setConversations] = useState<AIConversation[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // Use fallback
    }
    return [createDefaultConversation()];
  });

  const [currentConversationId, setCurrentConversationId] = useState<string>(() => {
    return conversations[0]?.id || generateId();
  });

  const [isStreaming, setIsStreaming] = useState(false);
  const [healthStatus, setHealthStatus] = useState<AIHealthStatus | null>(null);
  const [suggestedPrompts, setSuggestedPrompts] = useState<PromptCategory[]>([]);

  const abortControllerRef = useRef<AbortController | null>(null);

  // Sync conversations to localStorage whenever they change
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(conversations));
    } catch {
      // Ignore storage quota
    }
  }, [conversations, storageKey]);

  // Load health & suggested prompts on initial mount
  useEffect(() => {
    fetchAIHealth().then((h) => h && setHealthStatus(h));
    fetchSuggestedPrompts().then((p) => p && setSuggestedPrompts(p));
  }, []);

  const currentConversation = conversations.find((c) => c.id === currentConversationId) || conversations[0] || null;
  const messages = currentConversation ? currentConversation.messages : [];

  // Start a new conversation
  const startNewConversation = useCallback((): string => {
    const newConv: AIConversation = {
      id: generateId(),
      title: 'New Conversation',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [
        {
          id: 'msg_welcome_' + Date.now(),
          role: 'assistant',
          content: `👋 **How can I help you today?**\n\nAsk me anything about student services, campus startups, collaboration opportunities, or payments!`,
          timestamp: Date.now(),
          suggestedActions: [
            { label: 'Explore Services', action: 'navigate', url: '/services' },
            { label: 'Campus Startups', action: 'navigate', url: '/startups' },
          ],
        },
      ],
    };

    setConversations((prev) => [newConv, ...prev]);
    setCurrentConversationId(newConv.id);
    return newConv.id;
  }, []);

  // Switch conversation
  const switchConversation = useCallback((id: string) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setIsStreaming(false);
    }
    setCurrentConversationId(id);
  }, []);

  // Delete conversation
  const deleteConversation = useCallback((id: string) => {
    setConversations((prev) => {
      const filtered = prev.filter((c) => c.id !== id);
      if (filtered.length === 0) {
        const fresh = createDefaultConversation();
        setCurrentConversationId(fresh.id);
        return [fresh];
      }
      return filtered;
    });

    setCurrentConversationId((prevId) => {
      if (prevId === id) {
        const remaining = conversations.filter((c) => c.id !== id);
        return remaining[0]?.id || generateId();
      }
      return prevId;
    });
  }, [conversations]);

  // Rename conversation
  const renameConversation = useCallback((id: string, newTitle: string) => {
    const cleanTitle = newTitle.trim();
    if (!cleanTitle) return;
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title: cleanTitle, updatedAt: Date.now() } : c))
    );
  }, []);

  // Clear current conversation
  const clearCurrentConversation = useCallback(() => {
    if (!currentConversationId) return;
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id === currentConversationId) {
          return {
            ...c,
            title: 'Fresh Chat',
            messages: [
              {
                id: 'msg_' + Date.now(),
                role: 'assistant',
                content: `Chat history cleared. How can I assist you now?`,
                timestamp: Date.now(),
              },
            ],
            updatedAt: Date.now(),
          };
        }
        return c;
      })
    );
  }, [currentConversationId]);

  // Stop generation midway
  const stopGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
  }, []);

  // Send message
  const sendMessage = useCallback(
    async (content: string) => {
      const trimmed = content.trim();
      if (!trimmed || isStreaming) return;

      const userMsgId = 'msg_user_' + Date.now();
      const assistantMsgId = 'msg_ast_' + (Date.now() + 1);

      const userMessage: ClientChatMessage = {
        id: userMsgId,
        role: 'user',
        content: trimmed,
        timestamp: Date.now(),
      };

      const assistantMessage: ClientChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        timestamp: Date.now(),
      };

      // Ensure conversation exists or create one
      let targetConvId = currentConversationId;
      if (!currentConversation || conversations.length === 0) {
        targetConvId = startNewConversation();
      }

      // Automatically update conversation title if it's the first user message
      const shouldUpdateTitle =
        currentConversation &&
        (currentConversation.title === 'Welcome to Amplofy AI' ||
          currentConversation.title === 'New Conversation' ||
          currentConversation.title === 'Fresh Chat');

      const derivedTitle = trimmed.length > 32 ? trimmed.substring(0, 32) + '...' : trimmed;

      // Optimistically append messages to state
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id === targetConvId) {
            return {
              ...c,
              title: shouldUpdateTitle ? derivedTitle : c.title,
              updatedAt: Date.now(),
              messages: [...c.messages, userMessage, assistantMessage],
            };
          }
          return c;
        })
      );

      setIsStreaming(true);
      const controller = new AbortController();
      abortControllerRef.current = controller;

      // Extract conversation turns for API payload
      const historyTurns = (currentConversation ? currentConversation.messages : [])
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.content }));

      historyTurns.push({ role: 'user', content: trimmed });

      let accumulatedText = '';

      await streamAIChat(
        historyTurns,
        targetConvId,
        {
          onChunk: (chunk: string) => {
            accumulatedText += chunk;
            setConversations((prev) =>
              prev.map((c) => {
                if (c.id === targetConvId) {
                  return {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId ? { ...m, content: accumulatedText } : m
                    ),
                  };
                }
                return c;
              })
            );
          },
          onSources: (sources) => {
            setConversations((prev) =>
              prev.map((c) => {
                if (c.id === targetConvId) {
                  return {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId ? { ...m, sources } : m
                    ),
                  };
                }
                return c;
              })
            );
          },
          onActions: (suggestedActions) => {
            setConversations((prev) =>
              prev.map((c) => {
                if (c.id === targetConvId) {
                  return {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId ? { ...m, suggestedActions } : m
                    ),
                  };
                }
                return c;
              })
            );
          },
          onError: (err) => {
            setConversations((prev) =>
              prev.map((c) => {
                if (c.id === targetConvId) {
                  return {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId
                        ? {
                            ...m,
                            content: `⚠️ **Connection Notice:** ${err.message || 'Unable to connect to AI provider.'}\n\nPlease try again or check network settings.`,
                            error: true,
                          }
                        : m
                    ),
                  };
                }
                return c;
              })
            );
            setIsStreaming(false);
          },
          onDone: () => {
            setIsStreaming(false);
            abortControllerRef.current = null;
          },
        },
        controller.signal
      );
    },
    [currentConversationId, currentConversation, conversations.length, isStreaming, startNewConversation]
  );

  // Regenerate last response
  const regenerateLastResponse = useCallback(async () => {
    if (!currentConversation || isStreaming) return;
    const userMessages = currentConversation.messages.filter((m) => m.role === 'user');
    if (userMessages.length === 0) return;

    const lastUserMsg = userMessages[userMessages.length - 1];

    // Remove the last assistant message
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id === currentConversationId) {
          const lastIdx = c.messages.length - 1;
          const copy = [...c.messages];
          if (copy[lastIdx]?.role === 'assistant') {
            copy.pop();
          }
          return { ...c, messages: copy };
        }
        return c;
      })
    );

    await sendMessage(lastUserMsg.content);
  }, [currentConversation, currentConversationId, isStreaming, sendMessage]);

  // Open chat and trigger a prompt
  const openWithPrompt = useCallback(
    (prompt: string) => {
      setIsOpen(true);
      setTimeout(() => {
        sendMessage(prompt);
      }, 150);
    },
    [sendMessage]
  );

  return (
    <AIContext.Provider
      value={{
        isOpen,
        setIsOpen,
        isExpanded,
        setIsExpanded,
        conversations,
        currentConversationId,
        currentConversation,
        messages,
        isStreaming,
        healthStatus,
        suggestedPrompts,
        sendMessage,
        stopGeneration,
        regenerateLastResponse,
        startNewConversation,
        switchConversation,
        deleteConversation,
        renameConversation,
        clearCurrentConversation,
        openWithPrompt,
      }}
    >
      {children}
    </AIContext.Provider>
  );
}

export function useAI(): AIContextValue {
  const context = useContext(AIContext);
  if (!context) {
    throw new Error('useAI must be used within an AIProvider');
  }
  return context;
}
