/**
 * Speaker id → display name for the public share page. Summary text and
 * action items are stored with raw diarization ids (`SPEAKER_00`), so the page
 * names them before rendering, with the same rule as the backend exports in
 * audio_app (`functions/src/common/speaker_names.ts`):
 *
 * - names come from the recording's `speakers`, or from its transcript for
 *   recordings from before the speakers moved to the recording;
 * - the speaker identified as the owner is named with their voice-profile name;
 * - an id whose name is null or blank keeps its raw id;
 * - ids are replaced in one pass, so a name is never rescanned.
 */
import type { ActionItem, Summary } from "./firebase/recording/@types";

/** Longest display name kept, as in the app and the backend. */
export const MAX_DISPLAY_NAME_LENGTH = 100;

export type SpeakerDisplayMapArgs = {
  /** The recording's `speakers` (Firestore map of id → optional name). */
  speakers?: Record<string, string | null> | null;
  /** The recording's self speaker (`identifiedSpeakers.self.speakerId`). */
  selfSpeakerId?: string | null;
  /** The transcript's `speakers`, used when the recording has none. */
  transcriptSpeakers?: Record<string, string | null> | null;
  /** The transcript's self speaker, used when the recording has none. */
  transcriptSelfSpeakerId?: string | null;
  /** The owner's `voiceSample.userName`. */
  selfSpeakerName?: string | null;
};

/**
 * [name] cut to [MAX_DISPLAY_NAME_LENGTH], without ending on half of an emoji
 * (a lone surrogate renders as "�" and breaks hydration). The app does the
 * same; the backend exports cut at exactly 100 code units.
 */
function cutName(name: string): string {
  if (name.length <= MAX_DISPLAY_NAME_LENGTH) return name;
  const last = name.charCodeAt(MAX_DISPLAY_NAME_LENGTH - 1);
  const isHighSurrogate = last >= 0xd800 && last <= 0xdbff;
  return name.slice(
    0,
    isHighSurrogate ? MAX_DISPLAY_NAME_LENGTH - 1 : MAX_DISPLAY_NAME_LENGTH
  );
}

function usableNames(
  raw: Record<string, string | null> | null | undefined
): Record<string, string> {
  const names: Record<string, string> = {};
  for (const [id, rawName] of Object.entries(raw ?? {})) {
    const name = typeof rawName === "string" ? cutName(rawName.trim()) : "";
    if (name.length > 0) names[id] = name;
  }
  return names;
}

/** The recording's speakers, or the transcript's when it has none. */
function sourceSpeakers(
  args: SpeakerDisplayMapArgs
): Record<string, string | null> {
  const recordingSpeakers = args.speakers ?? {};
  return Object.keys(recordingSpeakers).length > 0
    ? recordingSpeakers
    : (args.transcriptSpeakers ?? {});
}

/**
 * Maps each speaker id with a usable name to its display name. Ids left out
 * keep their raw token in the text.
 */
export function speakerDisplayMap(
  args: SpeakerDisplayMapArgs
): Record<string, string> {
  const names = usableNames(sourceSpeakers(args));
  const selfSpeakerId = args.selfSpeakerId || args.transcriptSelfSpeakerId;
  const selfName = cutName((args.selfSpeakerName ?? "").trim());
  if (selfSpeakerId && selfName.length > 0) {
    names[selfSpeakerId] = selfName;
  }
  return names;
}

/**
 * A label for every known speaker id: its display name, or the id itself. For
 * the action-item chip and the transcript tab, which look a label up by id.
 * The keys keep the stored order, which the transcript's colours depend on.
 */
export function speakerLabels(
  args: SpeakerDisplayMapArgs,
  names: Record<string, string>
): Record<string, string> {
  const labels: Record<string, string> = {};
  for (const id of [...Object.keys(sourceSpeakers(args)), ...Object.keys(names)]) {
    labels[id] = names[id] ?? id;
  }
  return labels;
}

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Replaces speaker ids with display names in a single pass. An id ending in a
 * digit never matches when another digit follows (`SPEAKER_1` in
 * `SPEAKER_10`), but still does before a letter or `_` (`SPEAKER_00s`); any
 * other id (the older `Speaker A` form) needs a non-word character after it.
 * Longer ids come first.
 */
export function replaceSpeakerIds(
  text: string,
  names: Record<string, string>
): string {
  return speakerIdReplacer(names)(text);
}

/**
 * [replaceSpeakerIds] for one names map, with its pattern compiled once, for
 * resolving many texts (a summary and all its action items).
 */
function speakerIdReplacer(
  names: Record<string, string>
): (text: string) => string {
  const ids = Object.keys(names)
    .filter((id) => id.length > 0 && names[id] && names[id] !== id)
    .sort((a, b) => b.length - a.length);
  if (ids.length === 0) return (text) => text;
  const pattern = new RegExp(
    ids
      .map((id) => escapeRegExp(id) + (/\d$/.test(id) ? "(?!\\d)" : "(?!\\w)"))
      .join("|"),
    "g"
  );
  return (text) => text.replace(pattern, (id) => names[id]);
}

/**
 * [name] as literal text inside markdown that is rendered with raw HTML
 * allowed (`MarkdownDisplay` uses `rehype-raw`). Speaker names are written by
 * people outside the owner's control (a meeting participant's display name),
 * so `<img …>` or `[x](https://…)` in a name must not become markup. A bare
 * URL is still linked by GFM, as anywhere in the summary; that link shows its
 * own address, so it cannot pass for something else.
 */
function escapeMarkdownText(name: string): string {
  return name
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/[\\`*_{}\[\]()#+\-.!|~]/g, "\\$&");
}

/**
 * The summary with speaker ids replaced by [names] in its text and in each
 * action item's title and description. The actor stays an id: the chip looks
 * it up in [speakerLabels], built from the same names. Names go into the
 * markdown escaped (inside a code span or a raw HTML block the escapes would
 * show, but summaries do not put speaker ids there); action-item fields are
 * rendered as React text, which escapes them already.
 */
export function withSpeakerNames(
  summary: Pick<Summary, "markdownText"> & { actionItems?: ActionItem[] },
  names: Record<string, string>
): Summary {
  const nameMarkdown = speakerIdReplacer(
    Object.fromEntries(
      Object.entries(names).map(([id, name]) => [id, escapeMarkdownText(name)])
    )
  );
  const nameText = speakerIdReplacer(names);
  return {
    ...summary,
    markdownText: nameMarkdown(summary.markdownText ?? ""),
    actionItems: (summary.actionItems ?? []).map((item) => ({
      ...item,
      title: nameText(item.title ?? ""),
      description: nameText(item.description ?? ""),
    })),
  };
}
