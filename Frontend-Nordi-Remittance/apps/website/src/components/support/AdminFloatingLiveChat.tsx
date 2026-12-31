// ============================================================================
// ADMIN FLOATING LIVE CHAT — Multi-chat desk with unread badge, media & calls
// ============================================================================

import React, { useCallback, useEffect, useMemo, useRef } from "react";
import {
  FileText,
  MessageCircle,
  Mic,
  MicOff,
  Paperclip,
  PhoneCall,
  PhoneOff,
  Send,
  Square,
  X,
} from "lucide-react";
import { useAuthStore } from "@store/auth.store";
import { TokenManager } from "@core/api/client";
import { connectSocket } from "@core/socket/socket.client";
import { supportRepository, type ChatAttachment } from "@core/api/repositories/support.repository";
import { useSupportChatStore } from "@store/supportChat.store";
import { useResumableUpload } from "@hooks/useResumableUpload";
import { useAdminCustomerCall } from "@hooks/useAdminCustomerCall";
import { useDraggableFloatingPosition } from "@hooks/useDraggableFloatingPosition";
import { UploadProgressList } from "./UploadProgressList";
import { ChatMessageBubble } from "./ChatMessageBubble";

export const AdminFloatingLiveChat: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const accessToken = TokenManager.getAccessToken();

  const onlineUserMap = useSupportChatStore((s) => s.onlineUserMap);
  const activityByTicket = useSupportChatStore((s) => s.activityByTicket);
  const setOnlineSnapshot = useSupportChatStore((s) => s.setOnlineSnapshot);
  const setUserOnline = useSupportChatStore((s) => s.setUserOnline);
  const setTicketActivity = useSupportChatStore((s) => s.setTicketActivity);

  const af = useSupportChatStore((s) => s.adminFloating);
  const setAdminFloating = useSupportChatStore((s) => s.setAdminFloating);

  const onlineUserIds = useMemo(
    () => new Set(Object.keys(onlineUserMap).filter((k) => onlineUserMap[k])),
    [onlineUserMap],
  );

  const setPendingAttachments = useCallback(
    (updater: ChatAttachment[] | ((prev: ChatAttachment[]) => ChatAttachment[])) =>
      setAdminFloating((prev) => ({
        pendingAttachments: typeof updater === "function" ? updater(prev.pendingAttachments) : updater,
      })),
    [setAdminFloating],
  );

  const { uploadItems, isUploading, startUpload, cancelUpload, resumeUpload, dismissUpload } =
    useResumableUpload({
      onCompleted: (att) => setPendingAttachments((prev) => [...prev, att]),
    });

  const { callState, muted, callError, remoteAudioRef, startCall, toggleMute, dropCall } =
    useAdminCustomerCall({ accessToken, isAdmin: true });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { elRef: dragRef, position, isDragging, dragHandlers, shouldIgnoreClick } =
    useDraggableFloatingPosition({
      storageKey: "nordi_admin_chat_launcher_pos",
      defaultRight: 16,
      defaultBottom: 16,
      defaultBottomMobile: 78,
    });

  const refreshTickets = useCallback(async () => {
    if (!accessToken) return;
    try {
      const { items } = await supportRepository.listTickets();
      setAdminFloating((prev) => {
        const active = items.find((t) => t.id === prev.ticketId) ?? items[0];
        return {
          adminTickets: items,
          ticketId: active?.id,
          messages: active?.messages ?? [],
        };
      });
    } catch {
      // ignore silent refresh errors
    }
  }, [accessToken, setAdminFloating]);

  useEffect(() => {
    void refreshTickets();
  }, [refreshTickets, af.open]);

  // Lock background scroll on mobile when full-screen chat is open
  useEffect(() => {
    if (!af.open || typeof window === "undefined") return;
    if (window.innerWidth >= 640) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [af.open]);

  useEffect(() => {
    if (!af.recording) return;
    const t = setInterval(
      () => setAdminFloating((prev) => ({ recordSeconds: prev.recordSeconds + 1 })),
      1000,
    );
    return () => clearInterval(t);
  }, [af.recording, setAdminFloating]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [af.messages.length, af.open, af.ticketId]);

  useEffect(() => {
    if (!af.open || !af.ticketId) return;
    void supportRepository.markTicketRead(af.ticketId).catch(() => {});
  }, [af.open, af.ticketId, af.messages.length]);

  useEffect(() => {
    if (!accessToken) return;
    let socket;
    try {
      socket = connectSocket(accessToken);
    } catch {
      return;
    }

    const onUpdate = () => void refreshTickets();
    const onSnap = (p: { onlineUserIds?: string[] }) => setOnlineSnapshot(p.onlineUserIds ?? []);
    const onPresence = (p: { userId?: string; online?: boolean }) => {
      if (p.userId) setUserOnline(p.userId, Boolean(p.online));
    };
    const onActivity = (p: { ticketId?: string; senderRole?: string; activity?: "idle" | "typing" | "recording" }) => {
      if (!p.ticketId || p.senderRole === "admin") return;
      setTicketActivity(p.ticketId, p.activity === "idle" ? undefined : p.activity);
    };

    socket.on("chat:message", onUpdate);
    socket.on("chat:message:updated", onUpdate);
    socket.on("chat:message:deleted", onUpdate);
    socket.on("chat:read", onUpdate);
    socket.on("presence:snapshot", onSnap);
    socket.on("presence:update", onPresence);
    socket.on("chat:activity", onActivity);
    socket.emit("presence:request");

    return () => {
      socket.off("chat:message", onUpdate);
      socket.off("chat:message:updated", onUpdate);
      socket.off("chat:message:deleted", onUpdate);
      socket.off("chat:read", onUpdate);
      socket.off("presence:snapshot", onSnap);
      socket.off("presence:update", onPresence);
      socket.off("chat:activity", onActivity);
    };
  }, [accessToken, refreshTickets, setOnlineSnapshot, setTicketActivity, setUserOnline]);

  const activeTicket = useMemo(
    () => af.adminTickets.find((t) => t.id === af.ticketId) ?? af.adminTickets[0] ?? null,
    [af.adminTickets, af.ticketId],
  );

  const totalUnread = useMemo(
    () => af.adminTickets.reduce((sum, t) => sum + (t.unreadCount || 0), 0),
    [af.adminTickets],
  );

  const emitActivity = (activity: "idle" | "typing" | "recording") => {
    if (!accessToken || !activeTicket) return;
    try {
      connectSocket(accessToken).emit("chat:activity", {
        ticketId: activeTicket.id,
        targetUserId: activeTicket.userId,
        activity,
      });
    } catch {
      // ignore
    }
  };

  const toggleRecording = async () => {
    if (af.recording) {
      recorderRef.current?.stop();
      setAdminFloating({ recording: false });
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
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        startUpload(new File([blob], `voice-${Date.now()}.webm`, { type: blob.type || "audio/webm" }), {
          isVoice: true,
          isGuest: false,
        });
        setAdminFloating({ recordSeconds: 0 });
        emitActivity("idle");
      };
      recorderRef.current = recorder;
      setAdminFloating({ recordSeconds: 0, recording: true });
      recorder.start();
      emitActivity("recording");
    } catch {
      setAdminFloating({ error: "Microphone access denied." });
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || (!af.text.trim() && af.pendingAttachments.length === 0)) return;
    setAdminFloating({ sending: true, error: null });
    try {
      await supportRepository.replyTicket(activeTicket.id, {
        message: af.text.trim() || "Sent media attachment(s).",
        attachments: af.pendingAttachments,
      });
      setAdminFloating({ text: "", pendingAttachments: [] });
      emitActivity("idle");
      await refreshTickets();
    } catch (err) {
      setAdminFloating({ error: err instanceof Error ? err.message : "Failed to send" });
    } finally {
      setAdminFloating({ sending: false });
    }
  };

  return (
    <div
      ref={af.open ? undefined : dragRef}
      style={
        af.open
          ? undefined
          : {
              left: 0,
              top: 0,
              transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
              willChange: isDragging ? "transform" : undefined,
            }
      }
      className={
        af.open
          ? "fixed inset-0 z-[95] sm:inset-auto sm:right-4 sm:bottom-4"
          : "fixed z-[95] select-none touch-none"
      }
    >
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {!af.open ? (
        <button
          type="button"
          title="Drag to move • Tap to open Admin Live Desk"
          aria-label="Open Admin Live Desk (draggable)"
          {...dragHandlers}
          onClick={(e) => {
            if (shouldIgnoreClick(e)) return;
            setAdminFloating({ open: true });
          }}
          className={`inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-2 text-[11px] font-semibold text-white shadow-lg ring-1 ring-white/15 transition-shadow sm:gap-2 sm:px-3.5 sm:py-2.5 sm:text-xs ${
            isDragging
              ? "cursor-grabbing scale-105 shadow-2xl"
              : "cursor-grab hover:bg-indigo-700 hover:shadow-xl active:scale-95"
          }`}
        >
          <MessageCircle className="h-3.5 w-3.5 text-emerald-400 sm:h-4 sm:w-4" />
          <span>Live Desk</span>
          {totalUnread > 0 && (
            <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[9px] font-bold text-white sm:h-5 sm:min-w-5 sm:text-[10px]">
              {totalUnread}
            </span>
          )}
        </button>
      ) : (
        <div className="flex h-[100dvh] w-screen flex-col overflow-hidden rounded-none border-0 bg-white dark:bg-slate-900 shadow-2xl sm:h-[520px] sm:w-[370px] sm:max-w-[calc(100vw-1.5rem)] sm:rounded-2xl sm:border sm:border-slate-200 dark:sm:border-slate-700">
          <div className="flex items-center justify-between bg-slate-900 px-3.5 py-2.5 text-white">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="text-xs font-bold">Admin Multi-Chat Desk</p>
                {activeTicket && !activeTicket.isGuest && onlineUserIds.has(activeTicket.userId) && (
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                )}
              </div>
              <p className="truncate text-[10px] text-slate-300">
                {activeTicket && activityByTicket[activeTicket.id]
                  ? activityByTicket[activeTicket.id] === "recording"
                    ? "recording voice..."
                    : "typing..."
                  : activeTicket
                    ? activeTicket.user?.fullName || activeTicket.subject
                    : "No active conversations"}
              </p>
            </div>
            <div className="flex items-center gap-1">
              {activeTicket && !activeTicket.isGuest && (
                callState === "idle" ? (
                  <button
                    type="button"
                    onClick={() =>
                      startCall?.(
                        activeTicket.userId,
                        activeTicket.id,
                        user?.firstName ? `${user.firstName} (Admin)` : "Support Admin",
                      )
                    }
                    className="rounded-lg bg-emerald-600 p-1.5 hover:bg-emerald-700"
                    title="Call customer"
                  >
                    <PhoneCall className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={toggleMute}
                      className={`rounded-lg p-1.5 ${muted ? "bg-amber-600" : "bg-white/15"}`}
                    >
                      {muted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={dropCall}
                      className="rounded-lg bg-rose-600 p-1.5"
                    >
                      <PhoneOff className="h-3.5 w-3.5" />
                    </button>
                  </>
                )
              )}
              <button
                type="button"
                onClick={() => setAdminFloating({ open: false })}
                className="rounded-lg p-1.5 hover:bg-white/15"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Thread switcher */}
          {af.adminTickets.length > 0 && (
            <div className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-1.5">
              {af.adminTickets.slice(0, 12).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAdminFloating({ ticketId: t.id, messages: t.messages })}
                  className={`shrink-0 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-medium ${
                    t.id === activeTicket?.id
                      ? "bg-indigo-600 text-white"
                      : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <span className="max-w-[90px] truncate">{t.user?.fullName || t.subject}</span>
                  {t.unreadCount > 0 && (
                    <span className="rounded-full bg-emerald-500 px-1 text-[9px] text-white">
                      {t.unreadCount}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}

          {(af.error || callError) && (
            <div className="bg-rose-50 px-3 py-1 text-[10px] text-rose-600">{af.error || callError}</div>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 bg-slate-50/40 dark:bg-slate-950/20">
            {af.messages.map((m) => (
              <ChatMessageBubble
                key={m.id}
                msg={m}
                isOwn={m.senderType === "admin"}
                canModify={true}
                onEdit={async (id, next) => {
                  if (!activeTicket) return;
                  await supportRepository.editMessage(activeTicket.id, id, next);
                  await refreshTickets();
                }}
                onUnsend={async (id) => {
                  if (!activeTicket) return;
                  await supportRepository.deleteOrUnsendMessage(activeTicket.id, id, "unsend");
                  await refreshTickets();
                }}
                onDelete={async (id) => {
                  if (!activeTicket) return;
                  await supportRepository.deleteOrUnsendMessage(activeTicket.id, id, "delete");
                  await refreshTickets();
                }}
              />
            ))}
            <div ref={bottomRef} />
          </div>

          <UploadProgressList
            items={uploadItems}
            onCancel={cancelUpload}
            onResume={resumeUpload}
            onDismiss={dismissUpload}
          />

          {af.pendingAttachments.length > 0 && (
            <div className="flex flex-wrap gap-1 border-t border-slate-200 dark:border-slate-800 px-2 py-1.5">
              {af.pendingAttachments.map((a, i) => (
                <span key={`${a.url}-${i}`} className="inline-flex items-center gap-1 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] text-indigo-700">
                  <FileText className="h-2.5 w-2.5" />
                  <span className="max-w-[90px] truncate">{a.name || "file"}</span>
                  <button type="button" onClick={() => setPendingAttachments((p) => p.filter((_, idx) => idx !== i))}>
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <form onSubmit={(e) => void handleSend(e)} className="shrink-0 flex items-center gap-1.5 border-t border-slate-200 dark:border-slate-800 p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] bg-white dark:bg-slate-900">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,audio/*,video/*,.pdf,.doc,.docx,.txt"
              onChange={(e) => {
                for (const f of Array.from(e.target.files ?? [])) {
                  startUpload(f, { isVoice: f.type.startsWith("audio/"), isGuest: false });
                }
                if (fileInputRef.current) fileInputRef.current.value = "";
              }}
              className="hidden"
            />
            <button type="button" onClick={() => fileInputRef.current?.click()} disabled={isUploading} className="p-1.5 text-slate-500 hover:text-indigo-600">
              <Paperclip className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void toggleRecording()}
              className={`p-1.5 rounded-lg ${af.recording ? "bg-rose-600 text-white" : "text-slate-500 hover:text-rose-600"}`}
            >
              {af.recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-4 w-4" />}
            </button>
            <input
              type="text"
              value={af.text}
              onChange={(e) => {
                setAdminFloating({ text: e.target.value });
                emitActivity(e.target.value.trim() ? "typing" : "idle");
                if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
                typingTimerRef.current = setTimeout(() => emitActivity("idle"), 2000);
              }}
              placeholder="Reply..."
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs outline-none"
            />
            <button type="submit" disabled={af.sending || isUploading || !activeTicket} className="rounded-lg bg-indigo-600 p-1.5 text-white hover:bg-indigo-700 disabled:opacity-50">
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
