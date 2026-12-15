import { signedStorageUrl, STORAGE_PREFIX } from "@/data/remote";
import type { PhotoLoader } from "@/lib/ticket-detail-pdf";

/** Lado mayor de cada foto en el informe completo: legible y liviano para enviarlo por correo. */
const MAX_SIDE = 900;
const QUALITY = 0.72;

/**
 * Lee una foto de un requerimiento (data URL o "sb:" de Supabase Storage con URL firmada) y la
 * reduce a JPEG para el informe completo. Devuelve null si no se pudo leer.
 */
export const loadReportPhoto: PhotoLoader = async (reference) => {
  try {
    const source = reference.startsWith(STORAGE_PREFIX) ? await signedStorageUrl(reference) : reference.startsWith("data:image/") || reference.startsWith("http") || reference.startsWith("/") ? reference : null;
    if (!source) return null;
    const blob = await (await fetch(source)).blob();
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALITY));
    return jpeg ? { bytes: new Uint8Array(await jpeg.arrayBuffer()), kind: "jpg" } : null;
  } catch {
    return null;
  }
};
