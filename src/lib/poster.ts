import { deflateSync } from "node:zlib";

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), 8 + data.length);
  return out;
}

export function colorPoster(hex: string): Buffer {
  const width = 96;
  const height = 96;
  const color = Number.parseInt(hex.replace("#", ""), 16);
  const red = (color >> 16) & 255;
  const green = (color >> 8) & 255;
  const blue = color & 255;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 3 + 1);
    raw[row] = 0;
    for (let x = 0; x < width; x += 1) {
      const dx = x - 48;
      const dy = y - 40;
      const inCircle = dx * dx + dy * dy < 28 * 28;
      const offset = row + 1 + x * 3;
      raw[offset] = inCircle ? Math.min(255, red + 70) : red;
      raw[offset + 1] = inCircle ? Math.min(255, green + 70) : green;
      raw[offset + 2] = inCircle ? Math.min(255, blue + 70) : blue;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// Recognize only the original seed PNGs, never a replacement uploaded for the same artist.
const stockPrints = Object.entries({
  "#c4622d": "north", "#3d6b4f": "cedar", "#2f4d6b": "sol",
  "#8a4b2f": "stage", "#4d3b6b": "hall", "#2f5d4a": "palace",
}).map(([color, print]) => ({ png: colorPoster(color), print }));

export function stockPrint(bytes: Uint8Array) {
  return stockPrints.find(({ png }) => png.equals(bytes))?.print;
}

const IMAGE_EXT = /\.(png|jpe?g|gif|webp)(?:$|\?)/i;

export function sniffImage(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return "image/gif";
  const tag = String.fromCharCode(...bytes.slice(0, 4));
  const webp = String.fromCharCode(...bytes.slice(8, 12));
  if (tag === "RIFF" && webp === "WEBP") return "image/webp";
  return null;
}

export function directImageUrl(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (!IMAGE_EXT.test(url.pathname)) return null;
  return url.toString();
}

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
