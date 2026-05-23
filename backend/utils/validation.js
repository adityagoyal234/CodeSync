const MAX_ROOM_ID_LENGTH = 80;
const MAX_FILENAME_LENGTH = 120;
const MAX_USERNAME_LENGTH = 40;
const MAX_MESSAGE_LENGTH = 1000;
const MAX_LANGUAGE_LENGTH = 40;

const roomIdPattern = /^[a-zA-Z0-9_-]+$/;
const filenamePattern = /^[^<>:"|?*\x00-\x1F]+$/;
const languagePattern = /^[a-zA-Z0-9_+#.-]+$/;

const isNonEmptyString = (value) => typeof value === 'string' && value.trim().length > 0;

export const normalizeRoomId = (roomId) => {
  if (!isNonEmptyString(roomId)) return null;
  const value = roomId.trim();
  if (value.length > MAX_ROOM_ID_LENGTH || !roomIdPattern.test(value)) return null;
  return value;
};

export const normalizeFilename = (filename) => {
  if (!isNonEmptyString(filename)) return null;
  const value = filename.trim();
  if (
    value.length > MAX_FILENAME_LENGTH ||
    value === '.' ||
    value === '..' ||
    value.includes('..') ||
    value.includes('/') ||
    value.includes('\\') ||
    !filenamePattern.test(value)
  ) {
    return null;
  }
  return value;
};

export const normalizeUsername = (username) => {
  if (!isNonEmptyString(username)) return null;
  const value = username.trim();
  if (value.length > MAX_USERNAME_LENGTH) return null;
  return value;
};

export const normalizeMessage = (message) => {
  if (!isNonEmptyString(message)) return null;
  const value = message.trim();
  if (value.length > MAX_MESSAGE_LENGTH) return null;
  return value;
};

export const normalizeLanguage = (language) => {
  if (!isNonEmptyString(language)) return null;
  const value = language.trim().toLowerCase();
  if (value.length > MAX_LANGUAGE_LENGTH || !languagePattern.test(value)) return null;
  return value;
};
