"""DMSM letterhead PDF helper (P3 reports; reused by P6 certificates).

`render_pdf` takes a title plus sections of the form:
    {"heading": str, "lines": [str, ...], "table": [[cell, ...], ...] | None}
and returns PDF bytes with a QR footer encoding {PUBLIC_BASE_URL}/verify/{code}.
"""
import io
from datetime import datetime, timezone

import qrcode
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    HRFlowable,
    Image,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

UNIVERSITY_NAME = "Dakshin Maharashtra Shikshan Mandal University"
UNIVERSITY_SUB = "DMSM University"
ADDRESS_LINE = "DMSM University Campus, Maharashtra"


def verify_url(code: str, base_url: str) -> str:
    return f"{(base_url or '').rstrip('/')}/verify/{code}"


def _qr_png_bytes(url: str) -> bytes:
    img = qrcode.make(url)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def render_pdf(title: str, sections: list[dict], code: str, base_url: str) -> bytes:
    buf = io.BytesIO()
    styles = getSampleStyleSheet()
    uni = ParagraphStyle("uni", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=16, alignment=TA_CENTER, spaceAfter=2)
    uni_sub = ParagraphStyle("uni_sub", parent=styles["Normal"], fontName="Helvetica", fontSize=10, alignment=TA_CENTER, textColor=colors.HexColor("#444444"), spaceAfter=2)
    title_s = ParagraphStyle("title", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=14, alignment=TA_CENTER, spaceBefore=6, spaceAfter=10)
    head_s = ParagraphStyle("head", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=11, spaceBefore=10, spaceAfter=4)
    body_s = ParagraphStyle("body", parent=styles["Normal"], fontName="Helvetica", fontSize=10, leading=14, spaceAfter=2)
    date_s = ParagraphStyle("date", parent=styles["Normal"], fontName="Helvetica", fontSize=9, alignment=TA_CENTER, textColor=colors.HexColor("#555555"))
    foot_s = ParagraphStyle("foot", parent=styles["Normal"], fontName="Helvetica", fontSize=8, textColor=colors.HexColor("#555555"))

    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=16 * mm,
                            title=title, author=UNIVERSITY_SUB)
    story = [
        Paragraph(UNIVERSITY_NAME, uni),
        Paragraph(UNIVERSITY_SUB, uni_sub),
        Paragraph(ADDRESS_LINE, date_s),
        Spacer(1, 4),
        HRFlowable(width="100%", thickness=1, color=colors.HexColor("#1E2A78")),
        Paragraph(datetime.now(timezone.utc).strftime("%d %B %Y"), date_s),
        Paragraph(title, title_s),
    ]
    for sec in sections:
        if sec.get("heading"):
            story.append(Paragraph(str(sec["heading"]), head_s))
        for line in sec.get("lines") or []:
            story.append(Paragraph(str(line), body_s))
        table = sec.get("table")
        if table:
            rows = [[Paragraph(str(c), body_s) for c in row] for row in table]
            t = Table(rows, hAlign="LEFT")
            t.setStyle(TableStyle([
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#999999")),
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E8EAF6")),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ]))
            story.append(Spacer(1, 4))
            story.append(t)

    url = verify_url(code, base_url)
    story.append(Spacer(1, 14))
    story.append(HRFlowable(width="100%", thickness=0.6, color=colors.HexColor("#999999")))
    story.append(Spacer(1, 6))
    story.append(Image(io.BytesIO(_qr_png_bytes(url)), width=26 * mm, height=26 * mm))
    story.append(Spacer(1, 4))
    story.append(Paragraph(f"Verify this document: {url} &middot; Code: {code}", foot_s))
    doc.build(story)
    return buf.getvalue()
