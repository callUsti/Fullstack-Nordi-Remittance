// ============================================================================
// SUPPORT CHAT STORE — Global Zustand state for floating chats & inbox
// ============================================================================

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  ChatAttachment,
  SupportMessageDto,
  SupportTicketDto,
} from "@core/api/repositories/support.repository";

interface FloatingChatState {
  open: boolean;
  guestName: string;
  guestEmail: string;
  guestConfirmed: boolean;
  ticketId: string | undefined;
  adminTickets: SupportTicketDto[];
  text: string;
  messages: SupportMessageDto[];
  pendingAttachments: ChatAttachment[];
  sending: boolean;
  recording: boolean;
  recordSeconds: number;
  error: string | null;
}

interface WorkspaceChatState {
  selectedTicketId: string | null;
  mobileView: "list" | "chat";
  creatingNew: boolean;
  newSubject: string;
  search: string;
  replyText: string;
  sending: boolean;
  recording: boolean;
  recordSeconds: number;
  pendingAttachments: ChatAttachment[];
  error: string | null;
}

interface SupportChatStoreState {
  onlineUserMap: Record<string, boolean>;
  activityByTicket: Record<string, "typing" | "recording" | undefined>;
  adminFloating: FloatingChatState;
  customerFloating: FloatingChatState;
  workspace: WorkspaceChatState;
  setOnlineSnapshot: (userIds: string[]) => void;
  setUserOnline: (userId: string, online: boolean) => void;
  setTicketActivity: (ticketId: string, activity: "typing" | "recording" | undefined) => void;
  setAdminFloating: (
    patch: Partial<FloatingChatState> | ((prev: FloatingChatState) => Partial<FloatingChatState>),
  ) => void;
  setCustomerFloating: (
    patch: Partial<FloatingChatState> | ((prev: FloatingChatState) => Partial<FloatingChatState>),
  ) => void;
  setWorkspace: (
    patch: Partial<WorkspaceChatState> | ((prev: WorkspaceChatState) => Partial<WorkspaceChatState>),
  ) => void;
}

const createInitialFloating = (): FloatingChatState => ({
  open: false,
  guestName: "",
  guestEmail: "",
  guestConfirmed: false,
  ticketId: undefined,
  adminTickets: [],
  text: "",
  messages: [],
  pendingAttachments: [],
  sending: false,
  recording: false,
  recordSeconds: 0,
  error: null,
});

export const useSupportChatStore = create<SupportChatStoreState>()(
  persist(
    (set) => ({
      onlineUserMap: {},
      activityByTicket: {},
      adminFloating: createInitialFloating(),
      customerFloating: createInitialFloating(),
      workspace: {
        selectedTicketId: null,
        mobileView: "list",
        creatingNew: false,
        newSubject: "",
        search: "",
        replyText: "",
        sending: false,
        recording: false,
        recordSeconds: 0,
        pendingAttachments: [],
        error: null,
      },
      setOnlineSnapshot: (userIds) =>
        set(() => {
          const next: Record<string, boolean> = {};
          for (const id of userIds) next[id] = true;
          return { onlineUserMap: next };
        }),
      setUserOnline: (userId, online) =>
        set((state) => {
          const next = { ...state.onlineUserMap };
          if (online) next[userId] = true;
          else delete next[userId];
          return { onlineUserMap: next };
        }),
      setTicketActivity: (ticketId, activity) =>
        set((state) => ({
          activityByTicket: { ...state.activityByTicket, [ticketId]: activity },
        })),
      setAdminFloating: (patch) =>
        set((state) => ({
          adminFloating: {
            ...state.adminFloating,
            ...(typeof patch === "function" ? patch(state.adminFloating) : patch),
          },
        })),
      setCustomerFloating: (patch) =>
        set((state) => ({
          customerFloating: {
            ...state.customerFloating,
            ...(typeof patch === "function" ? patch(state.customerFloating) : patch),
          },
        })),
      setWorkspace: (patch) =>
        set((state) => ({
          workspace: {
            ...state.workspace,
            ...(typeof patch === "function" ? patch(state.workspace) : patch),
          },
        })),
    }),
    {
      name: "nordi-support-chat",
      partialize: (state) => ({
        customerFloating: {
          ...createInitialFloating(),
          guestName: state.customerFloating.guestName,
          guestEmail: state.customerFloating.guestEmail,
          guestConfirmed: state.customerFloating.guestConfirmed,
          ticketId: state.customerFloating.ticketId,
        },
      }),
    },
  ),
);
