// ============================================================================
// SUPPORT & LIVE CHAT REACT QUERY HOOKS
// ============================================================================

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supportRepository, type ChatAttachment } from "@core/api/repositories/support.repository";

export const SUPPORT_QUERY_KEYS = {
  tickets: ["support", "tickets"] as const,
  unreadCount: ["support", "unread-count"] as const,
};

export function useSupportTicketsQuery(enabled = true) {
  return useQuery({
    queryKey: SUPPORT_QUERY_KEYS.tickets,
    queryFn: () => supportRepository.listTickets(),
    enabled,
    staleTime: 10_000,
  });
}

export function useSupportUnreadCountQuery(enabled = true) {
  return useQuery({
    queryKey: SUPPORT_QUERY_KEYS.unreadCount,
    queryFn: () => supportRepository.getUnreadCount(),
    enabled,
    refetchInterval: 15_000,
  });
}

export function useMarkTicketReadMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ticketId: string) => supportRepository.markTicketRead(ticketId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SUPPORT_QUERY_KEYS.tickets });
      void queryClient.invalidateQueries({ queryKey: SUPPORT_QUERY_KEYS.unreadCount });
    },
  });
}

export function useCreateTicketMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: {
      subject: string;
      message: string;
      category?: string;
      priority?: "low" | "medium" | "high" | "urgent";
      attachments?: ChatAttachment[];
    }) => supportRepository.createTicket(dto),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SUPPORT_QUERY_KEYS.tickets });
      void queryClient.invalidateQueries({ queryKey: SUPPORT_QUERY_KEYS.unreadCount });
    },
  });
}
