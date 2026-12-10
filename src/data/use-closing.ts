"use client";

import { useCallback, useEffect, useState } from "react";
import { type ClosingData, loadClosing } from "@/data/closing";
import { hasGoogleSession } from "@/data/google-auth";
import { useExampleData } from "@/data/use-example-data";

/** Checklist de cierre (real + ejemplo) y si una obra se guarda en el servidor o en este navegador. */
export function useClosing(): { data: ClosingData | null; reload: () => Promise<void>; isReal: (projectId: string) => boolean; remoteItems: boolean } {
  const [data, setData] = useState<(ClosingData & { remote: boolean }) | null>(null);
  const { isExampleProject } = useExampleData();

  const reload = useCallback(async () => {
    setData(await loadClosing());
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadClosing().then((result) => {
      if (!cancelled) setData(result);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const isReal = useCallback((projectId: string) => hasGoogleSession() && !isExampleProject(projectId), [isExampleProject]);
  return { data, reload, isReal, remoteItems: data?.remote ?? false };
}
