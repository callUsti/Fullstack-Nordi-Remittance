import { Server as HttpServer } from "http";
import { Socket, Server as SocketIOServer } from "socket.io";
import Logger from "../logs/logger.js";
import { verifyAccessToken } from "../core/helpers/token.helper.js";
import { SupportTickets, SupportMessages } from "../modules/admin/admin.model.js";

const ADMIN_ROLES = new Set([
  "super_admin",
  "admin",
  "compliance_officer",
  "support_agent",
  "analyst",
]);

interface PendingCall {
  callerUserId: string;
  callerName: string;
  targetUserId: string;
  ticketId?: string;
  startedAt: number;
  timeoutHandle: ReturnType<typeof setTimeout>;
}

interface ActiveCall {
  callerUserId: string;
  callerName: string;
  targetUserId: string;
  ticketId?: string;
  answeredAt: number;
  ongoingMessageId?: string;
}

class SocketManager {
  private io: SocketIOServer;
  private connectedUsers: Map<string, Socket> = new Map();
  private onlineUserCounts: Map<string, number> = new Map();
  private pendingCalls: Map<string, PendingCall> = new Map();
  private activeCalls: Map<string, ActiveCall> = new Map();

  constructor(httpServer: HttpServer, corsOrigin: string | string[] = "*") {
    this.io = new SocketIOServer(httpServer, {
      cors: {
        origin: corsOrigin,
        methods: ["GET", "POST"],
        credentials: true,
      },
      pingTimeout: 60000,
      pingInterval: 25000,
      transports: ["websocket", "polling"],
    });

    this.setupConnection();
  }

  private callKey(targetUserId: string, ticketId?: string): string {
    return `${targetUserId}:${ticketId ?? "default"}`;
  }

  private formatCallDuration(ms: number): string {
    const totalSeconds = Math.max(0, Math.round(ms / 1000));
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    const pad = (n: number) => String(n).padStart(2, "0");
    return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
  }

  private clearPendingCall(targetUserId: string, ticketId?: string): PendingCall | undefined {
    const key = this.callKey(targetUserId, ticketId);
    const existing = this.pendingCalls.get(key);
    if (existing) {
      clearTimeout(existing.timeoutHandle);
      this.pendingCalls.delete(key);
    }
    return existing;
  }

  private takeActiveCall(targetUserId: string, ticketId?: string): ActiveCall | undefined {
    const exactKey = this.callKey(targetUserId, ticketId);
    const exact = this.activeCalls.get(exactKey);
    if (exact) {
      this.activeCalls.delete(exactKey);
      return exact;
    }
    for (const [key, entry] of this.activeCalls.entries()) {
      if (entry.targetUserId === targetUserId && (!ticketId || entry.ticketId === ticketId)) {
        this.activeCalls.delete(key);
        return entry;
      }
    }
    return undefined;
  }

  private async recordCallEventBubble(opts: {
    callerUserId: string;
    callerName: string;
    targetUserId: string;
    ticketId?: string;
    kind: "MISSED" | "DECLINED" | "ONGOING" | "ENDED";
    reason: string;
    durationLabel?: string;
    startedAtMs?: number;
    updateMessageId?: string;
  }): Promise<string | undefined> {
    const {
      callerUserId,
      callerName,
      targetUserId,
      ticketId,
      kind,
      reason,
      durationLabel,
      startedAtMs,
      updateMessageId,
    } = opts;

    let persistedMessageId: string | undefined;

    if (ticketId) {
      try {
        const ticket = await SupportTickets.findOne({ ticketId }).lean();
        if (ticket) {
          const text =
            kind === "MISSED"
              ? `[CALL_EVENT:MISSED] Missed audio call from ${callerName} · ${durationLabel || "Rang 00:00"}`
              : kind === "DECLINED"
                ? `[CALL_EVENT:DECLINED] Audio call rejected by customer · ${durationLabel || "Rang 00:00"}`
                : kind === "ONGOING"
                  ? `[CALL_EVENT:ONGOING] Ongoing audio call · ${startedAtMs ?? Date.now()}`
                  : `[CALL_EVENT:ENDED] Audio call ended · Duration ${durationLabel || "00:00"}`;

          const doc = updateMessageId
            ? await SupportMessages.findOneAndUpdate(
                { messageId: updateMessageId },
                { $set: { message: text } },
                { new: true },
              ).lean()
            : (
                await SupportMessages.create({
                  ticket: ticket._id,
                  sender: callerUserId,
                  senderName: callerName,
                  senderType: "admin",
                  message: text,
                  attachments: [],
                })
              ).toObject();

          if (doc) {
            persistedMessageId = doc.messageId;
            await SupportTickets.updateOne(
              { _id: ticket._id },
              { $set: { updatedAt: new Date(), lastMessageAt: new Date() } },
            );

            const dto = {
              id: doc.messageId,
              ticketId: ticket.ticketId,
              senderId: doc.sender,
              senderName: doc.senderName || callerName,
              senderType: doc.senderType,
              message: doc.message,
              attachments: doc.attachments || [],
              readAt: doc.readAt || null,
              editedAt: doc.editedAt || null,
              deletedAt: doc.deletedAt || null,
              isUnsent: Boolean(doc.isUnsent),
              createdAt: doc.createdAt,
            };

            if (updateMessageId) {
              this.emitChatMessageUpdated(ticket.user, { ticketId: ticket.ticketId, message: dto });
            } else {
              this.emitChatMessage(ticket.user, { ticketId: ticket.ticketId, message: dto });
            }
          }
        }
      } catch (err) {
        Logger.warn("[WebSocket] Failed to persist call event bubble", { err, ticketId });
      }
    }

    if (kind === "MISSED") {
      this.io.to(`user:${targetUserId}`).emit("call:missed", {
        callerUserId,
        callerName,
        ticketId,
        reason,
      });
      this.io.to(`user:${callerUserId}`).emit("call:missed", {
        targetUserId,
        ticketId,
        reason,
      });
    }

    return persistedMessageId;
  }

  private setupConnection(): void {
    // JWT / userId authentication middleware
    this.io.use((socket, next) => {
      try {
        const authToken =
          (socket.handshake.auth?.token as string | undefined) ||
          socket.handshake.headers.authorization?.replace(/^Bearer\s+/i, "");

        if (authToken) {
          const decoded = verifyAccessToken(authToken);
          (socket as any).userId = decoded.userId;
          (socket as any).userRole = decoded.role || "user";
          (socket as any).userEmail = decoded.email || "";
          (socket as any).isAdmin = ADMIN_ROLES.has(String(decoded.role || "").toLowerCase());
          return next();
        }

        // Legacy fallback (unauthenticated visitor sockets cannot emit admin events)
        const queryUserId = socket.handshake.auth?.userId || socket.handshake.query?.userId;
        if (queryUserId) {
          (socket as any).userId = String(queryUserId);
          (socket as any).isAdmin = false;
        }
        return next();
      } catch {
        // Still allow connection without elevated privileges if token expired
        return next();
      }
    });

    this.io.on("connection", (socket: Socket) => {
      const userId = (socket as any).userId as string | undefined;
      const isAdmin = Boolean((socket as any).isAdmin);

      Logger.info(`[WebSocket] Client connected: ${socket.id}${userId ? ` (user=${userId}, admin=${isAdmin})` : ""}`);
      this.connectedUsers.set(socket.id, socket);

      if (userId) {
        socket.join(`user:${userId}`);
        if (isAdmin) {
          socket.join("admins");
        }

        const prevCount = this.onlineUserCounts.get(userId) ?? 0;
        this.onlineUserCounts.set(userId, prevCount + 1);
        if (prevCount === 0) {
          this.io.to("admins").emit("presence:update", { userId, online: true });
        }
        if (isAdmin) {
          socket.emit("presence:snapshot", {
            onlineUserIds: Array.from(this.onlineUserCounts.keys()),
          });
        }
      }

      socket.on("disconnect", (reason: string) => {
        Logger.info(`[WebSocket] Client disconnected: ${socket.id} — ${reason}`);
        this.connectedUsers.delete(socket.id);

        if (userId) {
          const curr = this.onlineUserCounts.get(userId) ?? 1;
          if (curr <= 1) {
            this.onlineUserCounts.delete(userId);
            this.io.to("admins").emit("presence:update", { userId, online: false });
          } else {
            this.onlineUserCounts.set(userId, curr - 1);
          }
          socket.leave(`user:${userId}`);
        }
      });

      socket.on("error", (error: Error) => {
        Logger.error(`[WebSocket] Socket error ${socket.id}`, { error });
      });

      this.registerEvents(socket, userId, isAdmin);
    });
  }

  private registerEvents(socket: Socket, userId: string | undefined, isAdmin: boolean): void {
    socket.on("join_room", (room: string) => {
      socket.join(room);
      socket.emit("joined_room", { room, socketId: socket.id });
    });

    socket.on("leave_room", (room: string) => {
      socket.leave(room);
      socket.emit("left_room", { room, socketId: socket.id });
    });

    socket.on("authenticate", (data: { userId: string }) => {
      if (data?.userId) {
        (socket as any).userId = data.userId;
        socket.join(`user:${data.userId}`);
        socket.emit("authenticated", { success: true });
      }
    });

    socket.on("presence:request", () => {
      if (isAdmin) {
        socket.emit("presence:snapshot", {
          onlineUserIds: Array.from(this.onlineUserCounts.keys()),
        });
      }
    });

    socket.on(
      "chat:activity",
      (rawPayload: {
        ticketId?: string;
        targetUserId?: string;
        activity?: "idle" | "typing" | "recording";
      }) => {
        if (!rawPayload?.ticketId || !rawPayload?.activity) return;
        const eventPayload = {
          ticketId: rawPayload.ticketId,
          userId: userId || socket.id,
          senderRole: isAdmin ? "admin" : "user",
          activity: rawPayload.activity,
        };
        if (isAdmin && rawPayload.targetUserId) {
          this.io.to(`user:${rawPayload.targetUserId}`).emit("chat:activity", eventPayload);
        } else {
          this.io.to("admins").emit("chat:activity", eventPayload);
        }
      },
    );

    socket.on("send_message", (data: { room?: string; message: any }) => {
      const payload = {
        ...data,
        socketId: socket.id,
        timestamp: Date.now(),
      };
      if (data.room) {
        this.io.to(data.room).emit("new_message", payload);
      } else {
        this.io.emit("new_message", payload);
      }
    });

    // ── Audio-only WebRTC call signaling (ONLY Admin can initiate calls) ───
    socket.on(
      "call:invite",
      (rawPayload: { targetUserId?: string; ticketId?: string; callerName?: string }) => {
        if (!isAdmin || !userId) {
          socket.emit("error", { code: "FORBIDDEN", message: "Only admin can initiate calls" });
          return;
        }
        if (!rawPayload?.targetUserId) return;

        const targetUserId = rawPayload.targetUserId;
        const callerName = rawPayload.callerName || "Support Admin";
        const ticketId = rawPayload.ticketId;

        this.clearPendingCall(targetUserId, ticketId);

        // If customer is offline, immediately record missed call bubble
        if ((this.onlineUserCounts.get(targetUserId) ?? 0) === 0) {
          void this.recordCallEventBubble({
            callerUserId: userId,
            callerName,
            targetUserId,
            ticketId,
            kind: "MISSED",
            reason: "offline",
          });
          return;
        }

        const timeoutHandle = setTimeout(() => {
          const pending = this.clearPendingCall(targetUserId, ticketId);
          if (pending) {
            void this.recordCallEventBubble({
              callerUserId: pending.callerUserId,
              callerName: pending.callerName,
              targetUserId: pending.targetUserId,
              ticketId: pending.ticketId,
              kind: "MISSED",
              reason: "timeout",
            });
          }
        }, 35_000);

        this.pendingCalls.set(this.callKey(targetUserId, ticketId), {
          callerUserId: userId,
          callerName,
          targetUserId,
          ticketId,
          startedAt: Date.now(),
          timeoutHandle,
        });

        this.io.to(`user:${targetUserId}`).emit("call:incoming", {
          callerUserId: userId,
          callerName,
          ticketId,
        });
      },
    );

    socket.on("call:accept", async (rawPayload: { targetUserId?: string; ticketId?: string }) => {
      if (!userId) return;
      const pending = this.clearPendingCall(userId, rawPayload?.ticketId);
      const answeredAt = Date.now();
      const ongoingMessageId = await this.recordCallEventBubble({
        callerUserId: pending?.callerUserId ?? rawPayload?.targetUserId ?? userId,
        callerName: pending?.callerName ?? "Support Admin",
        targetUserId: userId,
        ticketId: rawPayload?.ticketId,
        kind: "ONGOING",
        reason: "accepted",
        startedAtMs: answeredAt,
      });

      this.activeCalls.set(this.callKey(userId, rawPayload?.ticketId), {
        callerUserId: pending?.callerUserId ?? rawPayload?.targetUserId ?? userId,
        callerName: pending?.callerName ?? "Support Admin",
        targetUserId: userId,
        ticketId: rawPayload?.ticketId,
        answeredAt,
        ongoingMessageId,
      });

      if (rawPayload?.targetUserId) {
        this.io.to(`user:${rawPayload.targetUserId}`).emit("call:accepted", {
          byUserId: userId,
          ticketId: rawPayload.ticketId,
        });
      }
    });

    socket.on("call:reject", (rawPayload: { targetUserId?: string; ticketId?: string }) => {
      if (!userId) return;
      const pending = this.clearPendingCall(userId, rawPayload?.ticketId);
      if (rawPayload?.targetUserId) {
        this.io.to(`user:${rawPayload.targetUserId}`).emit("call:rejected", {
          byUserId: userId,
          ticketId: rawPayload.ticketId,
        });
      }
      if (!isAdmin && rawPayload?.ticketId) {
        const rangLabel = pending ? `Rang ${this.formatCallDuration(Date.now() - pending.startedAt)}` : undefined;
        void this.recordCallEventBubble({
          callerUserId: pending?.callerUserId ?? rawPayload.targetUserId ?? userId,
          callerName: pending?.callerName ?? "Support Admin",
          targetUserId: userId,
          ticketId: rawPayload.ticketId,
          kind: "DECLINED",
          reason: "declined",
          durationLabel: rangLabel,
        });
      }
    });

    socket.on("call:offer", (rawPayload: { targetUserId?: string; sdp?: unknown; ticketId?: string }) => {
      if (!isAdmin || !userId || !rawPayload?.targetUserId) return;
      this.io.to(`user:${rawPayload.targetUserId}`).emit("call:offer", {
        fromUserId: userId,
        sdp: rawPayload.sdp,
        ticketId: rawPayload.ticketId,
      });
    });

    socket.on("call:answer", (rawPayload: { targetUserId?: string; sdp?: unknown; ticketId?: string }) => {
      if (!userId || !rawPayload?.targetUserId) return;
      this.io.to(`user:${rawPayload.targetUserId}`).emit("call:answer", {
        fromUserId: userId,
        sdp: rawPayload.sdp,
        ticketId: rawPayload.ticketId,
      });
    });

    socket.on("call:ice", (rawPayload: { targetUserId?: string; candidate?: unknown; ticketId?: string }) => {
      if (!userId || !rawPayload?.targetUserId) return;
      this.io.to(`user:${rawPayload.targetUserId}`).emit("call:ice", {
        fromUserId: userId,
        candidate: rawPayload.candidate,
        ticketId: rawPayload.ticketId,
      });
    });

    socket.on("call:hangup", (rawPayload: { targetUserId?: string; ticketId?: string }) => {
      if (!userId) return;
      const targetUserId = isAdmin ? rawPayload?.targetUserId : userId;

      if (targetUserId) {
        const active = this.takeActiveCall(targetUserId, rawPayload?.ticketId);
        if (active) {
          void this.recordCallEventBubble({
            callerUserId: active.callerUserId,
            callerName: active.callerName,
            targetUserId: active.targetUserId,
            ticketId: active.ticketId,
            kind: "ENDED",
            reason: "ended",
            durationLabel: this.formatCallDuration(Date.now() - active.answeredAt),
            updateMessageId: active.ongoingMessageId,
          });
        } else if (isAdmin) {
          const pending = this.clearPendingCall(targetUserId, rawPayload?.ticketId);
          if (pending) {
            void this.recordCallEventBubble({
              callerUserId: pending.callerUserId,
              callerName: pending.callerName,
              targetUserId: pending.targetUserId,
              ticketId: pending.ticketId,
              kind: "MISSED",
              reason: "cancelled",
            });
          }
        } else {
          this.clearPendingCall(userId, rawPayload?.ticketId);
        }
      }

      if (rawPayload?.targetUserId) {
        this.io.to(`user:${rawPayload.targetUserId}`).emit("call:hangup", {
          byUserId: userId,
          ticketId: rawPayload.ticketId,
        });
      } else if (!isAdmin) {
        this.io.to("admins").emit("call:hangup", {
          byUserId: userId,
          ticketId: rawPayload?.ticketId,
        });
      }
    });
  }

  // Public API methods
  public emitToSocket(socketId: string, event: string, data: any): boolean {
    const socket = this.connectedUsers.get(socketId);
    if (socket) {
      socket.emit(event, data);
      return true;
    }
    return false;
  }

  public emitToRoom(room: string, event: string, data: any): void {
    this.io.to(room).emit(event, data);
  }

  public broadcast(event: string, data: any): void {
    this.io.emit(event, data);
  }

  public emitToUser(userId: string, event: string, data: any): void {
    this.io.to(`user:${userId}`).emit(event, data);
  }

  public emitChatMessage(targetUserId: string | null, payload: any): void {
    this.io.to("admins").emit("chat:message", payload);
    if (targetUserId) {
      this.io.to(`user:${targetUserId}`).emit("chat:message", payload);
    }
  }

  public emitChatMessageUpdated(targetUserId: string | null, payload: any): void {
    this.io.to("admins").emit("chat:message:updated", payload);
    if (targetUserId) {
      this.io.to(`user:${targetUserId}`).emit("chat:message:updated", payload);
    }
  }

  public emitChatMessageDeleted(targetUserId: string | null, payload: any): void {
    this.io.to("admins").emit("chat:message:deleted", payload);
    if (targetUserId) {
      this.io.to(`user:${targetUserId}`).emit("chat:message:deleted", payload);
    }
  }

  public emitChatRead(targetUserId: string | null, payload: any): void {
    this.io.to("admins").emit("chat:read", payload);
    if (targetUserId) {
      this.io.to(`user:${targetUserId}`).emit("chat:read", payload);
    }
  }

  public getConnectedCount(): number {
    return this.connectedUsers.size;
  }

  public isConnected(socketId: string): boolean {
    return this.connectedUsers.has(socketId);
  }

  public disconnectSocket(socketId: string): void {
    const socket = this.connectedUsers.get(socketId);
    if (socket) socket.disconnect(true);
  }

  public getIO(): SocketIOServer {
    return this.io;
  }

  public onEvent(event: string, handler: (socket: Socket, ...args: any[]) => void): void {
    this.io.on("connection", (socket: Socket) => {
      socket.on(event, (...args: any[]) => handler(socket, ...args));
    });
  }
}

let socketManagerInstance: SocketManager | undefined;

export const createSocketManager = (httpServer: HttpServer, corsOrigin?: string | string[]): SocketManager => {
  socketManagerInstance = new SocketManager(httpServer, corsOrigin);
  return socketManagerInstance;
};

export const getSocketManager = (): SocketManager | undefined => socketManagerInstance;

export const initializeWebSocket = (httpServer: HttpServer, corsOrigin?: string | string[]): SocketManager => {
  const manager = createSocketManager(httpServer, corsOrigin);
  Logger.info("[WebSocket] ✅ Server initialized with live chat, presence & WebRTC call signaling");
  return manager;
};

export const disconnectWebSocket = async (): Promise<void> => {
  const manager = getSocketManager();
  if (manager) {
    await new Promise<void>((resolve) => manager.getIO().close(() => resolve()));
    Logger.info("[WebSocket] Server closed");
  }
};

export const emitToUser = (userId: string, event: string, data: any): void => {
  getSocketManager()?.emitToUser(userId, event, data);
};

export const broadcast = (event: string, data: any): void => {
  getSocketManager()?.broadcast(event, data);
};

export const emitToRoom = (room: string, event: string, data: any): void => {
  getSocketManager()?.emitToRoom(room, event, data);
};

export const emitChatMessage = (targetUserId: string | null, payload: any): void => {
  getSocketManager()?.emitChatMessage(targetUserId, payload);
};

export const emitChatMessageUpdated = (targetUserId: string | null, payload: any): void => {
  getSocketManager()?.emitChatMessageUpdated(targetUserId, payload);
};

export const emitChatMessageDeleted = (targetUserId: string | null, payload: any): void => {
  getSocketManager()?.emitChatMessageDeleted(targetUserId, payload);
};

export const emitChatRead = (targetUserId: string | null, payload: any): void => {
  getSocketManager()?.emitChatRead(targetUserId, payload);
};

export { SocketManager };
