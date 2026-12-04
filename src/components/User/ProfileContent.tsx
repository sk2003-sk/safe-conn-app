'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/useAuthStore';
import { signOutUser } from '@/lib/authService';
import { createChat } from '@/lib/chatService';
import { listenToFollowers, listenToFollowing } from '@/lib/followService';
import { isBlocked, reportUser, setBlocked } from '@/lib/safetyService';
import { listenToUserPosts } from '@/lib/postService';
import { getUser, getUserByUsername, updateUser } from '@/lib/userService';
import {
  isUsernameAvailable,
  isValidUsername,
  normalizeUsername,
  releaseUsername,
  reserveUsername,
} from '@/lib/usernameService';
import { uploadFile } from '@/lib/storage';
import { toast } from '@/store/useToast';
import type { Post, StoryHighlight, UserProfile } from '@/types';
import { Avatar } from '@/components/ui/Avatar';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { FollowButton } from '@/components/User/FollowButton';
import { FollowListDialog } from '@/components/User/FollowListDialog';

export default function ProfileContent({ route, initialProfile, initialPosts, initialHighlights = [], initialUser }: {
  route: string; initialProfile: UserProfile | null; initialPosts: Post[]; initialHighlights?: StoryHighlight[]; initialUser: UserProfile;
}) {
  const router = useRouter();
  const currentUser = useAuthStore((state) => state.user);
  const me = currentUser ?? initialUser;
  const setUser = useAuthStore((state) => state.setUser);
  const logout = useAuthStore((state) => state.logout);

  const [profile, setProfile] = useState<UserProfile | null>(initialProfile);
  const [resolving, setResolving] = useState(!initialProfile);
  const [notFound, setNotFound] = useState(false);
  const [posts, setPosts] = useState<Post[]>(initialPosts);
  const [activeHighlight, setActiveHighlight] = useState<StoryHighlight | null>(null);
  const [counts, setCounts] = useState<{ followers: number | null; following: number | null }>({
    followers: null,
    following: null,
  });
  const [listMode, setListMode] = useState<'followers' | 'following' | null>(null);

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<{ name: string; username: string; bio: string; accountVisibility: 'public' | 'private' }>({ name: '', username: '', bio: '', accountVisibility: 'public' });
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [messaging, setMessaging] = useState(false);
  const [blocked, setBlockedState] = useState(false);
  const [safetyBusy, setSafetyBusy] = useState(false);

  const own = Boolean(me && profile && me.uid === profile.uid);

  useEffect(() => {
    if (!currentUser) return;

    const key = route.toLowerCase();
    if (key === 'me' || key === (me.username || '').toLowerCase() || key === me.uid) {
      setProfile(me);
      setNotFound(false);
      setResolving(false);
      return;
    }

    let active = true;
    if (!initialProfile) setResolving(true);
    setNotFound(false);
    (async () => {
      try {
        const found = (await getUserByUsername(key)) || (await getUser(route));
        if (!active) return;
        if (found) setProfile(found);
        else {
          setProfile(null);
          setNotFound(true);
        }
      } catch (error) {
        console.error(error);
        if (active) setNotFound(true);
      } finally {
        if (active) setResolving(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [route, me, currentUser, initialProfile]);

  useEffect(() => {
    if (!profile) return;
    return listenToUserPosts(profile.uid, setPosts, (error) => console.error(error));
  }, [profile]);

  useEffect(() => {
    if (!profile || profile.uid === me.uid) return;
    void isBlocked(me.uid, profile.uid).then(setBlockedState).catch((error) => console.error(error));
  }, [me.uid, profile]);

  useEffect(() => {
    if (!profile) return;
    const unsubscribeFollowers = listenToFollowers(
      profile.uid,
      (follows) => setCounts((current) => ({ ...current, followers: follows.length })),
      (error) => console.error(error),
    );
    const unsubscribeFollowing = listenToFollowing(
      profile.uid,
      (follows) => setCounts((current) => ({ ...current, following: follows.length })),
      (error) => console.error(error),
    );
    return () => {
      unsubscribeFollowers();
      unsubscribeFollowing();
    };
  }, [profile]);

  useEffect(() => {
    if (!avatarFile) {
      setAvatarPreview(null);
      return;
    }
    const url = URL.createObjectURL(avatarFile);
    setAvatarPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatarFile]);

  if (!me) return null;

  if (resolving) {
    return (
      <div className="page profile-page">
        <div className="empty">
          <span className="spinner dark" />
          <p style={{ marginTop: 10 }}>Loading profile…</p>
        </div>
      </div>
    );
  }

  if (notFound || !profile) {
    return (
      <div className="page profile-page">
        <div className="profile-col">
          <div className="feed-card">
            <EmptyState
              icon="user"
              title="User not found"
              hint={`No Safe Conn account matches @${route.replace(/^@/, '')}.`}
            />
            <div style={{ padding: '0 16px 18px', display: 'flex', justifyContent: 'center' }}>
              <Link href="/explore" className="btn btn-ghost">
                <Icon name="search" size={15} />
                Search people
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const email = profile.email || profile.phoneNumber || '';

  const handleSignOut = async () => {
    try {
      await signOutUser();
    } catch (error) {
      console.error(error);
    }
    logout();
    router.replace('/auth/login');
  };

  const toggleBlock = async () => {
    if (safetyBusy || own) return;
    if (!blocked && !window.confirm(`Block ${profile.name}? They will not be able to see or interact with your content.`)) return;
    setSafetyBusy(true);
    try {
      await setBlocked(profile.uid, !blocked);
      setBlockedState((current) => !current);
      toast.success(blocked ? 'Account unblocked.' : 'Account blocked.');
      if (!blocked) router.replace('/explore');
    } catch (error) {
      console.error(error);
      toast.error('Could not update this block.');
    } finally { setSafetyBusy(false); }
  };

  const submitReport = async () => {
    const reason = window.prompt('Why are you reporting this account?');
    if (!reason?.trim()) return;
    try {
      await reportUser(profile.uid, reason.trim());
      toast.success('Report received. Our safety team will review it.');
    } catch (error) {
      console.error(error);
      toast.error('Could not send this report.');
    }
  };

  const startEditing = () => {
    setForm({ name: profile.name || '', username: profile.username || '', bio: profile.bio || '', accountVisibility: profile.accountVisibility ?? 'public' });
    setAvatarFile(null);
    setEditing(true);
  };

  const cancelEditing = () => {
    setEditing(false);
    setAvatarFile(null);
    setForm({ name: '', username: '', bio: '', accountVisibility: 'public' });
  };

  const pickAvatar = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] || null;
    event.target.value = '';
    if (!selected) return;
    if (!selected.type.startsWith('image/')) {
      toast.error('Profile photos must be images.');
      return;
    }
    setAvatarFile(selected);
  };

  const saveProfile = async () => {
    if (!own || saving) return;
    const fullName = form.name.trim();
    const username = normalizeUsername(form.username);
    const bio = form.bio.trim();

    if (fullName.length < 2) {
      toast.error('Your name needs at least 2 characters.');
      return;
    }
    if (username && !isValidUsername(username)) {
      toast.error('Usernames use 3–24 letters, numbers, periods, or underscores.');
      return;
    }
    if (!username && !profile.username) {
      toast.error('Pick a username so people can find you.');
      return;
    }

    setSaving(true);
    try {
      const nextUsername = username || profile.username || '';
      const usernameChanged = Boolean(nextUsername) && nextUsername !== profile.username;

      if (usernameChanged) {
        const available = await isUsernameAvailable(nextUsername, me.uid);
        if (!available) throw new Error('That username is taken. Try another one.');
        await reserveUsername(nextUsername, me.uid);
        if (profile.username) {
          await releaseUsername(profile.username, me.uid).catch((error) => console.error(error));
        }
      }

      let avatarUrl = profile.avatarUrl ?? null;
      if (avatarFile) {
        const uploaded = await uploadFile('avatars', avatarFile);
        avatarUrl = uploaded.url;
      }

      const updated = await updateUser(me.uid, {
        name: fullName,
        username: nextUsername,
        bio,
        avatarUrl,
        accountVisibility: form.accountVisibility,
      });

      if (updated) {
        setUser(updated);
        setProfile(updated);
      }
      setEditing(false);
      setAvatarFile(null);
      toast.success('Profile updated.');
      if (usernameChanged) router.replace(`/profile/${nextUsername}`);
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Could not update your profile.');
    } finally {
      setSaving(false);
    }
  };

  const messageProfile = async () => {
    if (messaging) return;
    setMessaging(true);
    try {
      const chatId = await createChat(me.uid, profile.uid);
      router.push(`/chat/${chatId}`);
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Could not start that chat.');
    } finally {
      setMessaging(false);
    }
  };

  const handle = profile.username ? `@${profile.username}` : profile.name;

  return (
    <div className="page profile-page">
      <div className="profile-col">
        <header className="profile-top">
          <div className="profile-avatar-wrap">
            <span className="avatar-ring profile-avatar">
              <span className="avatar-ring-inner">
                <Avatar name={profile.name || 'Member'} size={86} src={profile.avatarUrl} />
              </span>
            </span>
          </div>

          <div className="profile-info">
            <div className="profile-headline">
              <div className="profile-username">{handle}</div>
              <div className="profile-headline-actions">
                {own ? (
                  <>
                    <button type="button" className="btn btn-ghost" onClick={startEditing}>
                      Edit profile
                    </button>
                    <Link href="/settings" className="icon-btn" aria-label="Settings">
                      <Icon name="settings" size={19} />
                    </Link>
                    <Link href="/saved" className="icon-btn" aria-label="Saved posts">
                      <Icon name="bookmark" size={19} />
                    </Link>
                    <button type="button" className="btn btn-ghost danger" onClick={handleSignOut}>
                      <Icon name="logout" size={15} />
                      Sign out
                    </button>
                  </>
                ) : (
                  <>
                    <FollowButton target={profile} />
                    <button type="button" className="btn btn-ghost" onClick={messageProfile} disabled={messaging}>
                      {messaging ? <span className="spinner dark" /> : 'Message'}
                    </button>
                    <button type="button" className="btn btn-ghost danger" onClick={toggleBlock} disabled={safetyBusy}>
                      {blocked ? 'Unblock' : 'Block'}
                    </button>
                    <button type="button" className="icon-btn" onClick={submitReport} aria-label="Report account">
                      <Icon name="alert" size={18} />
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="profile-stats">
              <span>
                <strong>{posts.length}</strong> posts
              </span>
              <button type="button" onClick={() => setListMode('followers')}>
                <strong>{counts.followers ?? '—'}</strong> followers
              </button>
              <button type="button" onClick={() => setListMode('following')}>
                <strong>{counts.following ?? '—'}</strong> following
              </button>
            </div>

            <div className="profile-name">{profile.name}</div>
            {profile.bio ? <div className="profile-bio">{profile.bio}</div> : null}
            {own && email ? <div className="profile-email">{email}</div> : null}
            <div className="profile-badge">
              <Icon name="shield" size={12} />
              AI-protected account
            </div>
            {initialHighlights.length ? <div className="profile-highlights" aria-label="Story highlights">
              {initialHighlights.map((highlight) => <button type="button" className="profile-highlight" key={highlight.id} onClick={() => setActiveHighlight(highlight)}>
                <span className="profile-highlight-cover">{highlight.stories[0]?.fileType === 'video' ? <video src={highlight.stories[0].fileUrl} muted playsInline /> : <img src={highlight.stories[0]?.fileUrl} alt="" />}</span>
                <span>{highlight.title}</span>
              </button>)}
            </div> : null}
          </div>
        </header>

        {own && editing ? (
          <section className="profile-card">
            <h2 className="card-title">Edit profile</h2>

            <div className="avatar-picker-row">
              <button
                type="button"
                className="avatar-picker"
                onClick={() => avatarInputRef.current?.click()}
                disabled={saving}
                aria-label="Change profile photo"
              >
                {avatarPreview || profile.avatarUrl ? (
                  <img src={avatarPreview || profile.avatarUrl || ''} alt="" />
                ) : (
                  <Icon name="plus" size={22} />
                )}
              </button>
              <div>
                <strong style={{ fontSize: 13.5 }}>Profile photo</strong>
                <p className="hint" style={{ margin: '3px 0 0' }}>
                  PNG or JPG, up to 50 MB.
                </p>
              </div>

              <label className="settings-option" style={{ cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={form.accountVisibility === 'private'}
                  onChange={(event) => setForm((current) => ({
                    ...current,
                    accountVisibility: event.target.checked ? 'private' : 'public',
                  }))}
                />
                <span><strong>Private account</strong><small>Approve people before they can follow and see your posts.</small></span>
              </label>
            </div>

            <div className="profile-form">
              <div>
                <label className="field-label" htmlFor="profile-name">
                  Full name
                </label>
                <input
                  id="profile-name"
                  className="input"
                  value={form.name}
                  maxLength={60}
                  onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                  placeholder="How should people see you?"
                />
              </div>

              <div>
                <label className="field-label" htmlFor="profile-username">
                  Username
                </label>
                <div className="username-field">
                  <span aria-hidden="true">@</span>
                  <input
                    id="profile-username"
                    className="input"
                    value={form.username}
                    maxLength={24}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    onChange={(event) => setForm((current) => ({ ...current, username: event.target.value }))}
                    placeholder="yourname"
                  />
                </div>
              </div>

              <div>
                <label className="field-label" htmlFor="profile-bio">
                  Bio
                </label>
                <textarea
                  id="profile-bio"
                  className="input"
                  rows={3}
                  maxLength={160}
                  value={form.bio}
                  onChange={(event) => setForm((current) => ({ ...current, bio: event.target.value }))}
                  placeholder="A short line about you"
                />
                <p className="hint" style={{ marginTop: 4 }}>
                  {form.bio.length}/160
                </p>
              </div>

              <div className="profile-edit-actions">
                <button type="button" className="btn btn-primary" onClick={saveProfile} disabled={saving}>
                  {saving ? <span className="spinner" /> : null}
                  Save
                </button>
                <button type="button" className="btn btn-ghost" onClick={cancelEditing} disabled={saving}>
                  Cancel
                </button>
              </div>
            </div>
          </section>
        ) : null}

        {own && !profile.username ? (
          <section className="profile-card">
            <h2 className="card-title">Pick your username</h2>
            <p className="hint" style={{ marginTop: -4 }}>
              People can only find you by email right now. Choose a username so friends can follow you and open
              your profile.
            </p>
            <button type="button" className="btn btn-primary" onClick={startEditing} style={{ marginTop: 10 }}>
              Choose username
            </button>
          </section>
        ) : null}

        <section className="profile-card">
          <h2 className="card-title">
            {posts.length ? `${posts.length} ${posts.length === 1 ? 'post' : 'posts'}` : 'Posts'}
          </h2>
          {posts.length ? (
            <div className="profile-grid">
              {posts.map((post) => (
                <Link
                  key={post.id}
                  href={`/p/${post.id}`}
                  className="profile-grid-tile"
                  title={post.caption || 'Open post'}
                >
                  {post.fileType === 'image' && post.fileUrl ? (
                    <img src={post.fileUrl} alt={post.caption || 'Post image'} loading="lazy" />
                  ) : (
                    <span className="profile-grid-fallback">
                      <Icon name="image" size={20} />
                      <span>{post.caption || 'Text post'}</span>
                    </span>
                  )}
                </Link>
              ))}
            </div>
          ) : (
            <div className="profile-grid-empty">
              <Icon name="image" size={22} />
              <p>
                {own
                  ? "When you share photos, they'll appear here."
                  : `${profile.name} has not shared any posts yet.`}
              </p>
              {own ? (
                <Link className="btn btn-ghost" href="/posts">
                  Share your first post
                </Link>
              ) : null}
            </div>
          )}
        </section>

        {own ? (
          <section className="profile-card">
            <h2 className="card-title">About your account</h2>
            <div className="profile-row">
              <span>Email</span>
              <strong>{email}</strong>
            </div>
            <p className="hint">
              Your sign-in email cannot be changed here. Sign in with a different email to create another
              account.
            </p>
          </section>
        ) : null}

        <section className="profile-card">
          <h2 className="card-title">How Safe Conn protects you</h2>
          <ul className="profile-list">
            <li>Every message, post caption, comment, and story image is screened before delivery.</li>
            <li>Flagged content is blocked and you are told which rule it broke.</li>
            <li>Your email is only used to sign in. People find you by your @username.</li>
          </ul>
        </section>
      </div>

      {activeHighlight ? <div className="highlight-overlay" role="dialog" aria-modal="true" aria-label={`${activeHighlight.title} highlight`} onClick={() => setActiveHighlight(null)}>
        <section className="highlight-viewer" onClick={(event) => event.stopPropagation()}>
          <header><h2>{activeHighlight.title}</h2><button className="icon-btn" type="button" aria-label="Close highlight" onClick={() => setActiveHighlight(null)}>×</button></header>
          <div className="highlight-viewer-grid">{activeHighlight.stories.map((story) => story.fileType === 'video'
            ? <video key={story.id} src={story.fileUrl} controls playsInline />
            : <img key={story.id} src={story.fileUrl} alt="Story highlight" />)}</div>
        </section>
      </div> : null}

      <input ref={avatarInputRef} type="file" hidden accept="image/*" onChange={pickAvatar} />

      {listMode ? (
        <FollowListDialog uid={profile.uid} mode={listMode} onClose={() => setListMode(null)} />
      ) : null}
    </div>
  );
}
