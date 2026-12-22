#!/usr/bin/env python3
"""PPTX немесе PDF → slides/<id>/1.webp, 2.webp, ...
Қолдану: python3 tools/slides.py materials/файл.pptx sabaq-1
Керегі: LibreOffice (PPTX үшін), poppler (pdftoppm), Pillow."""
import pathlib, re, shutil, subprocess, sys, tempfile
from PIL import Image

src, lesson = pathlib.Path(sys.argv[1]), sys.argv[2]
assert re.fullmatch(r"[a-z0-9-]{1,60}", lesson), "id тек кіші латын әрпі, сан және сызықша"
out = pathlib.Path(__file__).resolve().parent.parent / "slides" / lesson
with tempfile.TemporaryDirectory() as tmp:
    tmp = pathlib.Path(tmp)
    pdf = src
    if src.suffix.lower() != ".pdf":
        subprocess.run(["soffice", "--headless", "--convert-to", "pdf", "--outdir", tmp, src], check=True, capture_output=True)
        pdf = tmp / (src.stem + ".pdf")
    subprocess.run(["pdftoppm", "-png", "-scale-to-x", "1600", "-scale-to-y", "-1", pdf, tmp / "p"], check=True)
    pages = sorted(tmp.glob("p-*.png"), key=lambda p: int(p.stem.split("-")[-1]))
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    for i, p in enumerate(pages, 1):
        Image.open(p).convert("RGB").save(out / f"{i}.webp", quality=86, method=6)
print(f"{len(pages)} слайд → {out}\nconfig.js ішіне: id: \"{lesson}\", slides: {len(pages)}")
