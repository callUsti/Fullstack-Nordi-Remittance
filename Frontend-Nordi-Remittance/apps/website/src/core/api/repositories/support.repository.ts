// ============================================================================
// SUPPORT & LIVE CHAT REPOSITORY — Visitors, Customers, Admin, Edit/Delete/Unsend
// ============================================================================

import apiClient from "@core/api/client";

export interface ChatAttachment {
  url: string;
  resourceType: "image" | "video" | "raw" | "audio";
  format?: string;
  name?: string;
}

export interface SupportMessageDto {
  id: string;
  ticketId: string;
  senderId: string;
  senderName?: string;
  senderType: "user" | "admin" | "guest" | "system";
  message: string;
  attachments: ChatAttachment[];
  readAt?: string | null;
  editedAt?: string | null;
  deletedAt?: string | null;
  isUnsent?: boolean;
  createdAt: string;
}

export interface SupportTicketDto {
  id: string;
  ticketNumber: string;
  userId: string;
  isGuest?: boolean;
  subject: string;
  category?: string;
  priority: string;
  status: string;
  unreadCount: number;
  user?: {
    id: string;
    fullName: string;
    email: string;
    phone?: string;
    isGuest?: boolean;
  };
  messages: SupportMessageDto[];
  createdAt: string;
  updatedAt: string;
}

function unwrap<T>(res: unknown): T {
  const obj = res as { data?: T } | null;
  return (obj?.data ?? res) as T;
}

export const supportRepository = {
  async listTickets(): Promise<{ items: SupportTicketDto[] }> {
    const res = await apiClient.get("/support/tickets");
    const data = unwrap<{ items?: SupportTicketDto[] }>(res.data);
    return { items: data?.items ?? [] };
  },

  async getUnreadCount(): Promise<{ unreadCount: number }> {
    const res = await apiClient.get("/support/unread-count");
    const data = unwrap<{ unreadCount?: number }>(res.data);
    return { unreadCount: Number(data?.unreadCount ?? 0) };
  },

  async createTicket(dto: {
    subject: string;
    message: string;
    category?: string;
    priority?: "low" | "medium" | "high" | "urgent";
    attachments?: ChatAttachment[];
  }): Promise<SupportTicketDto> {
    const res = await apiClient.post("/support/tickets", dto);
    return unwrap<SupportTicketDto>(res.data);
  },

  async replyTicket(
    ticketId: string,
    dto: { message: string; attachments?: ChatAttachment[] },
  ): Promise<{ message: SupportMessageDto }> {
    const res = await apiClient.post(`/support/tickets/${encodeURIComponent(ticketId)}/messages`, dto);
    return unwrap<{ message: SupportMessageDto }>(res.data);
  },

  async markTicketRead(ticketId: string): Promise<{ updated: number; readAt: string }> {
    const res = await apiClient.post(`/support/tickets/${encodeURIComponent(ticketId)}/read`);
    return unwrap<{ updated: number; readAt: string }>(res.data);
  },

  async editMessage(
    ticketId: string,
    messageId: string,
    message: string,
  ): Promise<{ message: SupportMessageDto }> {
    const res = await apiClient.patch(
      `/support/tickets/${encodeURIComponent(ticketId)}/messages/${encodeURIComponent(messageId)}`,
      { message },
    );
    return unwrap<{ message: SupportMessageDto }>(res.data);
  },

  async deleteOrUnsendMessage(
    ticketId: string,
    messageId: string,
    mode: "unsend" | "delete",
  ): Promise<{ message?: SupportMessageDto; messageId?: string; deleted?: boolean }> {
    const res = await apiClient.delete(
      `/support/tickets/${encodeURIComponent(ticketId)}/messages/${encodeURIComponent(messageId)}?mode=${mode}`,
    );
    return unwrap(res.data);
  },

  // ── Public / Guest Visitor Endpoints ───────────────────────────────────
  async sendGuestMessage(dto: {
    name: string;
    email: string;
    ticketId?: string;
    message: string;
    attachments?: ChatAttachment[];
  }): Promise<{
    ticketId: string;
    message?: SupportMessageDto;
    messages?: SupportMessageDto[];
  }> {
    const res = await apiClient.post("/support/live-chat/guest", dto);
    return unwrap(res.data);
  },

  async getGuestThread(ticketId: string, email: string): Promise<{ ticketId: string; messages: SupportMessageDto[] }> {
    const res = await apiClient.get(
      `/support/live-chat/guest/${encodeURIComponent(ticketId)}?email=${encodeURIComponent(email)}`,
    );
    return unwrap(res.data);
  },

  async editGuestMessage(
    ticketId: string,
    messageId: string,
    email: string,
    message: string,
  ): Promise<{ message: SupportMessageDto }> {
    const res = await apiClient.patch(
      `/support/live-chat/guest/${encodeURIComponent(ticketId)}/messages/${encodeURIComponent(messageId)}`,
      { email, message },
    );
    return unwrap(res.data);
  },

  async deleteOrUnsendGuestMessage(
    ticketId: string,
    messageId: string,
    email: string,
    mode: "unsend" | "delete",
  ): Promise<{ message?: SupportMessageDto; messageId?: string; deleted?: boolean }> {
    const res = await apiClient.delete(
      `/support/live-chat/guest/${encodeURIComponent(ticketId)}/messages/${encodeURIComponent(messageId)}?email=${encodeURIComponent(email)}&mode=${mode}`,
    );
    return unwrap(res.data);
  },
};
