import type {
  chatInterface,
  userOnUserListInterface,
} from "../../../types/chat.interface";
import ChatHeader from "./ChatHeader";
import MessageBubble from "./MessageBubble";
import SendMessageInput from "./SendMessageInput";

interface Props {
  chatHistory: chatInterface[];
  setChatHistory: React.Dispatch<React.SetStateAction<chatInterface[]>>;
  selectedUser: userOnUserListInterface | null | undefined;
  setSelectedUser: React.Dispatch<
    React.SetStateAction<userOnUserListInterface | null | undefined>
  >;
  onVideoCall: (user: userOnUserListInterface) => void;
}

const ChatComponent = ({
  selectedUser,
  setSelectedUser,
  chatHistory,
  setChatHistory,
  onVideoCall,
}: Props) => {
  if (!selectedUser) return null;

  return (
    <div className="flex flex-col h-full">

      <ChatHeader
        user={selectedUser}
        onBack={() => setSelectedUser(null)}
        onVideoCall={() => onVideoCall(selectedUser)}
      />

      <div className="flex-1 overflow-hidden">
        <MessageBubble 
        setChatHistory={setChatHistory}
        chatHistory={chatHistory}
        />
      </div>

      <SendMessageInput 
      user={selectedUser} />
    </div>
  );
};

export default ChatComponent;