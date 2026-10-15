import "server-only";

import { ApiError } from "@/lib/http/errors";

export const MAX_AUTH_BODY_BYTES = 8192;

/** Bound actual streamed bytes, including requests with no Content-Length. */
export async function readAuthJson(request: Request): Promise<unknown> {
  const mediaType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (mediaType !== "application/json") throw new ApiError("UNSUPPORTED_MEDIA_TYPE");
  const length = request.headers.get("content-length");
  if (length && (!/^\d+$/.test(length) || Number(length) > MAX_AUTH_BODY_BYTES)) {
    throw new ApiError("PAYLOAD_TOO_LARGE");
  }
  if (!request.body) throw new ApiError("INVALID_INPUT");

  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > MAX_AUTH_BODY_BYTES) {
        await reader.cancel();
        throw new ApiError("PAYLOAD_TOO_LARGE");
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    text += decoder.decode();
    return JSON.parse(text) as unknown;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("INVALID_INPUT");
  } finally {
    reader.releaseLock();
  }
}
