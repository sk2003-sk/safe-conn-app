export const NOTE_MAX_LENGTH = 60;

export function normalizeNoteText(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text.length > 0 && text.length <= NOTE_MAX_LENGTH ? text : null;
}
