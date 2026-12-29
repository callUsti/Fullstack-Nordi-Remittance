// ============================================================================
// MESSAGES WORKSPACE — Full-page live chat inbox for Admin & Customers
// Supports: threads, unread badges, presence, typing/recording, voice notes,
// resumable uploads (%), edit/unsend/delete messages, and WebRTC audio calls
// ============================================================================

import React, { useCallback, useEffect, useMemo, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  FileText,
  MessageSquarePlus,
  Mic,
  MicOff,
  Paperclip,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  Search,
  Send,
  Square,
  X,
} from "lucide-react";
import { useAuthStore } from "@store/auth.store";
import { TokenManager } from "@core/api/client";
import { connectSocket } from "@core/socket/socket.client";
import {
  supportRepository,
  type ChatAttachment,
  type SupportTicketDto,
} from "@core/api/repositories/support.repository";
import {
  SUPPORT_QUERY_KEYS,
  useCreateTicketMutation,
  useMarkTicketReadMutation,
  useSupportTicketsQuery,
} from "@hooks/queries/useSupport";
import { useSupportChatStore } from "@store/supportChat.store";
import { useResumableUpload } from "@hooks/useResumableUpload";
import { useAdminCustomerCall } from "@hooks/useAdminCustomerCall";
import { UploadProgressList } from "./UploadProgressList";
import { ChatMessageBubble } from "./ChatMessageBubble";

export const MessagesWorkspace: React.FC<{ mode: "admin" | "customer" }> = ({ mode }) => {
  const isAdmin = mode === "admin";
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const accessToken = TokenManager.getAccessToken();

  const ticketsQuery = useSupportTicketsQuery(Boolean(accessToken));
  const markReadMutation = useMarkTicketReadMutation();
  const createTicketMutation = useCreateTicketMutation();

  const onlineUserMap = useSupportChatStore((s) => s.onlineUserMap);
  const activityByTicket = useSupportChatStore((s) => s.activityByTicket);
  const setOnlineSnapshot = useSupportChatStore((s) => s.setOnlineSnapshot);
  const setUserOnline = useSupportChatStore((s) => s.setUserOnline);
  const setTicketActivity = useSupportChatStore((s) => s.setTicketActivity);

  const ws = useSupportChatStore((s) => s.workspace);
  const setWorkspace = useSupportChatStore((s) => s.setWorkspace);

  const onlineUserIds = useMemo(
    () => new Set(Object.keys(onlineUserMap).filter((k) => onlineUserMap[k])),
    [onlineUserMap],
  );

  const setPendingAttachments = useCallback(
    (updater: ChatAttachment[] | ((prev: ChatAttachment[]) => ChatAttachment[])) =>
      setWorkspace((prev) => ({
        pendingAttachments: typeof updater === "function" ? updater(prev.pendingAttachments) : updater,
      })),
    [setWorkspace],
  );

  const {
    uploadItems,
    isUploading: uploading,
    startUpload,
    cancelUpload,
    resumeUpload,
    dismissUpload,
  } = useResumableUpload({
    onCompleted: (att) => setPendingAttachments((prev) => [...prev, att]),
  });

  const {
    callState,
    muted,
    incomingCall,
    callError,
    remoteAudioRef,
    startCall,
    toggleMute,
    acceptIncomingCall,
    dropCall,
  } = useAdminCustomerCall({ accessToken, isAdmin });

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const typingStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activityExpireRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const tickets: SupportTicketDto[] = useMemo(
    () => ticketsQuery.data?.items ?? [],
    [ticketsQuery.data],
  );

  const filteredTickets = useMemo(() => {
    const q = ws.search.trim().toLowerCase();
    if (!q) return tickets;
    return tickets.filter((t) => {
      const name = t.user?.fullName?.toLowerCase() ?? "";
      const email = t.user?.email?.toLowerCase() ?? "";
      return (
        name.includes(q) ||
        email.includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.ticketNumber.toLowerCase().includes(q)
      );
    });
  }, [tickets, ws.search]);

  const activeTicket = useMemo(() => {
    if (ws.creatingNew) return null;
    return tickets.find((t) => t.id === ws.selectedTicketId) ?? filteredTickets[0] ?? null;
  }, [tickets, ws.selectedTicketId, filteredTickets, ws.creatingNew]);

  useEffect(() => {
    if (!ws.selectedTicketId && filteredTickets[0] && !ws.creatingNew) {
      setWorkspace({ selectedTicketId: filteredTickets[0].id });
    }
  }, [filteredTickets, ws.selectedTicketId, ws.creatingNew, setWorkspace]);

  // Mark active ticket read when opened or new messages arrive
  useEffect(() => {
    if (activeTicket && activeTicket.unreadCount > 0) {
      markReadMutation.mutate(activeTicket.id);
    }
  }, [activeTicket?.id, activeTicket?.messages.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-scroll to bottom
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeTicket?.id, activeTicket?.messages.length]);

  // Recording timer
  useEffect(() => {
    if (!ws.recording) return;
    const t = setInterval(() => {
      setWorkspace((prev) => ({ recordSeconds: prev.recordSeconds + 1 }));
    }, 1000);
    return () => clearInterval(t);
  }, [ws.recording, setWorkspace]);

  // Real-time socket subscriptions
  useEffect(() => {
    if (!accessToken) return;
    let socket;
    try {
      socket = connectSocket(accessToken);
    } catch {
      return;
    }

    const invalidate = () => {
      void queryClient.invalidateQueries({ queryKey: SUPPORT_QUERY_KEYS.tickets });
      void queryClient.invalidateQueries({ queryKey: SUPPORT_QUERY_KEYS.unreadCount });
    };

    const onPresenceSnapshot = (p: { onlineUserIds?: string[] }) => {
      setOnlineSnapshot(p.onlineUserIds ?? []);
    };
    const onPresenceUpdate = (p: { userId?: string; online?: boolean }) => {
      if (p.userId) setUserOnline(p.userId, Boolean(p.online));
    };
    const onChatActivity = (p: {
      ticketId?: string;
      senderRole?: string;
      activity?: "idle" | "typing" | "recording";
    }) => {
      if (!p.ticketId) return;
      if (isAdmin && p.senderRole === "admin") return;
      if (!isAdmin && p.senderRole === "user") return;
      if (activityExpireRef.current[p.ticketId]) clearTimeout(activityExpireRef.current[p.ticketId]);
      if (!p.activity || p.activity === "idle") {
        setTicketActivity(p.ticketId, undefined);
        return;
      }
      setTicketActivity(p.ticketId, p.activity);
      activityExpireRef.current[p.ticketId] = setTimeout(() => {
        setTicketActivity(p.ticketId!, undefined);
      }, 4000);
    };

    socket.on("chat:message", invalidate);
    socket.on("chat:message:updated", invalidate);
    socket.on("chat:message:deleted", invalidate);
    socket.on("chat:read", invalidate);
    socket.on("presence:snapshot", onPresenceSnapshot);
    socket.on("presence:update", onPresenceUpdate);
    socket.on("chat:activity", onChatActivity);
    socket.emit("presence:request");

    return () => {
      socket.off("chat:message", invalidate);
      socket.off("chat:message:updated", invalidate);
      socket.off("chat:message:deleted", invalidate);
      socket.off("chat:read", invalidate);
      socket.off("presence:snapshot", onPresenceSnapshot);
      socket.off("presence:update", onPresenceUpdate);
      socket.off("chat:activity", onChatActivity);
    };
  }, [accessToken, isAdmin, queryClient, setOnlineSnapshot, setTicketActivity, setUserOnline]);

  const emitActivity = (activity: "idle" | "typing" | "recording") => {
    if (!accessToken || !activeTicket) return;
    try {
      const socket = connectSocket(accessToken);
      socket.emit("chat:activity", {
        ticketId: activeTicket.id,
        targetUserId: activeTicket.userId,
        activity,
      });
    } catch {
      // ignore
    }
  };

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    setWorkspace({ error: null });
    for (const file of files) {
      startUpload(file, { isVoice: file.type.startsWith("audio/"), isGuest: false });
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const toggleVoiceRecording = async () => {
    setWorkspace({ error: null });
    if (ws.recording) {
      recorderRef.current?.stop();
      setWorkspace({ recording: false });
      emitActivity("idle");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        emitActivity("idle");
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const voiceFile = new File([blob], `voice-note-${Date.now()}.webm`, {
          type: blob.type || "audio/webm",
        });
        startUpload(voiceFile, { isVoice: true, isGuest: false });
        setWorkspace({ recordSeconds: 0 });
      };
      recorderRef.current = recorder;
      setWorkspace({ recordSeconds: 0, recording: true });
      recorder.start();
      emitActivity("recording");
    } catch {
      setWorkspace({ error: "Microphone access denied or unavailable." });
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = ws.replyText.trim();
    if (!trimmed && ws.pendingAttachments.length === 0) return;
    setWorkspace({ sending: true, error: null });

    try {
      if (ws.creatingNew || !activeTicket) {
        const created = await createTicketMutation.mutateAsync({
          subject: ws.newSubject.trim() || "Live Support Inquiry",
          message: trimmed || "Sent media attachment(s).",
          attachments: ws.pendingAttachments,
        });
        setWorkspace({
          creatingNew: false,
          newSubject: "",
          selectedTicketId: created.id,
          mobileView: "chat",
          replyText: "",
          pendingAttachments: [],
        });
      } else {
        await supportRepository.replyTicket(activeTicket.id, {
          message: trimmed || "Sent media attachment(s).",
          attachments: ws.pendingAttachments,
        });
        setWorkspace({ replyText: "", pendingAttachments: [] });
        emitActivity("idle");
        void queryClient.invalidateQueries({ queryKey: SUPPORT_QUERY_KEYS.tickets });
      }
    } catch (err) {
      setWorkspace({ error: err instanceof Error ? err.message : "Failed to send message" });
    } finally {
      setWorkspace({ sending: false });
    }
  };

  const handleEditMessage = async (messageId: string, newText: string) => {
    if (!activeTicket) return;
    await supportRepository.editMessage(activeTicket.id, messageId, newText);
    void queryClient.invalidateQueries({ queryKey: SUPPORT_QUERY_KEYS.tickets });
  };

  const handleUnsendMessage = async (messageId: string) => {
    if (!activeTicket) return;
    await supportRepository.deleteOrUnsendMessage(activeTicket.id, messageId, "unsend");
    void queryClient.invalidateQueries({ queryKey: SUPPORT_QUERY_KEYS.tickets });
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!activeTicket) return;
    await supportRepository.deleteOrUnsendMessage(activeTicket.id, messageId, "delete");
    void queryClient.invalidateQueries({ queryKey: SUPPORT_QUERY_KEYS.tickets });
  };

  return (
    <div className="flex h-[calc(100vh-110px)] min-h-[540px] w-full overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {/* Sidebar Thread List */}
      <aside
        className={`w-full md:w-80 shrink-0 border-r border-slate-200 dark:border-slate-800 flex flex-col bg-slate-50/70 dark:bg-slate-950/40 ${
          ws.mobileView === "chat" ? "hidden md:flex" : "flex"
        }`}
      >
        <div className="p-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {isAdmin ? "Live Chat Inbox" : "My Messages"}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {tickets.length} conversation{tickets.length === 1 ? "" : "s"}
              </p>
            </div>
            {!isAdmin && (
              <button
                type="button"
                onClick={() => setWorkspace({ creatingNew: true, mobileView: "chat", error: null })}
                className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-indigo-700"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                <span>New</span>
              </button>
            )}
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={ws.search}
              onChange={(e) => setWorkspace({ search: e.target.value })}
              placeholder="Search conversations..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
          {ticketsQuery.isLoading ? (
            <div className="p-6 text-center text-xs text-slate-400">Loading conversations...</div>
          ) : filteredTickets.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              No conversations yet.
            </div>
          ) : (
            filteredTickets.map((t) => {
              const selected = !ws.creatingNew && activeTicket?.id === t.id;
              const lastMsg = t.messages[t.messages.length - 1];
              const isOnline = !t.isGuest && onlineUserIds.has(t.userId);
              const activity = activityByTicket[t.id];
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() =>
                    setWorkspace({
                      creatingNew: false,
                      selectedTicketId: t.id,
                      mobileView: "chat",
                      error: null,
                    })
                  }
                  className={`w-full text-left p-3.5 transition-colors hover:bg-slate-100/80 dark:hover:bg-slate-800/60 ${
                    selected ? "bg-indigo-50/80 dark:bg-indigo-950/30 border-l-2 border-indigo-600" : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex items-center gap-1.5">
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          isOnline ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"
                        }`}
                      />
                      <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {isAdmin ? t.user?.fullName || t.subject : t.subject}
                      </span>
                      {t.isGuest && (
                        <span className="shrink-0 rounded bg-amber-100 dark:bg-amber-900/40 px-1 py-0.5 text-[9px] font-semibold text-amber-700 dark:text-amber-300">
                          Visitor
                        </span>
                      )}
                    </div>
                    {t.unreadCount > 0 && (
                      <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 text-[9px] font-bold text-white">
                        {t.unreadCount}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {activity
                      ? activity === "recording"
                        ? "Recording voice note..."
                        : "Typing..."
                      : lastMsg?.isUnsent
                        ? "Message unsent"
                        : lastMsg?.message || t.subject}
                  </p>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Active Chat Panel */}
      <section
        className={`flex-1 flex flex-col min-w-0 ${
          ws.mobileView === "list" ? "hidden md:flex" : "flex"
        }`}
      >
        {/* Incoming Call Banner (Customer) */}
        {!isAdmin && callState === "incoming" && incomingCall && (
          <div className="flex items-center justify-between gap-3 bg-emerald-600 px-4 py-2.5 text-white">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <PhoneIncoming className="h-4 w-4 animate-bounce" />
              <span>Incoming audio call from {incomingCall.callerName}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void acceptIncomingCall()}
                className="rounded-lg bg-white px-3 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-50"
              >
                Answer
              </button>
              <button
                type="button"
                onClick={dropCall}
                className="rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-rose-700"
              >
                Decline
              </button>
            </div>
          </div>
        )}

        {/* Header */}
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-4 py-3 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setWorkspace({ mobileView: "list" })}
              className="md:hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                {ws.creatingNew
                  ? "New Support Conversation"
                  : activeTicket
                    ? isAdmin
                      ? `${activeTicket.user?.fullName || "Customer"} — ${activeTicket.subject}`
                      : activeTicket.subject
                    : "Select a conversation"}
              </h3>
              {activeTicket && !ws.creatingNew && (
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {activityByTicket[activeTicket.id]
                    ? activityByTicket[activeTicket.id] === "recording"
                      ? "Recording voice note..."
                      : "Typing..."
                    : activeTicket.isGuest
                      ? `Visitor (${activeTicket.user?.email || "no email"})`
                      : onlineUserIds.has(activeTicket.userId)
                        ? "Online now"
                        : "Offline"}
                </p>
              )}
            </div>
          </div>

          {/* Call Controls (Admin can initiate audio calls to registered customers) */}
          {activeTicket && !activeTicket.isGuest && (
            <div className="flex items-center gap-1.5">
              {isAdmin && callState === "idle" && (
                <button
                  type="button"
                  onClick={() =>
                    startCall?.(
                      activeTicket.userId,
                      activeTicket.id,
                      user?.firstName ? `${user.firstName} (Support)` : "Support Admin",
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  <PhoneCall className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Call</span>
                </button>
              )}
              {(callState === "calling" || callState === "connected") && (
                <>
                  <span className="hidden sm:inline text-[11px] font-medium text-emerald-600 dark:text-emerald-400 px-2">
                    {callState === "calling" ? "Ringing..." : "Connected"}
                  </span>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={toggleMute}
                      className={`rounded-xl p-2 text-white ${muted ? "bg-amber-600" : "bg-slate-600"}`}
                      title={muted ? "Unmute" : "Mute"}
                    >
                      {muted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={dropCall}
                    className="rounded-xl bg-rose-600 p-2 text-white hover:bg-rose-700"
                    title="End call"
                  >
                    <PhoneOff className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          )}
        </header>

        {(ws.error || callError) && (
          <div className="bg-rose-50 dark:bg-rose-950/30 border-b border-rose-200 dark:border-rose-800 px-4 py-1.5 text-[11px] text-rose-700 dark:text-rose-300">
            {ws.error || callError}
          </div>
        )}

        {/* Messages Area */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 bg-slate-50/50 dark:bg-slate-950/30">
          {ws.creatingNew ? (
            <div className="max-w-md mx-auto mt-10 space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
                Start a live conversation with our support team.
              </p>
              <input
                type="text"
                value={ws.newSubject}
                onChange={(e) => setWorkspace({ newSubject: e.target.value })}
                placeholder="Subject (e.g. Card Issue, Transfer Help)"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          ) : !activeTicket ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-400">
              Select a conversation or start a new one.
            </div>
          ) : (
            <>
              {activeTicket.messages.map((m) => {
                const isOwn = isAdmin ? m.senderType === "admin" : m.senderType === "user";
                return (
                  <ChatMessageBubble
                    key={m.id}
                    msg={m}
                    isOwn={isOwn}
                    canModify={isOwn || isAdmin}
                    onEdit={handleEditMessage}
                    onUnsend={handleUnsendMessage}
                    onDelete={handleDeleteMessage}
                  />
                );
              })}
              <div ref={bottomRef} />
            </>
          )}
        </div>

        {/* Upload Progress Bar List */}
        <UploadProgressList
          items={uploadItems}
          onCancel={cancelUpload}
          onResume={resumeUpload}
          onDismiss={dismissUpload}
        />

        {/* Pending Attachments Preview */}
        {ws.pendingAttachments.length > 0 && (
          <div className="flex flex-wrap gap-1.5 border-t border-slate-200 dark:border-slate-800 px-3 py-2 bg-white dark:bg-slate-900">
            {ws.pendingAttachments.map((att, idx) => (
              <span
                key={`${att.url}-${idx}`}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 px-2 py-1 text-[10px] font-medium text-indigo-700 dark:text-indigo-300"
              >
                <FileText className="h-3 w-3" />
                <span className="max-w-[120px] truncate">{att.name || att.resourceType}</span>
                <button
                  type="button"
                  onClick={() =>
                    setPendingAttachments((prev) => prev.filter((_, i) => i !== idx))
                  }
                >
                  <X className="h-3 w-3 hover:text-rose-500" />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => void handleSend(e)}
          className="shrink-0 flex items-center gap-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,audio/*,video/*,.pdf,.doc,.docx,.txt"
            onChange={handleFilesSelected}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-indigo-600 disabled:opacity-50"
            title="Attach image, audio, video, or document"
          >
            <Paperclip className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void toggleVoiceRecording()}
            className={`inline-flex items-center gap-1 rounded-xl p-2 transition-colors ${
              ws.recording
                ? "bg-rose-600 text-white animate-pulse"
                : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-rose-600"
            }`}
            title={ws.recording ? "Stop recording" : "Record voice note"}
          >
            {ws.recording ? (
              <>
                <Square className="h-3.5 w-3.5" />
                <span className="text-[10px] font-mono">{ws.recordSeconds}s</span>
              </>
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </button>
          <input
            type="text"
            value={ws.replyText}
            onChange={(e) => {
              setWorkspace({ replyText: e.target.value });
              emitActivity(e.target.value.trim() ? "typing" : "idle");
              if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
              typingStopTimerRef.current = setTimeout(() => emitActivity("idle"), 2000);
            }}
            placeholder="Write a message..."
            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={ws.sending || uploading || (!ws.replyText.trim() && ws.pendingAttachments.length === 0)}
            className="inline-flex items-center justify-center rounded-xl bg-indigo-600 p-2 text-white hover:bg-indigo-700 disabled:opacity-50"
            title="Send message"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </section>
    </div>
  );
};
