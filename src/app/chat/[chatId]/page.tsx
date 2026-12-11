import { redirect } from 'next/navigation';
import { ChatNotes } from '@/components/Chat/ChatNotes';
import { ChatWorkspace } from '@/components/Chat/ChatWorkspace';
import { fetchChatMessages, mapChat } from '@/lib/chatQueries';
import { getServerIdentity } from '@/lib/serverSession';

const CHAT_ID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

export default async function ChatByIdPage({ params }: { params: Promise<{ chatId: string }> }) {
  const [{ chatId }, { client, uid }] = await Promise.all([params, getServerIdentity()]);
  if (!uid) redirect('/auth/login');
  if (!CHAT_ID.test(chatId)) redirect('/chat');

  const [chat, messages] = await Promise.all([
    client.from('chats').select('id,participants,group_admin_ids,group_photo_version,chat_type,title,created_at,updated_at').eq('id', chatId).maybeSingle(),
    fetchChatMessages(client, chatId, 40).catch(() => null),
  ]);
  const initialChat = chat.data ? mapChat(chat.data) : null;

  return <ChatWorkspace notes={<ChatNotes />} initialChatId={chatId} initialChat={initialChat}
    initialMessages={initialChat ? messages : null} viewerId={uid} />;
}
