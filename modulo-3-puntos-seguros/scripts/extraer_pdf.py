"""Extrae las filas del listado SNGR (PDF) a JSON, sin datos personales."""
import json, re, sys
import pdfplumber

def limpio(t):
    return re.sub(r"\s+", " ", (t or "").replace("\n", " ")).strip()

filas = []
with pdfplumber.open(sys.argv[1]) as pdf:
    for p in pdf.pages[1:]:
        for tabla in p.extract_tables():
            for r in tabla:
                if not r or not r[0] or not re.fullmatch(r"\d+", (r[0] or "").strip()):
                    continue
                r = [limpio(c) for c in r] + [""] * 14
                filas.append(r[:14])
print(len(filas), file=sys.stderr)
out = []
for r in filas:
    num = lambda s: int(s) if re.fullmatch(r"\d+", s) else None
    out.append({
        "n": int(r[0]), "provincia": r[1], "canton": r[2], "parroquia": r[3], "sector": r[4],
        "direccion": r[5], "nombre": r[6], "familias": num(r[10]), "personas": num(r[11]),
        "calificacion": r[12], "uso": r[13],
    })
json.dump(out, open(sys.argv[2], "w"), ensure_ascii=False, indent=0)
