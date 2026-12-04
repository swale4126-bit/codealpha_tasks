const LOCAL_UPLOAD_REGEX = /^\/uploads\/[a-zA-Z0-9._/-]+$/;

export function isValidMediaUrl(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes('..')) return false;

  if (LOCAL_UPLOAD_REGEX.test(trimmed)) {
    return true;
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
