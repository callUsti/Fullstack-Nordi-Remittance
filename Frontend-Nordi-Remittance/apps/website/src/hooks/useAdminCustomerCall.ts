// ============================================================================
// WEBRTC AUDIO CALL HOOK — Admin initiates, Customer receives & answers
// ============================================================================

import { useCallback, useEffect, useRef } from "react";
import type { Socket } from "socket.io-client";
import { connectSocket } from "@core/socket/socket.client";
import { useCallStore, type CallState, type IncomingCallInfo } from "@store/call.store";

export type { CallState, IncomingCallInfo };

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
};

export function useAdminCustomerCall(params: {
  accessToken: string | null;
  isAdmin: boolean;
}) {
  const { accessToken, isAdmin } = params;
  const callState = useCallStore((s) => s.callState);
  const muted = useCallStore((s) => s.muted);
  const activePeerUserId = useCallStore((s) => s.activePeerUserId);
  const activeTicketId = useCallStore((s) => s.activeTicketId);
  const incomingCall = useCallStore((s) => s.incomingCall);
  const callError = useCallStore((s) => s.callError);
  const setCallPatch = useCallStore((s) => s.setCallPatch);
  const resetCall = useCallStore((s) => s.resetCall);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const isCallOwnerRef = useRef(false);
  const instanceIdRef = useRef(Math.random().toString(36).slice(2));

  const cleanupMediaAndPc = useCallback(() => {
    isCallOwnerRef.current = false;
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
    pendingIceRef.current = [];
    resetCall();
  }, [resetCall]);

  const createPeerConnection = useCallback(async (peerUserId: string, ticketId?: string) => {
    const pc = new RTCPeerConnection(RTC_CONFIG);
    pcRef.current = pc;

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    localStreamRef.current = stream;
    for (const track of stream.getAudioTracks()) {
      pc.addTrack(track, stream);
    }

    pc.onicecandidate = (event) => {
      if (event.candidate && socketRef.current) {
        socketRef.current.emit("call:ice", {
          targetUserId: peerUserId,
          candidate: event.candidate.toJSON(),
          ticketId,
        });
      }
    };

    pc.ontrack = (event) => {
      const [remoteStream] = event.streams;
      if (remoteAudioRef.current && remoteStream) {
        remoteAudioRef.current.srcObject = remoteStream;
        void remoteAudioRef.current.play().catch(() => {});
      }
    };

    return pc;
  }, []);

  useEffect(() => {
    if (!accessToken) return;
    let socket: Socket;
    try {
      socket = connectSocket(accessToken);
    } catch {
      return;
    }
    socketRef.current = socket;

    const onIncoming = (payload: IncomingCallInfo) => {
      if (isAdmin) return;
      setCallPatch({
        callError: null,
        incomingCall: payload,
        activePeerUserId: payload.callerUserId,
        activeTicketId: payload.ticketId ?? null,
        callState: "incoming",
      });
    };

    const onAccepted = async (payload: { byUserId: string; ticketId?: string }) => {
      if (!isAdmin || !isCallOwnerRef.current) return;
      try {
        const pc = pcRef.current ?? (await createPeerConnection(payload.byUserId, payload.ticketId));
        if (pc.signalingState !== "stable") return;
        const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: false });
        await pc.setLocalDescription(offer);
        socket.emit("call:offer", {
          targetUserId: payload.byUserId,
          sdp: offer,
          ticketId: payload.ticketId,
        });
        setCallPatch({ callState: "connected" });
      } catch (err) {
        setCallPatch({ callError: err instanceof Error ? err.message : "Failed to connect audio call" });
        cleanupMediaAndPc();
      }
    };

    const onRejected = () => {
      if (!isCallOwnerRef.current && useCallStore.getState().callState !== "incoming") return;
      setCallPatch({ callError: "Call was declined." });
      cleanupMediaAndPc();
    };

    const onOffer = async (payload: {
      fromUserId: string;
      sdp: RTCSessionDescriptionInit;
      ticketId?: string;
    }) => {
      if (isAdmin || !isCallOwnerRef.current) return;
      try {
        const pc = pcRef.current ?? (await createPeerConnection(payload.fromUserId, payload.ticketId));
        if (pc.signalingState !== "stable" && pc.signalingState !== "have-remote-offer") return;
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        for (const candidate of pendingIceRef.current) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
        }
        pendingIceRef.current = [];
        if ((pc.signalingState as RTCSignalingState) !== "have-remote-offer") return;
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit("call:answer", {
          targetUserId: payload.fromUserId,
          sdp: answer,
          ticketId: payload.ticketId,
        });
        setCallPatch({ callState: "connected" });
      } catch (err) {
        setCallPatch({ callError: err instanceof Error ? err.message : "Audio call negotiation failed" });
        cleanupMediaAndPc();
      }
    };

    const onAnswer = async (payload: { sdp: RTCSessionDescriptionInit }) => {
      if (!isAdmin || !isCallOwnerRef.current || !pcRef.current) return;
      try {
        if (pcRef.current.signalingState !== "have-local-offer") return;
        await pcRef.current.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        for (const candidate of pendingIceRef.current) {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
        }
        pendingIceRef.current = [];
        setCallPatch({ callState: "connected" });
      } catch {
        cleanupMediaAndPc();
      }
    };

    const onIce = async (payload: { candidate: RTCIceCandidateInit }) => {
      if (!payload.candidate || !isCallOwnerRef.current) return;
      if (pcRef.current && pcRef.current.remoteDescription) {
        await pcRef.current.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {});
      } else {
        pendingIceRef.current.push(payload.candidate);
      }
    };

    const onHangup = () => cleanupMediaAndPc();

    const onMissed = (payload: { reason?: string }) => {
      if (payload?.reason === "offline") {
        setCallPatch({ callError: "Customer is offline — missed call recorded in chat." });
      } else if (payload?.reason === "timeout") {
        setCallPatch({ callError: "No answer — missed call recorded." });
      } else {
        setCallPatch({ callError: "Missed audio call." });
      }
      cleanupMediaAndPc();
    };

    const onCallClaimed = (event: Event) => {
      const detail = (event as CustomEvent<{ ownerId?: string }>).detail;
      if (detail?.ownerId && detail.ownerId !== instanceIdRef.current && !isCallOwnerRef.current) {
        setCallPatch({
          incomingCall: null,
          activePeerUserId: null,
          activeTicketId: null,
          callState: "idle",
        });
      }
    };

    window.addEventListener("nordi:call-claimed", onCallClaimed);
    socket.on("call:incoming", onIncoming);
    socket.on("call:accepted", onAccepted);
    socket.on("call:rejected", onRejected);
    socket.on("call:offer", onOffer);
    socket.on("call:answer", onAnswer);
    socket.on("call:ice", onIce);
    socket.on("call:hangup", onHangup);
    socket.on("call:missed", onMissed);

    return () => {
      window.removeEventListener("nordi:call-claimed", onCallClaimed);
      socket.off("call:incoming", onIncoming);
      socket.off("call:accepted", onAccepted);
      socket.off("call:rejected", onRejected);
      socket.off("call:offer", onOffer);
      socket.off("call:answer", onAnswer);
      socket.off("call:ice", onIce);
      socket.off("call:hangup", onHangup);
      socket.off("call:missed", onMissed);
    };
  }, [accessToken, cleanupMediaAndPc, createPeerConnection, isAdmin, setCallPatch]);

  const startCall = useCallback(
    (targetUserId: string, ticketId?: string, callerName?: string) => {
      if (!isAdmin || !socketRef.current) return;
      isCallOwnerRef.current = true;
      window.dispatchEvent(
        new CustomEvent("nordi:call-claimed", { detail: { ownerId: instanceIdRef.current } }),
      );
      setCallPatch({
        callError: null,
        activePeerUserId: targetUserId,
        activeTicketId: ticketId ?? null,
        callState: "calling",
      });
      socketRef.current.emit("call:invite", {
        targetUserId,
        ticketId,
        callerName: callerName || "Support Admin",
      });
    },
    [isAdmin, setCallPatch],
  );

  const acceptIncomingCall = useCallback(async () => {
    if (!incomingCall || !socketRef.current) return;
    isCallOwnerRef.current = true;
    window.dispatchEvent(
      new CustomEvent("nordi:call-claimed", { detail: { ownerId: instanceIdRef.current } }),
    );
    setCallPatch({ callError: null });
    try {
      await createPeerConnection(incomingCall.callerUserId, incomingCall.ticketId);
      socketRef.current.emit("call:accept", {
        targetUserId: incomingCall.callerUserId,
        ticketId: incomingCall.ticketId,
      });
      setCallPatch({ callState: "connected" });
    } catch (err) {
      setCallPatch({ callError: err instanceof Error ? err.message : "Microphone permission denied" });
      socketRef.current.emit("call:reject", {
        targetUserId: incomingCall.callerUserId,
        ticketId: incomingCall.ticketId,
      });
      cleanupMediaAndPc();
    }
  }, [cleanupMediaAndPc, createPeerConnection, incomingCall, setCallPatch]);

  const dropCall = useCallback(() => {
    if (socketRef.current && activePeerUserId) {
      if (callState === "incoming") {
        socketRef.current.emit("call:reject", {
          targetUserId: activePeerUserId,
          ticketId: activeTicketId ?? undefined,
        });
      } else {
        socketRef.current.emit("call:hangup", {
          targetUserId: activePeerUserId,
          ticketId: activeTicketId ?? undefined,
        });
      }
    }
    cleanupMediaAndPc();
  }, [activePeerUserId, activeTicketId, callState, cleanupMediaAndPc]);

  const toggleMute = useCallback(() => {
    if (!isAdmin || !localStreamRef.current) return;
    const nextMuted = !muted;
    localStreamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setCallPatch({ muted: nextMuted });
  }, [isAdmin, muted, setCallPatch]);

  return {
    callState,
    muted,
    activePeerUserId,
    activeTicketId,
    incomingCall,
    callError,
    remoteAudioRef,
    startCall: isAdmin ? startCall : undefined,
    toggleMute: isAdmin ? toggleMute : undefined,
    acceptIncomingCall,
    dropCall,
  };
}
