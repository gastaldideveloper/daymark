"""DAYMARK — diario annuale minimale.

Stack: Flask + Flask-SQLAlchemy + SQLite + ReportLab.
Nessun servizio Cloudflare, nessun Node.js.
"""
import io
import re
from datetime import date, datetime, timedelta

from flask import Flask, Response, jsonify, render_template, request, send_file, abort
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import func

app = Flask(__name__)
app.config["SQLALCHEMY_DATABASE_URI"] = "sqlite:///daymark.db"
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
app.config["JSON_SORT_KEYS"] = False

db = SQLAlchemy(app)


class DayEntry(db.Model):
    """Una giornata registrata. Le date sono univoche."""
    __tablename__ = "day_entries"

    id = db.Column(db.Integer, primary_key=True)
    entry_date = db.Column(db.Date, unique=True, nullable=False, index=True)
    score = db.Column(db.Integer, nullable=True)          # 1..5, opzionale se speciale
    note = db.Column(db.Text, nullable=True)
    is_special = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)

    def to_dict(self):
        return {
            "date": self.entry_date.isoformat(),
            "score": self.score,
            "note": self.note or "",
            "is_special": bool(self.is_special),
        }


with app.app_context():
    db.create_all()


# ---------------------------------------------------------------------------
# Pagine
# ---------------------------------------------------------------------------

@app.get("/")
def index():
    today = date.today()
    return render_template("index.html", year=today.year, today=today.isoformat())


@app.get("/favicon.ico")
def favicon():
    svg = (
        b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
        b'<rect width="64" height="64" rx="16" fill="#FAF8F5"/>'
        b'<rect x="14" y="14" width="16" height="16" rx="4" fill="#387A50"/>'
        b'<rect x="34" y="14" width="16" height="16" rx="4" fill="#527FAF"/>'
        b'<rect x="14" y="34" width="16" height="16" rx="4" fill="#E9A29A"/>'
        b'<rect x="34" y="34" width="16" height="16" rx="4" fill="#E9E7E1"/></svg>'
    )
    return Response(svg, mimetype="image/svg+xml",
                    headers={"Cache-Control": "public, max-age=86400"})


# ---------------------------------------------------------------------------
# API
# ---------------------------------------------------------------------------

@app.get("/api/year/<int:year>")
def api_year(year):
    if year < 1900 or year > date.today().year + 1:
        abort(404)
    start, end = date(year, 1, 1), date(year, 12, 31)
    rows = DayEntry.query.filter(
        DayEntry.entry_date >= start, DayEntry.entry_date <= end).all()
    return jsonify({"year": year, "entries": {r.entry_date.isoformat(): r.to_dict() for r in rows}})


@app.post("/api/entries")
def api_create_entry():
    data = request.get_json(silent=True) or {}

    try:
        entry_date = date.fromisoformat(str(data.get("date", "")))
    except (ValueError, TypeError):
        return jsonify({"error": "data non valida"}), 400

    if entry_date.year > date.today().year:
        return jsonify({"error": "anno non valido"}), 400

    score = data.get("score")
    is_special = bool(data.get("is_special"))
    note = (data.get("note") or "").strip()[:2000]

    if score is not None:
        try:
            score = int(score)
        except (TypeError, ValueError):
            return jsonify({"error": "valutazione non valida"}), 400
        if not 1 <= score <= 5:
            return jsonify({"error": "valutazione fuori intervallo"}), 400

    if score is None and not is_special:
        return jsonify({"error": "serve una valutazione o un giorno speciale"}), 400

    existing = DayEntry.query.filter_by(entry_date=entry_date).first()
    if existing:
        return jsonify({"error": "questa giornata è già registrata"}), 409

    entry = DayEntry(entry_date=entry_date, score=score, note=note, is_special=is_special)
    db.session.add(entry)
    db.session.commit()
    return jsonify(entry.to_dict()), 201


# ---------------------------------------------------------------------------
# Export PDF
# ---------------------------------------------------------------------------

SCORE_COLORS = {
    1: "#C95D57", 2: "#E9A29A", 3: "#E9E7E1", 4: "#A7C9A6", 5: "#387A50",
}
SPECIAL_COLOR = "#527FAF"
EMPTY_COLOR = "#ECE9E3"
INK = "#1D1D1F"
GRAY = "#8A8A8E"
PAPER = "#FBFAF8"

MONTHS_IT = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno",
             "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"]


def _hex(h):
    return tuple(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))


def build_year_pdf(year):
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas as pdfcanvas
    from reportlab.platypus import Paragraph
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.enums import TA_LEFT

    buf = io.BytesIO()
    c = pdfcanvas.Canvas(buf, pagesize=A4)
    W, H = A4
    M = 48

    rows = DayEntry.query.filter(
        DayEntry.entry_date >= date(year, 1, 1),
        DayEntry.entry_date <= date(year, 12, 31),
    ).order_by(DayEntry.entry_date).all()
    entries = {r.entry_date: r for r in rows}

    def paint_page():
        c.setFillColorRGB(*_hex(PAPER))
        c.rect(0, 0, W, H, stroke=0, fill=1)

    def ensure(h):
        nonlocal y
        if y - h < M + 20:
            c.showPage()
            paint_page()
            y = H - M

    # -- pagina 1: sfondo + intestazione ------------------------------------
    paint_page()
    y = H - M

    c.setFillColorRGB(*_hex(INK))
    c.setFont("Helvetica-Bold", 19)
    x = M
    for ch in "DAYMARK":
        c.drawString(x, y, ch)
        x += c.stringWidth(ch, "Helvetica-Bold", 19) + 3.2

    c.setFillColorRGB(*_hex(GRAY))
    c.setFont("Helvetica", 12)
    c.drawRightString(W - M, y + 2.5, str(year))

    y -= 34

    # -- griglia annuale ------------------------------------------------------
    start = date(year, 1, 1)
    offset = start.weekday()  # lunedì = 0
    total = (date(year + 1, 1, 1) - start).days
    weeks = (offset + total + 6) // 7

    cell, gap, radius = 7.0, 2.4, 1.8
    grid_w = weeks * cell + (weeks - 1) * gap
    grid_x = M + (W - 2 * M - grid_w) / 2
    grid_h = 7 * cell + 6 * gap

    # etichette dei mesi
    c.setFont("Helvetica", 7.5)
    last_label_col = -3
    last_month = -1
    for col in range(weeks):
        month_start = None
        for r in range(7):
            day = date.fromordinal(start.toordinal() + col * 7 + r - offset)
            if not start <= day <= date(year, 12, 31):
                continue
            if day.day == 1:
                month_start = day.month
            break
        # il 1° del mese può cadere in una riga successiva della colonna
        if month_start is None:
            for r in range(7):
                day = date.fromordinal(start.toordinal() + col * 7 + r - offset)
                if start <= day <= date(year, 12, 31) and day.day == 1:
                    month_start = day.month
                    break
        if month_start and month_start != last_month and col - last_label_col >= 2:
            c.setFillColorRGB(*_hex(GRAY))
            c.drawString(grid_x + col * (cell + gap), y + 14,
                         MONTHS_IT[month_start - 1].capitalize())
            last_label_col = col
            last_month = month_start

    grid_y = y - grid_h
    for col in range(weeks):
        for r in range(7):
            day = date.fromordinal(start.toordinal() + col * 7 + r - offset)
            if not start <= day <= date(year, 12, 31):
                continue
            e = entries.get(day)
            if e is None:
                color = EMPTY_COLOR
            elif e.is_special:
                color = SPECIAL_COLOR
            else:
                color = SCORE_COLORS.get(e.score or 3, EMPTY_COLOR)
            c.setFillColorRGB(*_hex(color))
            c.roundRect(grid_x + col * (cell + gap), grid_y + (6 - r) * (cell + gap),
                        cell, cell, radius, stroke=0, fill=1)
            if e is not None and e.is_special:
                c.setFillColorRGB(1, 1, 1)
                c.circle(grid_x + col * (cell + gap) + cell / 2,
                         grid_y + (6 - r) * (cell + gap) + cell / 2, 1.15,
                         stroke=0, fill=1)

    y = grid_y - 26

    # -- legenda discreta ------------------------------------------------------
    lx = grid_x
    for s in (1, 2, 3, 4, 5):
        c.setFillColorRGB(*_hex(SCORE_COLORS[s]))
        c.roundRect(lx, y, 6, 6, 1.5, stroke=0, fill=1)
        lx += 12
    lx += 8
    c.setFillColorRGB(*_hex(SPECIAL_COLOR))
    c.roundRect(lx, y, 6, 6, 1.5, stroke=0, fill=1)
    c.setFillColorRGB(1, 1, 1)
    c.circle(lx + 3, y + 3, 1.0, stroke=0, fill=1)

    # -- giornate registrate ---------------------------------------------------
    if entries:
        ensure(60)
        y -= 22
        c.setFillColorRGB(*_hex(GRAY))
        c.setFont("Helvetica-Bold", 8)
        c.drawString(M, y, "G I O R N A T A E")
        y -= 22

        style = ParagraphStyle("note", fontName="Helvetica", fontSize=9.5,
                               leading=14, textColor=_hex("#424245"), alignment=TA_LEFT)
        date_style = ParagraphStyle("d", parent=style, fontName="Helvetica-Bold",
                                    fontSize=9.5, textColor=_hex(INK))
        tmp_w = W - 2 * M

        for day in sorted(entries):
            e = entries[day]
            if e.is_special:
                label = f"{day.day} {MONTHS_IT[day.month - 1]} · giorno speciale"
            else:
                label = f"{day.day} {MONTHS_IT[day.month - 1]} · {e.score}/5"
            ensure(40)
            c.setFillColorRGB(*_hex(SPECIAL_COLOR if e.is_special else INK))
            c.setFont("Helvetica-Bold", 9.5)
            c.drawString(M, y, label)
            y -= 15
            if e.note:
                p = Paragraph(e.note.replace("&", "&amp;").replace("<", "&lt;"), style)
                _, h = p.wrapOn(c, tmp_w, H)
                ensure(h + 8)
                p.drawOn(c, M, y - h)
                y -= h + 14
            else:
                y -= 6

    c.showPage()
    c.save()
    buf.seek(0)
    return buf


@app.get("/export/<int:year>")
def export_pdf(year):
    if year < 1900 or year > date.today().year + 1:
        abort(404)
    return send_file(build_year_pdf(year), mimetype="application/pdf",
                     as_attachment=True, download_name=f"daymark-{year}.pdf")


if __name__ == "__main__":
    app.run(debug=True, port=5001)
