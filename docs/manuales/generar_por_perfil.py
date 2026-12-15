"""Genera los manuales en PDF por perfil que descarga el botón «Ayuda» de la app.

Uso:  python docs/manuales/generar_por_perfil.py   (requiere python-docx y LibreOffice: soffice)
Toma manual-usuario.md, arma un manual por perfil con las secciones comunes (1 a 3) y la del perfil,
lo pasa a Word con generar_docx.build y a PDF con LibreOffice, y lo deja en public/manuales/.
El Coordinador recibe el manual completo y, aparte, el manual técnico. Correr cada vez que cambie
un manual (lo exige la prueba tests/unit/help-manuals.test.ts: los PDF deben existir).
"""
from __future__ import annotations

import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from generar_docx import ROOT, build  # noqa: E402

HERE = Path(__file__).parent
OUT = ROOT / "public" / "manuales"
COMMON = 3  # secciones 1. Qué es, 2. Ingresar, 3. Datos de ejemplo
PROFILES = {
    "propietario": ("Propietario o administrador", "Propietario"),
    "jefe-postventa": ("Jefe PostVenta", "Jefe PostVenta"),
    "supervisor": ("Supervisor", "Supervisor"),
    "administrador-obra": ("Administrador de obra", "Administrador de obra"),
    "gerente": ("Gerente", "Gerente"),
}


def sections(text: str) -> tuple[list[str], list[tuple[str, list[str]]]]:
    lines = text.splitlines()
    cover, parts, current = lines[:5], [], None
    for line in lines[5:]:
        match = re.match(r"# \d+\. (.+)", line)
        if match:
            current = (match.group(1).strip(), [])
            parts.append(current)
        elif current:
            current[1].append(line)
    return cover, parts


def to_pdf(markdown: str, name: str, work: Path) -> None:
    source = work / f"{name}.md"
    source.write_text(markdown, encoding="utf-8")
    docx = build(source)
    subprocess.run(["soffice", "--headless", "--convert-to", "pdf", "--outdir", str(work), str(docx)], check=True, capture_output=True)
    shutil.copy(work / f"{name}.pdf", OUT / f"{name}.pdf")
    print("Generado:", (OUT / f"{name}.pdf").relative_to(ROOT))


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    cover, parts = sections((HERE / "manual-usuario.md").read_text(encoding="utf-8"))
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        for slug, (heading, label) in PROFILES.items():
            chosen = parts[:COMMON] + [part for part in parts if part[0] == heading]
            if len(chosen) != COMMON + 1:
                sys.exit(f"No encuentro la sección «{heading}» en manual-usuario.md")
            body = [cover[0] + f" · {label}", *cover[1:]]
            for number, (title, lines) in enumerate(chosen, start=1):
                body += [f"# {number}. {title}", *lines]
            to_pdf("\n".join(body) + "\n", f"manual-{slug}", work)
        to_pdf((HERE / "manual-usuario.md").read_text(encoding="utf-8").replace("# Manual de usuario", "# Manual de usuario · Coordinador", 1), "manual-coordinador", work)
        to_pdf((HERE / "manual-superadministrador-ti.md").read_text(encoding="utf-8"), "manual-tecnico", work)
