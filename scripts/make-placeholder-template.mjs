// Generates a placeholder public/template.pdf (no name). Replace it with the real name-less template.
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { writeFileSync } from "node:fs";

const doc = await PDFDocument.create();
const page = doc.addPage([419.53, 283.47]);
const font = await doc.embedFont(StandardFonts.Helvetica);
const gray = rgb(0.6, 0.6, 0.6);
// trim area (pt, top-left origin): x 80.8-338.7 / y 59.4-215.3
page.drawRectangle({ x: 80.8, y: 283.47 - 215.3, width: 257.9, height: 155.9, borderColor: gray, borderWidth: 0.5 });
page.drawText("YURUMINZOKUGAKU RADIO", { x: 120, y: 283.47 - 80.5, size: 12, font, color: gray });
page.drawText("YURUONGAKUGAKU RADIO", { x: 125, y: 283.47 - 209.4, size: 12, font, color: gray });
page.drawText("PLACEHOLDER TEMPLATE", { x: 130, y: 283.47 - 142, size: 9, font, color: gray });
writeFileSync(new URL("../public/template.pdf", import.meta.url), await doc.save());
