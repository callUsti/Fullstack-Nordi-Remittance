// ============================================================================
// RESUMABLE UPLOAD HOOK — Tracks chunked upload %, cancel, retry, resume
// ============================================================================

import { useCallback, useRef, useState } from "react";
import { uploadResumableMedia } from "@core/api/repositories/resumableUpload";
import type { ChatAttachment } from "@core/api/repositories/support.repository";

export interface ResumableUploadItem {
  id: string;
  file: File;
  fileName: string;
  isVoice: boolean;
  isGuest: boolean;
  uploadId?: string;
  progress: number;
  status: "uploading" | "slow" | "cancelled" | "error" | "completed";
  error?: string;
}

export function useResumableUpload(params: {
  onCompleted: (attachment: ChatAttachment) => void;
}) {
  const { onCompleted } = params;
  const [items, setItems] = useState<ResumableUploadItem[]>([]);
  const controllersRef = useRef<Record<string, AbortController>>({});
  const onCompletedRef = useRef(onCompleted);
  onCompletedRef.current = onCompleted;

  const runUpload = useCallback(async (item: ResumableUploadItem) => {
    const controller = new AbortController();
    controllersRef.current[item.id] = controller;

    setItems((prev) =>
      prev.map((x) =>
        x.id === item.id ? { ...x, status: "uploading", error: undefined } : x,
      ),
    );

    try {
      const asset = await uploadResumableMedia({
        file: item.file,
        isGuest: item.isGuest,
        callbacks: {
          signal: controller.signal,
          existingUploadId: item.uploadId,
          onSessionCreated: (uploadId) => {
            setItems((prev) =>
              prev.map((x) => (x.id === item.id ? { ...x, uploadId } : x)),
            );
          },
          onProgress: (percent) => {
            setItems((prev) =>
              prev.map((x) => (x.id === item.id ? { ...x, progress: percent } : x)),
            );
          },
          onSlowNetwork: (slow) => {
            setItems((prev) =>
              prev.map((x) =>
                x.id === item.id && x.status === "uploading"
                  ? { ...x, status: slow ? "slow" : "uploading" }
                  : x,
              ),
            );
          },
        },
      });

      setItems((prev) => prev.filter((x) => x.id !== item.id));
      delete controllersRef.current[item.id];

      onCompletedRef.current({
        url: asset.url,
        resourceType: item.isVoice ? "audio" : asset.resourceType,
        format: asset.format,
        name: item.fileName,
      });
    } catch (err) {
      delete controllersRef.current[item.id];
      const isAbort = err instanceof DOMException && err.name === "AbortError";
      setItems((prev) =>
        prev.map((x) =>
          x.id === item.id
            ? {
                ...x,
                status: isAbort ? "cancelled" : "error",
                error: isAbort
                  ? "Upload cancelled — click Retry to continue from where it stopped."
                  : err instanceof Error
                    ? err.message
                    : "Upload interrupted — click Continue to resume.",
              }
            : x,
        ),
      );
    }
  }, []);

  const startUpload = useCallback(
    (file: File, options?: { isVoice?: boolean; isGuest?: boolean }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const item: ResumableUploadItem = {
        id,
        file,
        fileName: file.name,
        isVoice: Boolean(options?.isVoice),
        isGuest: Boolean(options?.isGuest),
        progress: 0,
        status: "uploading",
      };
      setItems((prev) => [...prev, item]);
      void runUpload(item);
      return id;
    },
    [runUpload],
  );

  const cancelUpload = useCallback((id: string) => {
    controllersRef.current[id]?.abort();
  }, []);

  const resumeUpload = useCallback(
    (id: string) => {
      setItems((prev) => {
        const target = prev.find((x) => x.id === id);
        if (target) {
          setTimeout(() => {
            void runUpload(target);
          }, 0);
        }
        return prev;
      });
    },
    [runUpload],
  );

  const dismissUpload = useCallback((id: string) => {
    controllersRef.current[id]?.abort();
    delete controllersRef.current[id];
    setItems((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const isUploading = items.some((i) => i.status === "uploading" || i.status === "slow");

  return {
    uploadItems: items,
    isUploading,
    startUpload,
    cancelUpload,
    resumeUpload,
    dismissUpload,
  };
}
