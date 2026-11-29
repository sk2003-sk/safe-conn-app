'use client';

import { useRef, useState } from 'react';
import { useAuthStore } from '@/store/useAuthStore';
import { getChat, sendMessage } from '@/lib/chatService';
import { createNotification } from '@/lib/notificationService';
import { moderateContent } from '@/lib/moderation';
import { MAX_UPLOAD_BYTES, fileKind, uploadFile } from '@/lib/storage';
import { toast } from '@/store/useToast';
import { Icon } from '@/components/ui/Icon';
import { SafetyDialog } from '@/components/ui/Dialog';

export default function MessageInput({ chatId }: { chatId: string }) {
  const user = useAuthStore((state) => state.user);
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [reasons, setReasons] = useState<string[] | null>(null);
  const [status, setStatus] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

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
    if (!selected.type.startsWith('image/') && selected.size > MAX_UPLOAD_BYTES) {
      toast.error('Videos and files must be 100 MB or smaller.');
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
      });

      try {
        const chat = await getChat(chatId);
        const recipient = chat?.participants.find((participant) => participant !== user.uid);
        if (recipient) {
          const handle = user.username ? `@${user.username}` : user.name;
          createNotification(recipient, 'message', `${handle} sent you a message.`, { chatId }).catch((error) =>
            console.error(error),
          );
        }
      } catch (notificationError) {
        console.error(notificationError);
      }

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
              if (event.key === 'Enter' && !event.shiftKey) {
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
