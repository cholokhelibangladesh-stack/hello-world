/**
 * File checks before anything is uploaded. The browser's file type comes from the file name, so a
 * renamed file can claim to be anything; these read the first bytes of the file itself.
 * Storage repeats the type and size limits on the server (bucket allowed types and size caps).
 */
export type Sniffed = "jpeg" | "png" | "webp" | "heic" | "gif" | "pdf" | "mp4" | "webm" | null;

export async function sniff(file: Blob): Promise<Sniffed> {
  const b = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const ascii = (from: number, to: number) => String.fromCharCode(...b.slice(from, to));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b[0] === 0x89 && ascii(1, 4) === "PNG") return "png";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
  if (ascii(0, 4) === "GIF8") return "gif";
  if (ascii(0, 5) === "%PDF-") return "pdf";
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "webm";
  if (ascii(4, 8) === "ftyp") {
    const brand = ascii(8, 12).toLowerCase();
    return ["heic", "heix", "heif", "mif1", "msf1", "hevc", "hevx"].includes(brand) ? "heic" : "mp4";
  }
  return null;
}

const MIME: Record<Exclude<Sniffed, null>, string> = {
  jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", gif: "image/gif",
  pdf: "application/pdf", mp4: "video/mp4", webm: "video/webm",
};

export type FileCheck = { ok: true; kind: Exclude<Sniffed, null>; mime: string } | { ok: false; message: string };

const mb = (n: number) => `${n} MB`;

/**
 * Photo for a profile or post. HEIC (iPhone) is accepted when this browser can open it, because the
 * crop step turns it into a JPEG; otherwise the message says how to send a compatible photo.
 */
export async function checkImage(file: File, maxMB: number): Promise<FileCheck> {
  if (file.size === 0) return { ok: false, message: "That file is empty." };
  if (file.size > maxMB * 1024 * 1024) return { ok: false, message: `That photo is over ${mb(maxMB)}. Choose a smaller one.` };
  const kind = await sniff(file);
  if (kind === "jpeg" || kind === "png" || kind === "webp") return { ok: true, kind, mime: MIME[kind] };
  if (kind === "heic") {
    try { const bmp = await createImageBitmap(file); bmp.close?.(); return { ok: true, kind, mime: MIME.heic }; }
    catch { return { ok: false, message: "This phone saved the photo as HEIC, which can't be opened here. Take a screenshot of it, or set Camera, Formats to Most Compatible, and try again." }; }
  }
  if (kind === "gif") return { ok: false, message: "Animated GIFs aren't supported. Use a JPG, PNG or WebP photo." };
  if (kind === "pdf") return { ok: false, message: "That's a PDF. Choose a photo (JPG, PNG or WebP)." };
  if (kind === "mp4" || kind === "webm") return { ok: false, message: "That's a video. Choose a photo (JPG, PNG or WebP)." };
  return { ok: false, message: "That file isn't a photo we can read. Use a JPG, PNG or WebP." };
}

/** Identity document or CV: PDF, JPG, PNG or WebP. */
export async function checkDocument(file: File, maxMB: number): Promise<FileCheck> {
  if (file.size === 0) return { ok: false, message: "That file is empty." };
  if (file.size > maxMB * 1024 * 1024) return { ok: false, message: `That file is over ${mb(maxMB)}. Scan or export it at a lower size.` };
  const kind = await sniff(file);
  if (kind === "pdf" || kind === "jpeg" || kind === "png" || kind === "webp") return { ok: true, kind, mime: MIME[kind] };
  if (kind === "heic") return { ok: false, message: "HEIC photos can't be reviewed. Take a screenshot of the document, or export it as PDF or JPG." };
  return { ok: false, message: "Use a PDF, JPG, PNG or WebP file. Word documents and other files aren't accepted." };
}

/** Photo or short video attached to an admin notice or news post. */
export async function checkMedia(file: File, maxMB: number): Promise<FileCheck> {
  if (file.size === 0) return { ok: false, message: "That file is empty." };
  if (file.size > maxMB * 1024 * 1024) return { ok: false, message: `That file is over ${mb(maxMB)}.` };
  const kind = await sniff(file);
  if (kind === "jpeg" || kind === "png" || kind === "webp" || kind === "mp4" || kind === "webm") return { ok: true, kind, mime: MIME[kind] };
  return { ok: false, message: "Use a JPG, PNG or WebP photo, or an MP4 or WebM video." };
}

/** Extension that matches what the file really is, for the storage path. */
export const extFor = (kind: Exclude<Sniffed, null>) => ({ jpeg: "jpg", png: "png", webp: "webp", heic: "heic", gif: "gif", pdf: "pdf", mp4: "mp4", webm: "webm" })[kind];
