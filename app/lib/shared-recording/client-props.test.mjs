// Run with `npm test` (node --experimental-strip-types --test).
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  toClientSummary,
  toClientSummaryCustomization,
  toClientTranscript,
} from "./client-props.ts";

const AUDIO_URL =
  "https://firebasestorage.googleapis.com/v0/b/audiolabhouse.appspot.com/o/users%2Fu1%2Fvoice.mp3?alt=media&token=secret";
const AUDIO_PATH = "users/u1/voice.mp3";
const audioFile = { path: AUDIO_URL, storagePath: AUDIO_PATH, duration: 1 };

const ITEM = {
  id: "a1",
  title: "Send the report",
  description: "By Friday",
  actor: "speaker_0",
  isDone: false,
};

// Same check for every result: nothing from audioFile survives at any depth.
function assertNoAudioFile(value) {
  const json = JSON.stringify(value);
  for (const secret of ["audioFile", "storagePath", "firebasestorage", "token=", AUDIO_PATH]) {
    assert.equal(json.includes(secret), false, `${secret} in ${json}`);
  }
}

test("a voice summary's audioFile is not sent to the browser", () => {
  const result = toClientSummary({
    markdownText: "# Notes",
    actionItems: [ITEM],
    title: "Title",
    audioFile,
    voiceSummaryProgress: 100,
  });
  assert.deepEqual(result, { markdownText: "# Notes", actionItems: [ITEM] });
  assertNoAudioFile(result);
});

test("undeclared fields on an action item are dropped", () => {
  const result = toClientSummary({
    markdownText: "",
    actionItems: [{ ...ITEM, audioFile, createdBy: "u1" }],
  });
  assert.deepEqual(result.actionItems, [ITEM]);
  assertNoAudioFile(result);
});

test("a summary without action items gets an empty list", () => {
  assert.deepEqual(toClientSummary({ markdownText: "x" }).actionItems, []);
  assert.deepEqual(toClientSummary({ markdownText: "x", actionItems: null }).actionItems, []);
});

test("the customization keeps only whether action items are enabled", () => {
  const result = toClientSummaryCustomization({
    template: "private-template",
    description: "private prompt",
    enabledSections: { actionItems: false, kpis: true },
    audioFile,
  });
  assert.deepEqual(result, { enabledSections: { actionItems: false } });
  assertNoAudioFile(result);
});

test("missing customization or sections leave action items enabled", () => {
  assert.equal(toClientSummaryCustomization(undefined), undefined);
  assert.equal(toClientSummaryCustomization(null), undefined);
  assert.deepEqual(toClientSummaryCustomization({ language: "en" }), { enabledSections: null });
});

test("the transcript keeps only what the viewer shows", () => {
  const result = toClientTranscript({
    id: "t1",
    text: "Hello",
    speakersText: "A: Hello",
    speakers: { speaker_0: "A" },
    audioFile,
    segments: [{ id: "s1", speaker: "speaker_0", start: 1.5, text: "Hello", audioFile }],
  });
  assert.deepEqual(result, {
    segments: [{ speaker: "speaker_0", start: 1.5, text: "Hello" }],
  });
  assertNoAudioFile(result);
});

test("no transcript stays missing", () => {
  assert.equal(toClientTranscript(undefined), undefined);
});
