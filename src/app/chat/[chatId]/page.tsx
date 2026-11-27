import { ChatWorkspace } from '@/components/Chat/ChatWorkspace';

export default async function ChatByIdPage({ params }: { params: Promise<{ chatId: string }> }) {
  const { chatId } = await params;
  return <ChatWorkspace initialChatId={chatId} />;
}
