import { ChatNotes } from '@/components/Chat/ChatNotes';
import { ChatWorkspace } from '@/components/Chat/ChatWorkspace';

export default function ChatPage() {
  return <ChatWorkspace notes={<ChatNotes />} />;
}
