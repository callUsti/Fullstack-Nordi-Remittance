// ============================================================================
// CUSTOMER & VISITOR FLOATING LIVE CHAT — Auth & Guest, media, calls, edit/unsend
// ============================================================================

import React, { useCallback, useEffect, useMemo, useRef } from "react";
import {
  FileText,
  MessageCircle,
  Mic,
  Paperclip,
  PhoneIncoming,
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
import { useBranding } from "@hooks/queries/useBranding";
import { useResumableUpload } from "@hooks/useResumableUpload";
import { useAdminCustomerCall } from "@hooks/useAdminCustomerCall";
import { useDraggableFloatingPosition } from "@hooks/useDraggableFloatingPosition";
import { UploadProgressList } from "./UploadProgressList";
import { ChatMessageBubble } from "./ChatMessageBubble";

export const CustomerPublicFloatingChat: React.FC = () => {
  const { branding } = useBranding();
  const user = useAuthStore((s) => s.user);
  const accessToken = TokenManager.getAccessToken();
  const isAuthenticated = Boolean(user && accessToken);

  const cf = useSupportChatStore((s) => s.customerFloating);
  const setCustomerFloating = useSupportChatStore((s) => s.setCustomerFloating);
  const activityByTicket = useSupportChatStore((s) => s.activityByTicket);
  const setTicketActivity = useSupportChatStore((s) => s.setTicketActivity);

  const setPendingAttachments = useCallback(
    (updater: ChatAttachment[] | ((prev: ChatAttachment[]) => ChatAttachment[])) =>
      setCustomerFloating((prev) => ({
        pendingAttachments: typeof updater === "function" ? updater(prev.pendingAttachments) : updater,
      })),
    [setCustomerFloating],
  );

  const { uploadItems, isUploading, startUpload, cancelUpload, resumeUpload, dismissUpload } =
    useResumableUpload({
      onCompleted: (att) => setPendingAttachments((prev) => [...prev, att]),
    });

  const { callState, incomingCall, callError, remoteAudioRef, acceptIncomingCall, dropCall } =
    useAdminCustomerCall({
      accessToken: isAuthenticated ? accessToken : null,
      isAdmin: false,
    });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { elRef: dragRef, position, isDragging, dragHandlers, shouldIgnoreClick } =
    useDraggableFloatingPosition({
      storageKey: "nordi_live_chat_launcher_pos",
      defaultRight: 16,
      defaultBottom: 16,
      defaultBottomMobile: 78,
    });

  const refreshMessages = useCallback(async () => {
    try {
      if (isAuthenticated) {
        const { items } = await supportRepository.listTickets();
        const active = items.find((t) => t.id === cf.ticketId) ?? items[0];
        if (active) {
          setCustomerFloating({
            ticketId: active.id,
            messages: active.messages,
          });
        }
      } else if (cf.ticketId && cf.guestEmail) {
        const res = await supportRepository.getGuestThread(cf.ticketId, cf.guestEmail);
        setCustomerFloating({ messages: res.messages });
      }
    } catch {
      // silent refresh error
    }
  }, [isAuthenticated, cf.ticketId, cf.guestEmail, setCustomerFloating]);

  useEffect(() => {
    if (cf.open) void refreshMessages();
  }, [cf.open, refreshMessages]);

  // Lock background scroll on mobile when full-screen chat is open
  useEffect(() => {
    if (!cf.open || typeof window === "undefined") return;
    if (window.innerWidth >= 640) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [cf.open]);

  useEffect(() => {
    if (!cf.recording) return;
    const t = setInterval(
      () => setCustomerFloating((prev) => ({ recordSeconds: prev.recordSeconds + 1 })),
      1000,
    );
    return () => clearInterval(t);
  }, [cf.recording, setCustomerFloating]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [cf.messages.length, cf.open]);

  useEffect(() => {
    if (!cf.open || !isAuthenticated || !cf.ticketId) return;
    void supportRepository.markTicketRead(cf.ticketId).catch(() => {});
  }, [cf.open, isAuthenticated, cf.ticketId, cf.messages.length]);

  useEffect(() => {
    if (!isAuthenticated || !accessToken) return;
    let socket;
    try {
      socket = connectSocket(accessToken);
    } catch {
      return;
    }

    const onUpdate = () => void refreshMessages();
    const onActivity = (p: { ticketId?: string; senderRole?: string; activity?: "idle" | "typing" | "recording" }) => {
      if (!p.ticketId || p.senderRole === "user") return;
      setTicketActivity(p.ticketId, p.activity === "idle" ? undefined : p.activity);
    };

    socket.on("chat:message", onUpdate);
    socket.on("chat:message:updated", onUpdate);
    socket.on("chat:message:deleted", onUpdate);
    socket.on("chat:read", onUpdate);
    socket.on("chat:activity", onActivity);

    return () => {
      socket.off("chat:message", onUpdate);
      socket.off("chat:message:updated", onUpdate);
      socket.off("chat:message:deleted", onUpdate);
      socket.off("chat:read", onUpdate);
      socket.off("chat:activity", onActivity);
    };
  }, [isAuthenticated, accessToken, refreshMessages, setTicketActivity]);

  const unreadCount = useMemo(
    () =>
      cf.messages.filter((m) => m.senderType === "admin" && !m.readAt && !m.isUnsent).length,
    [cf.messages],
  );

  const emitActivity = (activity: "idle" | "typing" | "recording") => {
    if (!isAuthenticated || !accessToken || !cf.ticketId) return;
    try {
      connectSocket(accessToken).emit("chat:activity", { ticketId: cf.ticketId, activity });
    } catch {
      // ignore
    }
  };

  const toggleRecording = async () => {
    if (cf.recording) {
      recorderRef.current?.stop();
      setCustomerFloating({ recording: false });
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
          isGuest: !isAuthenticated,
        });
        setCustomerFloating({ recordSeconds: 0 });
        emitActivity("idle");
      };
      recorderRef.current = recorder;
      setCustomerFloating({ recordSeconds: 0, recording: true });
      recorder.start();
      emitActivity("recording");
    } catch {
      setCustomerFloating({ error: "Microphone access denied." });
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = cf.text.trim();
    if (!trimmed && cf.pendingAttachments.length === 0) return;

    setCustomerFloating({ sending: true, error: null });
    try {
      if (isAuthenticated) {
        if (cf.ticketId) {
          await supportRepository.replyTicket(cf.ticketId, {
            message: trimmed || "Sent media attachment(s).",
            attachments: cf.pendingAttachments,
          });
        } else {
          const created = await supportRepository.createTicket({
            subject: "Live Support Chat",
            message: trimmed || "Sent media attachment(s).",
            attachments: cf.pendingAttachments,
          });
          setCustomerFloating({ ticketId: created.id });
        }
        setCustomerFloating({ text: "", pendingAttachments: [] });
        emitActivity("idle");
        await refreshMessages();
      } else {
        const res = await supportRepository.sendGuestMessage({
          name: cf.guestName.trim(),
          email: cf.guestEmail.trim(),
          ticketId: cf.ticketId,
          message: trimmed || "Sent media attachment(s).",
          attachments: cf.pendingAttachments,
        });
        setCustomerFloating({
          ticketId: res.ticketId,
          text: "",
          pendingAttachments: [],
          messages: res.messages ?? [...cf.messages, ...(res.message ? [res.message] : [])],
        });
      }
    } catch (err) {
      setCustomerFloating({ error: err instanceof Error ? err.message : "Failed to send message" });
    } finally {
      setCustomerFloating({ sending: false });
    }
  };

  const needsGuestOnboarding = !isAuthenticated && !cf.guestConfirmed;

  return (
    <div
      ref={cf.open ? undefined : dragRef}
      style={
        cf.open
          ? undefined
          : {
              left: 0,
              top: 0,
              transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
              willChange: isDragging ? "transform" : undefined,
            }
      }
      className={
        cf.open
          ? "fixed inset-0 z-[95] sm:inset-auto sm:right-4 sm:bottom-4"
          : "fixed z-[95] select-none touch-none"
      }
    >
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {/* Incoming Call Toast even when widget is closed */}
      {!cf.open && callState === "incoming" && incomingCall && (
        <div className="mb-2 flex items-center gap-2.5 rounded-2xl bg-emerald-600 px-3.5 py-2.5 text-white shadow-2xl">
          <PhoneIncoming className="h-4 w-4 animate-bounce" />
          <div className="text-[11px]">
            <p className="font-bold leading-tight">Incoming Call</p>
            <p className="opacity-90">{incomingCall.callerName}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setCustomerFloating({ open: true });
              void acceptIncomingCall();
            }}
            className="rounded-lg bg-white px-2.5 py-1 text-[10px] font-bold text-emerald-700"
          >
            Answer
          </button>
          <button
            type="button"
            onClick={dropCall}
            className="rounded-lg bg-rose-600 p-1.5 text-white"
          >
            <PhoneOff className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {!cf.open ? (
        <button
          type="button"
          title="Drag to move • Tap to open Live Support"
          aria-label="Open Live Support chat (draggable)"
          {...dragHandlers}
          onClick={(e) => {
            if (shouldIgnoreClick(e)) return;
            setCustomerFloating({ open: true });
          }}
          className={`inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-3 py-2 text-[11px] font-semibold text-white shadow-lg shadow-indigo-900/25 ring-1 ring-white/20 backdrop-blur-sm transition-shadow sm:gap-2 sm:px-3.5 sm:py-2.5 sm:text-xs ${
            isDragging
              ? "cursor-grabbing scale-105 shadow-2xl"
              : "cursor-grab hover:bg-indigo-700 hover:shadow-xl active:scale-95"
          }`}
        >
          <MessageCircle className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          <span>Support</span>
          {unreadCount > 0 && (
            <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[9px] font-bold text-white sm:h-5 sm:min-w-5 sm:text-[10px]">
              {unreadCount}
            </span>
          )}
        </button>
      ) : (
        <div className="flex h-[100dvh] w-screen flex-col overflow-hidden rounded-none border-0 bg-white dark:bg-slate-900 shadow-2xl sm:h-[500px] sm:w-[360px] sm:max-w-[calc(100vw-1.5rem)] sm:rounded-2xl sm:border sm:border-slate-200 dark:sm:border-slate-700">
          <div className="flex items-center justify-between bg-indigo-600 px-4 py-3 text-white">
            <div>
              <p className="text-xs font-bold">{branding.brandName} Live Support</p>
              <p className="text-[10px] text-indigo-100">
                {cf.ticketId && activityByTicket[cf.ticketId]
                  ? activityByTicket[cf.ticketId] === "recording"
                    ? "Support is recording..."
                    : "Support is typing..."
                  : "Online — typically replies in minutes"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCustomerFloating({ open: false })}
              className="rounded-lg p-1 hover:bg-white/15"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {callState === "incoming" && incomingCall && (
            <div className="flex items-center justify-between bg-emerald-600 px-3 py-2 text-white text-xs">
              <span className="font-semibold">Call from {incomingCall.callerName}</span>
              <div className="flex gap-1.5">
                <button type="button" onClick={() => void acceptIncomingCall()} className="rounded bg-white px-2 py-0.5 text-[10px] font-bold text-emerald-700">Answer</button>
                <button type="button" onClick={dropCall} className="rounded bg-rose-600 px-2 py-0.5 text-[10px] font-bold">Decline</button>
              </div>
            </div>
          )}

          {callState === "connected" && (
            <div className="flex items-center justify-between bg-emerald-600 px-3 py-1.5 text-white text-xs">
              <span>Audio call connected</span>
              <button type="button" onClick={dropCall} className="inline-flex items-center gap-1 rounded bg-rose-600 px-2 py-0.5 text-[10px] font-bold">
                <PhoneOff className="h-3 w-3" /> End
              </button>
            </div>
          )}

          {(cf.error || callError) && (
            <div className="bg-rose-50 px-3 py-1 text-[10px] text-rose-600">{cf.error || callError}</div>
          )}

          {needsGuestOnboarding ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (cf.guestName.trim().length < 2 || !cf.guestEmail.includes("@")) {
                  setCustomerFloating({ error: "Please enter a valid name and email." });
                  return;
                }
                setCustomerFloating({ guestConfirmed: true, error: null });
              }}
              className="flex-1 flex flex-col justify-center gap-3 p-5"
            >
              <p className="text-xs font-medium text-slate-700 dark:text-slate-200 text-center">
                Welcome! Enter your details to start a live chat with our team.
              </p>
              <input
                type="text"
                required
                value={cf.guestName}
                onChange={(e) => setCustomerFloating({ guestName: e.target.value })}
                placeholder="Full name"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <input
                type="email"
                required
                value={cf.guestEmail}
                onChange={(e) => setCustomerFloating({ guestEmail: e.target.value })}
                placeholder="Email address"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Start Live Chat
              </button>
            </form>
          ) : (
            <>
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 bg-slate-50/40 dark:bg-slate-950/20">
                {cf.messages.length === 0 && (
                  <p className="mt-8 text-center text-[11px] text-slate-400">
                    Send a message, image, document, or voice note to start chatting.
                  </p>
                )}
                {cf.messages.map((m) => {
                  const isOwn = isAuthenticated ? m.senderType === "user" : m.senderType === "guest";
                  return (
                    <ChatMessageBubble
                      key={m.id}
                      msg={m}
                      isOwn={isOwn}
                      canModify={isOwn}
                      onEdit={async (id, next) => {
                        if (!cf.ticketId) return;
                        if (isAuthenticated) {
                          await supportRepository.editMessage(cf.ticketId, id, next);
                        } else {
                          await supportRepository.editGuestMessage(cf.ticketId, id, cf.guestEmail, next);
                        }
                        await refreshMessages();
                      }}
                      onUnsend={async (id) => {
                        if (!cf.ticketId) return;
                        if (isAuthenticated) {
                          await supportRepository.deleteOrUnsendMessage(cf.ticketId, id, "unsend");
                        } else {
                          await supportRepository.deleteOrUnsendGuestMessage(cf.ticketId, id, cf.guestEmail, "unsend");
                        }
                        await refreshMessages();
                      }}
                      onDelete={async (id) => {
                        if (!cf.ticketId) return;
                        if (isAuthenticated) {
                          await supportRepository.deleteOrUnsendMessage(cf.ticketId, id, "delete");
                        } else {
                          await supportRepository.deleteOrUnsendGuestMessage(cf.ticketId, id, cf.guestEmail, "delete");
                        }
                        await refreshMessages();
                      }}
                    />
                  );
                })}
                <div ref={bottomRef} />
              </div>

              <UploadProgressList
                items={uploadItems}
                onCancel={cancelUpload}
                onResume={resumeUpload}
                onDismiss={dismissUpload}
              />

              {cf.pendingAttachments.length > 0 && (
                <div className="flex flex-wrap gap-1 border-t border-slate-200 dark:border-slate-800 px-2 py-1.5">
                  {cf.pendingAttachments.map((a, i) => (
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
                      startUpload(f, { isVoice: f.type.startsWith("audio/"), isGuest: !isAuthenticated });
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
                  className={`p-1.5 rounded-lg ${cf.recording ? "bg-rose-600 text-white" : "text-slate-500 hover:text-rose-600"}`}
                >
                  {cf.recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-4 w-4" />}
                </button>
                <input
                  type="text"
                  value={cf.text}
                  onChange={(e) => {
                    setCustomerFloating({ text: e.target.value });
                    emitActivity(e.target.value.trim() ? "typing" : "idle");
                    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
                    typingTimerRef.current = setTimeout(() => emitActivity("idle"), 2000);
                  }}
                  placeholder="Write a message..."
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs outline-none"
                />
                <button type="submit" disabled={cf.sending || isUploading} className="rounded-lg bg-indigo-600 p-1.5 text-white hover:bg-indigo-700 disabled:opacity-50">
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </>
          )}
        </div>
      )}
    </div>
  );
};
