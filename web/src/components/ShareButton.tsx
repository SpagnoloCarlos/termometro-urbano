"use client";

import { useEffect, useState } from "react";

/**
 * Comparte una página: menú del sistema en el celular, copiar enlace en escritorio.
 * Desde el mapa va la página del barrio, que tiene su propia imagen de vista previa, salvo que se haya elegido
 * un verano o una vista: en ese caso va el mapa tal como se está viendo.
 */
export default function ShareButton({ title, path }: { title: string; path: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (status === "idle") return;
    const t = setTimeout(() => setStatus("idle"), 2500);
    return () => clearTimeout(t);
  }, [status]);

  const share = async () => {
    const params = new URLSearchParams(window.location.search);
    const customView = params.has("verano") || params.has("vista");
    const url = customView ? window.location.href : `${window.location.origin}${path}`;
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
