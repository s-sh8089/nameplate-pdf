import { PDFDocument, cmyk } from "pdf-lib";
import { layoutName, loadFont } from "./layout";

export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export async function fetchBytes(path: string): Promise<Uint8Array> {
  const res = await fetch(`${BASE_PATH}${path}`);
  if (!res.ok) throw new Error(`failed to load ${path}`);
  return new Uint8Array(await res.arrayBuffer());
}

/**
 * Draws the name onto the empty template as vector outlines (K100).
 * Glyph outlines are used instead of an embedded subset font: pdf-lib/fontkit subsetting
 * silently drops some glyphs (e.g. "理"), while outlines always match the preview exactly.
 */
export async function generatePdf(
  templateBytes: Uint8Array,
  fontBytes: Uint8Array,
  lines: string[],
  size: number,
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(templateBytes);
  const page = doc.getPage(0);
  const pageH = page.getHeight();

  const font = loadFont(fontBytes);
  const upm = font.unitsPerEm;
  const placed = layoutName(font, lines, size);
  for (const line of placed) {
    for (const g of line.glyphs) {
      if (g.char === " ") continue;
      page.drawSvgPath(g.pathDown, {
        x: g.x,
        y: pageH - line.baseline,
        scale: size / upm,
        color: cmyk(0, 0, 0, 1),
        borderWidth: 0,
      });
    }
  }
  return doc.save();
}
