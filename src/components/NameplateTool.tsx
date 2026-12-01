"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_SIZE,
  MAX_LINES,
  MAX_SIZE,
  MIN_SIZE,
  PAGE_H,
  PAGE_W,
  findInvalidChars,
  findOverflowLines,
  isAllowedChar,
  layoutName,
  loadFont,
  type FontLike,
} from "@/lib/layout";
import { fetchBytes, generatePdf } from "@/lib/pdf";

const PREVIEW_SCALE = 3; // canvas px per pt

function clampLines(text: string): string {
  const lines = text.replace(/\r/g, "").split("\n");
  return lines.length > MAX_LINES ? lines.slice(0, MAX_LINES).join("\n") : text;
}

export default function NameplateTool() {
  const [raw, setRaw] = useState("");
  const [text, setText] = useState(""); // reflected value (after IME commit)
  const [size, setSize] = useState(DEFAULT_SIZE);
  const [font, setFont] = useState<FontLike | null>(null);
  const [fontBytes, setFontBytes] = useState<Uint8Array | null>(null);
  const [templateBytes, setTemplateBytes] = useState<Uint8Array | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [canShare, setCanShare] = useState(false);

  const composing = useRef(false);
  const baseRef = useRef<HTMLCanvasElement | null>(null); // template rendering cache
  const viewRef = useRef<HTMLCanvasElement>(null);
  const [baseReady, setBaseReady] = useState(false);

  // load assets
  useEffect(() => {
    (async () => {
      try {
        const [f, t] = await Promise.all([
          fetchBytes("/fonts/MPLUSRounded1c-Bold.ttf"),
          fetchBytes("/template.pdf"),
        ]);
        setFontBytes(f);
        setFont(loadFont(f));
        setTemplateBytes(t);
        setCanShare(typeof navigator !== "undefined" && "share" in navigator && "canShare" in navigator);
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : String(e));
      }
    })();
  }, []);

  // render template with pdf.js once
  useEffect(() => {
    if (!templateBytes) return;
    let cancelled = false;
    (async () => {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/build/pdf.worker.min.mjs",
        import.meta.url,
      ).toString();
      const doc = await pdfjs.getDocument({ data: templateBytes.slice() }).promise;
      const page = await doc.getPage(1);
      const viewport = page.getViewport({ scale: PREVIEW_SCALE });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport }).promise;
      if (cancelled) return;
      baseRef.current = canvas;
      setBaseReady(true);
    })().catch((e) => setLoadError(String(e)));
    return () => {
      cancelled = true;
    };
  }, [templateBytes]);

  const lines = useMemo(() => text.split("\n"), [text]);
  const invalid = useMemo(() => findInvalidChars(lines, font ?? undefined), [lines, font]);
  // At least one usable character is required; otherwise the PDF would be the bare template.
  const hasText = useMemo(
    () => lines.some((l) => Array.from(l).some((ch) => isAllowedChar(ch, font ?? undefined))),
    [lines, font],
  );

  const overflow = useMemo(
    () => (font ? findOverflowLines(layoutName(font, lines, size)) : []),
    [font, lines, size],
  );

  // draw preview
  useEffect(() => {
    const view = viewRef.current;
    const base = baseRef.current;
    if (!view || !base || !font) return;
    view.width = base.width;
    view.height = base.height;
    const ctx = view.getContext("2d")!;
    ctx.drawImage(base, 0, 0);
    const k = PREVIEW_SCALE;
    const s = size / font.unitsPerEm;
    ctx.fillStyle = "#000";
    for (const line of layoutName(font, lines, size)) {
      for (const g of line.glyphs) {
        if (g.char === " ") continue;
        ctx.setTransform(k * s, 0, 0, -k * s, k * g.x, k * line.baseline);
        ctx.fill(new Path2D(g.path));
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }, [baseReady, font, lines, size]);

  const commit = useCallback((value: string) => {
    const clamped = clampLines(value);
    setRaw(clamped);
    setText(clamped);
  }, []);

  const buildFile = useCallback(async () => {
    if (!templateBytes || !fontBytes || !hasText) throw new Error("not ready");
    const bytes = await generatePdf(templateBytes, fontBytes, lines, size);
    const safe = lines.join("").replace(/[^\p{L}\p{N}]/gu, "") || "nameplate";
    return new File([bytes as BlobPart], `nameplate_${safe}.pdf`, { type: "application/pdf" });
  }, [templateBytes, fontBytes, hasText, lines, size]);

  const onDownload = async () => {
    setBusy(true);
    try {
      const file = await buildFile();
      const url = URL.createObjectURL(file);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } finally {
      setBusy(false);
    }
  };

  const onShare = async () => {
    setBusy(true);
    try {
      const file = await buildFile();
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: file.name });
      } else {
        window.open(URL.createObjectURL(file), "_blank");
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) throw e;
    } finally {
      setBusy(false);
    }
  };

  const ready = !!font && baseReady;

  return (
    <main className="wrap">
      <h1>音民村 デジタル名札屋</h1>

      <div className="preview">
        <canvas ref={viewRef} width={PAGE_W * PREVIEW_SCALE} height={PAGE_H * PREVIEW_SCALE} />
        {!ready && !loadError && <p className="note">読み込み中…</p>}
      </div>
      {loadError && <p className="error">読み込みに失敗しました: {loadError}</p>}

      <label className="field">
        名前（最大{MAX_LINES}行・改行で2行目）
        <textarea
          value={raw}
          rows={MAX_LINES}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder="せりざわ"
          onChange={(e) => {
            setRaw(e.target.value);
            if (!composing.current) commit(e.target.value);
          }}
          onCompositionStart={() => (composing.current = true)}
          onCompositionEnd={(e) => {
            composing.current = false;
            commit(e.currentTarget.value);
          }}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !composing.current &&
              !e.nativeEvent.isComposing &&
              raw.split("\n").length >= MAX_LINES
            )
              e.preventDefault();
          }}
        />
      </label>

      {invalid.length > 0 && (
        <p className="error" role="alert">
          使用できない文字があります：{invalid.join(" ")}
          <br />
          {hasText
            ? "その文字はPDFでは空白になります。"
            : "使用できる文字が1文字もないため、PDFは作成できません。"}
        </p>
      )}

      {overflow.length > 0 && (
        <p className="warn" role="alert">
          {overflow.map((n) => `${n}行目`).join("・")}が仕上がり枠（トンボの内側）の余白5mmを含めた範囲からはみ出しています。
          文字数を減らすか、文字サイズを小さくしてください。
        </p>
      )}

      <ul className="notice">
        <li>使用できる文字: ひらがな・カタカナ（半角カタカナ可）・漢字・半角英字・半角数字</li>
        <li>
          使用できない文字: 全角英数字、記号、絵文字、スペース（半角・全角）など。入力するとエラーが表示され、PDFでは空白になります
        </li>
        <li>使用できる文字が1文字もない場合は、PDFを作成できません</li>
        <li>最大{MAX_LINES}行です。改行で2行目に移ります</li>
      </ul>

      <label className="field">
        文字サイズ: {size}pt
        <input
          type="range"
          min={MIN_SIZE}
          max={MAX_SIZE}
          step={1}
          value={size}
          onChange={(e) => setSize(Number(e.target.value))}
        />
      </label>

      <div className="actions">
        <button onClick={onDownload} disabled={!ready || !hasText || busy}>
          PDFをダウンロード
        </button>
        {canShare && (
          <button className="secondary" onClick={onShare} disabled={!ready || !hasText || busy}>
            共有・保存・印刷
          </button>
        )}
      </div>

      <footer>
        <p>
          テンプレートデザインの著作権は原著作者に帰属します。本ツールで作成したPDFは個人・イベント内での印刷用途に限ります。
        </p>
        <p>フォント: M PLUS Rounded 1c (SIL Open Font License 1.1)</p>
      </footer>
    </main>
  );
}
