import { useEffect, useState } from "react";
import { socket } from "../../socket/socket";
import ChatComponent from "./component/ChatComponent";
import UserList from "./component/UserList";
import {
  type chatInterface,
  type conversactionInterface,
  type userOnUserListInterface,
} from "../../types/chat.interface";
import { useLocation } from "react-router-dom";
import { useVideoCall } from "../video-call/useVideoCall";
import VideoCallPanel from "../video-call/VideoCallPanel";

const Chat = () => {
  const [selectedUser, setSelectedUser] =
    useState<userOnUserListInterface | null>();
  const location = useLocation();
  const targetUser = location.state?.user;

  const [chatHistory, setChatHistory] = useState<chatInterface[]>([]);
  const [userList, setUserList] = useState<conversactionInterface[]>([]);
  const videoCall = useVideoCall();

  const connectUser = async () => {
    try {
      if (!socket.connected) {
        socket.connect();
      }

      socket.emit("register");
      // setSelectedUser(user);
    } catch (error) {
      console.log(error);
    }
  };

  useEffect(() => {
    connectUser();
  }, []);

  useEffect(() => {
    socket.on("conversaction-list", (payload) => {
      setUserList(payload);
    });

    return () => {
      socket.off("conversaction-list");
    };
  }, []);

  useEffect(() => {
    const conversaction = userList.find(
      (val) => val.user.id === selectedUser?.id,
    );

    if (!conversaction) {
      return;
    }

    setChatHistory(conversaction.chat);
  }, [selectedUser, userList]);

  useEffect(() => {
    if (!targetUser || userList.length === 0) {
      return;
    }

    const conversacton = userList.find((val) => {
      return val.user.id === targetUser.id;
    });

    if (conversacton) {
      setChatHistory(conversacton.chat);
      setSelectedUser(conversacton.user);
    } else {
      setSelectedUser(targetUser);
      setChatHistory([])
    }
  }, [targetUser, userList]);

  useEffect(()=>{
    setChatHistory([]);
    setSelectedUser(targetUser)
  },[targetUser])

  const callUser = userList.find(
    (conversation) =>
      conversation.user.id === videoCall.call?.callerId ||
      conversation.user.id === videoCall.call?.receiverId,
  )?.user;
  const callUserName =
    (videoCall.call?.callerId === selectedUser?.id ||
    videoCall.call?.receiverId === selectedUser?.id
      ? selectedUser?.userName
      : callUser?.userName) || "Instagram user";

  return (
    <div
      className="h-[calc(100vh-6rem)] rounded-3xl overflow-hidden border
       border-white/30 bg-gradient-to-br from-[#fff8f8] via-[#f8e8ec] to-[#efd2d9]
        shadow-xl flex"
    >
      {/* Mobile Friend List */}
      <div
        className={`
          w-full
          md:w-80
          md:block
          ${selectedUser ? "hidden" : "block"}
        `}
      >
        <UserList
          userList={userList}
          selectedUser={selectedUser}
          setSelectedUser={setSelectedUser}
        />
      </div>

      {/* Chat */}
      <div
        className={`
          flex-1
          ${selectedUser ? "block" : "hidden"}
          md:block
        `}
      >
        <ChatComponent
          setChatHistory={setChatHistory}
          chatHistory={chatHistory}
          selectedUser={selectedUser}
          setSelectedUser={setSelectedUser}
          onVideoCall={(user) => void videoCall.initiate(user.id)}
        />
      </div>
      {videoCall.status !== "idle" && (
        <VideoCallPanel
          status={videoCall.status}
          userName={callUserName}
          localStream={videoCall.localStream}
          remoteStream={videoCall.remoteStream}
          muted={videoCall.muted}
          cameraOff={videoCall.cameraOff}
          error={videoCall.error}
          clearError={videoCall.clearError}
          accept={() => void videoCall.accept()}
          reject={() => void videoCall.reject()}
          end={() => void videoCall.end()}
          toggleMute={videoCall.toggleMute}
          toggleCamera={videoCall.toggleCamera}
        />
      )}
      {videoCall.error && videoCall.status === "idle" && (
        <div
          role="alert"
          className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-xl bg-red-700 px-4 py-3 text-sm text-white shadow-lg"
        >
          <span>{videoCall.error}</span>
          <button type="button" onClick={videoCall.clearError} aria-label="Dismiss error">
            ×
          </button>
        </div>
      )}
    </div>
  );
};

export default Chat;
