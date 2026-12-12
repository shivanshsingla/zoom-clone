"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AtSign,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Edit3,
  FilePlus2,
  FileText,
  HelpCircle,
  MessageSquare,
  MoreHorizontal,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  Smile,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import {
  createChatConversation,
  deleteChatMessage,
  fetchChatConversations,
  fetchChatMessages,
  fetchCurrentUser,
  sendChatMessage,
  updateChatMessage,
} from "@/lib/api";
import { getInitials } from "@/lib/meetingUtils";
import { useToast } from "@/hooks/useToast";

const EMOJI_CHOICES = [
  "👍",
  "👏",
  "😊",
  "🎉",
  "🚀",
  "✅",
  "💡",
  "❤️",
  "😂",
  "🙏",
  "📅",
  "📝",
];

function formatMessageTime(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function getDateSeparatorLabel(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msgDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((todayStart - msgDay) / (24 * 60 * 60 * 1000));
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function renderMessageWithLinks(text) {
  const parts = String(text || "").split(/(https?:\/\/[^\s]+)/g);
  return parts.map((part, idx) => {
    if (/^https?:\/\//.test(part)) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[var(--zoom-blue-primary)] underline break-all"
        >
          {part}
        </a>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function WorkplaceChat() {
  const { showToast } = useToast();
  const textareaRef = useRef(null);
  const bottomRef = useRef(null);

  const [user, setUser] = useState({
    id: 1,
    name: "Alex Morgan",
    email: "alex.morgan@example.com",
  });
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [convsLoading, setConvsLoading] = useState(true);
  const [msgsLoading, setMsgsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Sidebar & filters
  const [filterMode, setFilterMode] = useState("all"); // all | mentions | chats
  const [appsOpen, setAppsOpen] = useState(true);
  const [chatsOpen, setChatsOpen] = useState(true);
  const [starredOpen, setStarredOpen] = useState(false);
  const [sharedOpen, setSharedOpen] = useState(false);
  const [mobileShowThread, setMobileShowThread] = useState(false);

  // Header tabs & search
  const [activeTab, setActiveTab] = useState("chat"); // chat | resources
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [chatMenuOpen, setChatMenuOpen] = useState(false);
  const [headerMoreOpen, setHeaderMoreOpen] = useState(false);

  // Composer & message actions
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [formatBarOpen, setFormatBarOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editingText, setEditingText] = useState("");
  const [busyMsgId, setBusyMsgId] = useState(null);

  // Modals
  const [newThreadOpen, setNewThreadOpen] = useState(false);
  const [newThreadTitle, setNewThreadTitle] = useState("");
  const [creatingThread, setCreatingThread] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const loadConversations = useCallback(async (signal) => {
    setConvsLoading(true);
    setErrorMsg("");
    try {
      const [convRes, userRes] = await Promise.all([
        fetchChatConversations({ signal }),
        fetchCurrentUser({ signal }).catch(() => null),
      ]);
      if (signal?.aborted) return;
      if (userRes) setUser(userRes);
      const list = convRes?.items || [];
      setConversations(list);
      setActiveConvId((prev) => {
        if (prev && list.some((c) => c.id === prev)) return prev;
        return list[0]?.id ?? null;
      });
    } catch (err) {
      if (!signal?.aborted) {
        setErrorMsg(err?.message || "Unable to load Workplace Chat.");
      }
    } finally {
      if (!signal?.aborted) {
        setConvsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetchChatConversations({ signal: controller.signal }),
      fetchCurrentUser({ signal: controller.signal }).catch(() => null),
    ])
      .then(([convRes, userRes]) => {
        if (controller.signal.aborted) return;
        if (userRes) setUser(userRes);
        const list = convRes?.items || [];
        setConversations(list);
        setActiveConvId((prev) => {
          if (prev && list.some((c) => c.id === prev)) return prev;
          return list[0]?.id ?? null;
        });
        setErrorMsg("");
        setConvsLoading(false);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setErrorMsg(err?.message || "Unable to load Workplace Chat.");
          setConvsLoading(false);
        }
      });
    return () => controller.abort();
  }, []);

  const loadMessages = useCallback(async (convId, q = "", signal) => {
    if (!convId) return;
    setMsgsLoading(true);
    try {
      const res = await fetchChatMessages(convId, { query: q, signal });
      if (!signal?.aborted) {
        setMessages(res?.items || []);
        setErrorMsg("");
      }
    } catch (err) {
      if (!signal?.aborted) {
        setErrorMsg(err?.message || "Unable to load messages.");
      }
    } finally {
      if (!signal?.aborted) {
        setMsgsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!activeConvId) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      loadMessages(activeConvId, searchQuery, controller.signal);
    }, searchQuery ? 180 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [activeConvId, searchQuery, loadMessages]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || conversations[0] || null,
    [conversations, activeConvId]
  );

  const visibleConversations = useMemo(() => {
    if (filterMode === "mentions") {
      return conversations.filter((c) => c.is_starred);
    }
    return conversations;
  }, [conversations, filterMode]);

  const starredConversations = useMemo(
    () => conversations.filter((c) => c.is_starred),
    [conversations]
  );

  const starredMessages = useMemo(
    () => messages.filter((m) => m.is_starred),
    [messages]
  );

  const sharedLinks = useMemo(() => {
    const found = [];
    for (const m of messages) {
      const matches = String(m.content || "").match(/https?:\/\/[^\s]+/g);
      if (matches) {
        for (const url of matches) {
          found.push({ id: `${m.id}-${url}`, url, time: m.created_at });
        }
      }
    }
    return found;
  }, [messages]);

  const handleSend = async (e) => {
    e?.preventDefault?.();
    if (!activeConvId || !draft.trim() || sending) return;
    setSending(true);
    try {
      const created = await sendChatMessage(activeConvId, { content: draft });
      setMessages((prev) => [...prev, created]);
      setDraft("");
      setEmojiOpen(false);
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConvId
            ? {
                ...c,
                message_count: (c.message_count || 0) + 1,
                last_message_preview: created.content.replace(/\n/g, " ").slice(0, 80),
                last_message_at: created.created_at,
              }
            : c
        )
      );
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (err) {
      showToast(err?.message || "Failed to send message.", { type: "error" });
    } finally {
      setSending(false);
    }
  };

  const handleComposerKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const insertAtCursor = (snippet) => {
    const el = textareaRef.current;
    if (!el) {
      setDraft((prev) => prev + snippet);
      return;
    }
    const start = el.selectionStart ?? draft.length;
    const end = el.selectionEnd ?? draft.length;
    const next = draft.slice(0, start) + snippet + draft.slice(end);
    setDraft(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleSaveEdit = async (msgId) => {
    if (!editingText.trim() || busyMsgId) return;
    setBusyMsgId(msgId);
    try {
      const updated = await updateChatMessage(msgId, { content: editingText });
      const nextMsgs = messages.map((m) => (m.id === msgId ? updated : m));
      setMessages(nextMsgs);
      const lastMsg = nextMsgs[nextMsgs.length - 1] || null;
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConvId
            ? {
                ...c,
                last_message_preview: lastMsg
                  ? lastMsg.content.replace(/\n/g, " ").slice(0, 80)
                  : null,
              }
            : c
        )
      );
      setEditingId(null);
      setEditingText("");
      showToast("Message updated", { type: "success" });
    } catch (err) {
      showToast(err?.message || "Failed to edit message.", { type: "error" });
    } finally {
      setBusyMsgId(null);
    }
  };

  const handleToggleStar = async (msg) => {
    if (busyMsgId) return;
    setBusyMsgId(msg.id);
    try {
      const updated = await updateChatMessage(msg.id, {
        isStarred: !msg.is_starred,
      });
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? updated : m)));
    } catch (err) {
      showToast(err?.message || "Unable to update star.", { type: "error" });
    } finally {
      setBusyMsgId(null);
    }
  };

  const handleDeleteMsg = async (msgId) => {
    if (busyMsgId) return;
    setBusyMsgId(msgId);
    try {
      await deleteChatMessage(msgId);
      const remaining = messages.filter((m) => m.id !== msgId);
      setMessages(remaining);
      const lastMsg = remaining[remaining.length - 1] || null;
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConvId
            ? {
                ...c,
                message_count: Math.max(0, (c.message_count || 1) - 1),
                last_message_preview: lastMsg
                  ? lastMsg.content.replace(/\n/g, " ").slice(0, 80)
                  : null,
                last_message_at: lastMsg ? lastMsg.created_at : null,
              }
            : c
        )
      );
      showToast("Message deleted", { type: "info" });
    } catch (err) {
      showToast(err?.message || "Unable to delete message.", { type: "error" });
    } finally {
      setBusyMsgId(null);
    }
  };

  const handleCreateThread = async (e) => {
    e.preventDefault();
    if (!newThreadTitle.trim() || creatingThread) return;
    setCreatingThread(true);
    try {
      const created = await createChatConversation({
        title: newThreadTitle.trim(),
        isStarred: false,
      });
      setConversations((prev) => [...prev, created]);
      setActiveConvId(created.id);
      setMobileShowThread(true);
      setNewThreadTitle("");
      setNewThreadOpen(false);
      showToast(`Created note thread "${created.title}"`, { type: "success" });
    } catch (err) {
      showToast(err?.message || "Unable to create thread.", { type: "error" });
    } finally {
      setCreatingThread(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col bg-[var(--bg-rail)] p-0 md:pb-2 md:pr-2">
      <div className="flex h-[calc(100vh-116px)] min-h-[520px] w-full overflow-hidden bg-white md:h-[calc(100vh-100px)] md:rounded-[12px] md:border md:border-[#e6e9ed]">
        {/* Left Chat Sidebar */}
        <aside
          aria-label="Chat sidebar"
          className={`${
            mobileShowThread ? "hidden md:flex" : "flex"
          } w-full shrink-0 flex-col border-r border-[#e6e9ed] bg-white md:w-[272px]`}
        >
          {/* Sidebar Header: Chat v, Gear, Blue + */}
          <div className="flex items-center justify-between px-4 pb-2.5 pt-3.5">
            <div className="relative">
              <button
                type="button"
                onClick={() => setChatMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1 text-[16px] font-semibold text-[var(--text-primary)] hover:text-[var(--zoom-blue-primary)]"
              >
                <span>Chat</span>
                <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              </button>
              {chatMenuOpen && (
                <div className="absolute left-0 top-8 z-30 w-[190px] rounded-[10px] border border-[var(--border-default)] bg-white p-1.5 text-[12px] shadow-[var(--shadow-modal)]">
                  <button
                    type="button"
                    onClick={() => {
                      setFilterMode("all");
                      setChatMenuOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[var(--bg-surface-subtle)]"
                  >
                    <span>All messages</span>
                    {filterMode === "all" && <Check className="h-3.5 w-3.5 text-[var(--zoom-blue-primary)]" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setChatMenuOpen(false);
                      loadConversations();
                    }}
                    className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[var(--bg-surface-subtle)]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Refresh chats</span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                title="Chat settings"
                aria-label="Chat settings"
                className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]"
              >
                <Settings className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setNewThreadOpen(true)}
                title="New personal note thread"
                aria-label="New chat thread"
                className="flex h-[28px] w-[28px] items-center justify-center rounded-full bg-[var(--zoom-blue-brand)] text-white shadow-xs transition-colors hover:bg-[var(--zoom-blue-hover)]"
              >
                <Plus className="h-4 w-4" strokeWidth={2.3} />
              </button>
            </div>
          </div>

          {/* Filter Pills Row: All, @, Chats, ... */}
          <div className="flex items-center gap-2 px-4 pb-3">
            <button
              type="button"
              onClick={() => setFilterMode("all")}
              className={`h-[26px] rounded-full border px-3 text-[12px] font-medium transition-colors ${
                filterMode === "all"
                  ? "border-[#9ec5fe] bg-[#e8f2fd] text-[var(--zoom-blue-primary)]"
                  : "border-[#e6e9ed] bg-white text-[var(--text-body)] hover:bg-[var(--bg-surface-subtle)]"
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilterMode("mentions")}
              aria-label="Mentions and starred filter"
              title="Starred items"
              className={`flex h-[26px] items-center justify-center rounded-full border px-2.5 text-[12px] transition-colors ${
                filterMode === "mentions"
                  ? "border-[#9ec5fe] bg-[#e8f2fd] text-[var(--zoom-blue-primary)]"
                  : "border-[#e6e9ed] bg-white text-[var(--text-body)] hover:bg-[var(--bg-surface-subtle)]"
              }`}
            >
              <AtSign className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setFilterMode("chats")}
              aria-label="Chats filter"
              title="Personal chats"
              className={`flex h-[26px] items-center justify-center rounded-full border px-2.5 text-[12px] transition-colors ${
                filterMode === "chats"
                  ? "border-[#9ec5fe] bg-[#e8f2fd] text-[var(--zoom-blue-primary)]"
                  : "border-[#e6e9ed] bg-white text-[var(--text-body)] hover:bg-[var(--bg-surface-subtle)]"
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                showToast("Advanced chat filters (Unread / Muted) are placeholders in this demo.", {
                  type: "info",
                })
              }
              aria-label="More filter options"
              className="flex h-[26px] items-center justify-center rounded-full border border-[#e6e9ed] bg-white px-2.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)]"
            >
              <MoreHorizontal className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Expandable Sidebar Sections */}
          <div className="flex-1 space-y-1 overflow-y-auto px-2 pb-3 text-[13px]">
            {/* Apps */}
            <div>
              <button
                type="button"
                onClick={() => setAppsOpen((v) => !v)}
                className="flex w-full items-center gap-1.5 rounded-[8px] px-2 py-1.5 text-left text-[var(--text-body)] hover:bg-[var(--bg-surface-subtle)]"
              >
                {appsOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                )}
                <span>Apps</span>
              </button>
              {appsOpen && (
                <div className="ml-5 mr-2 mt-0.5 rounded-[8px] px-2 py-1.5 text-[11px] text-[var(--text-subtle)]">
                  External bot integrations are unavailable in this local prototype.
                </div>
              )}
            </div>

            {/* Chats & Channels */}
            <div>
              <button
                type="button"
                onClick={() => setChatsOpen((v) => !v)}
                className="flex w-full items-center gap-1.5 rounded-[8px] px-2 py-1.5 text-left text-[var(--text-body)] hover:bg-[var(--bg-surface-subtle)]"
              >
                {chatsOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                )}
                <span>Chats &amp; Channels</span>
              </button>

              {chatsOpen && (
                <div className="mt-1 space-y-0.5 pl-2">
                  {convsLoading ? (
                    <div className="px-2 py-2 text-[12px] text-[var(--text-muted)]">
                      Loading conversations...
                    </div>
                  ) : visibleConversations.length === 0 ? (
                    <div className="px-2 py-2 text-[12px] text-[var(--text-subtle)]">
                      No matching conversations.
                    </div>
                  ) : (
                    visibleConversations.map((conv) => {
                      const isSelected = activeConversation?.id === conv.id;
                      return (
                        <button
                          key={conv.id}
                          type="button"
                          onClick={() => {
                            setActiveConvId(conv.id);
                            setMobileShowThread(true);
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-[8px] px-2.5 py-2 text-left transition-colors ${
                            isSelected
                              ? "bg-[#e8f2fd] text-[var(--text-primary)]"
                              : "text-[var(--text-body)] hover:bg-[var(--bg-surface-subtle)]"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="relative flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full bg-[#e05252] text-[10px] font-semibold text-white">
                              {conv.kind === "self" ? getInitials(user?.name) : "#"}
                              {conv.kind === "self" && (
                                <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-white bg-[#23a55a]" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-[13px] font-medium">
                                {conv.title}
                              </div>
                              {conv.last_message_preview && (
                                <div className="truncate text-[11px] text-[var(--text-muted)]">
                                  {conv.last_message_preview}
                                </div>
                              )}
                            </div>
                          </div>
                          {conv.message_count > 0 && (
                            <span className="shrink-0 rounded-full bg-[var(--bg-surface-subtle)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                              {conv.message_count}
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {/* Starred */}
            <div>
              <button
                type="button"
                onClick={() => setStarredOpen((v) => !v)}
                className="flex w-full items-center gap-1.5 rounded-[8px] px-2 py-1.5 text-left text-[var(--text-body)] hover:bg-[var(--bg-surface-subtle)]"
              >
                {starredOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                )}
                <span>Starred</span>
              </button>
              {starredOpen && (
                <div className="ml-5 mr-2 mt-0.5 space-y-1 px-2 py-1 text-[12px] text-[var(--text-muted)]">
                  {starredConversations.length === 0 && starredMessages.length === 0 ? (
                    <span className="text-[11px] text-[var(--text-subtle)]">
                      No starred messages yet. Hover any message to star it.
                    </span>
                  ) : (
                    <>
                      {starredConversations.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setActiveConvId(c.id);
                            setMobileShowThread(true);
                          }}
                          className="block w-full truncate rounded px-1.5 py-1 text-left text-[var(--text-body)] hover:bg-[var(--bg-surface-subtle)]"
                        >
                          ★ {c.title}
                        </button>
                      ))}
                      {starredMessages.map((m) => (
                        <div
                          key={m.id}
                          className="truncate rounded bg-[var(--bg-surface-subtle)] px-2 py-1 text-[11px] text-[var(--text-body)]"
                        >
                          ★ {m.content}
                        </div>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Shared spaces (subtle shaded row matching Screenshot 3) */}
            <div>
              <div className="flex items-center justify-between rounded-[8px] bg-[#eff1f3] px-2 py-1.5 text-[var(--text-body)]">
                <button
                  type="button"
                  onClick={() => setSharedOpen((v) => !v)}
                  className="flex flex-1 items-center gap-1.5 text-left"
                >
                  {sharedOpen ? (
                    <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  )}
                  <span>Shared spaces</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    showToast("Shared spaces are placeholders in this single-user demo workspace.", {
                      type: "info",
                    })
                  }
                  aria-label="Shared spaces options"
                  className="rounded p-0.5 text-[var(--text-muted)] hover:bg-black/5"
                >
                  <MoreHorizontal className="h-3.5 w-3.5" />
                </button>
              </div>
              {sharedOpen && (
                <div className="ml-5 mr-2 mt-1 rounded-[8px] px-2 py-1 text-[11px] text-[var(--text-subtle)]">
                  Multi-user shared channels require full organization auth (outside demo scope).
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Main Conversation Panel */}
        <section
          aria-label="Conversation panel"
          className={`${
            mobileShowThread ? "flex" : "hidden md:flex"
          } min-w-0 flex-1 flex-col bg-white`}
        >
          {/* Conversation Top Header */}
          <div className="flex items-center justify-between px-5 pb-1.5 pt-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileShowThread(false)}
                className="rounded p-1 text-[var(--zoom-blue-primary)] md:hidden"
                aria-label="Back to chat list"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <span className="relative flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-[#e05252] text-[11px] font-semibold text-white">
                {activeConversation?.kind === "note" ? "#" : getInitials(user?.name)}
                <span
                  className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#23a55a]"
                  aria-label="Online"
                />
              </span>

              <div className="min-w-0">
                <h1 className="truncate text-[15px] font-semibold text-[var(--text-primary)]">
                  {activeConversation?.title || `${user?.name || "Alex Morgan"} (You)`}
                </h1>
              </div>

              <span className="hidden rounded-full bg-[var(--bg-surface-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)] sm:inline-block">
                Demo Workspace · SQLite
              </span>
            </div>

            <div className="relative flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSearchOpen((v) => !v)}
                aria-label="Search messages in conversation"
                title="Search messages"
                className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                  searchOpen
                    ? "bg-[#e8f2fd] text-[var(--zoom-blue-primary)]"
                    : "text-[var(--text-body)] hover:bg-[var(--bg-surface-subtle)]"
                }`}
              >
                <Search className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setHeaderMoreOpen((v) => !v)}
                aria-label="Conversation options"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-body)] hover:bg-[var(--bg-surface-subtle)]"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>

              {headerMoreOpen && (
                <div className="absolute right-0 top-9 z-30 w-[195px] rounded-[10px] border border-[var(--border-default)] bg-white p-1.5 text-[12px] shadow-[var(--shadow-modal)]">
                  <button
                    type="button"
                    onClick={() => {
                      setHeaderMoreOpen(false);
                      loadMessages(activeConvId, searchQuery);
                    }}
                    className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[var(--bg-surface-subtle)]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Reload history</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHeaderMoreOpen(false);
                      setSearchOpen(true);
                    }}
                    className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[var(--bg-surface-subtle)]"
                  >
                    <Search className="h-3.5 w-3.5" />
                    <span>Find in chat</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Sub-navigation Tabs: Chat, Resources, Add Canvas, + */}
          <div className="flex items-center gap-5 border-b border-[#e6e9ed] px-5 text-[13px]">
            <button
              type="button"
              onClick={() => setActiveTab("chat")}
              className={`inline-flex items-center gap-1.5 border-b-2 pb-2 pt-1 font-medium transition-colors ${
                activeTab === "chat"
                  ? "border-[var(--zoom-blue-primary)] text-[var(--zoom-blue-primary)]"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>Chat</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("resources")}
              className={`inline-flex items-center gap-1.5 border-b-2 pb-2 pt-1 font-medium transition-colors ${
                activeTab === "resources"
                  ? "border-[var(--zoom-blue-primary)] text-[var(--zoom-blue-primary)]"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Resources</span>
            </button>

            <button
              type="button"
              onClick={() =>
                showToast("Zoom Canvas is a placeholder — collaborative docs are outside assignment scope.", {
                  type: "info",
                })
              }
              className="inline-flex items-center gap-1.5 border-b-2 border-transparent pb-2 pt-1 font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span>Add Canvas</span>
            </button>

            <button
              type="button"
              onClick={() =>
                showToast("Custom channel tabs are unavailable in this demo workspace.", {
                  type: "info",
                })
              }
              aria-label="Add tab placeholder"
              className="border-b-2 border-transparent pb-2 pt-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Search Input Strip */}
          {searchOpen && activeTab === "chat" && (
            <div className="flex items-center gap-2 border-b border-[#eef0f3] bg-[#fafcff] px-5 py-2">
              <Search className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search persisted messages in this conversation..."
                className="flex-1 bg-transparent text-[13px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-subtle)]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="text-[12px] font-medium text-[var(--zoom-blue-primary)] hover:underline"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  setSearchQuery("");
                }}
                aria-label="Close search"
                className="rounded p-0.5 text-[var(--text-muted)] hover:bg-black/5"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {activeTab === "resources" ? (
            <div className="flex-1 overflow-y-auto p-6">
              <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                Shared Links &amp; Resources
              </h2>
              <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                Links shared inside messages appear automatically below. Binary file uploads are not supported in this local demo.
              </p>
              {sharedLinks.length === 0 ? (
                <div className="mt-6 rounded-[10px] border border-dashed border-[#d0d5dd] p-8 text-center text-[13px] text-[var(--text-subtle)]">
                  No links shared in this conversation yet. Paste an invitation link in Chat to see it listed here.
                </div>
              ) : (
                <div className="mt-4 space-y-2">
                  {sharedLinks.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-[8px] border border-[var(--border-default)] px-3.5 py-2.5 text-[13px]"
                    >
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="truncate font-medium text-[var(--zoom-blue-primary)] hover:underline"
                      >
                        {item.url}
                      </a>
                      <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                        {formatMessageTime(item.time)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Center Info Strip matching Zoom Chat divider */}
              <div className="flex items-center gap-3 px-6 pt-3 pb-1 text-[12px] text-[var(--text-muted)]">
                <div className="h-[1px] flex-1 bg-[#eceff2]" />
                <span className="inline-flex items-center gap-1.5">
                  <span>Messages persist in SQLite for your demo workspace</span>
                  <button
                    type="button"
                    onClick={() =>
                      showToast("Self-chat notes & messages are saved locally in the FastAPI SQLite database.", {
                        type: "info",
                      })
                    }
                    aria-label="Persistence information"
                    className="text-[var(--text-subtle)] hover:text-[var(--text-primary)]"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                  </button>
                </span>
                <div className="h-[1px] flex-1 bg-[#eceff2]" />
              </div>

              {/* Scrollable Message History Area */}
              <div className="flex-1 overflow-y-auto px-6 py-3">
                {errorMsg ? (
                  <div className="my-8 flex flex-col items-center justify-center text-center">
                    <AlertCircle className="h-6 w-6 text-[#d9383a]" />
                    <p className="mt-2 text-[13px] font-medium text-[var(--text-primary)]">
                      {errorMsg}
                    </p>
                    <button
                      type="button"
                      onClick={() => loadConversations()}
                      className="mt-3 rounded-[8px] bg-[var(--zoom-blue-tint-btn)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--zoom-blue-primary)]"
                    >
                      Retry
                    </button>
                  </div>
                ) : msgsLoading ? (
                  <div className="flex h-full items-center justify-center text-[13px] text-[var(--text-muted)]">
                    <RefreshCw className="mr-2 h-4 w-4 animate-spin text-[var(--zoom-blue-primary)]" />
                    Loading messages...
                  </div>
                ) : messages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-center">
                    <p className="text-[13px] font-medium text-[var(--text-muted)]">
                      {searchQuery
                        ? `No messages matching "${searchQuery}"`
                        : "Start writing in your demo workspace"}
                    </p>
                    {!searchQuery && (
                      <p className="mt-1 max-w-[340px] text-[12px] text-[var(--text-subtle)]">
                        Press Enter to send, Shift + Enter for a new line. Your notes and links stay saved after refreshing.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {messages.map((msg, idx) => {
                      const prevDateLabel =
                        idx > 0 ? getDateSeparatorLabel(messages[idx - 1].created_at) : "";
                      const currDateLabel = getDateSeparatorLabel(msg.created_at);
                      const showDateSeparator = currDateLabel !== prevDateLabel;
                      const isEditing = editingId === msg.id;

                      return (
                        <div key={msg.id}>
                          {showDateSeparator && (
                            <div className="my-3 flex items-center gap-3 text-[11px] font-medium text-[var(--text-muted)]">
                              <div className="h-[1px] flex-1 bg-[#eef0f3]" />
                              <span>{currDateLabel}</span>
                              <div className="h-[1px] flex-1 bg-[#eef0f3]" />
                            </div>
                          )}

                          <div className="group relative flex items-start gap-3 rounded-[10px] px-2.5 py-2 transition-colors hover:bg-[#fafcff]">
                            <span className="mt-0.5 flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-full bg-[#e05252] text-[11px] font-semibold text-white">
                              {getInitials(msg.sender_name)}
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                                  {msg.sender_name}
                                </span>
                                <span className="text-[11px] text-[var(--text-subtle)]">
                                  {formatMessageTime(msg.created_at)}
                                </span>
                                {msg.is_edited && (
                                  <span className="text-[11px] text-[var(--text-subtle)]">
                                    (edited)
                                  </span>
                                )}
                                {msg.is_starred && (
                                  <Star className="h-3 w-3 fill-[#f59e0b] text-[#f59e0b]" />
                                )}
                              </div>

                              {isEditing ? (
                                <div className="mt-1.5 space-y-2">
                                  <textarea
                                    rows={2}
                                    value={editingText}
                                    onChange={(e) => setEditingText(e.target.value)}
                                    className="w-full rounded-[8px] border border-[var(--zoom-blue-brand)] p-2 text-[13px] text-[var(--text-body)] outline-none"
                                  />
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      disabled={!editingText.trim() || busyMsgId === msg.id}
                                      onClick={() => handleSaveEdit(msg.id)}
                                      className="rounded-[6px] bg-[var(--zoom-blue-primary)] px-3 py-1 text-[12px] font-semibold text-white hover:bg-[var(--zoom-blue-hover)] disabled:opacity-60"
                                    >
                                      Save
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingId(null);
                                        setEditingText("");
                                      }}
                                      className="rounded-[6px] bg-[var(--bg-surface-subtle)] px-3 py-1 text-[12px] font-medium text-[var(--text-body)]"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <p className="mt-0.5 whitespace-pre-wrap break-words text-[13px] leading-[1.45] text-[var(--text-body)]">
                                  {renderMessageWithLinks(msg.content)}
                                </p>
                              )}
                            </div>

                            {/* Hover Actions (Star, Edit, Delete) */}
                            {!isEditing && (
                              <div className="flex shrink-0 items-center gap-0.5 rounded-[8px] border border-[var(--border-default)] bg-white px-1 py-0.5 opacity-100 shadow-xs transition-opacity md:opacity-0 md:group-hover:opacity-100">
                                <button
                                  type="button"
                                  disabled={busyMsgId === msg.id}
                                  onClick={() => handleToggleStar(msg)}
                                  title={msg.is_starred ? "Unstar message" : "Star message"}
                                  aria-label={msg.is_starred ? "Unstar message" : "Star message"}
                                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] hover:text-[#f59e0b]"
                                >
                                  <Star
                                    className={`h-3.5 w-3.5 ${
                                      msg.is_starred ? "fill-[#f59e0b] text-[#f59e0b]" : ""
                                    }`}
                                  />
                                </button>
                                <button
                                  type="button"
                                  disabled={busyMsgId === msg.id}
                                  onClick={() => {
                                    setEditingId(msg.id);
                                    setEditingText(msg.content);
                                  }}
                                  title="Edit message"
                                  aria-label="Edit message"
                                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={busyMsgId === msg.id}
                                  onClick={() => handleDeleteMsg(msg.id)}
                                  title="Delete message"
                                  aria-label="Delete message"
                                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[#fdecec] hover:text-[#b42318]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    <div ref={bottomRef} />
                  </div>
                )}
              </div>

              {/* Message Composer matching Zoom reference */}
              <form
                onSubmit={handleSend}
                className="relative mx-5 mb-4 mt-1 rounded-[12px] border border-[#d8dde3] bg-white px-3.5 pb-2 pt-2.5 transition-colors focus-within:border-[var(--zoom-blue-brand)]"
              >
                {formatBarOpen && (
                  <div className="mb-2 flex items-center gap-1.5 border-b border-[#eef0f3] pb-1.5 text-[11px] text-[var(--text-muted)]">
                    <button
                      type="button"
                      onClick={() => insertAtCursor("**bold**")}
                      className="rounded px-2 py-0.5 font-bold hover:bg-[var(--bg-surface-subtle)]"
                    >
                      B
                    </button>
                    <button
                      type="button"
                      onClick={() => insertAtCursor("_italic_")}
                      className="rounded px-2 py-0.5 italic hover:bg-[var(--bg-surface-subtle)]"
                    >
                      I
                    </button>
                    <button
                      type="button"
                      onClick={() => insertAtCursor("• ")}
                      className="rounded px-2 py-0.5 hover:bg-[var(--bg-surface-subtle)]"
                    >
                      Bullet
                    </button>
                    <span className="ml-auto text-[10px] text-[var(--text-subtle)]">
                      Enter to send · Shift+Enter for new line
                    </span>
                  </div>
                )}

                <textarea
                  ref={textareaRef}
                  rows={2}
                  maxLength={4000}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  placeholder="Write a message or type / for more"
                  aria-label="Message input"
                  className="max-h-[140px] w-full resize-none bg-transparent text-[13px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-subtle)]"
                />

                {emojiOpen && (
                  <div className="absolute bottom-12 left-3 z-30 flex flex-wrap gap-1 rounded-[10px] border border-[var(--border-default)] bg-white p-2 shadow-[var(--shadow-modal)]">
                    {EMOJI_CHOICES.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => {
                          insertAtCursor(em);
                          setEmojiOpen(false);
                        }}
                        className="rounded p-1 text-[18px] transition-transform hover:scale-115 hover:bg-[var(--bg-surface-subtle)]"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                )}

                <div className="mt-1 flex items-center justify-between">
                  <div className="flex items-center gap-1 text-[#4b5563]">
                    <button
                      type="button"
                      onClick={() =>
                        insertAtCursor(`${typeof window !== "undefined" ? window.location.origin : ""}/meetings`)
                      }
                      title="Insert Calendar link"
                      aria-label="Insert quick link"
                      className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-[var(--bg-surface-subtle)]"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormatBarOpen((v) => !v)}
                      title="Text formatting"
                      aria-label="Text formatting"
                      className={`flex h-7 w-7 items-center justify-center rounded-md text-[13px] font-semibold ${
                        formatBarOpen
                          ? "bg-[#e8f2fd] text-[var(--zoom-blue-primary)]"
                          : "hover:bg-[var(--bg-surface-subtle)]"
                      }`}
                    >
                      Aa
                    </button>
                    <button
                      type="button"
                      onClick={() => setEmojiOpen((v) => !v)}
                      title="Insert emoji"
                      aria-label="Emoji picker"
                      className={`flex h-7 w-7 items-center justify-center rounded-md ${
                        emojiOpen
                          ? "bg-[#e8f2fd] text-[var(--zoom-blue-primary)]"
                          : "hover:bg-[var(--bg-surface-subtle)]"
                      }`}
                    >
                      <Smile className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        showToast("File attachments are unavailable in this local prototype.", {
                          type: "info",
                        })
                      }
                      title="Attach file (placeholder)"
                      aria-label="Attachment placeholder"
                      className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-[var(--bg-surface-subtle)]"
                    >
                      <Paperclip className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        showToast("Code snippet / Canvas card composer is a placeholder.", {
                          type: "info",
                        })
                      }
                      title="Additional actions (placeholder)"
                      aria-label="Additional actions placeholder"
                      className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-[var(--bg-surface-subtle)]"
                    >
                      <FilePlus2 className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Send Split Pill matching Zoom reference */}
                  <div
                    className={`flex items-center overflow-hidden rounded-full transition-colors ${
                      draft.trim() && !sending
                        ? "bg-[var(--zoom-blue-primary)] text-white"
                        : "bg-[#eff1f3] text-[#9ca3af]"
                    }`}
                  >
                    <button
                      type="submit"
                      disabled={!draft.trim() || sending}
                      aria-label="Send message"
                      className="flex h-[28px] items-center justify-center px-3 disabled:cursor-not-allowed"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </button>
                    <span
                      className={`h-4 w-[1px] ${
                        draft.trim() && !sending ? "bg-white/30" : "bg-[#d5d9df]"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        showToast("Press Enter to send immediately or Shift+Enter for multiline messages.", {
                          type: "info",
                        })
                      }
                      aria-label="Send options"
                      className="flex h-[28px] items-center justify-center px-2"
                    >
                      <ChevronDown className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </form>
            </>
          )}
        </section>
      </div>

      {/* New Personal Note Thread Modal */}
      <Modal
        isOpen={newThreadOpen}
        onClose={() => setNewThreadOpen(false)}
        title="New Personal Note Thread"
        maxWidth="max-w-[420px]"
      >
        <form onSubmit={handleCreateThread} className="space-y-4">
          <div>
            <label
              htmlFor="new-chat-title"
              className="block text-[13px] font-medium text-[var(--text-body)]"
            >
              Thread Name
            </label>
            <input
              id="new-chat-title"
              type="text"
              required
              autoFocus
              maxLength={120}
              value={newThreadTitle}
              onChange={(e) => setNewThreadTitle(e.target.value)}
              placeholder="e.g., Q3 Action Items or Meeting Links"
              className="mt-1.5 h-[38px] w-full rounded-[8px] border border-[var(--border-input)] px-3 text-[13px] outline-none focus:border-[var(--zoom-blue-brand)]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNewThreadOpen(false)}
              className="h-[34px] rounded-[8px] bg-[var(--zoom-blue-tint-btn)] px-3.5 text-[13px] font-semibold text-[var(--zoom-blue-primary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!newThreadTitle.trim() || creatingThread}
              className="h-[34px] rounded-[8px] bg-[var(--zoom-blue-primary)] px-4 text-[13px] font-semibold text-white hover:bg-[var(--zoom-blue-hover)] disabled:opacity-60"
            >
              {creatingThread ? "Creating..." : "Create"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Honest Chat Settings Modal */}
      <Modal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Workplace Chat Settings"
        maxWidth="max-w-[420px]"
      >
        <div className="space-y-3 text-[13px] text-[var(--text-body)]">
          <p>
            This demo Workplace Chat workspace runs for default user <strong>{user?.name || "Alex Morgan"}</strong> with SQLite persistence.
          </p>
          <p className="text-[var(--text-muted)]">
            Enterprise features such as multi-org team channels, Canvas documents, and binary file uploads are placeholders in this assignment prototype.
          </p>
          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="h-[34px] rounded-[8px] bg-[var(--zoom-blue-primary)] px-4 text-[13px] font-semibold text-white"
            >
              Done
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
