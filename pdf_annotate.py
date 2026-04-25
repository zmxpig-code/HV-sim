import base64
import json
import sys
from pathlib import Path

try:
    import fitz  # pymupdf
except Exception as exc:
    raise RuntimeError(f"未安装 pymupdf，无法处理 PDF：{exc}") from exc


def load_payload(path_str):
    with open(path_str, "r", encoding="utf-8") as fh:
        return json.load(fh)


def as_float(value, default=0.0):
    try:
        return float(value)
    except Exception:
        return float(default)


def pick_font():
    for name in ("china-s", "china-t", "china-ts", "helv"):
        try:
            fitz.Font(name)
            return name
        except Exception:
            continue
    return "helv"


FONT_NAME = pick_font()


def build_pdf_preview_payload(input_pdf):
    doc = fitz.open(str(input_pdf))
    pages = []
    scale = 1.28
    matrix = fitz.Matrix(scale, scale)
    try:
        for index, page in enumerate(doc, start=1):
            pix = page.get_pixmap(matrix=matrix, alpha=False)
            image_data = base64.b64encode(pix.tobytes("png")).decode("ascii")
            pages.append(
                {
                    "page": index,
                    "width": pix.width,
                    "height": pix.height,
                    "src": f"data:image/png;base64,{image_data}",
                }
            )
    finally:
        doc.close()
    return {"pageCount": len(pages), "pages": pages}


def draw_circle_mark(page, center_x, center_y, label):
    radius = 14
    rect = fitz.Rect(center_x - radius, center_y - radius, center_x + radius, center_y + radius)
    shape = page.new_shape()
    shape.draw_circle(fitz.Point(center_x, center_y), radius)
    shape.finish(color=(0.96, 0.62, 0.04), fill=(1, 1, 1), width=1)
    shape.commit()
    page.insert_textbox(
        rect,
        label,
        fontsize=12,
        fontname=FONT_NAME,
        color=(0.71, 0.33, 0.03),
        align=fitz.TEXT_ALIGN_CENTER,
    )


def draw_underline(page, x, y, width):
    shape = page.new_shape()
    shape.draw_line(fitz.Point(x, y), fitz.Point(x + width, y))
    shape.finish(color=(0.92, 0.26, 0.21), width=2.4)
    shape.commit()


def draw_annotation(page, item):
    page_rect = page.rect
    page_w = float(page_rect.width)
    page_h = float(page_rect.height)
    kind = str(item.get("kind") or "").strip()
    score = int(as_float(item.get("scoreValue"), 0))
    x_pct = as_float(item.get("x"), 0)
    y_pct = as_float(item.get("y"), 0)
    width_pct = max(0.5, as_float(item.get("width"), 0.6))
    height_pct = max(0.35, as_float(item.get("height"), 0.4))

    x = page_w * x_pct / 100.0
    y_top = page_h * y_pct / 100.0

    if kind == "underline":
        line_y = y_top + (page_h * height_pct / 100.0)
        line_width = page_w * width_pct / 100.0
        draw_underline(page, x, line_y, line_width)
        return

    if kind == "correct":
        label = "√"
    elif kind == "wrong":
        label = "×"
    elif kind == "half":
        label = "半"
    elif kind == "score":
        label = f"{score}分"
    else:
        label = kind or "批"

    draw_circle_mark(page, x, y_top, label)


def append_summary_page(doc, payload):
    page = doc.new_page(width=595, height=842)
    cursor_y = 48
    line_height = 22

    def write_line(text, size=12, color=(0.1, 0.18, 0.3), gap=line_height):
        nonlocal cursor_y
        page.insert_text(
            fitz.Point(42, cursor_y),
            text,
            fontsize=size,
            fontname=FONT_NAME,
            color=color,
        )
        cursor_y += gap

    write_line("批阅摘要", size=18, color=(0.07, 0.24, 0.47), gap=30)
    for text in [
        f"课程类型：{payload.get('typeLabel', '')}",
        f"知识点：{payload.get('nodeName', '')}",
        f"标题：{payload.get('projectTitle', '')}",
        f"学生：{payload.get('studentName', '')}",
        f"班级：{payload.get('className', '')}",
        f"学号：{payload.get('studentId', '')}",
        f"总分：{payload.get('totalScore', '')}",
        f"评分方式：{payload.get('scoreSource', '')}",
    ]:
        write_line(text)

    cursor_y += 10
    write_line("教师评语", size=14, color=(0.07, 0.24, 0.47), gap=26)
    feedback = str(payload.get("feedback") or "无")
    feedback_rect = fitz.Rect(42, cursor_y - 14, 553, 790)
    page.insert_textbox(
        feedback_rect,
        feedback,
        fontsize=11,
        fontname=FONT_NAME,
        color=(0.12, 0.18, 0.28),
        lineheight=1.45,
    )


def export_reviewed_pdf(input_pdf, output_pdf, payload):
    doc = fitz.open(str(input_pdf))
    try:
        annotations = payload.get("annotations") or []
        grouped = {}
        for item in annotations:
            page_no = max(1, int(as_float(item.get("page"), 1)))
            grouped.setdefault(page_no, []).append(item)

        for page_index, page in enumerate(doc, start=1):
            for item in grouped.get(page_index, []):
                draw_annotation(page, item)

        if payload.get("feedback") or payload.get("totalScore") not in (None, ""):
            append_summary_page(doc, payload)

        doc.save(str(output_pdf), garbage=4, deflate=True)
    finally:
        doc.close()


def main():
    if len(sys.argv) >= 3 and sys.argv[1] == "--preview":
        payload = build_pdf_preview_payload(Path(sys.argv[2]))
        sys.stdout.write(json.dumps(payload, ensure_ascii=False))
        return

    if len(sys.argv) < 4:
        raise SystemExit("usage: pdf_annotate.py input.pdf output.pdf payload.json")

    input_pdf = Path(sys.argv[1])
    output_pdf = Path(sys.argv[2])
    payload = load_payload(sys.argv[3])
    export_reviewed_pdf(input_pdf, output_pdf, payload)


if __name__ == "__main__":
    main()
