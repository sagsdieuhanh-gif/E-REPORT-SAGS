#!/usr/bin/env python3
"""E-REPORT-SAGS private scheduled shift PDF. No signature or photo binary leaves storage."""
import json
import os
import sys
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, KeepTogether

NAVY = colors.HexColor("#0b354d")
TEAL = colors.HexColor("#007e86")
LIGHT = colors.HexColor("#eef5f7")
PALE_RED = colors.HexColor("#fff1ed")
BORDER = colors.HexColor("#cbdde5")
INK = colors.HexColor("#203f51")

def font_setup():
    candidates = [
        ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
         "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
        ("/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf",
         "/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf"),
    ]
    for normal, bold in candidates:
        if os.path.isfile(normal) and os.path.isfile(bold):
            pdfmetrics.registerFont(TTFont("SAGS", normal))
            pdfmetrics.registerFont(TTFont("SAGS-Bold", bold))
            pdfmetrics.registerFontFamily("SAGS", normal="SAGS", bold="SAGS-Bold")
            return
    raise RuntimeError("Vietnamese TTF font unavailable (DejaVuSans/LiberationSans)")

def txt(value):
    return escape(str(value if value is not None else "—")).replace("\n", " ")

def build_styles():
    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(name="SAGSTitle", fontName="SAGS-Bold", fontSize=15,
                               leading=21, textColor=NAVY, spaceAfter=8))
    styles.add(ParagraphStyle(name="SAGSSection", fontName="SAGS-Bold", fontSize=10.4,
                               leading=16, textColor=NAVY, spaceBefore=14, spaceAfter=6))
    styles.add(ParagraphStyle(name="SAGSBody", fontName="SAGS", fontSize=8.6,
                               leading=13.6, textColor=INK, spaceAfter=5))
    styles.add(ParagraphStyle(name="SAGSCell", fontName="SAGS", fontSize=7.4,
                               leading=10.8, textColor=INK, wordWrap="CJK"))
    styles.add(ParagraphStyle(name="SAGSCellBold", fontName="SAGS-Bold", fontSize=7.4,
                               leading=10.8, textColor=NAVY, wordWrap="CJK"))
    styles.add(ParagraphStyle(name="SAGSHead", fontName="SAGS-Bold", fontSize=7.2,
                               leading=10.6, textColor=colors.white))
    styles.add(ParagraphStyle(name="SAGSMuted", fontName="SAGS", fontSize=7.6,
                               leading=11.4, textColor=colors.HexColor("#486477")))
    return styles

def paragraph(value, style):
    return Paragraph(txt(value), style)

def table(headers, rows, widths, styles, danger=None):
    colhead = [paragraph(v, styles["SAGSHead"]) for v in headers]
    output = [colhead]
    for row in rows:
        output.append([paragraph(v, styles["SAGSCellBold"] if j == 0 else styles["SAGSCell"])
                       for j, v in enumerate(row)])
    if not rows:
        output.append([paragraph("Không có dữ liệu trong phạm vi báo cáo.", styles["SAGSCell"])] +
                      [""] * (len(headers) - 1))
    t = Table(output, colWidths=widths, repeatRows=1, hAlign="LEFT")
    rules = [
        ("BACKGROUND", (0, 0), (-1, 0), NAVY),
        ("LINEBELOW", (0, 0), (-1, 0), 0.7, TEAL),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 7),
        ("RIGHTPADDING", (0, 0), (-1, -1), 7),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ("LINEBELOW", (0, 1), (-1, -1), 0.35, BORDER),
    ]
    for i in range(1, len(output)):
        if i % 2 == 1:
            rules.append(("BACKGROUND", (0, i), (-1, i), LIGHT))
        if danger and i - 1 in danger:
            rules.append(("BACKGROUND", (0, i), (-1, i), PALE_RED))
    t.setStyle(TableStyle(rules))
    return t

def render(report, dest):
    font_setup()
    styles = build_styles()
    margin = 17 * mm
    page_width = A4[0] - margin * 2
    doc = SimpleDocTemplate(
        dest, pagesize=A4, leftMargin=margin, rightMargin=margin,
        topMargin=24 * mm, bottomMargin=18 * mm,
        title="E-REPORT SAGS - Bao cao ban giao bo dam " + report["day"],
        author="E-REPORT-SAGS",
    )
    story = [
        paragraph("BÁO CÁO BÀN GIAO / KÝ NHẬN BỘ ĐÀM", styles["SAGSTitle"]),
        paragraph(report["shiftLabel"] + " · Ngày " + report["day"] +
                  " · Khung giờ " + report["interval"], styles["SAGSBody"]),
        paragraph("Giờ lập báo cáo: " + report["generatedAt"] +
                  " · Múi giờ Việt Nam (UTC+7)", styles["SAGSMuted"]),
        Spacer(1, 5 * mm),
    ]
    totals = report["totals"]
    metrics = [
        ("LƯỢT NHẬN", totals["received"]), ("LƯỢT TRẢ", totals["returned"]),
        ("CHƯA CÓ TRẢ TRONG CA", totals["notReturnedInRange"]),
        ("BÁO LỖI", totals["problems"]),
    ]
    metric_rows = [[paragraph(k, styles["SAGSCellBold"]),
                    paragraph(str(v), styles["SAGSCellBold"])] for k, v in metrics]
    metric_table = Table(metric_rows, colWidths=[page_width * .70, page_width * .30])
    metric_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), LIGHT),
        ("BOX", (0, 0), (-1, -1), 0.6, BORDER),
        ("LINEBELOW", (0, 0), (-1, -2), 0.35, BORDER),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 12),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
    ]))
    story.append(metric_table)
    if totals.get("unverified", 0):
        story.append(Spacer(1, 4 * mm))
        story.append(paragraph("CẢNH BÁO: Có " + str(totals["unverified"]) +
            " sự kiện cũ/chưa xác nhận ca trong vùng truy vấn. Không tự ý gán ca từ giờ chụp ảnh.",
            styles["SAGSBody"]))

    story.append(paragraph("1. BÀN GIAO THEO NHÂN VIÊN — NHẬN → TRẢ", styles["SAGSSection"]))
    pair_rows = []
    danger = set()
    for pair in report["pairs"]:
        if not pair["returnedAt"]:
            danger.add(len(pair_rows))
        pair_rows.append((
            pair["name"],
            pair["code"],
            fmt_ms(pair["receivedAt"]),
            fmt_ms(pair["returnedAt"]) if pair["returnedAt"] else "CHƯA CÓ LƯỢT TRẢ",
        ))
    story.append(table(["NHÂN VIÊN", "BỘ ĐÀM", "NHẬN MÁY", "TRẢ MÁY"],
        pair_rows,[page_width*.31,page_width*.16,page_width*.24,page_width*.29],styles,danger))
    story.append(paragraph("Lưu ý: “Chưa có lượt trả” nghĩa là chưa tìm thấy lượt trả được gắn với ca này " +
        "trong phạm vi đối soát; cần kiểm tra tiếp lịch sử gốc và trạng thái hiện tại.", styles["SAGSMuted"]))

    story.append(paragraph("2. CHI TIẾT HOẠT ĐỘNG ĐÃ GHI NHẬN", styles["SAGSSection"]))
    event_rows = [(e["time"],e["code"],e["action"],e["name"],
                   "Ký: " + e["signer"] +
                   (" | " + e["reason"] if e["reason"] else "") +
                   (" | " + e["details"] if e["details"] else ""))
                  for e in report["events"]]
    story.append(table(["GIỜ FIREBASE", "MÁY", "THAO TÁC", "NGƯỜI GIỮ", "CHI TIẾT / NGƯỜI KÝ"],
        event_rows,[page_width*.16,page_width*.11,page_width*.17,page_width*.20,page_width*.36],styles))

    if report["unmatchedReturns"]:
        story.append(paragraph("3. LƯỢT TRẢ CẦN ĐỐI CHIẾU VỚI KỲ TRƯỚC", styles["SAGSSection"]))
        story.append(table(["MÃ MÁY", "NGƯỜI GIỮ", "GIỜ TRẢ"],
            [(p["code"],p["name"],fmt_ms(p["at"])) for p in report["unmatchedReturns"]],
            [page_width*.18,page_width*.42,page_width*.40],styles))
    if report["problems"]:
        story.append(paragraph("4. THÔNG TIN BÁO LỖI / ĐỔI MÁY", styles["SAGSSection"]))
        story.append(table(["GIỜ", "MÁY", "LÝ DO", "CHI TIẾT"],
            [(x["time"],x["code"],x["reason"],x["details"]) for x in report["problems"]],
            [page_width*.22,page_width*.14,page_width*.20,page_width*.44],styles))
    if report["held"]:
        story.append(paragraph("5. MÁY CÒN ĐƯỢC GIỮ TẠI THỜI ĐIỂM XUẤT", styles["SAGSSection"]))
        story.append(table(["MÁY", "NGƯỜI GIỮ", "CA GHI NHẬN"],
            [(x["code"],x["holder"],x["shift"]) for x in report["held"]],
            [page_width*.20,page_width*.50,page_width*.30],styles))

    story.append(Spacer(1, 6 * mm))
    story.append(paragraph(
        "Bản PDF tự động này được đối chiếu bằng thời gian máy chủ Firebase và ca đã chọn. " +
        "ẢNH CHỤP, CHỮ KÝ và ảnh gốc độ phân giải cao không được đưa vào đường dẫn chia sẻ Zalo; " +
        "cần đăng nhập E-REPORT-SAGS với quyền phù hợp để đối chiếu chứng cứ gốc. " +
        "Báo cáo không thay đổi hay xác nhận thay dữ liệu lịch sử ký nhận.",
        styles["SAGSMuted"]
    ))

    def decorate(canvas, page_doc):
        canvas.saveState()
        w, h = A4
        canvas.setStrokeColor(TEAL)
        canvas.setLineWidth(2)
        canvas.line(margin, h-17*mm, w-margin, h-17*mm)
        canvas.setFont("SAGS-Bold", 8)
        canvas.setFillColor(NAVY)
        canvas.drawString(margin, h-14*mm, "E-REPORT SAGS | QUẢN LÝ BỘ ĐÀM")
        canvas.setStrokeColor(BORDER)
        canvas.setLineWidth(.5)
        canvas.line(margin, 14*mm, w-margin, 14*mm)
        canvas.setFont("SAGS", 7.4)
        canvas.drawString(margin, 10*mm, "Báo cáo tự động | Chứng cứ gốc được lưu trong E-REPORT")
        canvas.drawRightString(w-margin, 10*mm, "Trang " + str(page_doc.page))
        canvas.restoreState()
    doc.build(story, onFirstPage=decorate, onLaterPages=decorate)

def fmt_ms(ms):
    if not ms:
        return "—"
    from datetime import datetime, timezone, timedelta
    return datetime.fromtimestamp(ms/1000, timezone(timedelta(hours=7))).strftime("%d/%m/%Y %H:%M")

if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage: radio-zalo-shift-pdf.py data.json output.pdf")
    with open(sys.argv[1], "r", encoding="utf-8") as infile:
        payload = json.load(infile)
    render(payload, sys.argv[2])
    print("PDF generated (sensitive data omitted from stdout)")
