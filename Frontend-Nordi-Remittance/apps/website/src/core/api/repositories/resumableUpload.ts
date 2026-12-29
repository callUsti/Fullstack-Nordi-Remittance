// ============================================================================
// RESUMABLE CHUNKED UPLOAD CLIENT — 256KB chunks with progress %, pause/resume
// ============================================================================

import { getApiBaseURL, TokenManager } from "@core/api/client";
import type { ChatAttachment } from "./support.repository";

export const RESUMABLE_CHUNK_SIZE = 256 * 1024; // 256 KB per chunk

export interface ResumableUploadCallbacks {
  onProgress?: (percent: number, uploadedBytes: number, totalBytes: number) => void;
  onSlowNetwork?: (slow: boolean) => void;
  signal?: AbortSignal;
  existingUploadId?: string;
  onSessionCreated?: (uploadId: string) => void;
}

function uploadChunkWithXhr(params: {
  url: string;
  chunk: Blob;
  accessToken: string | null;
  signal?: AbortSignal;
  onChunkProgress?: (loaded: number) => void;
}): Promise<{ uploadedChunks: number[]; uploadedBytes: number }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", params.url, true);
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    if (params.accessToken) {
      xhr.setRequestHeader("Authorization", `Bearer ${params.accessToken}`);
    }
    xhr.withCredentials = true;

    const onAbort = () => xhr.abort();
    if (params.signal) {
      if (params.signal.aborted) {
        reject(new DOMException("Upload cancelled", "AbortError"));
        return;
      }
      params.signal.addEventListener("abort", onAbort, { once: true });
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && params.onChunkProgress) {
        params.onChunkProgress(ev.loaded);
      }
    };

    xhr.onload = () => {
      params.signal?.removeEventListener("abort", onAbort);
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText);
          resolve(parsed?.data ?? parsed);
        } catch {
          reject(new Error("Invalid upload server response"));
        }
      } else {
        let msg = `Chunk upload failed (${xhr.status})`;
        try {
          const parsed = JSON.parse(xhr.responseText);
          if (parsed?.error?.message) msg = parsed.error.message;
          else if (parsed?.message) msg = parsed.message;
        } catch {
          // ignore
        }
        reject(new Error(msg));
      }
    };

    xhr.onerror = () => {
      params.signal?.removeEventListener("abort", onAbort);
      reject(new Error("Network error while uploading chunk"));
    };

    xhr.onabort = () => {
      params.signal?.removeEventListener("abort", onAbort);
      reject(new DOMException("Upload cancelled", "AbortError"));
    };

    xhr.send(params.chunk);
  });
}

export async function uploadResumableMedia(params: {
  file: File;
  isGuest?: boolean;
  callbacks?: ResumableUploadCallbacks;
}): Promise<ChatAttachment> {
  const { file, isGuest = false, callbacks } = params;
  if (file.size > 50 * 1024 * 1024) {
    throw new Error("File exceeds maximum allowed size of 50MB");
  }

  const baseURL = getApiBaseURL().replace(/\/+$/, "");
  const accessToken = isGuest ? null : TokenManager.getAccessToken();
  const basePath = isGuest ? "/support/live-chat/guest/upload" : "/support/upload";
  const totalChunks = Math.max(1, Math.ceil(file.size / RESUMABLE_CHUNK_SIZE));

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let uploadId = callbacks?.existingUploadId;
  let uploadedSet = new Set<number>();

  if (uploadId) {
    const statusRes = await fetch(`${baseURL}${basePath}/status/${encodeURIComponent(uploadId)}`, {
      headers,
      credentials: "include",
      signal: callbacks?.signal,
    });
    if (statusRes.ok) {
      const json = await statusRes.json();
      const statusData = (json?.data ?? json) as { uploadedChunks: number[]; uploadedBytes: number };
      uploadedSet = new Set(statusData.uploadedChunks || []);
      const pct = Math.min(99, Math.round(((statusData.uploadedBytes || 0) / file.size) * 100));
      callbacks?.onProgress?.(pct, statusData.uploadedBytes || 0, file.size);
    } else {
      uploadId = undefined;
    }
  }

  if (!uploadId) {
    const initRes = await fetch(`${baseURL}${basePath}/init`, {
      method: "POST",
      headers,
      credentials: "include",
      signal: callbacks?.signal,
      body: JSON.stringify({
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        totalSize: file.size,
        totalChunks,
      }),
    });
    if (!initRes.ok) {
      const errBody = await initRes.json().catch(() => ({}));
      throw new Error(errBody?.error?.message || errBody?.message || "Failed to initialize upload");
    }
    const initJson = await initRes.json();
    uploadId = (initJson?.data ?? initJson).uploadId as string;
    callbacks?.onSessionCreated?.(uploadId);
  }

  let completedBytes = 0;
  for (const idx of uploadedSet) {
    const start = idx * RESUMABLE_CHUNK_SIZE;
    const end = Math.min(file.size, start + RESUMABLE_CHUNK_SIZE);
    completedBytes += end - start;
  }

  for (let i = 0; i < totalChunks; i++) {
    if (callbacks?.signal?.aborted) {
      throw new DOMException("Upload cancelled", "AbortError");
    }
    if (uploadedSet.has(i)) continue;

    const start = i * RESUMABLE_CHUNK_SIZE;
    const end = Math.min(file.size, start + RESUMABLE_CHUNK_SIZE);
    const chunk = file.slice(start, end);

    const chunkStartTime = performance.now();
    await uploadChunkWithXhr({
      url: `${baseURL}${basePath}/chunk?uploadId=${encodeURIComponent(uploadId)}&chunkIndex=${i}`,
      chunk,
      accessToken,
      signal: callbacks?.signal,
      onChunkProgress: (loaded) => {
        const totalLoaded = Math.min(file.size, completedBytes + loaded);
        const pct = Math.min(99, Math.round((totalLoaded / file.size) * 100));
        callbacks?.onProgress?.(pct, totalLoaded, file.size);
      },
    });
    const elapsed = performance.now() - chunkStartTime;
    callbacks?.onSlowNetwork?.(elapsed > 4000);

    completedBytes += end - start;
    const pct = Math.min(99, Math.round((completedBytes / file.size) * 100));
    callbacks?.onProgress?.(pct, completedBytes, file.size);
  }

  const completeRes = await fetch(`${baseURL}${basePath}/complete`, {
    method: "POST",
    headers,
    credentials: "include",
    signal: callbacks?.signal,
    body: JSON.stringify({ uploadId }),
  });

  if (!completeRes.ok) {
    const errBody = await completeRes.json().catch(() => ({}));
    throw new Error(errBody?.error?.message || errBody?.message || "Failed to finalize upload");
  }

  const completeJson = await completeRes.json();
  const asset = (completeJson?.data ?? completeJson) as {
    url?: string;
    secureUrl?: string;
    resourceType?: "image" | "video" | "raw" | "audio";
    format?: string;
    name?: string;
  };
  callbacks?.onProgress?.(100, file.size, file.size);

  return {
    url: asset.secureUrl || asset.url || "",
    resourceType: asset.resourceType || "raw",
    format: asset.format,
    name: asset.name || file.name,
  };
}
