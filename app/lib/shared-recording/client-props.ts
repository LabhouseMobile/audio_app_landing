// What the share page sends to the browser.
//
// <Tabs> is a client component, so Next.js writes every field of its props
// into the page, including fields the TypeScript types don't declare. Firestore
// documents hold private ones (for example summary.audioFile.path, a permanent
// download URL with its token), so they are never passed on as they are: each
// function below copies the fields the client components use, one by one.
// Don't spread a Firestore object here.
//
// This file only imports types, so `node --experimental-strip-types --test` can
// load it directly (see client-props.test.mjs).

import type {
  ActionItem,
  Summary,
  SummaryCustomization,
  Transcription,
  TranscriptionSegment,
} from "../firebase/recording/@types";

export type ClientActionItem = Pick<
  ActionItem,
  "id" | "title" | "description" | "actor" | "isDone"
>;

export type ClientSummary = {
  markdownText: string;
  actionItems: ClientActionItem[];
};

export type ClientSummaryCustomization = {
  enabledSections: { actionItems: boolean | undefined } | null;
};

export type ClientTranscriptSegment = Pick<
  TranscriptionSegment<number>,
  "speaker" | "start" | "text"
>;

export type ClientTranscript = { segments: ClientTranscriptSegment[] };

export function toClientSummary(summary: Summary): ClientSummary {
  return {
    markdownText: summary.markdownText,
    actionItems: (summary.actionItems ?? []).map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      actor: item.actor,
      isDone: item.isDone,
    })),
  };
}

export function toClientSummaryCustomization(
  customization: SummaryCustomization | null | undefined
): ClientSummaryCustomization | undefined {
  if (!customization) return undefined;
  const sections = customization.enabledSections;
  return {
    enabledSections: sections ? { actionItems: sections.actionItems } : null,
  };
}

export function toClientTranscript(
  transcript: Transcription | null | undefined
): ClientTranscript | undefined {
  if (!transcript) return undefined;
  return {
    segments: transcript.segments.map((segment) => ({
      speaker: segment.speaker,
      start: segment.start,
      text: segment.text,
    })),
  };
}
