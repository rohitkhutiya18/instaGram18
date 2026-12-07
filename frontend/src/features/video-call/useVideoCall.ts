import { useCallback, useEffect, useRef, useState } from "react";
import { socket } from "../../socket/socket";

export interface CallInfo {
  callId: string;
  callerId: string;
  receiverId: string;
  callType: "video";
  status: "ringing" | "accepted" | "rejected";
}

export type CallStatus =
  | "idle"
  | "calling"
  | "incoming"
  | "connecting"
  | "active";

interface CallResponse {
  message?: string;
  callId?: string;
}

const rtcConfiguration: RTCConfiguration = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
};

function emitWithAck<T>(event: string, payload: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      reject(new Error("The call service did not respond. Please try again."));
    }, 10000);

    socket.emit(event, payload, (response: T) => {
      window.clearTimeout(timeoutId);
      resolve(response);
    });
  });
}

function waitForIceGathering(peer: RTCPeerConnection): Promise<void> {
  if (peer.iceGatheringState === "complete") {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      peer.removeEventListener("icegatheringstatechange", onStateChange);
      reject(new Error("Could not establish a network connection for this call."));
    }, 15000);

    const onStateChange = () => {
      if (peer.iceGatheringState === "complete") {
        window.clearTimeout(timeoutId);
        peer.removeEventListener("icegatheringstatechange", onStateChange);
        resolve();
      }
    };

    peer.addEventListener("icegatheringstatechange", onStateChange);
  });
}

export function useVideoCall() {
  const [call, setCall] = useState<CallInfo | null>(null);
  const [status, setStatus] = useState<CallStatus>("idle");
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const callRef = useRef<CallInfo | null>(null);
  const statusRef = useRef<CallStatus>("idle");
  const localStreamRef = useRef<MediaStream | null>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const isCallerRef = useRef(false);
  const initiationRef = useRef(false);

  const updateStatus = useCallback((nextStatus: CallStatus) => {
    statusRef.current = nextStatus;
    setStatus(nextStatus);
  }, []);

  const releaseMedia = useCallback(() => {
    peerRef.current?.close();
    peerRef.current = null;
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    setMuted(false);
    setCameraOff(false);
  }, []);

  const resetCall = useCallback(() => {
    releaseMedia();
    callRef.current = null;
    isCallerRef.current = false;
    initiationRef.current = false;
    setCall(null);
    updateStatus("idle");
  }, [releaseMedia, updateStatus]);

  const setCallInfo = useCallback((nextCall: CallInfo) => {
    callRef.current = nextCall;
    setCall(nextCall);
  }, []);

  const getMedia = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Video calling is not supported by this browser.");
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: true,
    });
    localStreamRef.current = stream;
    setLocalStream(stream);
    return stream;
  }, []);

  const createPeer = useCallback(
    (stream: MediaStream) => {
      const peer = new RTCPeerConnection(rtcConfiguration);
      peerRef.current = peer;
      stream.getTracks().forEach((track) => peer.addTrack(track, stream));
      peer.ontrack = (event) => {
        const [incomingStream] = event.streams;
        if (incomingStream) {
          setRemoteStream(incomingStream);
        }
      };
      peer.onconnectionstatechange = () => {
        if (
          peerRef.current === peer &&
          peer.connectionState === "connected"
        ) {
          updateStatus("active");
        }
      };
      return peer;
    },
    [updateStatus],
  );

  const connectSocket = useCallback(async () => {
    if (socket.connected) {
      return;
    }

    socket.connect();
    await new Promise<void>((resolve, reject) => {
      const timeoutId = window.setTimeout(() => {
        cleanup();
        reject(new Error("Could not connect to the call service."));
      }, 10000);

      const onConnect = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error("Could not connect to the call service."));
      };
      const cleanup = () => {
        window.clearTimeout(timeoutId);
        socket.off("connect", onConnect);
        socket.off("connect_error", onError);
      };

      socket.on("connect", onConnect);
      socket.on("connect_error", onError);
    });
  }, []);

  const initiate = useCallback(
    async (receiverId: string) => {
      setError(null);
      if (statusRef.current !== "idle" || initiationRef.current) {
        setError("Finish the current call before starting another one.");
        return;
      }

      initiationRef.current = true;
      try {
        await connectSocket();
        await getMedia();
        const response = await emitWithAck<CallResponse>("call:initiate", {
          receiverId,
          callType: "video",
        });

        if (!response?.callId) {
          initiationRef.current = false;
          releaseMedia();
          setError(response?.message ?? "Could not start the call.");
          return;
        }

        const userData = JSON.parse(
          window.localStorage.getItem("userData") || "{}",
        ) as { userId?: string };
        const nextCall: CallInfo = {
          callId: response.callId,
          callerId: userData.userId ?? "",
          receiverId,
          callType: "video",
          status: "ringing",
        };
        isCallerRef.current = true;
        initiationRef.current = false;
        setCallInfo(nextCall);
        updateStatus("calling");
      } catch (callError) {
        initiationRef.current = false;
        releaseMedia();
        setError(
          callError instanceof Error
            ? callError.message
            : "Could not start the call.",
        );
      }
    },
    [
      connectSocket,
      getMedia,
      releaseMedia,
      setCallInfo,
      updateStatus,
    ],
  );

  const accept = useCallback(async () => {
    const currentCall = callRef.current;
    if (!currentCall || statusRef.current !== "incoming") {
      return;
    }

    setError(null);
    try {
      await connectSocket();
      updateStatus("connecting");
      await getMedia();
      await emitWithAck<CallResponse>("call:accept", {
        callId: currentCall.callId,
      });
      callRef.current = { ...currentCall, status: "accepted" };
      setCall(callRef.current);
    } catch (callError) {
      socket.emit("call:reject", { callId: currentCall.callId });
      resetCall();
      setError(
        callError instanceof Error
          ? callError.message
          : "Could not accept the call.",
      );
    }
  }, [connectSocket, getMedia, resetCall, updateStatus]);

  const reject = useCallback(async () => {
    const currentCall = callRef.current;
    if (currentCall) {
      try {
        await emitWithAck<CallResponse>("call:reject", {
          callId: currentCall.callId,
        });
      } catch (callError) {
        setError(
          callError instanceof Error
            ? callError.message
            : "Could not reject the call.",
        );
      }
    }
    resetCall();
  }, [resetCall]);

  const end = useCallback(async () => {
    const currentCall = callRef.current;
    if (currentCall) {
      try {
        await emitWithAck<CallResponse>("call:end", {
          callId: currentCall.callId,
        });
      } catch (callError) {
        setError(
          callError instanceof Error
            ? callError.message
            : "Could not end the call.",
        );
      }
    }
    resetCall();
  }, [resetCall]);

  const toggleMute = useCallback(() => {
    const nextMuted = !muted;
    localStreamRef.current
      ?.getAudioTracks()
      .forEach((track) => (track.enabled = !nextMuted));
    setMuted(nextMuted);
  }, [muted]);

  const toggleCamera = useCallback(() => {
    const nextCameraOff = !cameraOff;
    localStreamRef.current
      ?.getVideoTracks()
      .forEach((track) => (track.enabled = !nextCameraOff));
    setCameraOff(nextCameraOff);
  }, [cameraOff]);

  useEffect(() => {
    const onIncomingCall = (incomingCall: CallInfo) => {
      if (statusRef.current !== "idle" || initiationRef.current) {
        socket.emit("call:reject", { callId: incomingCall.callId });
        return;
      }
      setError(null);
      setCallInfo(incomingCall);
      isCallerRef.current = false;
      updateStatus("incoming");
    };

    const onAccepted = async (acceptedCall: { callId: string }) => {
      if (
        !isCallerRef.current ||
        callRef.current?.callId !== acceptedCall.callId
      ) {
        return;
      }

      try {
        const stream = localStreamRef.current;
        if (!stream) {
          throw new Error("Your camera and microphone are unavailable.");
        }
        updateStatus("connecting");
        const peer = createPeer(stream);
        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);
        await waitForIceGathering(peer);
        await emitWithAck<CallResponse>("call:offer", {
          callId: acceptedCall.callId,
          offer: peer.localDescription,
        });
      } catch (callError) {
        setError(
          callError instanceof Error
            ? callError.message
            : "Could not connect the call.",
        );
        void end();
      }
    };

    const onOffer = async (payload: {
      callId: string;
      offer: RTCSessionDescriptionInit;
    }) => {
      if (
        isCallerRef.current ||
        callRef.current?.callId !== payload.callId ||
        !localStreamRef.current
      ) {
        return;
      }

      try {
        const peer = createPeer(localStreamRef.current);
        await peer.setRemoteDescription(payload.offer);
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        await waitForIceGathering(peer);
        await emitWithAck<CallResponse>("call:answer", {
          callId: payload.callId,
          answer: peer.localDescription,
        });
      } catch (callError) {
        setError(
          callError instanceof Error
            ? callError.message
            : "Could not connect the call.",
        );
        void end();
      }
    };

    const onAnswer = async (payload: {
      callId: string;
      answer: RTCSessionDescriptionInit;
    }) => {
      if (
        !isCallerRef.current ||
        callRef.current?.callId !== payload.callId ||
        !peerRef.current
      ) {
        return;
      }

      try {
        await peerRef.current.setRemoteDescription(payload.answer);
      } catch (callError) {
        setError(
          callError instanceof Error
            ? callError.message
            : "Could not connect the call.",
        );
        void end();
      }
    };

    const onRejected = (payload: { callId: string }) => {
      if (callRef.current?.callId !== payload.callId) {
        return;
      }
      setError("The call was declined.");
      resetCall();
    };

    const onEnded = (payload: { callId: string }) => {
      if (callRef.current?.callId === payload.callId) {
        resetCall();
      }
    };

    socket.on("incomingCall", onIncomingCall);
    socket.on("call:accepted", onAccepted);
    socket.on("call:offer", onOffer);
    socket.on("call:answer", onAnswer);
    socket.on("call:rejected", onRejected);
    socket.on("call:ended", onEnded);

    return () => {
      socket.off("incomingCall", onIncomingCall);
      socket.off("call:accepted", onAccepted);
      socket.off("call:offer", onOffer);
      socket.off("call:answer", onAnswer);
      socket.off("call:rejected", onRejected);
      socket.off("call:ended", onEnded);
      releaseMedia();
    };
  }, [createPeer, end, releaseMedia, resetCall, setCallInfo, updateStatus]);

  return {
    call,
    status,
    localStream,
    remoteStream,
    muted,
    cameraOff,
    error,
    clearError: () => setError(null),
    initiate,
    accept,
    reject,
    end,
    toggleMute,
    toggleCamera,
  };
}
