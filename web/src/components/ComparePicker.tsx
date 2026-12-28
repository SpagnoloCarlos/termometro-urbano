"use client";

import { useRouter } from "next/navigation";
import { comparePath } from "@/lib/thermal";
import Search, { type SearchOption } from "./Search";

export type CompareOption = SearchOption & { slug: string };

/** Los dos buscadores de /comparar. El par elegido vive en la URL. */
export default function ComparePicker({ options, a, b }: { options: CompareOption[]; a?: string; b?: string }) {
  const router = useRouter();
  const slugOf = (id: number) => options.find((o) => o.id === id)?.slug;
  const nameOf = (slug?: string) => options.find((o) => o.slug === slug)?.name ?? "";
  const go = (nextA?: string, nextB?: string) => router.replace(comparePath(nextA, nextB), { scroll: false });

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Search
        key={`a-${a}`}
        label="Primer barrio"
        placeholder="Primer barrio"
        initial={nameOf(a)}
        barrios={options.filter((o) => o.slug !== b)}
        onSelect={(id) => go(slugOf(id), b)}
      />
      <Search
        key={`b-${b}`}
        label="Segundo barrio"
        placeholder="Segundo barrio"
        initial={nameOf(b)}
        barrios={options.filter((o) => o.slug !== a)}
        onSelect={(id) => go(a, slugOf(id))}
      />
    </div>
  );
}
