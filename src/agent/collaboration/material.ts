import { extname } from "node:path";
import type {
  CanonicalImageBlock,
  CanonicalTextBlock,
} from "../../model/index.js";
import { textMaterial } from "./workspace.js";

type MaterialBlock = CanonicalTextBlock | CanonicalImageBlock;
export const maxTextBytes = 48000;
export const maxImageBytes = 512 * 1024;

// These are the bytes the reviewer sees, the sandbox stores and the worker may read.
export function materialBlock(bytes: Buffer): MaterialBlock {
  const png = bytes
    .subarray(0, 8)
    .equals(Buffer.from("89504e470d0a1a0a", "hex"));
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (png || jpeg)
    return {
      type: "image",
      source: "base64",
      mimeType: png ? "image/png" : "image/jpeg",
      data: bytes.toString("base64"),
      bytes: bytes.length,
    };
  return { type: "text", text: textMaterial(bytes) };
}

export async function prepareMaterial(name: string, raw: Buffer) {
  const ext = extname(name).toLowerCase();
  if ([".jpeg", ".jpg", ".png"].includes(ext)) {
    const { default: sharp } = await import("sharp");
    const image = sharp(raw, { limitInputPixels: 40_000_000 });
    const meta = await image.metadata();
    if (
      meta.format !== (ext === ".png" ? "png" : "jpeg") ||
      (meta.pages ?? 1) !== 1
    )
      throw new Error("Expected a single matching PNG or JPEG image.");
    // Re-encode oriented pixels without source EXIF, ICC, GPS or text chunks.
    const pixels = image.rotate();
    for (const dimension of [1280, 800, 480]) {
      const bytes = await pixels
        .clone()
        .resize({
          width: dimension,
          height: dimension,
          fit: "inside",
          withoutEnlargement: true,
        })
        .toBuffer();
      if (bytes.length <= maxImageBytes) return { name, bytes };
    }
    throw new Error("Image is too large to review.");
  }
  if (ext === ".pdf") {
    const mupdf = await import("mupdf");
    const doc = mupdf.Document.openDocument(raw, "application/pdf");
    const pages: string[] = [];
    let size = 0;
    try {
      if (doc.countPages() > 32)
        throw new Error("Select a smaller PDF for review.");
      for (let i = 0; i < doc.countPages(); i++) {
        const page = doc.loadPage(i);
        try {
          const structured = page.toStructuredText();
          try {
            const text = structured.asText();
            size += Buffer.byteLength(text);
            if (size > maxTextBytes)
              throw new Error("Select a smaller PDF for review.");
            pages.push(text);
          } finally {
            structured.destroy();
          }
        } finally {
          page.destroy();
        }
      }
    } finally {
      doc.destroy();
    }
    const extracted = pages.join("\n");
    if (!extracted.trim())
      throw new Error(
        "The PDF has no extractable text. Use a reviewed image or excerpt.",
      );
    return { name: name + ".txt", bytes: Buffer.from(extracted) };
  }
  textMaterial(raw);
  return { name, bytes: raw };
}
