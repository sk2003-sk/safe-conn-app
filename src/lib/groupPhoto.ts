export const GROUP_PHOTO_INPUT_LIMIT = 2 * 1024 * 1024;
export const GROUP_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function groupPhotoUrl(chat: { id: string; groupPhotoVersion?: string | null }) {
  return chat.groupPhotoVersion ? `/api/chat/groups/${chat.id}/photo?v=${chat.groupPhotoVersion}` : null;
}
