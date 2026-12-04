"""Genera los manuales en Word (formato Axis) desde sus fuentes Markdown.

Uso:  pip install python-docx  &&  python docs/manuales/generar_docx.py
Lee docs/manuales/*.md y escribe el .docx con el mismo nombre al lado.

Formato (Manual de Uso de Marca AXIS 2024): hoja carta, Arial, títulos en azul #003399, acento
naranjo #FF6600 solo como filete bajo el título, logo original arriba a la derecha, pie con el
bloque "Construimos cambios" y la huincha tricolor gris/azul/naranjo (58/30/12).
Markdown admitido: # y ## títulos, párrafos con **negrita**, listas con "- " y "1. ", tablas | a | b |.
La primera sección (# título, ## subtítulo y la línea de versión) forma la portada.
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "public" / "brand" / "formato-axis" / "assets"
AZUL, NARANJO, GRIS = "003399", "FF6600", "CCCCCC"
TEXTO, TEXTO_2, BANDA = "1A1A1A", "4D4D4D", "F2F2F2"
FONT = "Arial"


def rgb(hex_: str) -> RGBColor:
    return RGBColor.from_string(hex_)


def shade(cell, hex_: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hex_)
    tc_pr.append(shd)


def border_bottom(paragraph, hex_: str, size: int = 12, space: int = 4) -> None:
    p_pr = paragraph._p.get_or_add_pPr()
    borders = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    for key, value in (("val", "single"), ("sz", str(size)), ("space", str(space)), ("color", hex_)):
        bottom.set(qn(f"w:{key}"), value)
    borders.append(bottom)
    p_pr.append(borders)


def no_borders(table) -> None:
    tbl_pr = table._tbl.tblPr
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        element = OxmlElement(f"w:{edge}")
        element.set(qn("w:val"), "nil")
        borders.append(element)
    tbl_pr.append(borders)


def table_borders(table, hex_: str) -> None:
    tbl_pr = table._tbl.tblPr
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "bottom", "insideH"):
        element = OxmlElement(f"w:{edge}")
        for key, value in (("val", "single"), ("sz", "4"), ("space", "0"), ("color", hex_)):
            element.set(qn(f"w:{key}"), value)
        borders.append(element)
    for edge in ("left", "right", "insideV"):
        element = OxmlElement(f"w:{edge}")
        element.set(qn("w:val"), "nil")
        borders.append(element)
    tbl_pr.append(borders)


def add_runs(paragraph, text: str, color: str = TEXTO, size: float = 10.5, bold: bool = False) -> None:
    """Texto con **negrita** en línea."""
    for index, part in enumerate(re.split(r"\*\*", text)):
        if not part:
            continue
        run = paragraph.add_run(part)
        run.font.name = FONT
        run.font.size = Pt(size)
        run.font.color.rgb = rgb(color)
        run.bold = bold or index % 2 == 1


def setup_styles(document: Document) -> None:
    normal = document.styles["Normal"]
    normal.font.name = FONT
    normal.font.size = Pt(10.5)
    normal.font.color.rgb = rgb(TEXTO)
    normal.element.rPr.rFonts.set(qn("w:eastAsia"), FONT)
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.line_spacing = 1.15
    for name, size, color, before, after in (("Heading 1", 18, AZUL, 18, 8), ("Heading 2", 13, AZUL, 12, 4)):
        style = document.styles[name]
        style.font.name = FONT
        style.font.size = Pt(size)
        style.font.bold = True
        style.font.color.rgb = rgb(color)
        style.element.rPr.rFonts.set(qn("w:eastAsia"), FONT)
        style.element.rPr.rFonts.set(qn("w:ascii"), FONT)
        style.element.rPr.rFonts.set(qn("w:hAnsi"), FONT)
        for theme_attr in ("w:asciiTheme", "w:hAnsiTheme", "w:eastAsiaTheme", "w:cstheme"):
            style.element.rPr.rFonts.attrib.pop(qn(theme_attr), None)
        style.paragraph_format.space_before = Pt(before)
        style.paragraph_format.space_after = Pt(after)
        style.paragraph_format.keep_with_next = True


def page_setup(section) -> None:
    section.page_width, section.page_height = Cm(21.59), Cm(27.94)  # carta
    section.left_margin = section.right_margin = Cm(2.2)
    section.top_margin, section.bottom_margin = Cm(2.6), Cm(2.4)
    section.header_distance, section.footer_distance = Cm(1.0), Cm(0.8)


def header_footer(section, title: str) -> None:
    header = section.header
    table = header.add_table(rows=1, cols=2, width=Cm(17.19))
    no_borders(table)
    left, right = table.rows[0].cells
    add_runs(left.paragraphs[0], title, color=TEXTO_2, size=8.5)
    right.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.RIGHT
    right.paragraphs[0].add_run().add_picture(str(ASSETS / "logo-axis-alta.jpg"), width=Cm(3.0))
    header.paragraphs[0].paragraph_format.space_after = Pt(0)

    footer = section.footer
    row = footer.add_table(rows=1, cols=2, width=Cm(17.19))
    no_borders(row)
    phrase, page = row.rows[0].cells
    phrase.paragraphs[0].add_run().add_picture(str(ASSETS / "construimos-cambios.png"), width=Cm(5.2))
    page_paragraph = page.paragraphs[0]
    page_paragraph.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    add_runs(page_paragraph, "www.axisdc.cl  ·  Página ", color=TEXTO_2, size=8.5)
    run = page_paragraph.add_run()
    for kind, text in (("begin", None), (None, "PAGE"), ("end", None)):
        if kind:
            field = OxmlElement("w:fldChar")
            field.set(qn("w:fldCharType"), kind)
            run._r.append(field)
        else:
            instr = OxmlElement("w:instrText")
            instr.set(qn("xml:space"), "preserve")
            instr.text = text
            run._r.append(instr)
    run.font.size = Pt(8.5)
    run.font.color.rgb = rgb(TEXTO_2)
    tape(footer)


def tape(container) -> None:
    """Huincha tricolor gris → azul → naranjo (58/30/12)."""
    if isinstance(container, Document().__class__):
        table = container.add_table(rows=1, cols=3)
    else:
        table = container.add_table(rows=1, cols=3, width=Cm(17.19))
    no_borders(table)
    for cell, color, width in zip(table.rows[0].cells, (GRIS, AZUL, NARANJO), (9.97, 5.16, 2.06)):
        shade(cell, color)
        cell.width = Cm(width)
        paragraph = cell.paragraphs[0]
        paragraph.paragraph_format.space_after = Pt(0)
        paragraph.paragraph_format.line_spacing = Pt(5)
        run = paragraph.add_run(" ")
        run.font.size = Pt(3)
    for row in table.rows:
        tr_pr = row._tr.get_or_add_trPr()
        height = OxmlElement("w:trHeight")
        height.set(qn("w:val"), "110")
        height.set(qn("w:hRule"), "exact")
        tr_pr.append(height)


def cover(document: Document, title: str, subtitle: str, version: str) -> None:
    spacer = document.add_paragraph()
    spacer.paragraph_format.space_before = Cm(5)
    paragraph = document.add_paragraph()
    add_runs(paragraph, title, color=AZUL, size=30, bold=True)
    paragraph.paragraph_format.space_after = Pt(4)
    border_bottom(paragraph, NARANJO, size=24, space=8)
    sub = document.add_paragraph()
    sub.paragraph_format.space_before = Pt(14)
    add_runs(sub, subtitle, color=AZUL, size=15, bold=True)
    meta = document.add_paragraph()
    add_runs(meta, version, color=TEXTO_2, size=10.5)
    document.add_paragraph().add_run().add_break(WD_BREAK.PAGE)


def add_table(document: Document, rows: list[list[str]]) -> None:
    header, *body = rows
    table = document.add_table(rows=len(rows), cols=len(header))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table_borders(table, GRIS)
    for col, text in enumerate(header):
        cell = table.rows[0].cells[col]
        shade(cell, AZUL)
        add_runs(cell.paragraphs[0], text, color="FFFFFF", size=9.5, bold=True)
    for r, row in enumerate(body, start=1):
        for col, text in enumerate(row):
            cell = table.rows[r].cells[col]
            if r % 2 == 0:
                shade(cell, BANDA)
            add_runs(cell.paragraphs[0], text, size=9.5)
    for row in table.rows:
        tr_pr = row._tr.get_or_add_trPr()
        tr_pr.append(OxmlElement("w:cantSplit"))
        for cell in row.cells:
            for paragraph in cell.paragraphs:
                paragraph.paragraph_format.keep_with_next = True
                paragraph.paragraph_format.space_after = Pt(2)
                paragraph.paragraph_format.space_before = Pt(2)
    # Ancho de columna según su contenido (largo promedio), con un mínimo legible.
    # Mínimo: la palabra más larga de la columna cabe entera (~0,2 cm por carácter a 9,5 pt).
    minimum = [0.6 + 0.2 * max(len(word) for row in rows for word in (row[col].replace("**", "").split() or [""])) for col in range(len(header))]
    weights = [max(sum(len(row[col]) for row in rows) / len(rows), 3) for col in range(len(header))]
    free = max(17.19 - sum(minimum), 0)
    total = sum(weights)
    widths = [Cm(min_cm + free * weight / total) for min_cm, weight in zip(minimum, weights)]
    table.autofit = False
    for grid_col, width in zip(table._tbl.tblGrid.gridCol_lst, widths):
        grid_col.w = width
    layout = OxmlElement("w:tblLayout")
    layout.set(qn("w:type"), "fixed")
    table._tbl.tblPr.append(layout)
    for row in table.rows:
        for cell, width in zip(row.cells, widths):
            cell.width = width
    # La última fila no se amarra al texto siguiente.
    for cell in table.rows[-1].cells:
        for paragraph in cell.paragraphs:
            paragraph.paragraph_format.keep_with_next = False
    document.add_paragraph().paragraph_format.space_after = Pt(2)


def build(source: Path) -> Path:
    lines = source.read_text(encoding="utf-8").splitlines()
    document = Document()
    setup_styles(document)
    section = document.sections[0]
    page_setup(section)

    title, subtitle, version = lines[0][2:].strip(), lines[2][3:].strip(), lines[4].strip()
    header_footer(section, f"{title} · {subtitle.split('·')[0].strip()}")
    cover(document, title, subtitle, version)

    index = 5
    table_rows: list[list[str]] = []

    def flush_table() -> None:
        if table_rows:
            add_table(document, [row for row in table_rows if not re.fullmatch(r"[\s|:-]+", "|".join(row))])
            table_rows.clear()

    while index < len(lines):
        line = lines[index].rstrip()
        index += 1
        if line.startswith("|"):
            table_rows.append([cell.strip() for cell in line.strip("|").split("|")])
            continue
        flush_table()
        if not line.strip():
            continue
        if line.startswith("# "):
            document.add_heading(line[2:].strip(), level=1)
        elif line.startswith("## "):
            document.add_heading(line[3:].strip(), level=2)
        elif line.startswith("- "):
            add_runs(document.add_paragraph(style="List Bullet"), line[2:].strip())
        elif re.match(r"\d+\. ", line):
            # Numeración escrita (no la autonumeración de Word, que continúa entre listas distintas).
            number, text = line.split(". ", 1)
            paragraph = document.add_paragraph()
            paragraph.paragraph_format.left_indent = Cm(0.9)
            paragraph.paragraph_format.first_line_indent = Cm(-0.6)
            paragraph.paragraph_format.space_after = Pt(3)
            add_runs(paragraph, f"{number}.", color=AZUL, bold=True)
            add_runs(paragraph, "  " + text.strip())
        else:
            add_runs(document.add_paragraph(), line.strip())
    flush_table()

    closing = document.add_paragraph()
    closing.paragraph_format.space_before = Pt(18)
    tape(document)

    core = document.core_properties
    core.title, core.subject, core.author = title, subtitle, "Desarrollos Constructivos AXIS"
    target = source.with_suffix(".docx")
    document.save(str(target))
    return target


if __name__ == "__main__":
    sources = [Path(arg) for arg in sys.argv[1:]] or sorted(Path(__file__).parent.glob("*.md"))
    for path in sources:
        print("Generado:", build(path).relative_to(ROOT))
