import admin from "@/app/lib/firebase/firebase-admin";
import { resolveAdminInit } from "@/app/lib/firebase/admin-init";
import { bucketForProject } from "./storage-path";

// Any bucket handle exposes the shared Storage client; no request is made.
function storageClient() {
  return admin.storage().bucket("unused").storage;
}

let projectId: Promise<string | undefined> | undefined;

// The Firebase project this service reads, the same one Firestore uses:
// FIREBASE_PROJECT_ID when set (the dev service sets it), otherwise the
// project of the runtime service account.
function activeProjectId(): Promise<string | undefined> {
  projectId ??= (async () =>
    resolveAdminInit(process.env).projectId ??
    (await storageClient().getProjectId()))();
  // Don't cache a failed lookup.
  projectId.catch(() => {
    projectId = undefined;
  });
  return projectId;
}

/** The bucket holding this environment's shared PDFs, or null if unknown. */
export async function sharedPdfBucketName(): Promise<string | null> {
  return bucketForProject(await activeProjectId());
}
