"use client";

import { useEffect, useState } from "react";

/** Comparte la URL actual: menú del sistema en el celular, copiar enlace en escritorio. */
export default function ShareButton({ title }: { title: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (status === "idle") return;
    const t = setTimeout(() => setStatus("idle"), 2500);
    return () => clearTimeout(t);
  }, [status]);

  const share = async () => {
    const url = window.location.href;
    if ("share" in navigator && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return; // la persona cerró el menú
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  };

  return (
    <button
      onClick={share}
      className="shrink-0 rounded-full border border-line px-3.5 py-1.5 text-sm transition-colors hover:border-heat"
    >
      <span aria-live="polite">
        {status === "copied" ? "Enlace copiado" : status === "failed" ? "No se pudo copiar" : "Compartir"}
      </span>
    </button>
  );
}
