import admin from "@/app/lib/firebase/firebase-admin";
import {
  parseToggleRequest,
  withActionItemChecked,
} from "@/app/lib/shared-recording/action-items";
import { NextRequest, NextResponse } from "next/server";

const MAX_ATTEMPTS = 3;
// gRPC status of a write whose `lastUpdateTime` precondition no longer holds.
const FAILED_PRECONDITION = 9;

// One answer whether the link or its recording is missing, with no ids in it.
function notFound() {
  return NextResponse.json({ error: "Not found" }, { status: 404 });
}

export async function POST(req: NextRequest) {
  try {
    const request = parseToggleRequest(await req.json().catch(() => null));

    if (!request) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    const { shareId, actionItemId, checked } = request;
    const db = admin.firestore();

    // Look up userId and recordingId from the public link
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
      return notFound();
    }

    const docRef = db
      .collection("users")
      .doc(userId)
      .collection("recordings")
      .doc(recordingId);

    // Only the action items are written, and only if the document is still
    // the one that was read, so an edit made in between is never overwritten.
    // Not a transaction: its lock on the owner's document could be held by
    // anyone repeating this request.
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const doc = await docRef.get();
      if (!doc.exists || !doc.updateTime) return notFound();

      const updated = withActionItemChecked(
        doc.data()?.summary?.actionItems,
        actionItemId,
        checked
      );
      if (!updated) return NextResponse.json({ success: true });

      try {
        await docRef.update(
          { "summary.actionItems": updated },
          { lastUpdateTime: doc.updateTime }
        );
        return NextResponse.json({ success: true });
      } catch (error) {
        // The document changed after it was read: read it again.
        if ((error as { code?: unknown })?.code !== FAILED_PRECONDITION) {
          throw error;
        }
      }
    }

    return NextResponse.json({ error: "Conflict" }, { status: 409 });
  } catch (error) {
    // The details stay in the server log.
    console.error("Error in toggle-action API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
