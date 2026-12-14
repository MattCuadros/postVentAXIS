import { describe, expect, it } from "vitest";
import { parseDocument } from "@/lib/document-import/parsers";

// Correo ficticio con la forma de un reenvío de observaciones de recepción: la lista de
// observaciones viene sin números (las viñetas se pierden al imprimir el correo a PDF).
const LIST_EMAIL = `Persona Interna <persona@axisdc.cl>
 RV: Observaciones Cuartel Ejemplo
 postventa@axisdc.cl   <postventa@axisdc.cl>   11 de diciembre de 2026 a las 12:52
 CONFIDENCIALIDAD: La información contenida en este mensaje es de carácter confidencial.
 De:   Inspector Uno (Arquitectura) < inspector.uno@mandante.cl >
 Enviado el:   viernes, 27 de noviembre de 2026 15:46
 Para:   Persona Axis < persona@axisdc.cl >
 Asunto:   RV: Observaciones Cuartel Ejemplo
 Estimada Persona,
 Reenvío observaciones emitidas por la comisión de recepción definitiva, la idea sería revisar la próxima semana para
que la comisión emita el acta de recepción definitiva, en la medida que todo haya quedado resuelto,
 Atte.
 14/12/26, 3:49 p.m.   Correo de Axis - RV: Observaciones Cuartel Ejemplo
\f
De:   Inspector Dos (Arquitectura) < inspector.dos@mandante.cl >
 Enviado:   viernes, 27 de noviembre de 2026 11:41
 Para:   Inspector Uno (Arquitectura) < inspector.uno@mandante.cl >
 Asunto:   Observaciones Cuartel Ejemplo
 Estimado Inspector,
 Adjunto listado con observaciones anotadas de la visita a la Recepción Definitiva Cuartel Ejemplo.
 Extracción de los baños 1er piso Discapacitados
 Pintura soplada en Of. Entrevistas
 Pintura englobada en Sala de Informaciones
 Cielo falso con manchas similares a humedad, Sala de Entrevistas y Denuncias 1.
 14/12/26, 3:49 p.m.   Correo de Axis - RV: Observaciones Cuartel Ejemplo
 https://mail.google.com/mail/u/0/?ik=000&view=pt   1/4
\f
 Extracción baño hombres piso 1
 Reposición guardapolvo porcelanato Sala de guardia e Informaciones.
 Cambio del ventanal quebrado.
 Adjunto fotografías de la visita.
 Saludos.
 ━━━━━━━━━━
 Inspector Dos
 Inspector Fiscal
 Dirección de Arquitectura
 +56 22 000 0000
 9 adjuntos
 Imagen 2026-11-27 at 09.50.35.jpeg
 52K`;

describe("parseEmail: lista de observaciones sin números", () => {
  it("cada renglón de la lista es un requerimiento aparte, aunque la lista cruce un salto de página", () => {
    const parsed = parseDocument("EMAIL", LIST_EMAIL);
    expect(parsed.requirements.map((item) => item.description)).toEqual([
      "Extracción de los baños 1er piso Discapacitados",
      "Pintura soplada en Of. Entrevistas",
      "Pintura englobada en Sala de Informaciones",
      "Cielo falso con manchas similares a humedad, Sala de Entrevistas y Denuncias 1",
      "Extracción baño hombres piso 1",
      "Reposición guardapolvo porcelanato Sala de guardia e Informaciones",
      "Cambio del ventanal quebrado",
    ]);
  });

  it("propone el recinto nombrado en cada observación", () => {
    const rooms = parseDocument("EMAIL", LIST_EMAIL).requirements.map((item) => item.room);
    expect(rooms).toEqual([
      "Baños 1er piso Discapacitados",
      "Of. Entrevistas",
      "Sala de Informaciones",
      "Sala de Entrevistas y Denuncias 1",
      "Baño hombres piso 1",
      "Sala de guardia e Informaciones",
      null,
    ]);
  });

  it("toma la fecha del mensaje original (encabezado «Enviado:») y la obra del asunto", () => {
    const [first] = parseDocument("EMAIL", LIST_EMAIL).requirements;
    expect(first.requestDate).toBe("2026-11-27");
    expect(first.projectHint).toBe("Observaciones Cuartel Ejemplo");
  });

  it("un párrafo normal sigue siendo un solo requerimiento", () => {
    const text = `Correo de Axis - Torre A 704
De: Juan Pérez <juanperez@correo.cl>
Enviado el: miércoles, 19 de agosto de 2026 15:57
Asunto: Torre A 704 / Filtración en baño

Hola, junto con saludar les informo que hay una filtración bajo el lavamanos del baño principal.
Quedo atento.

Saludos,
Juan Pérez
Cel: +56 9 8765 4321`;
    expect(parseDocument("EMAIL", text).requirements).toHaveLength(1);
  });
});

describe("matchCategory: la ubicación en un piso no es una falla de pisos", () => {
  it("«baños 1er piso» y «piso 1» no cuentan como Pisos; «piso flotante» sí", async () => {
    const { matchCategory } = await import("@/lib/document-import/match");
    const categories = [{ id: "pisos", name: "Pisos" }, { id: "otros", name: "Otros" }, { id: "ventanas", name: "Ventanas" }];
    expect(matchCategory(["Extracción de los baños 1er piso Discapacitados"], categories)?.id).toBe("otros");
    expect(matchCategory(["Extracción baño hombres piso 1"], categories)?.id).toBe("otros");
    expect(matchCategory(["Ventana del segundo piso no cierra"], categories)?.id).toBe("ventanas");
    expect(matchCategory(["Piso flotante levantado en living"], categories)?.id).toBe("pisos");
  });
});

describe("matchCategory: orígenes de falla agregados el 2026-12-14", () => {
  it("reconoce los orígenes nuevos con la lista completa", async () => {
    const { matchCategory } = await import("@/lib/document-import/match");
    const { categories } = await import("@/mocks/data");
    const origin = (text: string) => matchCategory([text], categories)?.name;
    expect(origin("Extracción baño/ducha de camarines hombre")).toBe("Sistema Extracción y Clima");
    expect(origin("Cielo falso con manchas similares a humedad")).toBe("Cielo Falso");
    expect(origin("Enchufe de la cocina sin energía")).toBe("Sistema Eléctrico");
    expect(origin("Luminaria del pasillo no enciende")).toBe("Artefactos Eléctricos");
    expect(origin("Inodoro suelto")).toBe("Artefactos Sanitarios");
    expect(origin("Llave de lavamanos gotea")).toBe("Sanitarias");
    expect(origin("Toallero desprendido")).toBe("Accesorios de Baño/Cocina");
    expect(origin("Puerta de mueble de cocina descuadrada")).toBe("Muebles de Cocina");
    expect(origin("Closet del dormitorio con repisa suelta")).toBe("Muebles de Closet");
    expect(origin("Vanitorio hinchado")).toBe("Muebles de Baño");
    expect(origin("Mesón de cocina trizado")).toBe("Cubiertas de Cocina");
    expect(origin("Baranda de escalera suelta")).toBe("Estructuras Metálicas");
    expect(origin("Vereda trizada en el acceso")).toBe("Veredas/Elementos Decorativos");
    expect(origin("Banca de plaza dañada")).toBe("Mobiliario Urbano");
    expect(categories.at(-1)?.name).toBe("Otros");
  });
});
