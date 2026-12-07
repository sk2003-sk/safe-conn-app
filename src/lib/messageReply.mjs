/** @param {string} text @param {string | null | undefined} fileType @param {boolean} isStoryReply */
export function messageReplyExcerpt(text, fileType, isStoryReply) {
  const compact = text.replace(/\s+/g, ' ').trim();
  if (compact) {
    const characters = Array.from(compact);
    return characters.length > 140 ? characters.slice(0, 140).join('').trimEnd() + '…' : compact;
  }
  if (isStoryReply) return 'Story reply';
  if (fileType === 'image') return 'Photo';
  if (fileType === 'video') return 'Video';
  if (fileType === 'audio') return 'Audio';
  return fileType ? 'Attachment' : 'Message';
}
