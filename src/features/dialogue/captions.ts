import type { Transcript } from "./schema";
function timestamp(seconds: number) {
  const ms = Math.max(0, Math.round(seconds * 1000));
  return `${Math.floor(ms / 3600000)
    .toString()
    .padStart(2, "0")}:${Math.floor((ms / 60000) % 60)
    .toString()
    .padStart(2, "0")}:${Math.floor((ms / 1000) % 60)
    .toString()
    .padStart(2, "0")}.${(ms % 1000).toString().padStart(3, "0")}`;
}
export function captionsVtt(transcript: Transcript): string {
  return (
    "WEBVTT\n\n" +
    transcript.segments
      .map((s, i) => {
        const end = s.end ?? transcript.segments[i + 1]?.start ?? s.start + 8;
        if (end <= s.start || !s.text.trim()) return "";
        const text = s.text
          .replace(/\s+/g, " ")
          .replaceAll("&", "&amp;")
          .replaceAll("<", "&lt;")
          .replaceAll(">", "&gt;");
        return `${i + 1}\n${timestamp(s.start)} --> ${timestamp(end)}\n${text}\n`;
      })
      .filter(Boolean)
      .join("\n")
  );
}
