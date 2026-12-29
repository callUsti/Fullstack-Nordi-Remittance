// ============================================================================
// CALL STORE — Zustand state for WebRTC audio-only admin ↔ customer calls
// ============================================================================

import { create } from "zustand";

export type CallState = "idle" | "calling" | "incoming" | "connected";

export interface IncomingCallInfo {
  callerUserId: string;
  callerName: string;
  ticketId?: string;
}

interface CallStoreState {
  callState: CallState;
  muted: boolean;
  activePeerUserId: string | null;
  activeTicketId: string | null;
  incomingCall: IncomingCallInfo | null;
  callError: string | null;
  setCallPatch: (patch: Partial<Omit<CallStoreState, "setCallPatch" | "resetCall">>) => void;
  resetCall: () => void;
}

export const useCallStore = create<CallStoreState>((set) => ({
  callState: "idle",
  muted: false,
  activePeerUserId: null,
  activeTicketId: null,
  incomingCall: null,
  callError: null,
  setCallPatch: (patch) => set(patch),
  resetCall: () =>
    set({
      callState: "idle",
      muted: false,
      activePeerUserId: null,
      activeTicketId: null,
      incomingCall: null,
    }),
}));
