"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

/**
 * Copies a value (a public link, a new sharing code) to the clipboard and says so in a polite live region. Falls back
 * to a short instruction when the browser refuses clipboard access (e.g. an insecure origin).
 */
export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  }
  return (
    <span className="inline-flex items-center gap-3">
      <Button type="button" variant="secondary" size="sm" className="h-touch" onClick={copy}>
        {label}
      </Button>
      <span role="status" aria-live="polite" className="text-footnote text-ink-muted">
        {status === "copied" ? "Copied" : status === "failed" ? "Couldn't copy — select it and copy instead" : ""}
      </span>
    </span>
  );
}
