// Which Storage object /api/shared-pdf/[shareId] may read for a share link.
//
// The route reads with the Admin SDK, which ignores storage.rules, and users
// can edit their own recording documents. So the path stored on a recording is
// untrusted: it is only read when it sits inside the folder of the user who
// owns the share link.
//
// This file has no imports so `node --experimental-strip-types --test` can
// load it directly (see storage-path.test.mjs).

// Firebase project id -> its default Storage bucket.
const BUCKET_BY_PROJECT: Record<string, string> = {
  audiolabhouse: "audiolabhouse.appspot.com",
  audiodevlabhouse: "audiodevlabhouse.firebasestorage.app",
};

/**
 * The bucket that holds the PDFs of `projectId`, or null for a project we
 * don't know. Unknown projects get no bucket rather than a default, so a
 * misconfigured service can't read another environment's files.
 */
export function bucketForProject(
  projectId: string | null | undefined
): string | null {
  if (!projectId || !Object.hasOwn(BUCKET_BY_PROJECT, projectId)) return null;
  return BUCKET_BY_PROJECT[projectId];
}

const USER_ID = /^[A-Za-z0-9_-]+$/;
// eslint-disable-next-line no-control-regex
const BACKSLASH_OR_CONTROL = /[\\\u0000-\u001f\u007f]/;

/**
 * True when `path` is an object inside `users/<userId>/`.
 *
 * Same rules as isUserOwnedStoragePath in audio_app
 * (functions/src/common/storage_paths.ts).
 */
export function isUserOwnedStoragePath(path: unknown, userId: unknown): boolean {
  if (typeof path !== "string" || typeof userId !== "string") return false;
  if (!USER_ID.test(userId)) return false;
  if (BACKSLASH_OR_CONTROL.test(path)) return false;
  // The trailing slash matters: "users/u1" must not match "users/u1extra/…".
  if (!path.startsWith(`users/${userId}/`)) return false;
  // Rejects a leading or trailing slash, "//", "." and "..".
  return path
    .split("/")
    .every((segment) => segment !== "" && segment !== "." && segment !== "..");
}

const STORAGE_HOST = "firebasestorage.googleapis.com";

// getDownloadURL() URL-encodes the object path, so it never has a literal "/".
const DOWNLOAD_PATH = /^\/v0\/b\/([^/]+)\/o\/([^/]+)$/;

/**
 * The object path inside a Firebase download URL
 *   https://firebasestorage.googleapis.com/v0/b/<bucket>/o/<encoded path>?alt=media&token=…
 * or null when the URL is not for an object in `bucket`. The URL is only
 * parsed, never fetched, and its token is ignored.
 */
export function storagePathFromDownloadUrl(
  raw: unknown,
  bucket: string
): string | null {
  if (typeof raw !== "string" || raw === "") return null;

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }

  if (url.protocol !== "https:") return null;
  if (url.hostname !== STORAGE_HOST) return null;
  if (url.port !== "") return null;
  if (url.username !== "" || url.password !== "") return null;

  // url.pathname is already normalized, so "../" segments can't hop buckets.
  const match = DOWNLOAD_PATH.exec(url.pathname);
  if (!match || match[1] !== bucket) return null;

  try {
    return decodeURIComponent(match[2]);
  } catch {
    return null;
  }
}

/**
 * The Storage path of a recording's PDF, or null when there is no PDF that
 * the link owner `userId` owns in `bucket`.
 *
 * `pdfFile.storagePath` is used when present. Older documents only have
 * `pdfFile.pdfPath`, a download URL, and the path is taken out of it.
 */
export function resolveSharedPdfPath(
  pdfFile: unknown,
  userId: unknown,
  bucket: string | null
): string | null {
  if (!bucket || typeof pdfFile !== "object" || pdfFile === null) return null;
  const { storagePath, pdfPath } = pdfFile as Record<string, unknown>;

  const path =
    typeof storagePath === "string" && storagePath !== ""
      ? storagePath
      : storagePathFromDownloadUrl(pdfPath, bucket);

  return path !== null && isUserOwnedStoragePath(path, userId) ? path : null;
}
