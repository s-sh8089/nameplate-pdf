import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, cmyk } from "pdf-lib";
import { layoutName, loadFont } from "./layout";

export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export async function fetchBytes(path: string): Promise<Uint8Array> {
  const res = await fetch(`${BASE_PATH}${path}`);
  if (!res.ok) throw new Error(`failed to load ${path}`);
  return new Uint8Array(await res.arrayBuffer());
}

/** Draws the name onto the empty template as vector text (K100, subset font). */
export async function generatePdf(
  templateBytes: Uint8Array,
  fontBytes: Uint8Array,
  lines: string[],
  size: number,
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(templateBytes);
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontBytes, { subset: true });
  const page = doc.getPage(0);
  const pageH = page.getHeight();

  const placed = layoutName(loadFont(fontBytes), lines, size);
  for (const line of placed) {
    for (const g of line.glyphs) {
      if (g.char === " ") continue;
      page.drawText(g.char, {
        x: g.x,
        y: pageH - line.baseline,
        size,
        font,
        color: cmyk(0, 0, 0, 1),
      });
    }
  }
  return doc.save();
}
