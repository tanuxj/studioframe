/**
 * Voice-to-sketch providers. Both are optional and configured only by environment variables, so a server without
 * them simply reports "unavailable" and the drawing tools keep working. Both speak the common OpenAI-compatible HTTP
 * shapes (`/audio/transcriptions` and `/images/generations`), which many hosts offer; secrets never leave the server.
 */

export type SpeechProvider = { name: string; transcribe(audio: Buffer, contentType: string, signal?: AbortSignal): Promise<string> };
export type ImageProvider = { name: string; generate(prompt: string, signal?: AbortSignal): Promise<{ bytes: Buffer; contentType: string }> };
export type SketchProviders = { speech: SpeechProvider | null; image: ImageProvider | null };

export class ProviderError extends Error {}

const trimSlash = (u: string) => u.replace(/\/+$/, "");

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "provider";
  }
}

export function createSpeechProvider(url: string, key: string, model: string): SpeechProvider {
  const base = trimSlash(url);
  return {
    name: hostOf(base),
    async transcribe(audio, contentType, signal) {
      const form = new FormData();
      form.append("model", model);
      form.append("response_format", "json");
      form.append("file", new Blob([new Uint8Array(audio)], { type: contentType }), contentType.includes("mp4") ? "take.mp4" : contentType.includes("ogg") ? "take.ogg" : "take.webm");
      const res = await fetch(`${base}/audio/transcriptions`, { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form, signal });
      if (!res.ok) throw new ProviderError(`Speech provider answered ${res.status}.`);
      const body = (await res.json().catch(() => null)) as { text?: unknown } | null;
      if (!body || typeof body.text !== "string") throw new ProviderError("Speech provider sent an unreadable answer.");
      return body.text.trim();
    },
  };
}

export function createImageProvider(url: string, key: string, model: string): ImageProvider {
  const base = trimSlash(url);
  return {
    name: hostOf(base),
    async generate(prompt, signal) {
      const res = await fetch(`${base}/images/generations`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, prompt, n: 1, size: "1536x1024", response_format: "b64_json" }),
        signal,
      });
      if (!res.ok) throw new ProviderError(`Image provider answered ${res.status}.`);
      const body = (await res.json().catch(() => null)) as { data?: { b64_json?: unknown }[] } | null;
      const b64 = body?.data?.[0]?.b64_json;
      // Only inline image data is accepted. Following a URL from a provider answer would let it point the server anywhere.
      if (typeof b64 !== "string" || b64.length < 16) throw new ProviderError("Image provider did not return an image.");
      const bytes = Buffer.from(b64, "base64");
      const isPng = bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
      const isJpeg = bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8;
      const isWebp = bytes.length > 12 && bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP";
      if (!isPng && !isJpeg && !isWebp) throw new ProviderError("Image provider returned something that is not a PNG, JPEG or WebP image.");
      if (bytes.length > 8 * 1024 * 1024) throw new ProviderError("Image provider returned an image that is too large.");
      return { bytes, contentType: isPng ? "image/png" : isJpeg ? "image/jpeg" : "image/webp" };
    },
  };
}

let override: SketchProviders | undefined;
let cached: SketchProviders | undefined;

export function getProviders(): SketchProviders {
  if (override) return override;
  return (cached ??= {
    speech: process.env.SPEECH_API_URL && process.env.SPEECH_API_KEY ? createSpeechProvider(process.env.SPEECH_API_URL, process.env.SPEECH_API_KEY, process.env.SPEECH_MODEL || "whisper-1") : null,
    image: process.env.IMAGE_API_URL && process.env.IMAGE_API_KEY ? createImageProvider(process.env.IMAGE_API_URL, process.env.IMAGE_API_KEY, process.env.IMAGE_MODEL || "gpt-image-1") : null,
  });
}

/** Tests inject fakes; pass undefined to go back to the environment. */
export function setProviders(p: SketchProviders | undefined) {
  override = p;
  cached = undefined;
}

export type Availability = { image: boolean; speech: boolean };
export function sketchAvailability(): Availability {
  const p = getProviders();
  return { image: !!p.image, speech: !!p.speech && !!p.image };
}
