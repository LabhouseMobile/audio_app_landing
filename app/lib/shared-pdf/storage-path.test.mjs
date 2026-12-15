// Run with `npm test` (node --experimental-strip-types --test).
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  bucketForProject,
  isUserOwnedStoragePath,
  resolveSharedPdfPath,
  storagePathFromDownloadUrl,
} from "./storage-path.ts";

const PROD_BUCKET = "audiolabhouse.appspot.com";
const DEV_BUCKET = "audiodevlabhouse.firebasestorage.app";
const OWN_PATH = "users/u1/pdfs/abc-123/My file.pdf";

const downloadUrl = (bucket, path) =>
  `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(path)}?alt=media&token=secret`;

test("picks the bucket from the project id", () => {
  assert.equal(bucketForProject("audiolabhouse"), PROD_BUCKET);
  assert.equal(bucketForProject("audiodevlabhouse"), DEV_BUCKET);
});

test("gives no bucket for an unknown or missing project", () => {
  assert.equal(bucketForProject("some-other-project"), null);
  assert.equal(bucketForProject(""), null);
  assert.equal(bucketForProject(undefined), null);
  assert.equal(bucketForProject(null), null);
  assert.equal(bucketForProject("constructor"), null);
});

test("accepts a path inside the owner's folder", () => {
  assert.equal(isUserOwnedStoragePath(OWN_PATH, "u1"), true);
  assert.equal(isUserOwnedStoragePath("users/A-b_9/x.pdf", "A-b_9"), true);
});

test("rejects another user's path", () => {
  assert.equal(isUserOwnedStoragePath("users/u2/pdfs/a/f.pdf", "u1"), false);
  assert.equal(isUserOwnedStoragePath("other/u1/pdfs/a/f.pdf", "u1"), false);
});

test("rejects a folder that only starts with the user id", () => {
  assert.equal(isUserOwnedStoragePath("users/u1extra/pdfs/f.pdf", "u1"), false);
  assert.equal(isUserOwnedStoragePath("users/u1", "u1"), false);
});

test("rejects empty, '.' and '..' segments", () => {
  assert.equal(isUserOwnedStoragePath("users/u1/../u2/f.pdf", "u1"), false);
  assert.equal(isUserOwnedStoragePath("users/u1/pdfs/../../u2/f.pdf", "u1"), false);
  assert.equal(isUserOwnedStoragePath("users/u1/./f.pdf", "u1"), false);
  assert.equal(isUserOwnedStoragePath("users/u1//f.pdf", "u1"), false);
  assert.equal(isUserOwnedStoragePath("users/u1/", "u1"), false);
  assert.equal(isUserOwnedStoragePath("users/u1/pdfs/", "u1"), false);
});

test("rejects a leading slash, backslashes and control characters", () => {
  assert.equal(isUserOwnedStoragePath("/users/u1/f.pdf", "u1"), false);
  assert.equal(isUserOwnedStoragePath("users/u1/..\\f.pdf", "u1"), false);
  assert.equal(isUserOwnedStoragePath("users/u1/f\u0000.pdf", "u1"), false);
  assert.equal(isUserOwnedStoragePath("users/u1/f\n.pdf", "u1"), false);
  assert.equal(isUserOwnedStoragePath("users/u1/f\u007f.pdf", "u1"), false);
});

test("rejects user ids with characters outside A-Z a-z 0-9 _ -", () => {
  assert.equal(isUserOwnedStoragePath("users/u1/x/f.pdf", "u1/x"), false);
  assert.equal(isUserOwnedStoragePath("users/../f.pdf", ".."), false);
  assert.equal(isUserOwnedStoragePath("users/u.1/f.pdf", "u.1"), false);
  assert.equal(isUserOwnedStoragePath("users//f.pdf", ""), false);
  assert.equal(isUserOwnedStoragePath("users/u1/f.pdf", undefined), false);
  assert.equal(isUserOwnedStoragePath(undefined, "u1"), false);
});

test("takes the path out of a download URL in the expected bucket", () => {
  assert.equal(
    storagePathFromDownloadUrl(downloadUrl(PROD_BUCKET, OWN_PATH), PROD_BUCKET),
    OWN_PATH
  );
});

test("rejects a download URL from another bucket", () => {
  // The other environment's bucket is also refused.
  assert.equal(
    storagePathFromDownloadUrl(downloadUrl(PROD_BUCKET, OWN_PATH), DEV_BUCKET),
    null
  );
  assert.equal(
    storagePathFromDownloadUrl(downloadUrl("attacker.appspot.com", OWN_PATH), PROD_BUCKET),
    null
  );
  assert.equal(
    storagePathFromDownloadUrl(downloadUrl(`${PROD_BUCKET}.evil.com`, OWN_PATH), PROD_BUCKET),
    null
  );
});

test("rejects URLs that are not Firebase download URLs", () => {
  const good = downloadUrl(PROD_BUCKET, OWN_PATH);
  for (const raw of [
    null,
    undefined,
    "",
    "not a url",
    42,
    good.replace("https://", "http://"),
    good.replace("firebasestorage.googleapis.com", "firebasestorage.googleapis.com.evil.com"),
    good.replace("firebasestorage.googleapis.com", "firebasestorage.googleapis.com:8443"),
    good.replace("https://", "https://user:pass@"),
    `https://storage.googleapis.com/${PROD_BUCKET}/${OWN_PATH}`,
    `https://firebasestorage.googleapis.com/v0/b/${PROD_BUCKET}/o/users/u1/f.pdf`,
    `https://firebasestorage.googleapis.com/v0/b/${PROD_BUCKET}/o/%E0%A4%A`,
  ]) {
    assert.equal(storagePathFromDownloadUrl(raw, PROD_BUCKET), null, String(raw));
  }
});

test("resolves a document that has storagePath", () => {
  assert.equal(
    resolveSharedPdfPath({ storagePath: OWN_PATH }, "u1", PROD_BUCKET),
    OWN_PATH
  );
});

test("resolves a document that only has the old download URL", () => {
  assert.equal(
    resolveSharedPdfPath({ pdfPath: downloadUrl(PROD_BUCKET, OWN_PATH) }, "u1", PROD_BUCKET),
    OWN_PATH
  );
});

test("the old URL must be in this project's bucket and the owner's folder", () => {
  assert.equal(
    resolveSharedPdfPath({ pdfPath: downloadUrl(PROD_BUCKET, OWN_PATH) }, "u1", DEV_BUCKET),
    null
  );
  assert.equal(
    resolveSharedPdfPath({ pdfPath: downloadUrl(PROD_BUCKET, OWN_PATH) }, "u2", PROD_BUCKET),
    null
  );
  // An encoded ".." decodes to a real ".." segment and is refused.
  assert.equal(
    resolveSharedPdfPath(
      { pdfPath: downloadUrl(PROD_BUCKET, "users/u1/../u2/f.pdf") },
      "u1",
      PROD_BUCKET
    ),
    null
  );
});

test("a bad storagePath is refused even when the old URL is fine", () => {
  assert.equal(
    resolveSharedPdfPath(
      { storagePath: "users/u2/pdfs/f.pdf", pdfPath: downloadUrl(PROD_BUCKET, OWN_PATH) },
      "u1",
      PROD_BUCKET
    ),
    null
  );
});

test("resolves nothing when there is no PDF or no bucket", () => {
  assert.equal(resolveSharedPdfPath(undefined, "u1", PROD_BUCKET), null);
  assert.equal(resolveSharedPdfPath(null, "u1", PROD_BUCKET), null);
  assert.equal(resolveSharedPdfPath({}, "u1", PROD_BUCKET), null);
  assert.equal(resolveSharedPdfPath({ duration: 0 }, "u1", PROD_BUCKET), null);
  assert.equal(resolveSharedPdfPath({ storagePath: OWN_PATH }, "u1", null), null);
});
