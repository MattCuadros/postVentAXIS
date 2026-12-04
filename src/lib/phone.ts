/**
 * Teléfonos chilenos. Acepta lo que la persona escriba ("9 1234 5678", "+56912345678",
 * "56 2 2345 6789", "(09) 1234-5678") y lo deja como "+56 9 1234 5678". Null si no es un número
 * chileno de 9 dígitos (móvil 9XXXXXXXX o fijo con código de área).
 */
export function normalizePhone(input: string): string | null {
  let digits = input.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (digits.startsWith("56") && digits.length === 11) digits = digits.slice(2);
  if (digits.startsWith("0") && digits.length === 10) digits = digits.slice(1);
  if (!/^[2-9]\d{8}$/.test(digits)) return null;
  return `+56 ${digits[0]} ${digits.slice(1, 5)} ${digits.slice(5)}`;
}

export const PHONE_HINT = "Ejemplo: +56 9 1234 5678";
export const PHONE_ERROR = "Escribe un teléfono chileno de 9 dígitos, por ejemplo +56 9 1234 5678.";
