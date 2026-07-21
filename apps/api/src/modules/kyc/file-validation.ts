import path from "node:path";
import { ApiError } from "../../http/api-error.js";

const executableExtensions = new Set([
  ".exe",
  ".bat",
  ".cmd",
  ".sh",
  ".js",
  ".msi",
  ".ps1",
  ".scr",
]);
const signatures: Record<string, string[]> = {
  ".pdf": ["25504446"],
  ".png": ["89504e47"],
  ".jpg": ["ffd8ff"],
  ".jpeg": ["ffd8ff"],
};

export function detectMime(buffer: Buffer, extension: string): string {
  const head = buffer.subarray(0, 8).toString("hex").toLowerCase();
  if ([".jpg", ".jpeg"].includes(extension) && head.startsWith("ffd8ff")) return "image/jpeg";
  if (extension === ".png" && head.startsWith("89504e47")) return "image/png";
  if (extension === ".pdf" && head.startsWith("25504446")) return "application/pdf";
  if ([".txt", ".csv"].includes(extension)) return "text/plain";
  return "application/octet-stream";
}

export function validateUpload(input: {
  fileName: string;
  buffer: Buffer;
  allowedExtensions: string[];
  allowedMimeTypes: string[];
  maxFileSizeBytes: number;
}) {
  const extension = path.extname(input.fileName).toLowerCase();
  if (executableExtensions.has(extension))
    throw ApiError.badRequest("Executable uploads are not allowed");
  if (!input.allowedExtensions.includes(extension))
    throw ApiError.badRequest("File extension is not allowed");
  if (input.buffer.length > input.maxFileSizeBytes) throw ApiError.badRequest("File is too large");
  const detectedMime = detectMime(input.buffer, extension);
  if (!input.allowedMimeTypes.includes(detectedMime))
    throw ApiError.badRequest("File content type is not allowed");
  const known = signatures[extension];
  if (
    known &&
    !known.some((signature) =>
      input.buffer.subarray(0, 8).toString("hex").toLowerCase().startsWith(signature),
    )
  ) {
    throw ApiError.badRequest("File signature does not match extension");
  }
  return { extension, detectedMime };
}
