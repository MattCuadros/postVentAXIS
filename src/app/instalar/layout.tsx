import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Instalar PostventAXIS",
  description: "Deja PostventAXIS en tu escritorio con un clic.",
};

export default function InstalarLayout({ children }: LayoutProps<"/instalar">) {
  return children;
}
