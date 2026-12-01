import fontkit from "@pdf-lib/fontkit";

/** Template geometry (pt, origin top-left unless noted) */
export const PAGE_W = 419.53;
export const PAGE_H = 283.47;
export const CENTER_X = 209.76;
/** Vertical center of the name block: midway between the upper and lower logo text (y 80.5 and 197.4) */
export const CENTER_Y = (80.5 + 197.4) / 2;

/** Trim (finished size) horizontal bounds, pt from page left */
export const TRIM_LEFT = 80.8;
export const TRIM_RIGHT = 338.7;
/** Safe margin inside the trim edge (5mm), text beyond this triggers the overflow warning */
export const TRIM_MARGIN = (5 / 25.4) * 72;

export const MIN_SIZE = 40;
export const MAX_SIZE = 60;
export const DEFAULT_SIZE = 60;
export const MAX_LINES = 2;
export const LINE_HEIGHT_RATIO = 1.2;
/** Baseline position inside the em box, measured from the em-box top (ideographic box) */
export const BASELINE_RATIO = 0.88;
/** Fixed tracking in em (negative = tighter), the original is set tight (~-0.18em) */
export const TRACKING_EM = -0.05;

export interface GlyphPath {
  toSVG(): string;
  transform(a: number, b: number, c: number, d: number, e: number, f: number): GlyphPath;
}

export interface FontLike {
  unitsPerEm: number;
  glyphForCodePoint(cp: number): { id: number; path: GlyphPath };
  hasGlyphForCodePoint(cp: number): boolean;
  layout(str: string): {
    glyphs: { id: number; path: GlyphPath }[];
    positions: { xAdvance: number; xOffset: number }[];
  };
}

export function loadFont(data: Uint8Array): FontLike {
  return (fontkit as unknown as { create(d: Uint8Array): FontLike }).create(data);
}

const ALLOWED = /^[ぁ-ゖゝゞァ-ヺー-ヾｦ-ﾟ々㐀-䶿一-鿿A-Za-z0-9]$/;

export function isAllowedChar(ch: string, font?: FontLike): boolean {
  if (!ALLOWED.test(ch)) return false;
  return font ? font.hasGlyphForCodePoint(ch.codePointAt(0)!) : true;
}

export function sanitizeLine(line: string, font?: FontLike): string {
  return Array.from(line)
    .map((ch) => (isAllowedChar(ch, font) ? ch : " "))
    .join("");
}

/** Returns human readable labels of disallowed characters (unique, in order). */
export function findInvalidChars(lines: string[], font?: FontLike): string[] {
  const seen = new Set<string>();
  for (const line of lines)
    for (const ch of Array.from(line)) if (!isAllowedChar(ch, font)) seen.add(ch);
  return Array.from(seen).map((ch) => {
    if (ch === " ") return "半角スペース";
    if (ch === "　") return "全角スペース";
    return `「${ch}」`;
  });
}

export interface PlacedGlyph {
  char: string;
  glyphId: number;
  /** SVG path in font units, y-up (canvas preview) */
  path: string;
  /** SVG path in font units, y-down (pdf-lib drawSvgPath) */
  pathDown: string;
  /** x of glyph origin from page left (pt) */
  x: number;
}
export interface PlacedLine {
  glyphs: PlacedGlyph[];
  /** baseline y from page top (pt) */
  baseline: number;
  /** horizontal extent of the line (pt from page left) */
  left: number;
  right: number;
}

/** 1-based numbers of lines that extend beyond the trim area minus the safe margin. */
export function findOverflowLines(placed: PlacedLine[]): number[] {
  return placed
    .map((l, i) => (l.glyphs.length > 0 && (l.left < TRIM_LEFT + TRIM_MARGIN || l.right > TRIM_RIGHT - TRIM_MARGIN) ? i + 1 : 0))
    .filter((n) => n > 0);
}

export function layoutName(font: FontLike, lines: string[], size: number): PlacedLine[] {
  const upm = font.unitsPerEm;
  const k = size / upm;
  const pitch = size * LINE_HEIGHT_RATIO;
  const blockH = size + (lines.length - 1) * pitch;
  const top = CENTER_Y - blockH / 2;

  return lines.map((raw, i) => {
    const text = Array.from(sanitizeLine(raw, font));
    const items = text.map((ch) => {
      const g = font.layout(ch);
      return { ch, glyph: g.glyphs[0], adv: g.positions[0].xAdvance, off: g.positions[0].xOffset };
    });
    const track = TRACKING_EM * size;
    const width =
      items.reduce((s, it) => s + it.adv * k, 0) + track * Math.max(0, items.length - 1);
    const left = CENTER_X - width / 2;
    let x = left;
    const glyphs: PlacedGlyph[] = items.map((it) => {
      const placed = {
        char: it.ch,
        glyphId: it.glyph.id,
        path: it.glyph.path.toSVG(),
        pathDown: it.glyph.path.transform(1, 0, 0, -1, 0, 0).toSVG(),
        x: x + it.off * k,
      };
      x += it.adv * k + track;
      return placed;
    });
    return { glyphs, baseline: top + i * pitch + size * BASELINE_RATIO, left, right: left + width };
  });
}
