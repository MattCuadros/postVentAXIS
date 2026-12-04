/**
 * Foto de perfil: recorta al centro en cuadrado y la reduce a 512 px en JPEG (≈50–120 KB), en el
 * navegador, antes de subirla. Acepta JPG, PNG, WebP y HEIC si el navegador lo puede leer.
 */
export const AVATAR_SIZE = 512;
export const AVATAR_MAX_INPUT_MB = 15;

export async function squareAvatar(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("NO_ES_IMAGEN");
  if (file.size > AVATAR_MAX_INPUT_MB * 1024 * 1024) throw new Error("MUY_GRANDE");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("NO_ES_IMAGEN");
  });
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(AVATAR_SIZE, side);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("NO_ES_IMAGEN");
  context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("NO_ES_IMAGEN"))), "image/jpeg", 0.85));
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function avatarErrorMessage(error: unknown): string {
  const code = error instanceof Error ? error.message : "";
  if (code === "MUY_GRANDE") return `La imagen pesa más de ${AVATAR_MAX_INPUT_MB} MB. Elige una más liviana.`;
  if (code === "NO_ES_IMAGEN") return "No pudimos leer ese archivo. Elige una foto en JPG o PNG.";
  return "No pudimos guardar tu foto. Inténtalo de nuevo.";
}
