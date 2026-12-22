#!/usr/bin/env python3
"""Word тесті → private/<id>.json (дұрыс жауаптарымен, GitHub-қа түспейді).
Қолдану: python3 tools/word_test.py materials/тест.docx sabaq-1 "Тест аты" [минут]

Word пішімі:
  1. Сұрақ мәтіні            (нөмір қолмен немесе Word тізімі арқылы)
  A) нұсқа                   дұрысы қалың қаріппен не * белгісімен
  [көп]                      сұрақ мәтініне қосылса, жалғыз дұрыс жауабы болса да көп жауапты болады
  Мәтін (4-5): ...           4 пен 5-сұраққа ортақ мәтін (келесі сұраққа дейінгі абзацтар да соған кіреді)
  Екі бағанды кесте          сәйкестендіру: әр жол бір дұрыс жұп, сол жағы бос жол артық нұсқа
Күмәнді сұрақтар нөмірімен тізіліп шығады, оларды скрипт өзі шешпейді."""
import hashlib, io, json, pathlib, re, sys
from docx import Document
from docx.oxml.ns import qn
from docx.table import Table
from docx.text.paragraph import Paragraph
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
SUB, SUP = str.maketrans("0123456789+-", "₀₁₂₃₄₅₆₇₈₉₊₋"), str.maketrans("0123456789+-", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻")
QUESTION = re.compile(r"^\s*(\d{1,3})\s*[.)]\s*")
OPTION = re.compile(r"^\s*(\*?)\s*([A-HА-Еa-hа-еӘәҒғ])\s*[.)]\s*")
CONTEXT = re.compile(r"^\s*(?:Мәтін|Контекст)\s*\(?\s*(\d+)\s*(?:[-–—]\s*(\d+))?[^)]*\)?\s*[:.]\s*", re.I)
VAGUE = re.compile(r"(барлығы|бәрі|жоғарыда|дұрыс жауап жоқ|[A-EА-Е] (және|мен) [A-EА-Е]\b)", re.I)


def runs(p):
    """[(мәтін, қалың ба)]; индекстер Юникод таңбасына айналады."""
    out, style_bold = [], bool(p.style is not None and p.style.font.bold)
    for r in p.runs:
        t = r.text
        if r.font.subscript: t = t.translate(SUB)
        if r.font.superscript: t = t.translate(SUP)
        bold = r.bold if r.bold is not None else (r.style.font.bold if r.style is not None and r.style.font.bold is not None else style_bold)
        if t: out.append((t, bool(bold)))
    return out


def list_kind(doc, p):
    """Word автоматты тізімі: 'q' (сан), 'o' (әріп) немесе None."""
    pr = p._p.pPr
    n = pr.numPr if pr is not None and pr.numPr is not None else None
    if n is None and p.style is not None and p.style._element.pPr is not None: n = p.style._element.pPr.numPr
    if n is None or n.numId is None or not n.numId.val: return None
    lvl = n.ilvl.val if n.ilvl is not None else 0
    root = doc.part.numbering_part._element
    num = root.find(f"{qn('w:num')}[@{qn('w:numId')}='{n.numId.val}']")
    if num is None: return None
    aid = num.find(qn("w:abstractNumId")).get(qn("w:val"))
    fmt = root.find(f"{qn('w:abstractNum')}[@{qn('w:abstractNumId')}='{aid}']/{qn('w:lvl')}[@{qn('w:ilvl')}='{lvl}']/{qn('w:numFmt')}")
    kind = fmt.get(qn("w:val")) if fmt is not None else ""
    return "o" if "Letter" in kind else "q" if kind == "decimal" else None


def images(doc, p, tid, name):
    out = []
    for i, blip in enumerate(p._p.iter(qn("a:blip"))):
        blob = doc.part.related_parts[blip.get(qn("r:embed"))].blob
        h = hashlib.sha256(blob).hexdigest()[:8]
        path = f"img/{tid}/{name}-{h}.webp"  # аты дұрыс жауапты білдірмейді
        (ROOT / path).parent.mkdir(parents=True, exist_ok=True)
        im = Image.open(io.BytesIO(blob)).convert("RGBA")
        bg = Image.new("RGB", im.size, "white"); bg.paste(im, mask=im.getchannel("A")); bg.thumbnail((1200, 1200))
        bg.save(ROOT / path, quality=88)
        out.append(path)
    return out


def oid(tid, q, side, text):
    """Нұсқа id-і мәтіннен туады: Word-тағы ретті (мысалы, «дұрысы әрқашан A») әшкерелемейді, қайта түрлендіргенде өзгермейді."""
    return side + hashlib.sha256(f"{tid}|{q}|{side}|{text}".encode()).hexdigest()[:6]


def main():
    src, tid, title = sys.argv[1], sys.argv[2], sys.argv[3]
    minutes = int(sys.argv[4]) if len(sys.argv) > 4 else 40
    assert re.fullmatch(r"[a-z0-9-]{1,60}", tid), "id тек кіші латын әрпі, сан және сызықша"
    doc = Document(src)
    qs, contexts, doubts, cur, ctx = [], [], [], None, None

    def doubt(msg, n=None): doubts.append(f"№{n if n is not None else (cur['n'] if cur else '?')}: {msg}")

    for el in doc.element.body.iterchildren():
        if el.tag == qn("w:tbl"):
            t = Table(el, doc)
            if cur and len(t.columns) == 2 and not cur["opts"]:
                cur["pairs"] = [(r.cells[0].text.strip(), r.cells[1].text.strip()) for r in t.rows]
            else: doubt("кесте танылмады")
            continue
        if el.tag != qn("w:p"): continue
        p = Paragraph(el, doc)
        rs = runs(p); text = "".join(t for t, _ in rs).strip()
        if next(el.iter(qn("m:oMath")), None) is not None: doubt("Word формуласы бар, мәтінге түспейді")
        pics = [] if next(el.iter(qn("a:blip")), None) is None else images(doc, p, tid, f"q{(cur['n'] if cur else 0)}")
        if not text and not pics: continue
        kind = list_kind(doc, p)
        c, o, q = CONTEXT.match(text), OPTION.match(text), QUESTION.match(text)
        if c:
            ctx = {"from": int(c[1]), "to": int(c[2] or c[1]), "text": text[c.end():]}; contexts.append(ctx); cur = None
        elif (o or kind == "o" or text.startswith("*")) and cur and text:
            body = OPTION.sub("", text) if o else text.lstrip("* ")
            star = bool(o and o[1]) or text.startswith("*") or body.rstrip().endswith("*")
            body = body.strip().strip("*").strip()
            skip, marks, pos = len(text) - len(OPTION.sub("", text)) if o else 0, [], 0
            lead = len("".join(t for t, _ in rs)) - len("".join(t for t, _ in rs).lstrip())
            for t, b in rs:  # әріптің өзі емес, нұсқа мәтіні қалың ба
                for ch in t:
                    if pos >= lead + skip and ch.isalnum(): marks.append(b)
                    pos += 1
            if marks and any(marks) and not all(marks) and not star: doubt(f"«{body}» нұсқасының бір бөлігі ғана қалың")
            cur["opts"].append({"text": body, "ok": star or (bool(marks) and all(marks)), "img": pics[0] if pics else None})
        elif q or kind == "q":
            ctx = None
            n = int(q[1]) if q else (qs[-1]["n"] + 1 if qs else 1)
            cur = {"n": n, "text": text[q.end():] if q else text, "opts": [], "pairs": None, "img": None}
            if pics: cur["img"] = pics[0]
            qs.append(cur)
        elif ctx: ctx["text"] += "\n" + text
        elif cur and pics and not text:
            if cur["opts"]: doubt("сурет қай нұсқаға тиесілі екені белгісіз")
            elif cur["img"]: doubt("бірнеше сурет бар")
            else: cur["img"] = pics[0]
        elif cur and not cur["opts"]: cur["text"] += "\n" + text
        elif cur: doubt(f"танылмаған жол: «{text[:60]}»")

    out, nums = [], set()
    for q in qs:
        n, cur = q["n"], q
        if n in nums: doubt("нөмір қайталанған")
        nums.add(n)
        many = bool(re.search(r"\[көп\]", q["text"], re.I))
        text = re.sub(r"\s*\[көп\]\s*", " ", q["text"], flags=re.I).strip()
        item = {"id": f"q{n}", "type": "", "text": text}
        if q["img"]: item["img"] = q["img"]
        cx = next((c for c in contexts if c["from"] <= n <= c["to"]), None)
        if cx: item["context"], item["group"] = cx["text"].strip(), f"c{cx['from']}"
        if q["pairs"]:
            item["type"] = "match"
            left = [{"id": oid(tid, n, "l", l), "text": l} for l, _ in q["pairs"] if l]
            right = {r: {"id": oid(tid, n, "r", r), "text": r} for _, r in q["pairs"] if r}
            if any(l and not r for l, r in q["pairs"]): doubt("сол жағының жұбы бос")
            item["left"], item["right"] = left, sorted(right.values(), key=lambda x: x["id"])
            item["correct"] = {oid(tid, n, "l", l): oid(tid, n, "r", r) for l, r in q["pairs"] if l}
        else:
            ok = [o for o in q["opts"] if o["ok"]]
            if len(q["opts"]) < 2: doubt("жауап нұсқалары табылмады")
            if not ok: doubt("дұрыс жауабы белгіленбеген")
            if ok and len(ok) == len(q["opts"]): doubt("барлық нұсқа дұрыс деп белгіленген")
            texts = [o["text"].lower() for o in q["opts"] if o["text"]]
            if len(set(texts)) != len(texts): doubt("бірдей нұсқалар бар")
            if any(VAGUE.search(o["text"]) for o in q["opts"]): doubt("нұсқа басқа нұсқаларға сілтейді («барлығы дұрыс» сияқты), ал сайтта реті араласады")
            item["type"] = "multi" if many or len(ok) > 1 else "context" if cx else "single"
            opts = [({"id": oid(tid, n, "o", o["text"] + (o["img"] or "")), "text": o["text"], **({"img": o["img"]} if o["img"] else {})}, o["ok"]) for o in q["opts"]]
            opts.sort(key=lambda x: x[0]["id"])
            item["options"], item["correct"] = [o for o, _ in opts], [o["id"] for o, k in opts if k]
        out.append(item)
    if nums and sorted(nums) != list(range(1, max(nums) + 1)): doubts.append(f"Нөмірлер үзілген: {sorted(set(range(1, max(nums) + 1)) - nums)}")

    dst = ROOT / "private" / f"{tid}.json"
    dst.parent.mkdir(exist_ok=True)
    dst.write_text(json.dumps({"id": tid, "title": title, "minutes": minutes, "questions": out}, ensure_ascii=False, indent=2), encoding="utf-8")
    names = {"single": "Бір жауапты", "context": "Контекстік", "multi": "Көп жауапты", "match": "Сәйкестендіру"}
    print(f"Файл: {dst}\nСұрақ саны: {len(out)}")
    for k, v in names.items(): print(f"  {v}: {sum(q['type'] == k for q in out)}")
    print("Ең жоғары балл:", sum(2 if q["type"] == "multi" else len(q["left"]) if q["type"] == "match" else 1 for q in out))
    print("КҮМӘНДІ СҰРАҚТАР:" if doubts else "Күмәнді сұрақ жоқ.", *doubts, sep="\n  " if doubts else "")


main()
