"use client";

import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TrendRow, TrendSeries } from "@/lib/zone-stats";

// Valores de los tokens de tailwind.config.ts (recharts necesita colores literales).
const INK = "#1A1A1A";
const INK_SECONDARY = "#4D4D4D";
const LINE_SOFT = "#E6E6E6";
const SURFACE = "#FFFFFF";
const SURFACE_SECONDARY = "#F2F2F2";

/**
 * Ingresados (columna apilada, un color por obra) y cerrados conformes (columna blanca con borde)
 * por tramo: día, semana o mes. Colores de obra = paleta del informe PDF.
 */
export function TrendChart({ data, series }: { data: TrendRow[]; series: TrendSeries[] }) {
  const rows = data.map((row) => ({ ...row, ...row.byProject }));
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-ink-secondary">
        {series.map((item) => (
          <span key={item.key} className="inline-flex items-center gap-2">
            <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: item.color }} />
            {item.name}
          </span>
        ))}
        <span className="inline-flex items-center gap-2">
          <span aria-hidden className="h-2.5 w-2.5 rounded-sm border" style={{ background: SURFACE, borderColor: INK_SECONDARY }} />
          Cerrados conformes
        </span>
      </div>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -16 }} barGap={2}>
            <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: LINE_SOFT }} tick={{ fill: INK_SECONDARY, fontSize: 12 }} minTickGap={8} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: INK_SECONDARY, fontSize: 12 }} width={40} />
            <Tooltip
              cursor={{ fill: SURFACE_SECONDARY }}
              content={({ active, payload }) => {
                const row = payload?.[0]?.payload as TrendRow | undefined;
                if (!active || !row) return null;
                return (
                  <div className="rounded-md border border-line-soft bg-surface px-3 py-2 text-sm shadow-raised">
                    <p className="font-bold text-ink">{row.label}</p>
                    <p className="text-ink-secondary">{row.ingresados} ingresados · {row.cerrados} cerrados</p>
                    {row.ingresados > 0 && (
                      <ul className="mt-1 flex flex-col gap-0.5">
                        {series.filter((item) => row.byProject[item.key]).map((item) => (
                          <li key={item.key} className="flex items-center gap-2 text-ink">
                            <span aria-hidden className="h-2 w-2 rounded-sm" style={{ background: item.color }} />
                            {item.name}: {row.byProject[item.key]}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              }}
            />
            {series.map((item, index) => (
              <Bar
                key={item.key}
                dataKey={item.key}
                name={item.name}
                stackId="ingresados"
                fill={item.color}
                stroke={SURFACE}
                strokeWidth={1}
                radius={index === series.length - 1 ? [3, 3, 0, 0] : 0}
                maxBarSize={18}
                isAnimationActive={false}
              />
            ))}
            <Bar dataKey="cerrados" name="Cerrados conformes" fill={SURFACE} stroke={INK} strokeWidth={1} radius={[3, 3, 0, 0]} maxBarSize={18} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
