'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Icon } from '@/components/ui/Icon';
import { MESSAGE_SEARCH_LIMIT, searchChatMessages, type MessageSearchCursor, type MessageSearchHit } from '@/lib/messageSearch.mjs';
import { messageReplyExcerpt } from '@/lib/messageReply.mjs';
import { storyReplyBody } from '@/lib/storyTimeline.mjs';
import { supabase } from '@/lib/supabase';

export function MessageSearch({ chatId, onClose, senderName, unsentIds }: {
  chatId: string;
  onClose: () => void;
  senderName: (id: string) => string;
  unsentIds: ReadonlySet<string>;
}) {
  const [input, setInput] = useState('');
  const [term, setTerm] = useState('');
  const [messages, setMessages] = useState<MessageSearchHit[]>([]);
  const [next, setNext] = useState<MessageSearchCursor | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const visibleMessages = messages.filter(({ id }) => !unsentIds.has(id));

  useEffect(() => {
    field.current?.focus();
    return () => request.current?.abort();
  }, []);

  async function runSearch(query: string, before?: MessageSearchCursor) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setFailed(false);
    if (!before) {
      setTerm(query);
      setMessages([]);
      setNext(null);
    }

    try {
      const page = await searchChatMessages(supabase, chatId, query, { before, signal: controller.signal });
      if (controller.signal.aborted) return;
      setMessages((current) => before ? [...current, ...page.messages] : page.messages);
      setNext(page.next);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = input.trim();
    if (query) void runSearch(query);
  }

  return (
    <section id="chat-message-search" className="chat-message-search" aria-label="Search this conversation"
      onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }}>
      <form role="search" aria-label="Message history" onSubmit={submit}>
        <div className="rail-search">
          <Icon name="search" size={15} />
          <input ref={field} type="search" value={input} onChange={(event) => setInput(event.target.value)}
            maxLength={MESSAGE_SEARCH_LIMIT} placeholder="Search message text" aria-label="Search message text" autoComplete="off" />
        </div>
        <button type="submit" className="btn btn-primary" disabled={!input.trim()}>Search</button>
      </form>
      {term ? (
        <div className="chat-search-results" aria-busy={loading}>
          <p className="chat-search-status" role="status">
            {loading ? 'Searching messages…' : failed ? 'Could not search messages. Try again.'
              : visibleMessages.length ? `${visibleMessages.length} ${visibleMessages.length === 1 ? 'result' : 'results'} loaded for “${term}”`
              : `No messages match “${term}”.`}
          </p>
          {visibleMessages.length ? (
            <ul>
              {visibleMessages.map((message) => {
                const { text, isStoryReply } = storyReplyBody(message.content, message.story_id, message.forwarded);
                return (
                  <li key={message.id}>
                    <details>
                      <summary>
                        <strong>{senderName(message.sender_id)}</strong>
                        <time dateTime={message.created_at}>{new Date(message.created_at).toLocaleString()}</time>
                        <span>{messageReplyExcerpt(text, null, isStoryReply)}</span>
                      </summary>
                      <p>{text || (isStoryReply ? 'Story reply' : 'Message')}</p>
                    </details>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {next ? <button className="btn" type="button" disabled={loading}
            onClick={() => void runSearch(term, next)}>Load older matches</button> : null}
        </div>
      ) : null}
    </section>
  );
}
