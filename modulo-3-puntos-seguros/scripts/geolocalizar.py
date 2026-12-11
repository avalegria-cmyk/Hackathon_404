"""Ubica cada albergue en el punto de referencia de su parroquia (parroquias.csv del módulo 4).
No son coordenadas del edificio: cada registro lleva 'precision' para decirlo."""
import csv, json, sys, unicodedata, re, difflib, math, collections

def norm(t):
    t = unicodedata.normalize("NFKD", t or "").encode("ascii", "ignore").decode().upper()
    t = t.replace("PTO.", "PUERTO ").replace("FCO.", "FRANCISCO ").replace("AROS.", "AROSEMENA")
    t = re.sub(r"\(.*?\)", " ", t)
    t = re.sub(r"[^A-Z0-9 ]", " ", t)
    return re.sub(r"\s+", " ", t).strip()

PROV_ALIAS = {"SANTO DOMINGO": "SANTO DOMINGO DE LOS TSACHILAS", "ZAMORACHINCHIPE": "ZAMORA CHINCHIPE", "ELORO": "EL ORO"}
CANTON_ALIAS = {"PAZTAZA": "PASTAZA", "QUITO": "DISTRITO METROPOLITANO DE QUITO", "AZUAY": "CUENCA",
                "ORELLANA": "FRANCISCO DE ORELLANA", "BANOS": "BANOS DE AGUA SANTA", "PELILEO": "SAN PEDRO DE PELILEO",
                "PTO LOPEZ": "PUERTO LOPEZ", "PUERTO LOPEZ": "PUERTO LOPEZ"}
PARROQUIA_ALIAS = {"PUERTO FRANCISCO DE ORELLANA": "EL COCA", "HUAMBALO": "GUAMBALO", "RIO NEGRO CENTRO": "RIO NEGRO",
                   "RIO VERDE CENTRO": "RIO VERDE", "11 DE NOVIEMBRE": "ONCE DE NOVIEMBRE"}
CABECERA = {"MATRIZ", "CENTRAL", "CABECERA CANTONAL", "JIPIJAPA CABECERA CANTONAL", "OLMEDO CABECERA CANTONAL",
            "SANTA ANA CABECERA CANTONAL", "LIBERTAD"}
# Parroquias urbanas que no están en parroquias.csv: punto aproximado del sector (precisión "parroquia urbana")
URBANAS = {
    ("DISTRITO METROPOLITANO DE QUITO", "INAQUITO"): (-0.1780, -78.4840),
    ("DISTRITO METROPOLITANO DE QUITO", "CHILLOGALLO"): (-0.2800, -78.5580),
    ("DISTRITO METROPOLITANO DE QUITO", "QUITUMBE"): (-0.2930, -78.5470),
    ("DISTRITO METROPOLITANO DE QUITO", "LA FERROVIARIA"): (-0.2540, -78.5160),
    ("DISTRITO METROPOLITANO DE QUITO", "CHILIBULO"): (-0.2400, -78.5370),
    ("DISTRITO METROPOLITANO DE QUITO", "SAN BARTOLO"): (-0.2620, -78.5300),
    ("DISTRITO METROPOLITANO DE QUITO", "LA ECUATORIANA"): (-0.3050, -78.5600),
    ("DISTRITO METROPOLITANO DE QUITO", "GUAMANI"): (-0.3300, -78.5500),
    ("DISTRITO METROPOLITANO DE QUITO", "COTOCOLLAO"): (-0.1100, -78.4970),
    ("DISTRITO METROPOLITANO DE QUITO", "COMITE DEL PUEBLO"): (-0.1120, -78.4700),
    ("GUAYAQUIL", "XIMENA"): (-2.2400, -79.8900),
    ("GUAYAQUIL", "FEBRES CORDERO"): (-2.2150, -79.9200),
    ("GUAYAQUIL", "PASCUALES"): (-2.0800, -79.9500),
    ("LATACUNGA", "ELOY ALFARO"): (-0.9300, -78.6200),
    ("LATACUNGA", "IGNACIO FLORES"): (-0.9450, -78.6050),
    ("LATACUNGA", "JUAN MONTALVO"): (-0.9200, -78.6020),
}
# Galápagos no está en parroquias.csv: centro poblado de cada parroquia
GALAPAGOS = {
    "PUERTO BAQUERIZO MORENO": (-0.9017, -89.6097), "EL PROGRESO": (-0.9100, -89.5530),
    "FLOREANA": (-1.2750, -90.4870), "PUERTO AYORA": (-0.7430, -90.3140), "BELLAVISTA": (-0.6930, -90.3270),
    "SANTA ROSA": (-0.6550, -90.4050), "SANTO THOMAS": (-0.8800, -91.0200), "PUERTO VILLAMIL": (-0.9560, -90.9660),
}

ref = list(csv.DictReader(open(sys.argv[1], encoding="utf-8")))
for r in ref:
    r["P"], r["C"], r["Q"] = norm(r["provincia"]), norm(r["canton"]), norm(r["parroquia"])
provincias = sorted({r["P"] for r in ref})

def mejor(nombre, opciones, corte):
    m = difflib.get_close_matches(nombre, opciones, n=1, cutoff=corte)
    return m[0] if m else None

datos = json.load(open(sys.argv[2], encoding="utf-8"))
cont = collections.Counter()
sin = []
for a in datos:
    P = norm(a["provincia"]); P = PROV_ALIAS.get(P.replace(" ", ""), PROV_ALIAS.get(P, P))
    P = mejor(P, provincias, .7) or P
    en_prov = [r for r in ref if r["P"] == P]
    C = norm(a["canton"]); C = CANTON_ALIAS.get(C, C)
    cantones = sorted({r["C"] for r in en_prov})
    C2 = mejor(C, cantones, .72) or mejor(C.replace(" ", ""), [c.replace(" ", "") for c in cantones], .72)
    if C2 and C2 not in cantones:
        C2 = next(c for c in cantones if c.replace(" ", "") == C2)
    en_canton = [r for r in en_prov if r["C"] == C2] if C2 else []
    Q = norm(a["parroquia"]); Q = PARROQUIA_ALIAS.get(Q, Q)
    if P == "GALAPAGOS" and Q in GALAPAGOS:
        a["lat"], a["lon"] = GALAPAGOS[Q]; a["cod_parroquia"] = ""; a["precision"] = "parroquia"; cont["parroquia"] += 1; continue
    elegido, precision = None, None
    if en_canton:
        nombres = [r["Q"] for r in en_canton]
        q = mejor(Q, nombres, .8) or mejor(Q.replace(" ", ""), [n.replace(" ", "") for n in nombres], .8)
        if q:
            elegido = next(r for r in en_canton if r["Q"] == q or r["Q"].replace(" ", "") == q); precision = "parroquia"
        elif (C2, Q) in URBANAS:
            lat, lon = URBANAS[(C2, Q)]
            elegido = {"lat": lat, "lon": lon, "cod_parroquia": "", "provincia": en_canton[0]["provincia"], "canton": en_canton[0]["canton"], "parroquia": a["parroquia"].title()}
            precision = "parroquia_urbana"
        else:
            # Parroquia urbana o nombre distinto: se usa la cabecera cantonal (código terminado en 50)
            cab = [r for r in en_canton if r["cod_parroquia"].endswith("50")] or en_canton
            elegido = cab[0]; precision = "cabecera_cantonal"
    if not elegido:
        sin.append((a["n"], a["provincia"], a["canton"], a["parroquia"])); continue
    a["lat"], a["lon"] = float(elegido["lat"]), float(elegido["lon"])
    a["cod_parroquia"] = elegido.get("cod_parroquia", "")
    a["precision"] = precision
    cont[precision] += 1
print(cont, "sin ubicar:", len(sin), file=sys.stderr)
for s in sin: print(s, file=sys.stderr)
json.dump(datos, open(sys.argv[3], "w", encoding="utf-8"), ensure_ascii=False)
