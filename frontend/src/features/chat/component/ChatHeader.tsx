import { ArrowLeft, Video } from "lucide-react";

interface Props {
  user: { userName: string };
  onBack: () => void;
  onVideoCall: () => void;
}

const ChatHeader = ({ user, onBack, onVideoCall }: Props) => {
  return (
    <div className="flex items-center gap-3 border-b bg-white/40 p-4">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back to conversations"
        className="rounded-full p-2 hover:bg-white md:hidden"
      >
        <ArrowLeft size={20} />
      </button>

      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-pink-300">
        {user.userName?.[0] || "U"}
      </div>

      <div className="min-w-0 flex-1">
        <h2 className="truncate font-semibold">{user.userName}</h2>
        <p className="text-xs text-gray-500">Online</p>
      </div>

      <button
        type="button"
        onClick={onVideoCall}
        aria-label={`Start video call with ${user.userName}`}
        title="Start video call"
        className="rounded-full p-2 text-[#a13c67] transition hover:bg-pink-100"
      >
        <Video size={21} />
      </button>
    </div>
  );
};

export default ChatHeader;