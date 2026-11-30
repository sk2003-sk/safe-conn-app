'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useSavedPosts } from '@/contexts/SavedPostsContext';
import { useAuthStore } from '@/store/useAuthStore';
import { addComment, deletePost, toggleLike } from '@/lib/postService';
import { moderateContent } from '@/lib/moderation';
import { relativeTime, clockTime } from '@/lib/storage';
import { toast } from '@/store/useToast';
import type { Post, PostComment, UserProfile } from '@/types';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { Dialog, SafetyDialog } from '@/components/ui/Dialog';
import { SharePostDialog } from './SharePostDialog';
import { PostLikesDialog } from './PostLikesDialog';
import { MediaPreview } from '@/components/media/MediaPreview';

export default function PostCard({ post, initialUser }: { post: Post; initialUser?: UserProfile }) {
  const pathname = usePathname();
  const router = useRouter();
  const currentUser = useAuthStore((state) => state.user);
  const ready = useAuthStore((state) => state.ready);
  const user = ready ? currentUser : currentUser ?? initialUser;
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [reasons, setReasons] = useState<string[] | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const { ids: savedIds, ready: bookmarksReady, toggle: toggleBookmark } = useSavedPosts();
  const bookmarked = savedIds.includes(post.id);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'likes' | 'comments' | null>(null);
  const [likeBusy, setLikeBusy] = useState(false);
  const [likeOverride, setLikeOverride] = useState<boolean | null>(null);
  const [sentComments, setSentComments] = useState<PostComment[]>([]);
  const serverLiked = Boolean(user && post.likes.includes(user.uid));

  useEffect(() => {
    if (likeOverride === serverLiked) setLikeOverride(null);
  }, [likeOverride, serverLiked]);

  useEffect(() => {
    setSentComments((items) => items.filter((item) => !post.comments.some(({ id }) => id === item.id)));
  }, [post.comments]);

  if (!user) return null;

  const own = post.userId === user.uid;
  const displayName = post.userName || post.username || 'Member';
  const profileHref = `/profile/${post.username || post.userId}`;
  const onPermalink = pathname === `/p/${post.id}`;
  const liked = likeOverride ?? serverLiked;
  const comments = [...post.comments, ...sentComments.filter((item) => !post.comments.some(({ id }) => id === item.id))];
  const likeCount = post.likes.length + Number(liked) - Number(serverLiked);

  const handleLike = async () => {
    if (likeBusy) return;
    setLikeBusy(true);
    try {
      await toggleLike(post, user, liked);
      setLikeOverride(!liked);
      if (onPermalink) router.refresh();
    } catch (likeError) {
      console.error(likeError);
      toast.error('Could not update that like.');
    } finally {
      setLikeBusy(false);
    }
  };

  const removePost = async () => {
    setDeleting(true);
    try {
      await deletePost(post.id);
      if (onPermalink) router.refresh();
      toast.success('Post deleted.');
    } catch (deleteError) {
      console.error(deleteError);
      toast.error('Could not delete that post.');
    } finally {
      setDeleting(false);
      setConfirming(false);
    }
  };

  const submitComment = async () => {
    const text = comment.trim();
    if (!text || busy) return;

    setBusy(true);
    setReasons(null);
    try {
      const verdict = await moderateContent({ text });
      if (verdict.flagged) {
        setReasons(verdict.reasons.length ? verdict.reasons : ['This comment breaks the community rules.']);
        return;
      }
      const saved = await addComment(post, user, text);
      setSentComments((items) => [...items, {
        ...saved, userId: user.uid, name: user.name, username: user.username,
        avatarUrl: user.avatarUrl, comment: text,
      }]);
      if (onPermalink) router.refresh();
      setComment('');
    } catch (commentError) {
      console.error(commentError);
      toast.error(commentError instanceof Error ? commentError.message : 'Could not post that comment.');
    } finally {
      setBusy(false);
    }
  };

  const renderComment = (entry: PostComment) => (
    <div className="post-comment-row" key={entry.id}>
      <Link href={`/profile/${entry.username || entry.userId}`} aria-label="Open commenter profile">
        <Avatar name={entry.name || 'Member'} src={entry.avatarUrl} size={28} />
      </Link>
      <p className="comment-line">
        <Link href={`/profile/${entry.username || entry.userId}`}><strong>{entry.username ? `@${entry.username}` : entry.name || 'Member'}</strong></Link>
        {' '}{entry.comment}
        <span className="comment-time" suppressHydrationWarning>{clockTime(entry.createdAt)}</span>
      </p>
    </div>
  );

  const commentForm = (
    <div className="comment-form">
      <Avatar name={user.name || 'Member'} size={28} src={user.avatarUrl} />
      <input
        id={`comment-${post.id}`}
        className="comment-input"
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            submitComment();
          }
        }}
        placeholder="Add a comment…"
        aria-label="Write a comment"
        disabled={busy}
      />
      <button
        type="button"
        className="link-btn"
        onClick={submitComment}
        disabled={busy || !comment.trim()}
        aria-label="Post comment"
      >
        {busy ? <span className="spinner dark" /> : 'Post'}
      </button>
    </div>
  );

  return (
    <article className="post" id={`post-${post.id}`}>
      <header className="post-head">
        <Link href={profileHref} className="post-avatar" aria-label={`Open ${displayName}'s profile`}>
          <Avatar name={displayName} size={42} src={post.avatarUrl} />
        </Link>
        <div className="post-identity">
          <Link href={profileHref} className="post-author-name">
            {displayName}
          </Link>
          <div className="post-meta-line">
            {post.username ? <span className="post-author-handle">@{post.username}</span> : null}
            {post.username ? <span className="dot">·</span> : null}
            <span suppressHydrationWarning>{relativeTime(post.createdAt)}</span>
            <span className="ai-tag" title="This post was screened by AI">
              <Icon name="shield" size={11} />
              AI screened
            </span>
          </div>
        </div>

        {own ? (
          <div className="post-options post-menu">
            <button
              type="button"
              className="icon-btn"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label="Post options"
              aria-expanded={menuOpen}
            >
              <Icon name="more" size={18} />
            </button>
            {menuOpen ? (
              <div className="post-menu-panel">
                <button
                  type="button"
                  className="post-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    setConfirming(true);
                  }}
                >
                  <Icon name="trash" size={14} />
                  Delete post
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </header>

      {post.caption ? <p className="post-caption">{post.caption}</p> : null}

      {post.fileUrl ? (
        <div className="post-media">
          {post.fileType === 'image' && !onPermalink ? (
            <Link href={`/p/${post.id}`} aria-label="Open post">
              <MediaPreview url={post.fileUrl} kind={post.fileType} />
            </Link>
          ) : (
            <MediaPreview url={post.fileUrl} kind={post.fileType} />
          )}
          {post.fileType && post.fileType !== 'image' ? (
            <span className="media-badge">
              <Icon
                name={post.fileType === 'video' ? 'video' : post.fileType === 'audio' ? 'audio' : 'file'}
                size={12}
              />
              {post.fileType === 'video' ? 'Video' : post.fileType === 'audio' ? 'Audio' : 'Document'}
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="post-actions">
        <button
          type="button"
          className={`action-btn${liked ? ' liked' : ''}`}
          onClick={handleLike}
          disabled={likeBusy}
          aria-pressed={liked}
          aria-label={liked ? 'Unlike post' : 'Like post'}
        >
          <Icon name={liked ? 'heart-filled' : 'heart'} size={23} />
        </button>

        <button
          type="button"
          className="action-btn"
          aria-label="Open comments"
          aria-haspopup="dialog"
          onClick={() => setSheet('comments')}
        >
          <Icon name="comment" size={22} />
        </button>
        <button type="button" className="action-btn" aria-label="Share post" aria-haspopup="dialog"
          onClick={() => setShareUrl(new URL(`/p/${post.id}`, window.location.origin).href)}>
          <Icon name="share" size={21} />
        </button>
        <button type="button" className="action-btn post-bookmark" aria-label={bookmarked ? 'Remove bookmark' : 'Save post'}
          aria-pressed={bookmarked} disabled={!bookmarksReady} onClick={() => toggleBookmark(post.id)}>
          <Icon name={bookmarked ? 'bookmark-filled' : 'bookmark'} size={22} />
        </button>
      </div>

      <div className="post-body">
        {likeCount > 0 ? (
          <button type="button" className="post-likes link-btn" aria-haspopup="dialog" onClick={() => setSheet('likes')}>
            {likeCount} like{likeCount === 1 ? '' : 's'}
          </button>
        ) : null}
        {comments.length > 0 ? (
          <>
            <div className="post-comments">{comments.slice(-2).map(renderComment)}</div>
            <button type="button" className="link-btn" onClick={() => setSheet('comments')}>
              View all {comments.length} comment{comments.length === 1 ? '' : 's'}
            </button>
          </>
        ) : null}
      </div>

      {shareUrl ? <SharePostDialog url={shareUrl} onClose={() => setShareUrl(null)} /> : null}
      {sheet === 'likes' ? <PostLikesDialog postId={post.id} onClose={() => setSheet(null)} /> : null}
      {sheet === 'comments' ? (
        <Dialog title="Comments" onClose={() => setSheet(null)} showAlertIcon={false}>
          <div className="post-sheet-list">
            {comments.length ? comments.map(renderComment) : <p>No comments yet.</p>}
          </div>
          {commentForm}
          <div className="dialog-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setSheet(null)}>Close</button>
          </div>
        </Dialog>
      ) : commentForm}

      {reasons ? (
        <SafetyDialog reasons={reasons} onClose={() => setReasons(null)} actionLabel="Edit comment" />
      ) : null}

      {confirming ? (
        <Dialog title="Delete this post?" onClose={() => setConfirming(false)}>
          <p>This removes the post, its likes, and its comments for everyone. This cannot be undone.</p>
          <div className="dialog-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setConfirming(false)} disabled={deleting}>
              Cancel
            </button>
            <button type="button" className="btn btn-danger" onClick={removePost} disabled={deleting}>
              {deleting ? <span className="spinner" /> : <Icon name="trash" size={14} />}
              Delete
            </button>
          </div>
        </Dialog>
      ) : null}
    </article>
  );
}
