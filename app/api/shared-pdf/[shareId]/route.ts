import type { Readable } from "node:stream";
import admin from "@/app/lib/firebase/firebase-admin";
import { sharedPdfBucketName } from "@/app/lib/shared-pdf/bucket";
import { resolveSharedPdfPath } from "@/app/lib/shared-pdf/storage-path";

// Serves the PDF of a share link. The browser only sends the shareId; the
// link, the recording and the file are all looked up here, so removing the
// link stops the PDF at once. No download URL ever reaches the browser.

// firebase-admin needs the Node.js runtime, not Edge.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TIMEOUT_MS = 20_000;
const MAX_PDF_BYTES = 100 * 1024 * 1024;

class Refused extends Error {}

// One answer for every failure, so a caller can't tell a missing link from a
// missing file or a refused path.
function notFound() {
  return new Response(null, {
    status: 404,
    headers: { "Cache-Control": "private, no-store" },
  });
}

function withTimeout<T>(promise: Promise<T>, what: string): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error(`${what} timed out`), { code: "timeout" })), TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Finds the file for a share link and checks it may be served.
async function findSharedPdf(shareId: string) {
  // A "/" would address a different Firestore document.
  if (!shareId || shareId.includes("/")) throw new Refused("bad share id");

  const db = admin.firestore();
  const link = (await db.collection("public_links").doc(shareId).get()).data();
  const userId: unknown = link?.userId;
  const recordingId: unknown = link?.recordingId;
  if (
    typeof userId !== "string" ||
    typeof recordingId !== "string" ||
    !userId ||
    !recordingId ||
    userId.includes("/") ||
    recordingId.includes("/")
  ) {
    throw new Refused("no link");
  }

  const [recording, bucketName] = await Promise.all([
    db.collection("users").doc(userId).collection("recordings").doc(recordingId).get(),
    sharedPdfBucketName(),
  ]);
  if (!bucketName) throw new Refused("unknown project");

  // The recording document is user-editable: the path is only used when it is
  // inside the link owner's folder.
  const path = resolveSharedPdfPath(recording.data()?.pdfFile, userId, bucketName);
  if (!path) throw new Refused("no pdf");

  const bucket = admin.storage().bucket(bucketName);
  const [metadata] = await bucket.file(path).getMetadata();

  // Any signed-in user can upload an object with Content-Encoding metadata.
  // The body is never decoded here, and an encoded one is refused.
  const encoding = metadata.contentEncoding?.trim().toLowerCase();
  if (encoding && encoding !== "identity") throw new Refused("encoded");

  const size = Number(metadata.size);
  if (!Number.isSafeInteger(size) || size > MAX_PDF_BYTES) {
    throw new Refused("too large");
  }

  // Pin the generation so the bytes are the ones the metadata describes.
  const generation = Number(metadata.generation);
  return bucket.file(path, { generation });
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ shareId: string }> }
) {
  const { shareId } = await params;

  let source: Readable | undefined;
  try {
    const file = await withTimeout(findSharedPdf(shareId), "Lookup");

    source = file.createReadStream({ decompress: false });
    const chunks = source[Symbol.asyncIterator]();
    const stream = source;
    let sent = 0;

    // Reads one chunk at a time, so the file is never held in memory. The
    // timeout is per chunk from Storage, not for the whole download.
    const next = async (): Promise<Buffer | null> => {
      const { done, value } = await withTimeout(chunks.next(), "Storage read");
      if (done) return null;
      sent += value.length;
      if (sent > MAX_PDF_BYTES) throw new Error("PDF exceeded the size limit");
      return value;
    };

    // Wait for the first bytes before answering, so a read that fails still
    // gets the plain 404.
    let pending: Buffer | null = await next();

    const body = new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          const chunk = pending ?? (await next());
          pending = null;
          if (chunk) controller.enqueue(new Uint8Array(chunk));
          else controller.close();
        } catch (error) {
          stream.destroy();
          controller.error(error);
        }
      },
      cancel() {
        stream.destroy();
      },
    });

    // No Content-Length on purpose: Cloud Run caps HTTP/1 responses at 32 MiB
    // unless they are chunked, and PDFs can be larger than that.
    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": "inline; filename=document.pdf",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    source?.destroy();
    // Only a short reason is logged: no path, URL or token.
    const reason =
      error instanceof Refused
        ? error.message
        : `error ${(error as { code?: unknown })?.code ?? "unknown"}`;
    console.warn(`[shared-pdf] 404 for ${JSON.stringify(shareId)}: ${reason}`);
    return notFound();
  }
}
