// Checks a photo the browser sends (already shrunk there), before it is stored.

export const PHOTO_TYPES: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };
export const PHOTO_MAX_BYTES = 1024 * 1024;

/** What's wrong with the photo, in plain English, or null when it's fine. */
export function photoProblem(file: unknown): string | null {
  if (!(file instanceof File) || file.size === 0) return "Choose a photo first.";
  if (!PHOTO_TYPES[file.type]) return "Use a photo (JPG, PNG or WebP).";
  if (file.size > PHOTO_MAX_BYTES) return "That photo is too big. Try a smaller one.";
  return null;
}

/** Where a staff photo is stored: the school's folder, the person's folder, a random name. */
export function staffPhotoPath(schoolId: string, userId: string, type: string) {
  return `${schoolId}/${userId}/${crypto.randomUUID()}.${PHOTO_TYPES[type]}`;
}
