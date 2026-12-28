import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Página no encontrada" };

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[42rem] flex-col justify-center px-4 sm:px-6">
      <h1 className="font-display text-4xl font-bold leading-none sm:text-5xl">No encontramos esta página</h1>
      <p className="mt-4 leading-[1.7] text-ash/90">Puede que el enlace esté mal escrito o que el barrio haya cambiado de nombre.</p>
      <p className="mt-6">
        <Link href="/" className="underline decoration-mist underline-offset-4 hover:decoration-heat">
          Buscar un barrio en el mapa
        </Link>
      </p>
    </main>
  );
}
