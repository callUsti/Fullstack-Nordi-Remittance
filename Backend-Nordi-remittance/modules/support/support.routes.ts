// ============================================================================
// SUPPORT & LIVE CHAT ROUTES — Visitors, Customers, Admin, Media & Calls
// ============================================================================

import express, { Router } from "express";
import type { AuthenticatedRequest } from "../../types/index.js";
import { SupportTickets, SupportMessages } from "../admin/admin.model.js";
import Users from "../users/users.model.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { sendSuccess, sendCreated } from "../../core/helpers/response.helper.js";
import { ForbiddenError, NotFoundError, UnauthorizedError, ValidationError } from "../../core/errors/AppError.js";
import {
  emitChatMessage,
  emitChatMessageUpdated,
  emitChatMessageDeleted,
  emitChatRead,
} from "../../services/websocket.service.js";
import {
  initResumableUpload,
  getResumableStatus,
  saveResumableChunk,
  completeResumableUpload,
} from "./resumable-upload.service.js";

const ADMIN_ROLES = new Set([
  "super_admin",
  "admin",
  "compliance_officer",
  "support_agent",
  "analyst",
]);

function isAdminRole(role?: string): boolean {
  return ADMIN_ROLES.has(String(role || "").toLowerCase());
}

interface AttachmentInput {
  url: string;
  resourceType: "image" | "video" | "raw" | "audio";
  format?: string;
  name?: string;
}

function normalizeAttachments(raw: unknown): AttachmentInput[] {
  if (!Array.isArray(raw)) return [];
  const results: AttachmentInput[] = [];
  for (const item of raw) {
    if (typeof item === "string" && item) {
      results.push({ url: item, resourceType: "raw", name: "Attachment" });
    } else if (item && typeof item === "object" && "url" in item && typeof (item as any).url === "string" && (item as any).url) {
      const rt = String((item as any).resourceType || "raw").toLowerCase();
      results.push({
        url: (item as any).url,
        resourceType: rt === "image" || rt === "video" || rt === "audio" ? rt : "raw",
        format: typeof (item as any).format === "string" ? (item as any).format : undefined,
        name: typeof (item as any).name === "string" ? (item as any).name : undefined,
      });
    }
  }
  return results;
}

function serializeMessage(m: any, ticketPublicId: string) {
  return {
    id: m.messageId,
    ticketId: ticketPublicId,
    senderId: m.sender,
    senderName: m.senderName || (m.senderType === "admin" ? "Support Admin" : m.senderType === "system" ? "System" : "Customer"),
    senderType: m.senderType,
    message: m.isUnsent ? "" : m.message || "",
    attachments: m.isUnsent ? [] : normalizeAttachments(m.attachments),
    readAt: m.readAt || null,
    editedAt: m.editedAt || null,
    deletedAt: m.deletedAt || null,
    isUnsent: Boolean(m.isUnsent),
    createdAt: m.createdAt,
  };
}

const router = Router();

// ============================================================================
// PUBLIC / VISITOR GUEST LIVE CHAT ROUTES
// ============================================================================

router.post("/live-chat/guest/upload/init", async (req, res, next) => {
  try {
    const { fileName, mimeType, totalSize, totalChunks } = req.body || {};
    const session = await initResumableUpload({
      fileName: String(fileName || "attachment"),
      mimeType: String(mimeType || "application/octet-stream"),
      totalSize: Number(totalSize),
      totalChunks: Number(totalChunks),
      userId: "guest",
    });
    sendCreated(res, session, "Upload session initialized");
  } catch (err) {
    next(err);
  }
});

router.post(
  "/live-chat/guest/upload/chunk",
  express.raw({ type: "application/octet-stream", limit: "2mb" }),
  async (req, res, next) => {
    try {
      const uploadId = String(req.query.uploadId || "");
      const chunkIndex = Number(req.query.chunkIndex);
      const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body ?? "");
      const status = await saveResumableChunk({ uploadId, chunkIndex, buffer });
      sendSuccess(res, status);
    } catch (err) {
      next(err);
    }
  },
);

router.get("/live-chat/guest/upload/status/:uploadId", async (req, res, next) => {
  try {
    const status = await getResumableStatus(String(req.params.uploadId));
    sendSuccess(res, status);
  } catch (err) {
    next(err);
  }
});

router.post("/live-chat/guest/upload/complete", async (req, res, next) => {
  try {
    const uploadId = String(req.body?.uploadId || "");
    const uploaded = await completeResumableUpload({ uploadId });
    sendCreated(res, uploaded, "Upload complete");
  } catch (err) {
    next(err);
  }
});

router.post("/live-chat/guest", async (req, res, next) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const ticketId = req.body?.ticketId ? String(req.body.ticketId).trim() : undefined;
    const message = String(req.body?.message || "").trim();
    const attachments = normalizeAttachments(req.body?.attachments);

    if (name.length < 2) throw new ValidationError("Please enter your full name");
    if (!email || !email.includes("@")) throw new ValidationError("Please enter a valid email address");
    if (!message && attachments.length === 0) throw new ValidationError("Message or attachment is required");

    const now = new Date();
    const bodyText = message || "Sent media attachment(s).";

    if (ticketId) {
      const existing = await SupportTickets.findOne({ ticketId, isGuest: true });
      if (existing) {
        if (existing.guestEmail && existing.guestEmail.toLowerCase() !== email) {
          throw new ForbiddenError("Email does not match this chat thread");
        }
        const msg = await SupportMessages.create({
          ticket: existing._id,
          sender: `guest:${email}`,
          senderName: name,
          senderType: "guest",
          message: bodyText,
          attachments,
        });
        existing.updatedAt = now;
        existing.lastMessageAt = now;
        await existing.save();

        const serialized = serializeMessage(msg, existing.ticketId);
        emitChatMessage(null, { ticketId: existing.ticketId, message: serialized });
        sendCreated(res, {
          ticketId: existing.ticketId,
          message: serialized,
        });
        return;
      }
    }

    const ticket = await SupportTickets.create({
      user: `guest:${email}`,
      isGuest: true,
      guestName: name,
      guestEmail: email,
      subject: `Live Chat: ${name}`,
      category: "other",
      priority: "medium",
      status: "open",
      description: bodyText,
      lastMessageAt: now,
    });

    const firstMsg = await SupportMessages.create({
      ticket: ticket._id,
      sender: `guest:${email}`,
      senderName: name,
      senderType: "guest",
      message: bodyText,
      attachments,
    });

    const welcomeMsg = await SupportMessages.create({
      ticket: ticket._id,
      sender: "system",
      senderName: "Support Desk",
      senderType: "system",
      message: `Welcome ${name}! Your live support thread has been routed to our team (${email}).`,
      attachments: [],
    });

    const sFirst = serializeMessage(firstMsg, ticket.ticketId);
    const sWelcome = serializeMessage(welcomeMsg, ticket.ticketId);

    emitChatMessage(null, { ticketId: ticket.ticketId, message: sFirst });
    sendCreated(res, {
      ticketId: ticket.ticketId,
      messages: [sFirst, sWelcome],
    });
  } catch (err) {
    next(err);
  }
});

router.get("/live-chat/guest/:ticketId", async (req, res, next) => {
  try {
    const ticketId = String(req.params.ticketId);
    const email = String(req.query.email || "").trim().toLowerCase();
    const ticket = await SupportTickets.findOne({ ticketId, isGuest: true }).lean();
    if (!ticket) throw new NotFoundError("Guest chat thread not found");
    if (email && ticket.guestEmail && ticket.guestEmail.toLowerCase() !== email) {
      throw new ForbiddenError("Email does not match this chat thread");
    }
    const msgs = await SupportMessages.find({ ticket: ticket._id, deletedAt: null })
      .sort({ createdAt: 1 })
      .lean();
    sendSuccess(res, {
      ticketId: ticket.ticketId,
      messages: msgs.map((m) => serializeMessage(m, ticket.ticketId)),
    });
  } catch (err) {
    next(err);
  }
});

router.patch("/live-chat/guest/:ticketId/messages/:messageId", async (req, res, next) => {
  try {
    const { ticketId, messageId } = req.params;
    const email = String(req.body?.email || "").trim().toLowerCase();
    const newMessage = String(req.body?.message || "").trim();
    if (!newMessage) throw new ValidationError("Updated message cannot be empty");

    const ticket = await SupportTickets.findOne({ ticketId, isGuest: true }).lean();
    if (!ticket) throw new NotFoundError("Guest chat thread not found");
    if (!email || ticket.guestEmail?.toLowerCase() !== email) {
      throw new ForbiddenError("Email does not match this chat thread");
    }

    const msg = await SupportMessages.findOne({ ticket: ticket._id, messageId, deletedAt: null });
    if (!msg) throw new NotFoundError("Message not found");
    if (msg.senderType !== "guest" || msg.sender !== `guest:${email}`) {
      throw new ForbiddenError("You can only edit your own messages");
    }
    if (msg.isUnsent) throw new ValidationError("Cannot edit an unsent message");

    msg.message = newMessage;
    msg.editedAt = new Date();
    await msg.save();

    const serialized = serializeMessage(msg, ticket.ticketId);
    emitChatMessageUpdated(null, { ticketId: ticket.ticketId, message: serialized });
    sendSuccess(res, { message: serialized }, "Message updated");
  } catch (err) {
    next(err);
  }
});

router.delete("/live-chat/guest/:ticketId/messages/:messageId", async (req, res, next) => {
  try {
    const { ticketId, messageId } = req.params;
    const email = String(req.query.email || req.body?.email || "").trim().toLowerCase();
    const mode = String(req.query.mode || req.body?.mode || "unsend").toLowerCase();

    const ticket = await SupportTickets.findOne({ ticketId, isGuest: true }).lean();
    if (!ticket) throw new NotFoundError("Guest chat thread not found");
    if (!email || ticket.guestEmail?.toLowerCase() !== email) {
      throw new ForbiddenError("Email does not match this chat thread");
    }

    const msg = await SupportMessages.findOne({ ticket: ticket._id, messageId });
    if (!msg) throw new NotFoundError("Message not found");
    if (msg.senderType !== "guest" || msg.sender !== `guest:${email}`) {
      throw new ForbiddenError("You can only delete your own messages");
    }

    if (mode === "unsend") {
      msg.isUnsent = true;
      msg.message = "";
      msg.attachments = [] as any;
      msg.editedAt = new Date();
      await msg.save();
      const serialized = serializeMessage(msg, ticket.ticketId);
      emitChatMessageUpdated(null, { ticketId: ticket.ticketId, message: serialized });
      sendSuccess(res, { message: serialized }, "Message unsent");
    } else {
      msg.deletedAt = new Date();
      await msg.save();
      emitChatMessageDeleted(null, { ticketId: ticket.ticketId, messageId });
      sendSuccess(res, { messageId, deleted: true }, "Message deleted");
    }
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// AUTHENTICATED ROUTES (CUSTOMERS & ADMINS)
// ============================================================================

router.use(authenticate);

// Authenticated resumable uploads
router.post("/upload/init", async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user) throw new UnauthorizedError("Authentication required");
    const { fileName, mimeType, totalSize, totalChunks } = req.body || {};
    const session = await initResumableUpload({
      fileName: String(fileName || "attachment"),
      mimeType: String(mimeType || "application/octet-stream"),
      totalSize: Number(totalSize),
      totalChunks: Number(totalChunks),
      userId: req.user.userId,
    });
    sendCreated(res, session, "Upload session initialized");
  } catch (err) {
    next(err);
  }
});

router.post(
  "/upload/chunk",
  express.raw({ type: "application/octet-stream", limit: "2mb" }),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const uploadId = String(req.query.uploadId || "");
      const chunkIndex = Number(req.query.chunkIndex);
      const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body ?? "");
      const status = await saveResumableChunk({ uploadId, chunkIndex, buffer });
      sendSuccess(res, status);
    } catch (err) {
      next(err);
    }
  },
);

router.get("/upload/status/:uploadId", async (req: AuthenticatedRequest, res, next) => {
  try {
    const status = await getResumableStatus(String(req.params.uploadId));
    sendSuccess(res, status);
  } catch (err) {
    next(err);
  }
});

router.post("/upload/complete", async (req: AuthenticatedRequest, res, next) => {
  try {
    const uploadId = String(req.body?.uploadId || "");
    const uploaded = await completeResumableUpload({ uploadId });
    sendCreated(res, uploaded, "Upload complete");
  } catch (err) {
    next(err);
  }
});

// List tickets (admin sees all, customer sees own)
router.get("/tickets", async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user) throw new UnauthorizedError("Authentication required");
    const admin = isAdminRole(req.user.role);

    const tickets = await SupportTickets.find(admin ? {} : { user: req.user.userId })
      .sort({ lastMessageAt: -1, updatedAt: -1 })
      .limit(admin ? 200 : 50)
      .lean();

    const ticketObjectIds = tickets.map((t) => t._id);
    const messages = ticketObjectIds.length
      ? await SupportMessages.find({ ticket: { $in: ticketObjectIds }, deletedAt: null })
          .sort({ createdAt: 1 })
          .lean()
      : [];

    const userIds = Array.from(
      new Set(tickets.filter((t) => !t.isGuest && t.user).map((t) => String(t.user))),
    );
    const users = userIds.length
      ? await Users.find({ userId: { $in: userIds } })
          .select("userId firstName lastName email phone")
          .lean()
      : [];
    const userMap = new Map(users.map((u: any) => [String(u.userId), u]));

    const msgMap = new Map<string, any[]>();
    for (const m of messages) {
      const k = String(m.ticket);
      if (!msgMap.has(k)) msgMap.set(k, []);
      msgMap.get(k)!.push(m);
    }

    const items = tickets.map((t: any) => {
      const rawMsgs = msgMap.get(String(t._id)) || [];
      const unreadCount = rawMsgs.filter((m) =>
        admin
          ? (m.senderType === "user" || m.senderType === "guest") && !m.readAt
          : m.senderType === "admin" && !m.readAt,
      ).length;

      const u = userMap.get(String(t.user));
      const userInfo = t.isGuest
        ? {
            id: t.user,
            fullName: t.guestName || "Visitor",
            email: t.guestEmail || "",
            isGuest: true,
          }
        : u
          ? {
              id: u.userId,
              fullName: `${u.firstName || ""} ${u.lastName || ""}`.trim() || u.email,
              email: u.email,
              phone: u.phone,
              isGuest: false,
            }
          : {
              id: t.user,
              fullName: "Customer",
              email: "",
              isGuest: false,
            };

      return {
        id: t.ticketId,
        ticketNumber: `SUP-${String(t.ticketId).slice(0, 8).toUpperCase()}`,
        userId: t.user,
        isGuest: Boolean(t.isGuest),
        subject: t.subject,
        category: t.category,
        priority: t.priority,
        status: t.status,
        unreadCount,
        user: userInfo,
        messages: rawMsgs.map((m) => serializeMessage(m, t.ticketId)),
        createdAt: t.createdAt,
        updatedAt: t.lastMessageAt || t.updatedAt,
      };
    });

    sendSuccess(res, { items });
  } catch (err) {
    next(err);
  }
});

// Total unread message count for sidebar & floating button badges
router.get("/unread-count", async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user) throw new UnauthorizedError("Authentication required");
    const admin = isAdminRole(req.user.role);

    if (admin) {
      const unreadCount = await SupportMessages.countDocuments({
        senderType: { $in: ["user", "guest"] },
        readAt: null,
        deletedAt: null,
      });
      sendSuccess(res, { unreadCount });
      return;
    }

    const userTickets = await SupportTickets.find({ user: req.user.userId })
      .select("_id")
      .lean();
    const ids = userTickets.map((t) => t._id);
    const unreadCount = ids.length
      ? await SupportMessages.countDocuments({
          ticket: { $in: ids },
          senderType: "admin",
          readAt: null,
          deletedAt: null,
        })
      : 0;
    sendSuccess(res, { unreadCount });
  } catch (err) {
    next(err);
  }
});

// Create a new support conversation / ticket
router.post("/tickets", async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user) throw new UnauthorizedError("Authentication required");
    const subject = String(req.body?.subject || "Support Conversation").trim();
    const message = String(req.body?.message || "").trim();
    const category = String(req.body?.category || "other").toLowerCase();
    const priority = String(req.body?.priority || "medium").toLowerCase();
    const attachments = normalizeAttachments(req.body?.attachments);

    if (!message && attachments.length === 0) {
      throw new ValidationError("Message or attachment is required");
    }

    const userDoc = await Users.findOne({ userId: req.user.userId })
      .select("firstName lastName email")
      .lean();
    const senderName = userDoc
      ? `${(userDoc as any).firstName || ""} ${(userDoc as any).lastName || ""}`.trim() || req.user.email
      : req.user.email || "Customer";

    const now = new Date();
    const bodyText = message || "Sent media attachment(s).";

    const ticket = await SupportTickets.create({
      user: req.user.userId,
      isGuest: false,
      subject,
      category: ["account", "transaction", "card", "loan", "technical", "billing", "other"].includes(category)
        ? category
        : "other",
      priority: ["low", "medium", "high", "urgent"].includes(priority) ? priority : "medium",
      status: "open",
      description: bodyText,
      lastMessageAt: now,
    });

    const msg = await SupportMessages.create({
      ticket: ticket._id,
      sender: req.user.userId,
      senderName,
      senderType: "user",
      message: bodyText,
      attachments,
    });

    const serializedMsg = serializeMessage(msg, ticket.ticketId);
    emitChatMessage(req.user.userId, { ticketId: ticket.ticketId, message: serializedMsg });

    sendCreated(res, {
      id: ticket.ticketId,
      ticketNumber: `SUP-${ticket.ticketId.slice(0, 8).toUpperCase()}`,
      userId: ticket.user,
      isGuest: false,
      subject: ticket.subject,
      status: ticket.status,
      priority: ticket.priority,
      unreadCount: 0,
      user: {
        id: req.user.userId,
        fullName: senderName,
        email: req.user.email,
      },
      messages: [serializedMsg],
      createdAt: ticket.createdAt,
      updatedAt: ticket.lastMessageAt,
    });
  } catch (err) {
    next(err);
  }
});

// Send reply message to ticket
router.post("/tickets/:id/messages", async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user) throw new UnauthorizedError("Authentication required");
    const admin = isAdminRole(req.user.role);
    const ticket = await SupportTickets.findOne({ ticketId: req.params.id });
    if (!ticket) throw new NotFoundError("Conversation not found");
    if (!admin && ticket.user !== req.user.userId) {
      throw new ForbiddenError("You do not have access to this conversation");
    }

    const message = String(req.body?.message || "").trim();
    const attachments = normalizeAttachments(req.body?.attachments);
    if (!message && attachments.length === 0) {
      throw new ValidationError("Message or attachment is required");
    }

    let senderName = req.user.email || (admin ? "Support Admin" : "Customer");
    if (!admin) {
      const userDoc = await Users.findOne({ userId: req.user.userId })
        .select("firstName lastName")
        .lean();
      if (userDoc) {
        senderName = `${(userDoc as any).firstName || ""} ${(userDoc as any).lastName || ""}`.trim() || senderName;
      }
    }

    const msg = await SupportMessages.create({
      ticket: ticket._id,
      sender: req.user.userId,
      senderName,
      senderType: admin ? "admin" : "user",
      message: message || "Sent media attachment(s).",
      attachments,
    });

    ticket.updatedAt = new Date();
    ticket.lastMessageAt = new Date();
    if (ticket.status === "closed") ticket.status = "open";
    await ticket.save();

    const serialized = serializeMessage(msg, ticket.ticketId);
    emitChatMessage(ticket.isGuest ? null : ticket.user, {
      ticketId: ticket.ticketId,
      message: serialized,
    });

    sendCreated(res, { message: serialized });
  } catch (err) {
    next(err);
  }
});

// Mark messages as read
router.post("/tickets/:id/read", async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user) throw new UnauthorizedError("Authentication required");
    const admin = isAdminRole(req.user.role);
    const ticket = await SupportTickets.findOne({ ticketId: req.params.id }).lean();
    if (!ticket) throw new NotFoundError("Conversation not found");
    if (!admin && ticket.user !== req.user.userId) {
      throw new ForbiddenError("You do not have access to this conversation");
    }

    const now = new Date();
    const result = await SupportMessages.updateMany(
      {
        ticket: ticket._id,
        readAt: null,
        deletedAt: null,
        senderType: admin ? { $in: ["user", "guest"] } : "admin",
      },
      { $set: { readAt: now } },
    );

    if (result.modifiedCount > 0) {
      emitChatRead(ticket.isGuest ? null : ticket.user, {
        ticketId: ticket.ticketId,
        readerRole: admin ? "admin" : "user",
        readAt: now.toISOString(),
      });
    }

    sendSuccess(res, { updated: result.modifiedCount, readAt: now.toISOString() });
  } catch (err) {
    next(err);
  }
});

// Edit a message (sender only)
router.patch("/tickets/:id/messages/:messageId", async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user) throw new UnauthorizedError("Authentication required");
    const admin = isAdminRole(req.user.role);
    const ticket = await SupportTickets.findOne({ ticketId: req.params.id }).lean();
    if (!ticket) throw new NotFoundError("Conversation not found");
    if (!admin && ticket.user !== req.user.userId) {
      throw new ForbiddenError("You do not have access to this conversation");
    }

    const msg = await SupportMessages.findOne({
      ticket: ticket._id,
      messageId: req.params.messageId,
      deletedAt: null,
    });
    if (!msg) throw new NotFoundError("Message not found");
    if (msg.sender !== req.user.userId && !admin) {
      throw new ForbiddenError("You can only edit your own messages");
    }
    if (msg.isUnsent) throw new ValidationError("Cannot edit an unsent message");

    const newMessage = String(req.body?.message || "").trim();
    if (!newMessage) throw new ValidationError("Updated message cannot be empty");

    msg.message = newMessage;
    msg.editedAt = new Date();
    await msg.save();

    const serialized = serializeMessage(msg, ticket.ticketId);
    emitChatMessageUpdated(ticket.isGuest ? null : ticket.user, {
      ticketId: ticket.ticketId,
      message: serialized,
    });

    sendSuccess(res, { message: serialized }, "Message updated");
  } catch (err) {
    next(err);
  }
});

// Delete or unsend a message (?mode=unsend | ?mode=delete)
router.delete("/tickets/:id/messages/:messageId", async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user) throw new UnauthorizedError("Authentication required");
    const admin = isAdminRole(req.user.role);
    const mode = String(req.query.mode || req.body?.mode || "unsend").toLowerCase();
    const ticket = await SupportTickets.findOne({ ticketId: req.params.id }).lean();
    if (!ticket) throw new NotFoundError("Conversation not found");
    if (!admin && ticket.user !== req.user.userId) {
      throw new ForbiddenError("You do not have access to this conversation");
    }

    const msg = await SupportMessages.findOne({
      ticket: ticket._id,
      messageId: req.params.messageId,
    });
    if (!msg) throw new NotFoundError("Message not found");
    if (msg.sender !== req.user.userId && !admin) {
      throw new ForbiddenError("You can only delete or unsend your own messages");
    }

    if (mode === "unsend") {
      msg.isUnsent = true;
      msg.message = "";
      msg.attachments = [] as any;
      msg.editedAt = new Date();
      await msg.save();
      const serialized = serializeMessage(msg, ticket.ticketId);
      emitChatMessageUpdated(ticket.isGuest ? null : ticket.user, {
        ticketId: ticket.ticketId,
        message: serialized,
      });
      sendSuccess(res, { message: serialized }, "Message unsent");
    } else {
      msg.deletedAt = new Date();
      await msg.save();
      emitChatMessageDeleted(ticket.isGuest ? null : ticket.user, {
        ticketId: ticket.ticketId,
        messageId: msg.messageId,
      });
      sendSuccess(res, { messageId: msg.messageId, deleted: true }, "Message deleted");
    }
  } catch (err) {
    next(err);
  }
});

export default router;
