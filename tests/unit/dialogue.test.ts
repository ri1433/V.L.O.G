import { describe, expect, it } from "vitest";
import { searchVideos } from "@/features/dialogue/search";
import { captionsVtt } from "@/features/dialogue/captions";
import {
  recognitionOutputSchema,
  transcriptSchema,
  TRANSCRIPTION_MODEL,
  TRANSCRIPTION_REVISION,
  TRANSCRIPTION_VERSION,
  type Transcript,
} from "@/features/dialogue/schema";
import type { LocalVideo } from "@/features/library/library-store";
const ownerId = "00000000-0000-0000-0000-000000000000";
const first = "00000000-0000-4000-8000-000000000001";
const second = "00000000-0000-4000-8000-000000000002";
function video(id: string, title: string): LocalVideo {
  return {
    id,
    title,
    ownerId,
    createdAt: 1,
    durationSeconds: 120,
    bytes: 20,
    mimeType: "video/webm",
    complete: true,
  };
}
function transcript(id: string, text: string, start = 12): Transcript {
  return {
    videoId: id,
    ownerId,
    status: "ready",
    text,
    segments: [{ text, start, end: start + 6 }],
    model: TRANSCRIPTION_MODEL,
    revision: TRANSCRIPTION_REVISION,
    version: TRANSCRIPTION_VERSION,
    updatedAt: 1,
  };
}

describe("dialogue retrieval", () => {
  it("finds spoken words that are absent from the title and returns the source moment", () => {
    const result = searchVideos(
      [video(first, "A childhood memory")],
      [
        transcript(
          first,
          "We spent summers in Paris at my grandparents' house.",
          42,
        ),
      ],
      "Paris grandparents",
    );
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      start: 42,
      video: { id: first },
      excerpt: expect.stringContaining("Paris"),
    });
  });
  it("ranks all-word and exact-phrase evidence above a partial overlap", () => {
    const result = searchVideos(
      [video(first, "First"), video(second, "Second")],
      [
        transcript(first, "I visited Paris."),
        transcript(second, "Our summer holidays in Paris were wonderful."),
      ],
      "summer holidays Paris",
    );
    expect(result.map((r) => r.video.id)).toEqual([second, first]);
  });
  it("normalizes accents and punctuation, supports title search and clear search", () => {
    expect(
      searchVideos([video(first, "Grandma's café")], [], "CAFE!"),
    ).toHaveLength(1);
    expect(searchVideos([video(first, "A")], [], "missing")).toEqual([]);
    expect(searchVideos([video(first, "A")], [], "   ")).toHaveLength(1);
  });
  it("never surfaces dialogue for a different owner or a deleted video", () => {
    const foreign = {
      ...transcript(first, "Secret Paris story"),
      ownerId: second,
    };
    expect(searchVideos([video(first, "A")], [foreign], "Paris")).toEqual([]);
    expect(searchVideos([], [transcript(first, "Paris")], "Paris")).toEqual([]);
  });
  it("ignores failed transcripts while titles remain searchable", () => {
    expect(
      searchVideos(
        [video(first, "Paris")],
        [
          {
            videoId: first,
            ownerId,
            version: TRANSCRIPTION_VERSION,
            updatedAt: 1,
            status: "failed",
            error: "recognition",
          },
        ],
        "Paris",
      ),
    ).toHaveLength(1);
  });
});

describe("derived dialogue validation and captions", () => {
  it("rejects malformed output and reversed or negative source timestamps", () => {
    expect(recognitionOutputSchema.safeParse({ text: "Hi" }).success).toBe(
      false,
    );
    expect(
      recognitionOutputSchema.safeParse({
        text: "Hi",
        chunks: [{ text: "Hi", timestamp: [-1, 2] }],
      }).success,
    ).toBe(false);
    const valid = transcript(first, "Hi");
    expect(
      transcriptSchema.safeParse({
        ...valid,
        segments: [{ text: "Hi", start: 3, end: 1 }],
      }).success,
    ).toBe(false);
    expect(
      transcriptSchema.safeParse({ ...valid, revision: "unversioned" }).success,
    ).toBe(false);
  });
  it("builds seekable WebVTT and treats recognized text as text rather than markup", () => {
    const t = transcript(first, "<b>Paris</b> --> remember", 12.25);
    const vtt = captionsVtt(t);
    expect(vtt).toContain("00:00:12.250 --> 00:00:18.250");
    expect(vtt).not.toContain("<b>");
    expect(vtt).toContain("Paris&lt;/b&gt; --&gt; remember");
  });
  it("handles a missing final timestamp without producing an invalid cue", () => {
    const t = transcript(first, "A moment");
    t.segments[0].end = null;
    expect(captionsVtt(t)).toContain("00:00:12.000 --> 00:00:20.000");
  });
});
