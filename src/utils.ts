import { homedir } from "node:os";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { resolve, join, extname } from "node:path";

const DEFAULT_CACHE_DIR = join(homedir(), ".musa", "cache");

export function extractBase64FromDataUrl(dataUrl: string): {
  base64: string;
  mimeType: string;
} {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error("Invalid data URL format");
  }
  return { mimeType: match[1], base64: match[2] };
}

export function saveImage(dataUrl: string, outputPath: string): string {
  const { base64 } = extractBase64FromDataUrl(dataUrl);
  const buffer = Buffer.from(base64, "base64");
  writeFileSync(outputPath, buffer);
  return outputPath;
}

export function generateFilename(
  prompt: string,
  format = "png",
  index?: number,
): string {
  const slug = prompt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  const timestamp = Date.now();
  const suffix = index !== undefined ? `-${index}` : "";
  return `${slug}-${timestamp}${suffix}.${format}`;
}

export function ensureOutputDir(dir?: string): string {
  const outputDir = dir ? resolve(process.cwd(), dir) : DEFAULT_CACHE_DIR;
  if (!existsSync(outputDir)) {
    mkdirSync(outputDir, { recursive: true });
  }
  return outputDir;
}

export function readImageAsDataUrl(filePath: string): string {
  const absPath = findInputFile(filePath);
  const buffer = readFileSync(absPath);
  const ext = extname(absPath).toLowerCase().replace(".", "");
  const mimeMap: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    bmp: "image/bmp",
  };
  const mimeType = mimeMap[ext] || "image/png";
  return `data:${mimeType};base64,${buffer.toString("base64")}`;
}

export function findInputFile(filename: string): string {
  // If absolute path, use directly
  if (existsSync(filename)) {
    return resolve(filename);
  }

  // Search in common locations
  const searchPaths = [
    resolve(process.cwd(), filename),
    resolve(DEFAULT_CACHE_DIR, filename),
    resolve(process.env.HOME || "~", "Downloads", filename),
    resolve(process.env.HOME || "~", "Pictures", filename),
    resolve(process.env.HOME || "~", "Desktop", filename),
  ];

  for (const p of searchPaths) {
    if (existsSync(p)) {
      return p;
    }
  }

  throw new Error(
    `Input file not found: ${filename}\nSearched in: ${searchPaths.join(", ")}`,
  );
}

export function getImageSize(filePath: string): {
  width: number;
  height: number;
} {
  const absPath = findInputFile(filePath);
  const buf = readFileSync(absPath);

  // PNG: width/height at bytes 16-23 in IHDR chunk
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return {
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20),
    };
  }

  // JPEG: scan for SOF0/SOF2 marker (0xFF 0xC0 / 0xFF 0xC2)
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset < buf.length - 1) {
      if (buf[offset] !== 0xff) break;
      const marker = buf[offset + 1];
      if (marker === 0xc0 || marker === 0xc2) {
        return {
          height: buf.readUInt16BE(offset + 5),
          width: buf.readUInt16BE(offset + 7),
        };
      }
      // Skip to next marker
      const segLen = buf.readUInt16BE(offset + 2);
      offset += 2 + segLen;
    }
  }

  // BMP: width/height at bytes 18-25
  if (buf[0] === 0x42 && buf[1] === 0x4d) {
    return {
      width: buf.readInt32LE(18),
      height: Math.abs(buf.readInt32LE(22)),
    };
  }

  throw new Error(
    `Cannot read image dimensions from "${absPath}". Supported formats: PNG, JPEG, BMP.`,
  );
}
