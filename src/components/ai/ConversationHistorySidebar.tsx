// ========================================================
// CONVERSATION HISTORY SIDEBAR
// Multi-chat management, search, inline renaming, and deletion
// ========================================================

import { useState } from 'react';
import { Plus, MessageSquare, Trash2, Edit2, Check, X, Search, Sparkles } from 'lucide-react';
import { useAI } from '@/context/AIContext';

interface ConversationHistorySidebarProps {
  onSelectConversation?: () => void;
  className?: string;
}

export default function ConversationHistorySidebar({
  onSelectConversation,
  className = '',
}: ConversationHistorySidebarProps) {
  const {
    conversations,
    currentConversationId,
    startNewConversation,
    switchConversation,
    deleteConversation,
    renameConversation,
  } = useAI();

  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = conversations.filter((c) =>
    c.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleStartEdit = (id: string, title: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(id);
    setEditTitle(title);
  };

  const handleSaveEdit = (id: string, e?: React.FormEvent) => {
    e?.preventDefault();
    if (editTitle.trim()) {
      renameConversation(id, editTitle.trim());
    }
    setEditingId(null);
  };

  const handleDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    deleteConversation(id);
    setConfirmDeleteId(null);
  };

  const formatTimestamp = (ts: number): string => {
    const diffHours = (Date.now() - ts) / (1000 * 60 * 60);
    if (diffHours < 1) return 'Just now';
    if (diffHours < 24) return `${Math.floor(diffHours)}h ago`;
    const days = Math.floor(diffHours / 24);
    if (days === 1) return 'Yesterday';
    return `${days}d ago`;
  };

  return (
    <div className={`flex flex-col h-full bg-slate-50 dark:bg-[#0A0F18] border-r border-slate-200 dark:border-slate-800 ${className}`}>
      {/* Header: New Chat Button */}
      <div className="p-3 border-b border-slate-200 dark:border-slate-800/80 space-y-2">
        <button
          type="button"
          onClick={() => {
            startNewConversation();
            onSelectConversation?.();
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-[#0F766E] to-teal-600 hover:from-teal-700 hover:to-teal-800 shadow-sm shadow-teal-500/20 active:scale-[0.98] transition-all cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Chat</span>
        </button>

        {/* Search Chats */}
        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversations..."
            className="w-full bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 rounded-lg pl-7 pr-3 py-1.5 text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400 outline-none focus:border-teal-500"
          />
          <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
        </div>
      </div>

      {/* Conversations List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1" data-lenis-prevent>
        {filtered.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            No conversations found.
          </div>
        ) : (
          filtered.map((conv) => {
            const isActive = conv.id === currentConversationId;
            const isEditing = editingId === conv.id;
            const isDeleting = confirmDeleteId === conv.id;

            return (
              <div
                key={conv.id}
                onClick={() => {
                  if (!isEditing && !isDeleting) {
                    switchConversation(conv.id);
                    onSelectConversation?.();
                  }
                }}
                className={`group relative flex items-center justify-between gap-2 p-2.5 rounded-xl text-xs transition-all cursor-pointer ${
                  isActive
                    ? 'bg-teal-50/80 dark:bg-teal-950/40 text-teal-900 dark:text-teal-200 border border-teal-200/80 dark:border-teal-800/60 font-medium'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                {/* Left icon & title */}
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <MessageSquare
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isActive ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400'
                    }`}
                  />

                  {isEditing ? (
                    <form onSubmit={(e) => handleSaveEdit(conv.id, e)} className="flex items-center gap-1 w-full">
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full bg-white dark:bg-slate-900 px-1.5 py-0.5 rounded text-xs border border-teal-500 outline-none text-slate-900 dark:text-white"
                        autoFocus
                        onClick={(e) => e.stopPropagation()}
                      />
                      <button
                        type="submit"
                        className="p-1 text-emerald-600 hover:text-emerald-700"
                        title="Save"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingId(null);
                        }}
                        className="p-1 text-slate-400 hover:text-slate-600"
                        title="Cancel"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </form>
                  ) : (
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs">{conv.title}</p>
                      <span className="text-[10px] text-slate-400 font-normal">
                        {formatTimestamp(conv.updatedAt)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Right actions: Edit, Delete */}
                {!isEditing && (
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    {isDeleting ? (
                      <div className="flex items-center gap-1 bg-red-50 dark:bg-red-950/60 p-0.5 rounded border border-red-200 dark:border-red-800">
                        <button
                          type="button"
                          onClick={(e) => handleDelete(conv.id, e)}
                          className="px-1.5 py-0.5 bg-red-600 text-white rounded text-[10px] font-bold"
                          title="Confirm Delete"
                        >
                          Del
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(null);
                          }}
                          className="p-0.5 text-slate-400 hover:text-slate-600"
                          title="Cancel"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={(e) => handleStartEdit(conv.id, conv.title, e)}
                          className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                          title="Rename"
                        >
                          <Edit2 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(conv.id);
                          }}
                          className="p-1 text-slate-400 hover:text-red-500 transition-colors"
                          title="Delete"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Footer Info */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800/80 text-[11px] text-slate-400 flex items-center justify-between">
        <span className="flex items-center gap-1 font-medium">
          <Sparkles className="w-3 h-3 text-amber-500" />
          <span>{conversations.length} Active {conversations.length === 1 ? 'Chat' : 'Chats'}</span>
        </span>
      </div>
    </div>
  );
}
