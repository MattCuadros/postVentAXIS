import { afterEach, describe, expect, it, vi } from "vitest";
import { authFailure } from "@/data/auth";
import { isTestMode } from "@/lib/app-mode";
import { fieldErrors, loginSchema, passwordPairSchema, registerSchema } from "@/lib/schemas";
import { decideRoute } from "@/proxy";

const NEXT = { action: "next" };
const to = (path: string) => ({ action: "redirect", to: path });

describe("decideRoute sin sesión", () => {
  it("modo pruebas encendido: /login y /pruebas son accesibles; lo demás va a /login", () => {
    expect(decideRoute("/login", undefined, undefined, true)).toEqual(NEXT);
    expect(decideRoute("/pruebas", undefined, undefined, true)).toEqual(NEXT);
    expect(decideRoute("/", undefined, undefined, true)).toEqual(to("/login"));
    expect(decideRoute("/admin", undefined, undefined, true)).toEqual(to("/login"));
    expect(decideRoute("/propietario/tickets/t-1", undefined, undefined, true)).toEqual(to("/login"));
  });

  it("modo pruebas apagado: /login accesible y /pruebas redirige a /login", () => {
    expect(decideRoute("/login", undefined, undefined, false)).toEqual(NEXT);
    expect(decideRoute("/pruebas", undefined, undefined, false)).toEqual(to("/login"));
    expect(decideRoute("/admin", undefined, undefined, false)).toEqual(to("/login"));
  });

  it("una cookie de rol inválida cuenta como sin sesión", () => {
    expect(decideRoute("/admin", "u-1", "HACKER", true)).toEqual(to("/login"));
    expect(decideRoute("/login", "u-1", "HACKER", true)).toEqual(NEXT);
  });
});

describe("decideRoute con sesión", () => {
  it("/, /login y /pruebas van a la home del rol", () => {
    for (const testMode of [true, false]) {
      expect(decideRoute("/", "u-enc", "ENCARGADO", testMode)).toEqual(to("/encargado"));
      expect(decideRoute("/login", "u-enc", "ENCARGADO", testMode)).toEqual(to("/encargado"));
    }
    expect(decideRoute("/pruebas", "u-enc", "ENCARGADO", true)).toEqual(to("/encargado"));
  });

  it("con el modo pruebas apagado, /pruebas redirige siempre a /login (y /login ya lleva a la home)", () => {
    expect(decideRoute("/pruebas", "u-enc", "ENCARGADO", false)).toEqual(to("/login"));
  });

  it("cada rol ve solo su sección", () => {
    expect(decideRoute("/encargado/calendario", "u-enc", "ENCARGADO", true)).toEqual(NEXT);
    expect(decideRoute("/admin", "u-enc", "ENCARGADO", true)).toEqual(to("/encargado"));
    expect(decideRoute("/admin-obra", "u-ao", "ADMIN_OBRA", true)).toEqual(NEXT);
    expect(decideRoute("/admin", "u-ao", "ADMIN_OBRA", true)).toEqual(to("/admin-obra"));
    expect(decideRoute("/propietario/nuevo", "u-p", "PROPIETARIO", true)).toEqual(NEXT);
    expect(decideRoute("/supervisor/calendario", "u-sup", "SUPERVISOR", true)).toEqual(NEXT);
    // El Supervisor no entra a la sección del Jefe PostVenta (estadísticas, cierre, solicitudes, obras).
    expect(decideRoute("/encargado/estadisticas", "u-sup", "SUPERVISOR", true)).toEqual(to("/supervisor"));
    expect(decideRoute("/supervisor", "u-enc", "ENCARGADO", true)).toEqual(to("/encargado"));
  });
});

describe("isTestMode", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("es true salvo que la variable valga exactamente \"false\"", () => {
    vi.stubEnv("NEXT_PUBLIC_MODO_PRUEBAS", undefined as unknown as string);
    expect(isTestMode()).toBe(true);
    for (const value of ["true", "", "0", "FALSE", "no"]) {
      vi.stubEnv("NEXT_PUBLIC_MODO_PRUEBAS", value);
      expect(isTestMode(), value).toBe(true);
    }
    vi.stubEnv("NEXT_PUBLIC_MODO_PRUEBAS", "false");
    expect(isTestMode()).toBe(false);
  });
});

describe("loginSchema", () => {
  it("exige correo y contraseña", () => {
    const empty = loginSchema.safeParse({ email: "", password: "" });
    expect(empty.success).toBe(false);
    if (!empty.success) expect(fieldErrors(empty.error)).toEqual({ email: "Ingresa tu correo.", password: "Ingresa tu contraseña." });
  });

  it("valida el formato del correo y recorta espacios", () => {
    expect(loginSchema.safeParse({ email: "sin-arroba", password: "x" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@b", password: "x" }).success).toBe(false);
    const ok = loginSchema.safeParse({ email: "  persona@correo.cl ", password: "  con espacios  " });
    expect(ok.success && ok.data).toEqual({ email: "persona@correo.cl", password: "  con espacios  " });
  });
});

describe("authFailure (errores de Supabase Auth)", () => {
  it("traduce cada código a un motivo sin detalles técnicos", () => {
    expect(authFailure({ code: "invalid_credentials", status: 400 })).toBe("CREDENCIALES_INVALIDAS");
    expect(authFailure({ code: "email_not_confirmed", status: 400 })).toBe("NO_CONFIRMADO");
    expect(authFailure({ code: "over_email_send_rate_limit", status: 429 })).toBe("LIMITE");
    expect(authFailure({ status: 429 })).toBe("LIMITE");
    expect(authFailure({ code: "network" })).toBe("ERROR_RED");
  });
});

describe("registerSchema y passwordPairSchema", () => {
  const valid = { name: "Carla Plaza", email: " Carla@Correo.cl ", phone: "9 1234 5678", password: "clave1234", confirm: "clave1234" };
  it("normaliza correo y teléfono", () => {
    const parsed = registerSchema.safeParse(valid);
    expect(parsed.success && parsed.data).toMatchObject({ email: "carla@correo.cl", phone: "+56 9 1234 5678" });
  });
  it("exige contraseña de 8+ caracteres con letras y números, y que coincidan", () => {
    expect(fieldErrors(registerSchema.safeParse({ ...valid, password: "corta1", confirm: "corta1" }).error!)).toMatchObject({ password: "Usa al menos 8 caracteres." });
    expect(fieldErrors(registerSchema.safeParse({ ...valid, password: "solamenteletras", confirm: "solamenteletras" }).error!)).toMatchObject({ password: "Incluye al menos un número." });
    expect(fieldErrors(registerSchema.safeParse({ ...valid, confirm: "otra12345" }).error!)).toMatchObject({ confirm: "Las contraseñas no coinciden." });
    expect(fieldErrors(registerSchema.safeParse({ ...valid, phone: "123" }).error!)).toHaveProperty("phone");
    expect(passwordPairSchema.safeParse({ password: "nueva1234", confirm: "nueva1234" }).success).toBe(true);
  });
});

describe("Coordinador: ver como otro perfil", () => {
  it("puede entrar a las secciones de los demás perfiles; los demás no", () => {
    for (const path of ["/encargado", "/encargado/tickets/t-1", "/admin-obra", "/propietario", "/propietario/nuevo"]) {
      expect(decideRoute(path, "u-admin", "ADMIN", false)).toEqual(NEXT);
    }
    expect(decideRoute("/otra-cosa", "u-admin", "ADMIN", false)).toEqual(to("/admin"));
    expect(decideRoute("/propietario", "u-enc", "ENCARGADO", false)).toEqual(to("/encargado"));
    expect(decideRoute("/encargado", "u-prop", "PROPIETARIO", false)).toEqual(to("/propietario"));
  });
});

describe("pantallas de acceso abiertas", () => {
  it("registro, recuperación y solicitud se abren sin sesión", () => {
    for (const path of ["/registro", "/restablecer", "/solicitud"]) expect(decideRoute(path, undefined, undefined, false)).toEqual(NEXT);
  });
});

describe("página para instalar la app", () => {
  it("/instalar se abre con y sin sesión", () => {
    expect(decideRoute("/instalar", undefined, undefined, false)).toEqual(NEXT);
    expect(decideRoute("/instalar", "u-enc", "ENCARGADO", false)).toEqual(NEXT);
    expect(decideRoute("/instalar", "u-admin", "ADMIN", false)).toEqual(NEXT);
  });
});
