export interface UserProfile {
  uid: string;
  name: string;
  username?: string;
  bio?: string;
  avatarUrl?: string | null;
  birthday?: string;
  accountVisibility?: 'public' | 'private';
  storyViews?: Record<string, number>;
  email?: string;
  // Legacy accounts created before email sign-in stored a phone number.
  phoneNumber?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Follow {
  id: string;
  followerId: string;
  followingId: string;
  createdAt: string;
}

export interface SafetyCheck {
  storyId?: string;
  flagged: boolean;
  reasons: string[];
}

export interface ChatReplyQuote {
  id: string;
  senderId: string;
  excerpt: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  content: string;
  encoding?: 'plain' | 'base64';
  fileUrl?: string | null;
  fileType?: string | null;
  aiResponse?: SafetyCheck | null;
  replyToId?: string | null;
  replyTarget?: ChatReplyQuote | null;
  editedAt?: string | null;
  forwarded?: boolean;
  unsentAt?: string | null;
  timestamp: string;
}

export interface Chat {
  id: string;
  participants: string[];
  groupAdminIds?: string[];
  groupPhotoVersion?: string | null;
  chatType?: 'direct' | 'group';
  title?: string | null;
  createdAt: string;
  updatedAt?: string;
  messages?: ChatMessage[];
  users?: (UserProfile | null)[];
}

export interface BroadcastChannel {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerUsername?: string;
  name: string;
  description: string;
  createdAt: string;
  isOwner: boolean;
  isJoined: boolean;
}

export interface BroadcastMessage {
  id: string;
  senderId: string;
  senderName: string;
  body: string;
  createdAt: string;
}

export interface PostComment {
  id: string;
  userId: string;
  name?: string;
  username?: string;
  avatarUrl?: string | null;
  comment: string;
  createdAt: string;
}

export interface Post {
  id: string;
  userId: string;
  userName?: string;
  username?: string;
  avatarUrl?: string | null;
  caption: string;
  fileUrl?: string | null;
  fileType?: string | null;
  createdAt: string;
  likes: string[];
  comments: PostComment[];
}

export interface Story {
  id: string;
  userId: string;
  userName?: string;
  fileUrl: string;
  fileType: string;
  createdAt: string;
  stickers?: StorySticker[];
}

export interface Note {
  id: string;
  userId: string;
  userName?: string;
  username?: string;
  avatarUrl?: string | null;
  text: string;
  createdAt: string;
  expiresAt: string;
}

export interface StoryTextSticker {
  type?: 'text';
  text: string;
  x: number;
  y: number;
}

export interface StoryPollSticker {
  type: 'poll';
  question: string;
  options: string[];
  x: number;
  y: number;
}

export interface StoryLocationSticker {
  type: 'location';
  location: string;
  x: number;
  y: number;
}

export interface StoryMusicSticker {
  type: 'music';
  title: string;
  artist: string;
  x: number;
  y: number;
}

export type StorySticker = StoryTextSticker | StoryPollSticker | StoryLocationSticker | StoryMusicSticker;

export interface StoryHighlight {
  id: string;
  title: string;
  stories: Story[];
}

export interface AppNotification {
  id: string;
  userId: string;
  type: string;
  content: string;
  postId?: string | null;
  chatId?: string | null;
  username?: string | null;
  createdAt: string;
}

export type FileKind = 'image' | 'video' | 'audio' | 'document' | 'unknown';
