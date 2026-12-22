/**
 * Qué persona ya vio el saludo diario de Sixa y qué día, en este navegador. Se olvida al salir de
 * la sesión, así el saludo aparece en cada ingreso y, con la sesión abierta, una vez al día.
 */
const KEY = "postventaxis:saludo-sixa";

const mark = (userId: string, isoDate: string) => `${isoDate}|${userId}`;

export function wasGreeted(userId: string, isoDate: string): boolean {
  try {
    return localStorage.getItem(KEY) === mark(userId, isoDate);
  } catch {
    return false;
  }
}

export function markGreeted(userId: string, isoDate: string) {
  try {
    localStorage.setItem(KEY, mark(userId, isoDate));
  } catch {
    // Sin almacenamiento el saludo vuelve a aparecer al recargar; no es un problema.
  }
}

export function forgetGreeted() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nada que olvidar.
  }
}
