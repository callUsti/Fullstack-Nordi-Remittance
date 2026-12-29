// ============================================================================
// UPLOAD PROGRESS LIST — Shows % progress, slow network notice, Cancel/Retry
// ============================================================================

import React from "react";
import { Play, RotateCcw, X } from "lucide-react";
import type { ResumableUploadItem } from "@hooks/useResumableUpload";

function formatFriendlyUploadError(raw?: string): string {
  if (!raw) return "Upload interrupted — click Continue to resume.";
  const lower = raw.toLowerCase();
  // Never expose raw API routes, URLs, or server path strings to users
  if (
    lower.includes("/api/") ||
    lower.includes("http://") ||
    lower.includes("https://") ||
    lower.includes("cannot post") ||
    lower.includes("cannot get") ||
    lower.includes("route ") ||
    lower.includes("not found")
  ) {
    return "Upload service is temporarily unavailable. Please try again.";
  }
  if (lower.includes("50mb") || lower.includes("size") || lower.includes("too large")) {
    return "File is too large. Maximum allowed size is 50 MB.";
  }
  if (lower.includes("network")) {
    return "Network interrupted — click Continue to resume.";
  }
  if (lower.includes("cancelled")) {
    return "Upload cancelled — click Retry to continue.";
  }
  return "Upload interrupted — click Continue to resume.";
}

export const UploadProgressList: React.FC<{
  items: ResumableUploadItem[];
  onCancel: (id: string) => void;
  onResume: (id: string) => void;
  onDismiss: (id: string) => void;
}> = ({ items, onCancel, onResume, onDismiss }) => {
  if (items.length === 0) return null;

  return (
    <div className="space-y-2 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3 py-2">
      {items.map((item) => {
        const isActive = item.status === "uploading" || item.status === "slow";
        const isCancelled = item.status === "cancelled";
        const isError = item.status === "error";

        return (
          <div
            key={item.id}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2 text-[11px] shadow-sm"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-semibold text-slate-900 dark:text-white">
                {item.fileName}
              </span>
              <span className="shrink-0 font-mono text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                {item.progress}%
              </span>
            </div>

            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
              <div
                className={`h-full transition-all duration-200 ${
                  isCancelled || isError || item.status === "slow"
                    ? "bg-amber-500"
                    : "bg-emerald-500"
                }`}
                style={{ width: `${item.progress}%` }}
              />
            </div>

            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                {item.status === "slow"
                  ? "Slow network — please wait..."
                  : item.error
                    ? formatFriendlyUploadError(item.error)
                    : `Uploading (${item.progress}%)...`}
              </span>

              <div className="flex shrink-0 items-center gap-1">
                {isActive && (
                  <>
                    {item.status === "slow" && (
                      <button
                        type="button"
                        onClick={() => onResume(item.id)}
                        className="inline-flex items-center gap-0.5 rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-indigo-700"
                      >
                        <Play className="h-2.5 w-2.5" />
                        <span>Continue</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onCancel(item.id)}
                      className="inline-flex items-center gap-0.5 rounded border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-100"
                    >
                      <X className="h-2.5 w-2.5" />
                      <span>Cancel</span>
                    </button>
                  </>
                )}

                {(isCancelled || isError) && (
                  <>
                    <button
                      type="button"
                      onClick={() => onResume(item.id)}
                      className="inline-flex items-center gap-0.5 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-emerald-700"
                    >
                      <RotateCcw className="h-2.5 w-2.5" />
                      <span>{isCancelled ? "Retry" : "Continue"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDismiss(item.id)}
                      title="Discard upload"
                      className="rounded border border-slate-200 dark:border-slate-700 p-0.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
