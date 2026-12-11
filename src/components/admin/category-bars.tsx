import Link from "next/link";
import type { CountRow } from "@/lib/metrics";

const NUMBER = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 1 });

/**
 * Barras horizontales por categoría (una serie, un tono), con el valor al final.
 * La pista usa el azul suave: se lee como la misma escala.
 */
export function CategoryBars({ data, hrefFor }: { data: CountRow[]; hrefFor?: (row: CountRow) => string | null }) {
  const max = Math.max(1, ...data.map((row) => row.count));

  return (
    <ul className="flex flex-col gap-4">
      {data.map((row) => {
        const href = hrefFor?.(row) ?? null;
        const body = (
          <>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className={href ? "text-ink group-hover:text-accent group-hover:underline" : "text-ink"}>{row.label}</span>
              <span className="font-bold tabular-nums text-ink">{NUMBER.format(row.count)}</span>
            </div>
            <div aria-hidden className="mt-1.5 h-2 w-full rounded-pill bg-accent-soft">
              <div className="h-full rounded-pill bg-accent" style={{ width: `${(row.count / max) * 100}%` }} />
            </div>
          </>
        );
        return (
          <li key={row.id} title={`${row.label}: ${NUMBER.format(row.count)}`}>
            {href ? (
              <Link href={href} aria-label={`Ver los ${NUMBER.format(row.count)} requerimientos de ${row.label}`} className="group -m-1 block rounded-md p-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">{body}</Link>
            ) : body}
          </li>
        );
      })}
    </ul>
  );
}
