import Image from "next/image";

/**
 * Propósito de Axis en su imagen oficial del manual de marca (865×221, fondo blanco: usar solo
 * sobre blanco). Va sin recomprimir y a 300 px o menos, así nunca se agranda ni pierde nitidez.
 */
export function PurposeImage() {
  return (
    <Image
      src="/brand/formato-axis/assets/construimos-cambios.png"
      alt="Construimos cambios que trascienden para el futuro sostenible de nuestra sociedad."
      width={865}
      height={221}
      unoptimized
      loading="eager"
      className="h-auto w-full max-w-[300px]"
    />
  );
}
