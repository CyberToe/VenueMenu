const AUDIO_EXT = /\.(mp3|wav|ogg|oga|m4a|aac|flac)(?:$|\?)/i;
const BLOCKED_HOSTS = [
  "youtube.com",
  "youtu.be",
  "spotify.com",
  "soundcloud.com",
  "bandcamp.com",
  "music.apple.com",
  "audiomack.com",
  "mixcloud.com",
];

export const MAX_AUDIO_BYTES = 4 * 1024 * 1024;

export function sniffAudio(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  const ascii = (start: number, length: number) =>
    String.fromCharCode(...bytes.slice(start, start + length));
  if (ascii(0, 3) === "ID3") return "audio/mpeg";
  if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return "audio/mpeg";
  if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WAVE") return "audio/wav";
  if (ascii(0, 4) === "OggS") return "audio/ogg";
  if (ascii(0, 4) === "fLaC") return "audio/flac";
  if (ascii(4, 4) === "ftyp") return "audio/mp4";
  return null;
}

export function directAudioUrl(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase();
  if (BLOCKED_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`))) return null;
  if (!AUDIO_EXT.test(url.pathname)) return null;
  return url.toString();
}

const PLATFORMS: Record<string, string[]> = {
  bandcamp: ["bandcamp.com"],
  soundcloud: ["soundcloud.com"],
  spotify: ["open.spotify.com"],
  youtube: ["youtube.com", "youtu.be", "www.youtube.com", "music.youtube.com"],
  apple: ["music.apple.com", "embed.music.apple.com"],
};

export function listenLink(platform: string, value: string): { platform: string; url: string } | null {
  const hosts = PLATFORMS[platform];
  if (!hosts) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase();
  if (!hosts.some((allowed) => host === allowed || host.endsWith(`.${allowed}`))) return null;
  return { platform, url: url.toString() };
}

export function embedFor(platform: string, value: string): string | null {
  try {
    const url = new URL(value);
    if (platform === "youtube") {
      const id = url.hostname.includes("youtu.be")
        ? url.pathname.slice(1)
        : url.searchParams.get("v");
      if (!id || !/^[\w-]{6,20}$/.test(id)) return null;
      return `https://www.youtube.com/embed/${id}`;
    }
    if (platform === "spotify") {
      const parts = url.pathname.split("/").filter(Boolean);
      if (parts.length < 2) return null;
      return `https://open.spotify.com/embed/${parts[0]}/${parts[1]}`;
    }
    if (platform === "soundcloud") {
      return `https://w.soundcloud.com/player/?url=${encodeURIComponent(url.toString())}`;
    }
    if (platform === "apple") {
      return value.replace("https://music.apple.com/", "https://embed.music.apple.com/");
    }
    return null;
  } catch {
    return null;
  }
}
