export interface UserProfile {
  uid: string;
  name: string;
  username?: string;
  bio?: string;
  avatarUrl?: string | null;
  birthday?: string;
  defaultStoryVisibility?: StoryVisibility;
  showUnreadBadges?: boolean;
  reduceMotion?: boolean;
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
  flagged: boolean;
  reasons: string[];
}

export interface ChatMessage {
  senderId: string;
  content: string;
  encoding?: 'plain' | 'base64';
  fileUrl?: string | null;
  fileType?: string | null;
  aiResponse?: SafetyCheck | null;
  timestamp: string;
}

export interface Chat {
  id: string;
  participants: string[];
  createdAt: string;
  updatedAt?: string;
  messages?: ChatMessage[];
  users?: (UserProfile | null)[];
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

export type StoryVisibility = 'private' | 'public';

export interface Story {
  id: string;
  userId: string;
  userName?: string;
  fileUrl: string;
  fileType: string;
  createdAt: string;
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
  readAt: string | null;
}

export type FileKind = 'image' | 'video' | 'audio' | 'document' | 'unknown';
