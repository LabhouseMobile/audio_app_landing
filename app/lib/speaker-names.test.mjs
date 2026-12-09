// Run with `npm test` (node --experimental-strip-types --test).
// The cases mirror audio_app's functions/src/common/speaker_names.test.ts, so
// the page names speakers the way the backend exports do.
import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import rehypeRaw from "rehype-raw";
import remarkGfm from "remark-gfm";

import {
  replaceSpeakerIds,
  speakerDisplayMap,
  speakerLabels,
  withSpeakerNames,
} from "./speaker-names.ts";

test("names the self speaker with the voice-profile name", () => {
  // Marking a speaker as yourself in the app stores its name as null.
  const names = speakerDisplayMap({
    speakers: { SPEAKER_00: null, SPEAKER_01: "Bob" },
    selfSpeakerId: "SPEAKER_00",
    selfSpeakerName: "Yago",
  });

  assert.deepEqual(names, { SPEAKER_00: "Yago", SPEAKER_01: "Bob" });
});

test("keeps the id of a speaker with no usable name", () => {
  const names = speakerDisplayMap({
    speakers: { SPEAKER_00: null, SPEAKER_01: "  ", SPEAKER_02: " Eva " },
    selfSpeakerId: "SPEAKER_00",
    selfSpeakerName: "   ",
  });

  assert.deepEqual(names, { SPEAKER_02: "Eva" });
});

test("falls back to the transcript for older recordings", () => {
  const names = speakerDisplayMap({
    speakers: undefined,
    transcriptSpeakers: { SPEAKER_00: "Speaker A", SPEAKER_01: "Bob" },
    transcriptSelfSpeakerId: "SPEAKER_00",
    selfSpeakerName: "Yago",
  });

  assert.deepEqual(names, { SPEAKER_00: "Yago", SPEAKER_01: "Bob" });
});

test("takes the self speaker from the transcript when the recording has none", () => {
  const names = speakerDisplayMap({
    speakers: { SPEAKER_00: "Speaker A" },
    transcriptSelfSpeakerId: "SPEAKER_00",
    selfSpeakerName: "Yago",
  });

  assert.deepEqual(names, { SPEAKER_00: "Yago" });
});

test("cuts names to 100 characters", () => {
  const names = speakerDisplayMap({ speakers: { SPEAKER_00: "a".repeat(150) } });

  assert.equal(names.SPEAKER_00.length, 100);
});

test("replaces ids in one pass, never inside a longer id", () => {
  assert.equal(
    replaceSpeakerIds("SPEAKER_1 met SPEAKER_10 and SPEAKER_00s team", {
      SPEAKER_1: "Ana",
      SPEAKER_00: "Bob",
    }),
    "Ana met SPEAKER_10 and Bobs team"
  );
  // A name that holds another id is not expanded again.
  assert.equal(
    replaceSpeakerIds("SPEAKER_00 and SPEAKER_01", {
      SPEAKER_00: "SPEAKER_01 lead",
      SPEAKER_01: "Bob",
    }),
    "SPEAKER_01 lead and Bob"
  );
});

test("the older Speaker A form needs a non-word character after it", () => {
  assert.equal(
    replaceSpeakerIds("Speaker A, Speaker AB", { "Speaker A": "Ana" }),
    "Ana, Speaker AB"
  );
});

test("names speakers in the summary text, titles and descriptions", () => {
  const summary = {
    markdownText: "SPEAKER_00 owns the deck with SPEAKER_01.",
    actionItems: [
      {
        id: "item-1",
        actor: "SPEAKER_01",
        title: "Crear cuenta y compartir el correo",
        description: "Enviar ese email a SPEAKER_00 para activar el acceso.",
        isDone: false,
      },
    ],
  };

  const named = withSpeakerNames(summary, {
    SPEAKER_00: "Matías",
    SPEAKER_01: "Eva",
  });

  assert.equal(named.markdownText, "Matías owns the deck with Eva.");
  // The actor stays an id: the chip looks it up in the labels.
  assert.deepEqual(named.actionItems[0], {
    id: "item-1",
    actor: "SPEAKER_01",
    title: "Crear cuenta y compartir el correo",
    description: "Enviar ese email a Matías para activar el acceso.",
    isDone: false,
  });
});

test("keeps a summary with no action items", () => {
  const named = withSpeakerNames({ markdownText: "SPEAKER_00 spoke." }, {
    SPEAKER_00: "Ana",
  });

  assert.equal(named.markdownText, "Ana spoke.");
  assert.deepEqual(named.actionItems, []);
});

/** Renders markdown the way `MarkdownDisplay` does (raw HTML allowed). */
function renderMarkdown(markdown) {
  return renderToStaticMarkup(
    createElement(
      ReactMarkdown,
      { rehypePlugins: [rehypeRaw], remarkPlugins: [remarkGfm] },
      markdown
    )
  );
}

test("a name with HTML stays text in the rendered summary", () => {
  // Meeting-bot recordings store participants' own display names.
  const named = withSpeakerNames(
    { markdownText: "SPEAKER_01 owns the deck" },
    { SPEAKER_01: '<img src="https://example.com/p.gif">' }
  );

  const html = renderMarkdown(named.markdownText);

  assert.ok(!html.includes("<img"), html);
  assert.ok(html.includes("&lt;img"), html);
});

test("a name with markdown stays text in the rendered summary", () => {
  const named = withSpeakerNames(
    { markdownText: "SPEAKER_01 owns the deck" },
    { SPEAKER_01: "[Ana](https://example.com) **CTO** _x_" }
  );

  const html = renderMarkdown(named.markdownText);

  // No link whose text hides its address, and no formatting.
  assert.ok(!html.includes(">Ana</a>"), html);
  assert.ok(html.includes("[Ana]("), html);
  assert.ok(!html.includes("<strong"), html);
  assert.ok(!html.includes("<em"), html);
  assert.ok(html.includes("**CTO** _x_ owns the deck"), html);
});

test("action items keep the raw name, which React escapes", () => {
  const named = withSpeakerNames(
    {
      markdownText: "",
      actionItems: [
        {
          id: "i",
          actor: "SPEAKER_01",
          title: "Call SPEAKER_01",
          description: "",
          isDone: false,
        },
      ],
    },
    { SPEAKER_01: "Ana <CTO>" }
  );

  assert.equal(named.actionItems[0].title, "Call Ana <CTO>");
});

test("never cuts an emoji in half at 100 characters", () => {
  const names = speakerDisplayMap({
    speakers: { SPEAKER_00: "a".repeat(99) + "😀" },
  });

  assert.equal(names.SPEAKER_00, "a".repeat(99));
});

test("labels every known speaker in stored order, by name or id", () => {
  const args = {
    speakers: { SPEAKER_00: null, SPEAKER_01: "Bob", SPEAKER_02: null },
    transcriptSelfSpeakerId: "SPEAKER_00",
    selfSpeakerName: "Yago",
  };

  const labels = speakerLabels(args, speakerDisplayMap(args));

  assert.deepEqual(Object.entries(labels), [
    ["SPEAKER_00", "Yago"],
    ["SPEAKER_01", "Bob"],
    ["SPEAKER_02", "SPEAKER_02"],
  ]);
});

test("labels come from the transcript when the recording has no speakers", () => {
  const args = {
    speakers: {},
    transcriptSpeakers: { SPEAKER_00: "Ana" },
  };

  assert.deepEqual(speakerLabels(args, speakerDisplayMap(args)), {
    SPEAKER_00: "Ana",
  });
});

test("does not change the stored speakers", () => {
  const speakers = { SPEAKER_00: null };
  const args = { speakers, selfSpeakerId: "SPEAKER_00", selfSpeakerName: "Yago" };

  speakerLabels(args, speakerDisplayMap(args));

  assert.deepEqual(speakers, { SPEAKER_00: null });
});
