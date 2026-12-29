// ============================================================================
// CHAT MESSAGE BUBBLE — Media, audio, call events, read ticks, edit/unsend/delete
// ============================================================================

import React, { useState } from "react";
import {
  Check,
  CheckCheck,
  FileText,
  Pencil,
  PhoneCall,
  PhoneMissed,
  PhoneOff,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import type { SupportMessageDto } from "@core/api/repositories/support.repository";

function formatTime(iso?: string): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export const ChatMessageBubble: React.FC<{
  msg: SupportMessageDto;
  isOwn: boolean;
  canModify: boolean;
  onEdit?: (messageId: string, newText: string) => Promise<void>;
  onUnsend?: (messageId: string) => Promise<void>;
  onDelete?: (messageId: string) => Promise<void>;
}> = ({ msg, isOwn, canModify, onEdit, onUnsend, onDelete }) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(msg.message);
  const [busy, setBusy] = useState(false);

  const isSystem = msg.senderType === "system";
  const text = msg.message || "";

  // Call event bubbles
  if (text.startsWith("[CALL_EVENT:")) {
    const isMissed = text.startsWith("[CALL_EVENT:MISSED]");
    const isDeclined = text.startsWith("[CALL_EVENT:DECLINED]");
    const isOngoing = text.startsWith("[CALL_EVENT:ONGOING]");
    const label = text.replace(/^\[CALL_EVENT:[A-Z]+\]\s*/, "");
    return (
      <div className="flex justify-center my-2">
        <div
          className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[11px] font-medium border ${
            isMissed || isDeclined
              ? "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/50 text-rose-700 dark:text-rose-300"
              : isOngoing
                ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300"
                : "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
          }`}
        >
          {isMissed ? (
            <PhoneMissed className="h-3.5 w-3.5" />
          ) : isDeclined ? (
            <PhoneOff className="h-3.5 w-3.5" />
          ) : (
            <PhoneCall className="h-3.5 w-3.5" />
          )}
          <span>{label}</span>
          <span className="text-[9px] opacity-70">{formatTime(msg.createdAt)}</span>
        </div>
      </div>
    );
  }

  if (isSystem) {
    return (
      <div className="flex justify-center my-2">
        <div className="max-w-[85%] rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-center text-[10px] text-slate-500 dark:text-slate-400">
          {text}
        </div>
      </div>
    );
  }

  const handleSaveEdit = async () => {
    const trimmed = draft.trim();
    if (!trimmed || !onEdit) return;
    setBusy(true);
    try {
      await onEdit(msg.id, trimmed);
      setEditing(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`group flex flex-col ${isOwn ? "items-end" : "items-start"} my-1.5`}>
      {!isOwn && msg.senderName && (
        <span className="mb-0.5 px-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
          {msg.senderName}
        </span>
      )}

      <div className={`flex items-end gap-1.5 max-w-[85%] ${isOwn ? "flex-row-reverse" : "flex-row"}`}>
        <div
          className={`rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-sm ${
            msg.isUnsent
              ? "bg-slate-100 dark:bg-slate-800/80 text-slate-400 italic border border-slate-200 dark:border-slate-700"
              : isOwn
                ? "bg-indigo-600 text-white rounded-br-sm"
                : "bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-bl-sm"
          }`}
        >
          {msg.isUnsent ? (
            <span>This message was unsent</span>
          ) : editing ? (
            <div className="space-y-1.5 min-w-[180px]">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleSaveEdit();
                  if (e.key === "Escape") setEditing(false);
                }}
                className="w-full rounded-lg bg-white/95 dark:bg-slate-900 px-2 py-1 text-xs text-slate-900 dark:text-white outline-none"
                autoFocus
              />
              <div className="flex justify-end gap-1">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded px-1.5 py-0.5 text-[10px] bg-white/20 hover:bg-white/30"
                >
                  <X className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSaveEdit()}
                  className="rounded px-2 py-0.5 text-[10px] font-semibold bg-emerald-500 text-white hover:bg-emerald-600 disabled:opacity-50"
                >
                  Save
                </button>
              </div>
            </div>
          ) : (
            <>
              {text && <p className="whitespace-pre-wrap break-words">{text}</p>}

              {msg.attachments && msg.attachments.length > 0 && (
                <div className="mt-1.5 space-y-1.5">
                  {msg.attachments.map((att, idx) => {
                    if (att.resourceType === "image") {
                      return (
                        <a
                          key={`${att.url}-${idx}`}
                          href={att.url}
                          target="_blank"
                          rel="noreferrer"
                          className="block overflow-hidden rounded-lg border border-black/10"
                        >
                          <img
                            src={att.url}
                            alt={att.name || "Image"}
                            className="max-h-48 w-auto rounded-lg object-cover"
                          />
                        </a>
                      );
                    }
                    if (att.resourceType === "audio") {
                      return (
                        <audio
                          key={`${att.url}-${idx}`}
                          controls
                          src={att.url}
                          className="h-8 max-w-[230px]"
                        />
                      );
                    }
                    if (att.resourceType === "video") {
                      return (
                        <video
                          key={`${att.url}-${idx}`}
                          controls
                          src={att.url}
                          className="max-h-48 max-w-[240px] rounded-lg"
                        />
                      );
                    }
                    return (
                      <a
                        key={`${att.url}-${idx}`}
                        href={att.url}
                        target="_blank"
                        rel="noreferrer"
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] underline ${
                          isOwn ? "bg-white/15 text-white" : "bg-slate-100 dark:bg-slate-700 text-indigo-600 dark:text-indigo-300"
                        }`}
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate max-w-[170px]">{att.name || "Attachment"}</span>
                      </a>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Hover action menu: Edit / Unsend / Delete */}
        {canModify && !msg.isUnsent && !editing && (
          <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-0.5 shrink-0">
            {onEdit && (
              <button
                type="button"
                title="Edit message"
                onClick={() => {
                  setDraft(msg.message);
                  setEditing(true);
                }}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-indigo-600"
              >
                <Pencil className="h-3 w-3" />
              </button>
            )}
            {onUnsend && (
              <button
                type="button"
                title="Unsend for everyone"
                onClick={() => void onUnsend(msg.id)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-amber-600"
              >
                <Undo2 className="h-3 w-3" />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                title="Delete message"
                onClick={() => void onDelete(msg.id)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-rose-600"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="mt-0.5 flex items-center gap-1 px-1 text-[9px] text-slate-400">
        <span>{formatTime(msg.createdAt)}</span>
        {msg.editedAt && !msg.isUnsent && <span>· edited</span>}
        {isOwn && !msg.isUnsent && (
          msg.readAt ? (
            <CheckCheck className="h-3 w-3 text-emerald-500" />
          ) : (
            <Check className="h-3 w-3 text-slate-400" />
          )
        )}
      </div>
    </div>
  );
};
