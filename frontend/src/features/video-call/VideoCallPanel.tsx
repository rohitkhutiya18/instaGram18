import { useEffect, useRef } from "react";
import {
  Check,
  Mic,
  MicOff,
  PhoneOff,
  Video,
  VideoOff,
  X,
} from "lucide-react";
import type { CallStatus } from "./useVideoCall";

interface Props {
  status: CallStatus;
  userName: string;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  muted: boolean;
  cameraOff: boolean;
  error: string | null;
  clearError: () => void;
  accept: () => void;
  reject: () => void;
  end: () => void;
  toggleMute: () => void;
  toggleCamera: () => void;
}

interface VideoViewProps {
  stream: MediaStream | null;
  muted?: boolean;
  className: string;
  label: string;
}

const VideoView = ({ stream, muted = false, className, label }: VideoViewProps) => {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const videoElement = videoRef.current;
    if (videoElement) videoElement.srcObject = stream;
    return () => {
      if (videoElement) videoElement.srcObject = null;
    };
  }, [stream]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={muted}
      aria-label={label}
      className={className}
    />
  );
};

const VideoCallPanel = ({
  status,
  userName,
  localStream,
  remoteStream,
  muted,
  cameraOff,
  error,
  clearError,
  accept,
  reject,
  end,
  toggleMute,
  toggleCamera,
}: Props) => {
  const isIncoming = status === "incoming";
  const isCalling = status === "calling";
  const isConnecting = status === "connecting";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-label={`Video call with ${userName}`}
        className="relative flex h-[min(88vh,720px)] w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-[#171317] text-white shadow-2xl"
      >
        <div className="flex items-center justify-between px-5 py-4">
          <div>
            <h2 className="font-semibold">{userName}</h2>
            <p className="text-sm text-white/65">
              {isIncoming
                ? "Incoming video call"
                : isCalling
                  ? "Calling..."
                  : isConnecting
                    ? "Connecting..."
                    : "Video call"}
            </p>
          </div>
          {!isIncoming && (
            <button
              type="button"
              onClick={end}
              aria-label="Close call"
              className="rounded-full p-2 text-white/75 hover:bg-white/10"
            >
              <X size={20} />
            </button>
          )}
        </div>

        <div className="relative flex min-h-0 flex-1 items-center justify-center bg-[#211d22]">
          {remoteStream ? (
            <VideoView
              stream={remoteStream}
              className="h-full w-full object-contain"
              label={`${userName}'s video`}
            />
          ) : (
            <div className="flex flex-col items-center gap-4 text-center">
              <div className="flex h-24 w-24 items-center justify-center rounded-full bg-pink-500/25 text-3xl font-semibold text-pink-100">
                {userName.charAt(0).toUpperCase() || "U"}
              </div>
              <p className="text-white/75">
                {isIncoming
                  ? `${userName} is calling you`
                  : isCalling
                    ? "Waiting for them to answer"
                    : "Preparing your video call"}
              </p>
            </div>
          )}

          {localStream && !cameraOff && (
            <VideoView
              stream={localStream}
              muted
              className="absolute bottom-4 right-4 aspect-video w-36 rounded-2xl border border-white/25 bg-black object-cover shadow-lg sm:w-52"
              label="Your video"
            />
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 bg-red-950 px-5 py-3 text-sm text-red-100"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={clearError}
              aria-label="Dismiss error"
              className="rounded p-1 hover:bg-white/10"
            >
              <X size={16} />
            </button>
          </div>
        )}

        <div className="flex justify-center gap-3 px-5 py-5">
          {isIncoming ? (
            <>
              <button
                type="button"
                onClick={reject}
                aria-label="Decline video call"
                className="flex h-12 w-12 items-center justify-center rounded-full bg-red-600 hover:bg-red-500"
              >
                <PhoneOff size={20} />
              </button>
              <button
                type="button"
                onClick={accept}
                aria-label="Accept video call"
                className="flex h-12 w-12 items-center justify-center rounded-full bg-green-600 hover:bg-green-500"
              >
                <Check size={20} />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={toggleMute}
                disabled={!localStream}
                aria-label={muted ? "Unmute microphone" : "Mute microphone"}
                className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-40"
              >
                {muted ? <MicOff size={20} /> : <Mic size={20} />}
              </button>
              <button
                type="button"
                onClick={toggleCamera}
                disabled={!localStream}
                aria-label={cameraOff ? "Turn camera on" : "Turn camera off"}
                className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-40"
              >
                {cameraOff ? <VideoOff size={20} /> : <Video size={20} />}
              </button>
              <button
                type="button"
                onClick={end}
                aria-label="End video call"
                className="flex h-12 w-12 items-center justify-center rounded-full bg-red-600 hover:bg-red-500"
              >
                <PhoneOff size={20} />
              </button>
            </>
          )}
        </div>
      </section>
    </div>
  );
};

export default VideoCallPanel;
