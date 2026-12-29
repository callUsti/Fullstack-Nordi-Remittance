import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { v4 as uuidv4 } from "uuid";
import { uploadToCloudinary } from "../../services/cloudinary.service.js";
import { NotFoundError, ValidationError } from "../../core/errors/AppError.js";

const UPLOAD_ROOT = path.join(os.tmpdir(), "nordi-resumable-uploads");
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB

export type MediaCategory = "audio" | "image" | "video" | "document";

export function resolveMediaCategory(fileName: string, mimeType: string): MediaCategory {
  const mime = (mimeType || "").toLowerCase();
  const ext = path.extname(fileName || "").toLowerCase();
  if (mime.startsWith("audio/") || [".mp3", ".wav", ".ogg", ".webm", ".m4a", ".aac"].includes(ext)) {
    if (mime.startsWith("video/") && ext === ".webm") return "video";
    return "audio";
  }
  if (mime.startsWith("image/") || [".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"].includes(ext)) {
    return "image";
  }
  if (mime.startsWith("video/") || [".mp4", ".mov", ".mkv", ".avi"].includes(ext)) {
    return "video";
  }
  return "document";
}

interface UploadMeta {
  uploadId: string;
  fileName: string;
  mimeType: string;
  totalSize: number;
  totalChunks: number;
  category: MediaCategory;
  folder: string;
  userId: string;
  createdAt: string;
}

function getUploadDir(uploadId: string): string {
  const safeId = (uploadId || "").replace(/[^a-zA-Z0-9-]/g, "");
  if (!safeId) throw new ValidationError("Invalid uploadId");
  return path.join(UPLOAD_ROOT, safeId);
}

async function readMeta(uploadId: string): Promise<UploadMeta> {
  const dir = getUploadDir(uploadId);
  try {
    const raw = await fs.readFile(path.join(dir, "meta.json"), "utf8");
    return JSON.parse(raw) as UploadMeta;
  } catch {
    throw new NotFoundError("Upload session not found or expired");
  }
}

export async function initResumableUpload(params: {
  fileName: string;
  mimeType: string;
  totalSize: number;
  totalChunks: number;
  userId: string;
}) {
  if (params.totalSize <= 0 || params.totalSize > MAX_UPLOAD_BYTES) {
    throw new ValidationError("File size must be between 1 byte and 50MB");
  }
  if (!Number.isInteger(params.totalChunks) || params.totalChunks < 1 || params.totalChunks > 1000) {
    throw new ValidationError("Invalid totalChunks (must be between 1 and 1000)");
  }

  const uploadId = uuidv4();
  const category = resolveMediaCategory(params.fileName, params.mimeType);
  const folder = `projects/banking/live-chat/${category}`;
  const dir = getUploadDir(uploadId);

  await fs.mkdir(dir, { recursive: true });
  const meta: UploadMeta = {
    uploadId,
    fileName: params.fileName,
    mimeType: params.mimeType || "application/octet-stream",
    totalSize: params.totalSize,
    totalChunks: params.totalChunks,
    category,
    folder,
    userId: params.userId,
    createdAt: new Date().toISOString(),
  };
  await fs.writeFile(path.join(dir, "meta.json"), JSON.stringify(meta), "utf8");

  return { uploadId, folder, category, totalChunks: params.totalChunks };
}

export async function getResumableStatus(uploadId: string) {
  const meta = await readMeta(uploadId);
  const dir = getUploadDir(uploadId);
  const entries = await fs.readdir(dir, { withFileTypes: true });

  const uploadedChunks: number[] = [];
  let uploadedBytes = 0;

  for (const entry of entries) {
    if (entry.isFile() && entry.name.startsWith("chunk-")) {
      const idx = Number(entry.name.slice("chunk-".length));
      if (Number.isInteger(idx) && idx >= 0) {
        const stat = await fs.stat(path.join(dir, entry.name));
        uploadedChunks.push(idx);
        uploadedBytes += stat.size;
      }
    }
  }
  uploadedChunks.sort((a, b) => a - b);

  return {
    uploadId: meta.uploadId,
    uploadedChunks,
    uploadedBytes,
    totalChunks: meta.totalChunks,
    totalSize: meta.totalSize,
    folder: meta.folder,
    category: meta.category,
  };
}

export async function saveResumableChunk(params: {
  uploadId: string;
  chunkIndex: number;
  buffer: Buffer;
}) {
  const meta = await readMeta(params.uploadId);
  if (
    !Number.isInteger(params.chunkIndex) ||
    params.chunkIndex < 0 ||
    params.chunkIndex >= meta.totalChunks
  ) {
    throw new ValidationError("Invalid chunkIndex");
  }
  const dir = getUploadDir(params.uploadId);
  await fs.writeFile(path.join(dir, `chunk-${params.chunkIndex}`), params.buffer);
  return getResumableStatus(params.uploadId);
}

export async function completeResumableUpload(params: { uploadId: string }) {
  const meta = await readMeta(params.uploadId);
  const dir = getUploadDir(params.uploadId);

  const buffers: Buffer[] = [];
  for (let i = 0; i < meta.totalChunks; i++) {
    const chunkPath = path.join(dir, `chunk-${i}`);
    try {
      const buf = await fs.readFile(chunkPath);
      buffers.push(buf);
    } catch {
      throw new ValidationError(`Missing chunk ${i} of ${meta.totalChunks}`);
    }
  }

  const fullBuffer = Buffer.concat(buffers);
  const uploaded = await uploadToCloudinary(fullBuffer, meta.fileName, meta.folder);

  await fs.rm(dir, { recursive: true, force: true }).catch(() => {});

  const resourceType: "image" | "video" | "raw" | "audio" =
    meta.category === "audio"
      ? "audio"
      : meta.category === "image"
        ? "image"
        : meta.category === "video"
          ? "video"
          : "raw";

  return {
    url: uploaded.url,
    secureUrl: uploaded.url,
    publicId: uploaded.public_id,
    resourceType,
    format: uploaded.format || path.extname(meta.fileName).replace(".", "") || "bin",
    bytes: uploaded.bytes || fullBuffer.length,
    name: meta.fileName,
    category: meta.category,
    folder: meta.folder,
  };
}
