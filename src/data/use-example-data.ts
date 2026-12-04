"use client";

import { useMemo } from "react";
import { useDataContext } from "@/data/store-context";
import { exampleChecks, type ExampleChecks } from "@/lib/example-data";

/** Qué es de ejemplo según los datos reales leídos de Supabase en esta sesión. */
export function useExampleData(): ExampleChecks {
  const { state } = useDataContext();
  return useMemo(() => exampleChecks(state.remote), [state.remote]);
}
