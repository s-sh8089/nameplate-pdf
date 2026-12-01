"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";

// SHA-256 (hex) of the normalized passphrase, injected at build time.
// Generate with: npm run hash -- "<passphrase>"
const EXPECTED_HASH = (process.env.NEXT_PUBLIC_PASSPHRASE_HASH ?? "").trim().toLowerCase();

const PASS_KEY = "nameplate-pass"; // sessionStorage: kept until the tab is closed
const FAIL_KEY = "nameplate-fails"; // localStorage: survives reloads
const LOCK_KEY = "nameplate-lock-until";
const MAX_FAILS = 3;
const LOCK_MS = 15 * 60 * 1000;

export function normalizePassphrase(s: string): string {
  return s.normalize("NFKC").trim();
}

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

function remainingLockMs(): number {
  const until = Number(localStorage.getItem(LOCK_KEY) ?? 0);
  return Math.max(0, until - Date.now());
}

export default function PassphraseGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<"checking" | "locked" | "open">("checking");
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [lockMs, setLockMs] = useState(0);

  useEffect(() => {
    // No hash configured (local development): do not gate.
    if (!EXPECTED_HASH || sessionStorage.getItem(PASS_KEY) === EXPECTED_HASH) {
      setState("open");
      return;
    }
    setLockMs(remainingLockMs());
    setState("locked");
  }, []);

  // lock countdown
  useEffect(() => {
    if (lockMs <= 0) return;
    const id = setInterval(() => {
      const left = remainingLockMs();
      setLockMs(left);
      if (left <= 0) setError(null);
    }, 1000);
    return () => clearInterval(id);
  }, [lockMs > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (remainingLockMs() > 0) return;
    const hash = await sha256Hex(normalizePassphrase(value));
    if (hash === EXPECTED_HASH) {
      sessionStorage.setItem(PASS_KEY, hash);
      localStorage.removeItem(FAIL_KEY);
      localStorage.removeItem(LOCK_KEY);
      setState("open");
      return;
    }
    const fails = Number(localStorage.getItem(FAIL_KEY) ?? 0) + 1;
    setValue("");
    if (fails >= MAX_FAILS) {
      localStorage.setItem(FAIL_KEY, "0");
      localStorage.setItem(LOCK_KEY, String(Date.now() + LOCK_MS));
      setLockMs(LOCK_MS);
      setError(null);
    } else {
      localStorage.setItem(FAIL_KEY, String(fails));
      setError(`合言葉が違います（あと${MAX_FAILS - fails}回でロックされます）`);
    }
  };

  if (state === "checking") return null;
  if (state === "open") return <>{children}</>;

  const locked = lockMs > 0;
  const totalSecs = Math.ceil(lockMs / 1000);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;

  return (
    <main className="wrap">
      <h1>名札PDFメーカー</h1>
      <form className="field" onSubmit={onSubmit}>
        合言葉を入力してください
        <input
          // type="password" forces an ASCII-only keyboard on iOS, so mask a text field with CSS instead
          type="text"
          inputMode="text"
          autoCorrect="off"
          enterKeyHint="go"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          disabled={locked}
          className="text-input masked"
        />
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {locked && (
          <p className="error" role="alert">
            間違いが続いたため入力を停止しています。あと {mins}分{String(secs).padStart(2, "0")}秒 お待ちください。
          </p>
        )}
        <button type="submit" disabled={locked || value.trim() === ""}>
          開く
        </button>
      </form>
    </main>
  );
}
