"""Excel savollar faylini data/questions.json ga aylantiradi.

Işlatiş:  python tools/excel_to_json.py savollar.xlsx
Excel ustunlari (har varaqda 1-qator sarlavha; barça varaqlar öqiladi):  Fan | Mavzu | Savol | A | B | C | D | Töğri javob
"Fan" ustunida fan nomi yoki kaliti (masalan "Matematika" yoki "mat").
"Töğri javob" ustunida A, B, C yoki D.
Mavjud savollar ham saqlanadi; bir xil savol ikki marta qöşilmaydi.
"""
import json
import sys
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "questions.json"
LETTERS = "ABCDEF"


def main(xlsx_path):
    data = json.loads(DATA.read_text(encoding="utf-8"))
    by_name = {s["name"].lower(): s["key"] for s in data["subjects"]}
    by_key = {s["key"] for s in data["subjects"]}
    seen = {(k, q["q"].strip().lower()) for k, qs in data["questions"].items() for q in qs}

    sheets = [ws for ws in openpyxl.load_workbook(xlsx_path, read_only=True).worksheets
              if ws.title.lower() not in ("yöriqnoma", "yoriqnoma")]
    rows = [(ws.title, n, row) for ws in sheets
            for n, row in enumerate(ws.iter_rows(min_row=2, values_only=True), start=2)]
    added, errors = 0, []
    for sheet, n, row in rows:
        row = [("" if c is None else str(c).strip()) for c in row[:8]] + [""] * 8
        fan, mavzu, savol, a, b, c, d, togri = row[:8]
        if not savol:
            continue
        key = fan.lower() if fan.lower() in by_key else by_name.get(fan.lower())
        if not key:
            errors.append(f"{sheet}, {n}-qator: fan topilmadi: {fan!r}")
            continue
        options = [o for o in (a, b, c, d) if o]
        letter = togri.upper()[:1]
        if len(options) < 2 or letter not in LETTERS[: len(options)]:
            errors.append(f"{sheet}, {n}-qator: variantlar yoki töğri javob notöğri")
            continue
        if (key, savol.lower()) in seen:
            continue
        seen.add((key, savol.lower()))
        q = {"q": savol, "options": options, "answer": LETTERS.index(letter)}
        if mavzu:
            q["topic"] = mavzu
        data["questions"].setdefault(key, []).append(q)
        added += 1

    DATA.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Qöşildi: {added} ta savol")
    for e in errors:
        print("Xato:", e)


if __name__ == "__main__":
    main(sys.argv[1])
