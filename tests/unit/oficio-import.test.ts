import { describe, expect, it } from "vitest";
import { detectDocumentType, parseDocument } from "@/lib/document-import/parsers";

/** Texto como lo deja el OCR de un oficio escaneado (datos ficticios): "N*" por "N°", "0CT" por "OCT". */
const OFICIO = `INSTITUCION DEMO DE CHILE
Departamento de Infraestructura ORD. N*_ 12 y
ANT.: Edificio Institucional
Demo Norte código Bip 12345678
MAT.: Problemas Post venta
SANTIAGO, 20.0CT.026.

DE: DEPARTAMENTO DE INFRAESTRUCTURA.
A: DIRECCIÓN DE ARQUITECTURA.

1.- Se informa problemas post venta.
2.- Se adjunta informe técnico N*730 de fecha 20.0CT.026.
\f
INFORME TÉCNICO
N*730
ANTECEDENTES: Edificio Institucional Demo Norte código Bip 12345678
I. MATERIA: Problemas postventa.
= PE: ZE .
Foto N*1 Filtraciones en ventanas del segundo piso a consecuencia de la lluvia
— —————————
Foto N*2 Filtraciones en ventanas del segundo piso a consecuencia de la lluvia
Foto N*3 Manchas planchas de cielo en oficina de Asesoría técnica.
Foto N*S Puerta hacia los estacionamientos, presenta inconveniente para ser
cerrada por roce en el piso.
[m]PE Am] FIRMA ELECTRÓNICA
Foto N*% Puerta hacia los estacionamientos, presenta inconveniente para ser
cerrada por roce en el piso.
Foto N*7 Llave de lavamanos de calabozo 2 de adulto con desperfecto.
II. CONCLUSION
`;

describe("oficio con informe técnico", () => {
  it("se reconoce como oficio, también desde el OCR", () => {
    expect(detectDocumentType(OFICIO, { fromOcr: true })).toBe("OFICIO");
  });

  it("no confunde un correo con un oficio", () => {
    expect(detectDocumentType("De: Ana <ana@correo.cl>\nAsunto: Filtración\nHola")).toBe("EMAIL");
  });

  it("cada petición (leyenda de foto) es un requerimiento; las fotos del mismo problema se juntan", () => {
    const parsed = parseDocument("OFICIO", OFICIO);
    expect(parsed.issuedDate).toBe("2026-10-20");
    expect(parsed.subject).toBe("Problemas Post venta");
    expect(parsed.requirements.map((item) => item.description)).toEqual([
      "Filtraciones en ventanas del segundo piso a consecuencia de la lluvia (informe técnico N° 730, fotos 1 y 2).",
      "Manchas planchas de cielo en oficina de asesoría técnica (informe técnico N° 730, foto 3).",
      "Puerta hacia los estacionamientos, presenta inconveniente para ser cerrada por roce en el piso (informe técnico N° 730, fotos 4 y 5).",
      "Llave de lavamanos de calabozo 2 de adulto con desperfecto (informe técnico N° 730, foto 7).",
    ]);
    expect(parsed.requirements.map((item) => item.room)).toEqual(["Segundo piso", "Oficina de asesoría técnica", "Estacionamientos", "Calabozo 2 de adulto"]);
    expect(parsed.requirements[0]).toMatchObject({
      projectHint: "Edificio Institucional Demo Norte",
      requestDate: "2026-10-20",
      externalRefs: ["Informe técnico 730 / fotos 1 y 2"],
    });
    expect(parsed.warnings[0]).toMatch(/escrito a mano/);
  });

  it("sin leyendas de fotos deja un requerimiento con la materia y un aviso", () => {
    const parsed = parseDocument("OFICIO", "ORD. N° 5\nANT.: Obra Demo\nMAT.: Revisión de techumbre\nSANTIAGO, 3.NOV.2026.");
    expect(parsed.requirements).toHaveLength(1);
    expect(parsed.requirements[0].description).toBe("Revisión de techumbre");
    expect(parsed.issuedDate).toBe("2026-11-03");
    expect(parsed.warnings.some((item) => /Foto N°/.test(item))).toBe(true);
  });
});

describe("origen de la falla en un oficio", () => {
  it("prioriza el elemento afectado sobre el síntoma", async () => {
    const { matchCategory } = await import("@/lib/document-import/match");
    const categories = ["Sanitarias", "Ventanas", "Techo", "Puertas", "Pintura", "Otros"].map((name, index) => ({ id: `c${index}`, name }));
    const parsed = parseDocument("OFICIO", OFICIO);
    expect(parsed.requirements.map((item) => matchCategory([item.item, item.problem, item.description], categories)?.name)).toEqual([
      "Ventanas", "Techo", "Puertas", "Sanitarias",
    ]);
  });
});
