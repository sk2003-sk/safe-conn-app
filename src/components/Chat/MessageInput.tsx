'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '@/store/useAuthStore';
import { sendMessage } from '@/lib/chatService';
import { moderateContent } from '@/lib/moderation';
import { fileKind, uploadFile, validateSocialMediaSize } from '@/lib/storage';
import { toast } from '@/store/useToast';
import { Icon } from '@/components/ui/Icon';
import { SafetyDialog } from '@/components/ui/Dialog';
import type { ChatReplyQuote } from '@/types';

export default function MessageInput({ chatId, replyDraft, replySender, onClearReply }: {
  chatId: string;
  replyDraft: ChatReplyQuote | null;
  replySender?: string;
  onClearReply: (id: string) => void;
}) {
  const user = useAuthStore((state) => state.user);
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [reasons, setReasons] = useState<string[] | null>(null);
  const [status, setStatus] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (replyDraft) textareaRef.current?.focus();
  }, [replyDraft]);

  const canSend = Boolean(user) && !sending && (text.trim().length > 0 || Boolean(file));

  const resize = () => {
    const node = textareaRef.current;
    if (!node) return;
    node.style.height = 'auto';
    node.style.height = `${Math.min(node.scrollHeight, 170)}px`;
  };

  const pickFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] || null;
    event.target.value = '';
    if (!selected) return;
    const sizeError = validateSocialMediaSize(selected, false);
    if (sizeError) {
      toast.error(sizeError);
      return;
    }
    setFile(selected);
  };

  const send = async () => {
    if (!canSend || !user) return;

    const trimmed = text.trim();
    if (file && fileKind(file.type) !== 'image' && !trimmed) {
      toast.error('Add a short description so the AI can check this attachment.');
      return;
    }

    setSending(true);
    setReasons(null);
    setStatus('Running AI safety check…');

    try {
      const verdict = await moderateContent({ text: trimmed, file });
      if (verdict.flagged) {
        setReasons(verdict.reasons.length ? verdict.reasons : ['This content breaks the community rules.']);
        return;
      }

      let fileUrl: string | null = null;
      let fileType: string | null = null;
      if (file) {
        setStatus('Uploading attachment…');
        const uploaded = await uploadFile(`chats/${chatId}`, file);
        fileUrl = uploaded.url;
        fileType = uploaded.type;
      }

      setStatus('Sending…');
      await sendMessage(chatId, user.uid, {
        text: trimmed,
        fileUrl,
        fileType,
        aiResponse: { flagged: false, reasons: [] },
        replyToId: replyDraft?.id,
      });

      if (replyDraft) onClearReply(replyDraft.id);
      setText('');
      setFile(null);
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
      textareaRef.current?.focus();
    } catch (sendError) {
      console.error(sendError);
      toast.error(sendError instanceof Error ? sendError.message : 'Could not send that message.');
    } finally {
      setSending(false);
      setStatus('');
    }
  };

  return (
    <div className="composer-wrap">
      <div className="composer">
        {replyDraft ? (
          <div className="composer-reply" aria-label="Reply draft">
            <div className="message-quote">
              <strong>Replying to {replySender || 'a member'}</strong>
              <span>{replyDraft.excerpt}</span>
            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label="Cancel reply"
              onClick={() => {
                onClearReply(replyDraft.id);
                textareaRef.current?.focus();
              }}
              disabled={sending}
            >
              <Icon name="x" size={16} />
            </button>
          </div>
        ) : null}
        {file ? (
          <div className="composer-file">
            <Icon name="paperclip" size={13} />
            <span className="composer-file-name">{file.name}</span>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 24, height: 24 }}
              onClick={() => setFile(null)}
              aria-label="Remove attachment"
            >
              <Icon name="x" size={13} />
            </button>
          </div>
        ) : null}

        <div className="composer-row">
          <button
            type="button"
            className="icon-btn"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Attach a file"
            title="Attach a file"
            disabled={sending}
          >
            <Icon name="paperclip" size={18} />
          </button>

          <textarea
            ref={textareaRef}
            value={text}
            rows={1}
            placeholder="Write a message…"
            aria-label="Message"
            onChange={(event) => {
              setText(event.target.value);
              resize();
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                send();
              }
            }}
            disabled={sending}
          />

          <button
            type="button"
            className="send-btn"
            onClick={send}
            disabled={!canSend}
            aria-label="Send message"
            title="Send message"
          >
            {sending ? <span className="spinner" /> : <Icon name="arrow-up" size={18} />}
          </button>
        </div>
        {sending && status ? (
          <p className="hint" style={{ margin: '2px 10px 4px' }}>
            {status}
          </p>
        ) : (
          <p className="hint" style={{ margin: '2px 10px 4px' }}>
            Enter sends · Shift + Enter for a new line · AI checks every message
          </p>
        )}

        <input
          ref={fileInputRef}
          type="file"
          hidden
          accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt"
          onChange={pickFile}
        />
      </div>

      {reasons ? (
        <SafetyDialog reasons={reasons} onClose={() => setReasons(null)} actionLabel="Edit message" />
      ) : null}
    </div>
  );
}
