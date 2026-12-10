export const MESSAGE_SEARCH_LIMIT = 160;
const PAGE_SIZE = 20;

/**
 * @typedef {{id: string, sender_id: string, content: string, created_at: string, story_id: string | null, forwarded: boolean}} MessageSearchHit
 * @typedef {Pick<MessageSearchHit, 'id' | 'created_at'>} MessageSearchCursor
 */

/**
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {string} chatId
 * @param {string} term
 * @param {{before?: MessageSearchCursor | null, signal?: AbortSignal}} options
 * @returns {Promise<{messages: MessageSearchHit[], next: MessageSearchCursor | null}>}
 */
export async function searchChatMessages(client, chatId, term, { before, signal } = {}) {
  const text = term.trim();
  if (!text || text.length > MESSAGE_SEARCH_LIMIT) return { messages: [], next: null };

  const query = client.from('messages')
    .select('id,sender_id,content,created_at,forwarded,story_id:ai_response->>storyId')
    .eq('chat_id', chatId)
    .is('unsent_at', null)
    .textSearch('content', text, { config: 'simple', type: 'plain' })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(PAGE_SIZE + 1);

  if (before) {
    const { created_at: timestamp, id } = before;
    // Cursors come from the database. Keep the original timestamp precision for tied rows.
    query.or(`created_at.lt.${timestamp},and(created_at.eq.${timestamp},id.lt.${id})`);
  }
  if (signal) query.abortSignal(signal);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const messages = (data ?? []).slice(0, PAGE_SIZE);
  const last = messages.at(-1);
  const next = last && data && data.length > PAGE_SIZE ? { id: last.id, created_at: last.created_at } : null;
  return { messages, next };
}
