import type { LocalVideo } from "../library/library-store";
import type { TranscriptRecord } from "./schema";

export type DialogueMatch = {
  video: LocalVideo;
  score: number;
  excerpt: string;
  start: number | null;
};
export function normalize(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
const common = new Set([
  "a",
  "an",
  "the",
  "i",
  "me",
  "my",
  "we",
  "our",
  "of",
  "to",
  "in",
  "at",
  "and",
  "or",
  "is",
  "was",
  "were",
  "about",
  "that",
  "this",
  "with",
  "video",
  "where",
  "when",
]);
function stem(word: string) {
  return word.length > 4 && word.endsWith("s") && !word.endsWith("ss")
    ? word.slice(0, -1)
    : word;
}
function words(text: string) {
  return normalize(text).split(" ").filter(Boolean).map(stem);
}
function relevance(text: string, query: string, tokens: string[]) {
  const normalized = normalize(text);
  const set = new Set(words(text));
  const found = tokens.filter((token) => set.has(token)).length;
  if (!found) return normalized.includes(query) ? 2 : 0;
  return (
    (found / tokens.length) * 10 +
    (normalized.includes(query) ? 8 : 0) +
    (found === tokens.length ? 5 : 0)
  );
}
function excerpt(text: string, tokens: string[]): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= 190) return clean;
  const positions = tokens
    .map((token) => normalize(clean).indexOf(token))
    .filter((pos) => pos >= 0);
  const start = Math.max(
    0,
    (positions.length ? Math.min(...positions) : 0) - 55,
  );
  return `${start ? "…" : ""}${clean.slice(start, start + 185).trim()}${start + 185 < clean.length ? "…" : ""}`;
}
export function searchVideos(
  videos: LocalVideo[],
  records: TranscriptRecord[],
  input: string,
): DialogueMatch[] {
  const query = normalize(input).slice(0, 300);
  const rawTokens = words(query);
  const meaningful = rawTokens.filter((token) => !common.has(token));
  const tokens = [...new Set(meaningful.length ? meaningful : rawTokens)];
  if (!tokens.length)
    return videos.map((video) => ({
      video,
      score: 0,
      excerpt: "",
      start: null,
    }));
  const transcripts = new Map(
    records.filter((r) => r.status === "ready").map((r) => [r.videoId, r]),
  );
  return videos
    .flatMap((video) => {
      const transcript = transcripts.get(video.id);
      const titleScore = relevance(video.title, query, tokens) * 1.2;
      let bestScore = 0;
      let bestText = "";
      let start: number | null = null;
      if (
        transcript?.status === "ready" &&
        transcript.ownerId === video.ownerId
      ) {
        for (const segment of transcript.segments) {
          const score = relevance(segment.text, query, tokens);
          if (score > bestScore) {
            bestScore = score;
            bestText = segment.text;
            start = segment.start;
          }
        }
        const overall = relevance(transcript.text, query, tokens);
        if (!bestScore && overall > 0) {
          bestScore = overall;
          bestText = transcript.text;
        } else if (overall > bestScore) bestScore = overall;
      }
      if (!titleScore && !bestScore) return [];
      return [
        {
          video,
          score:
            Math.max(titleScore, bestScore) + (titleScore && bestScore ? 3 : 0),
          excerpt: bestText ? excerpt(bestText, tokens) : "",
          start,
        },
      ];
    })
    .sort((a, b) => b.score - a.score || b.video.createdAt - a.video.createdAt);
}
