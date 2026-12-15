"""Descarga el historial MENSUAL de cada activo de tickers.txt y lo guarda en
precios.json, que es lo que lee la app. Lo ejecuta GitHub cada mañana
(ver .github/workflows/precios.yml). Solo usa la biblioteca estándar de Python.

- Precio AJUSTADO (incluye dividendos y divisiones), como hacía la versión de Mac.
- Se queda con el último cierre de cada mes. El mes en curso NO se guarda: es un
  mes a medias y falsearía las cuentas.
- Guarda la moneda de cada activo y añade solo los tipos de cambio que hagan falta
  (EURUSD=X, EURGBP=X...) para que la app pase todo a euros.
- Si un activo falla, se conserva el historial que ya había.

Uso: python scripts/precios.py            (todos)
     python scripts/precios.py VOO GLD    (añade estos a tickers.txt y los descarga)
"""
import datetime
import json
import pathlib
import re
import sys
import time
import urllib.parse
import urllib.request

RAIZ = pathlib.Path(__file__).resolve().parent.parent
LISTA = RAIZ / "tickers.txt"
DESTINO = RAIZ / "precios.json"
URL = ("https://query1.finance.yahoo.com/v8/finance/chart/{}"
       "?range=max&interval=1d&events=div%2Csplit&includeAdjustedClose=true")
SUFIJOS_EUR = (".DE", ".MI", ".PA", ".AS", ".MC", ".BR", ".VI", ".LS", ".HE", ".IR", ".F", ".SG")
VALIDO = re.compile(r"^[A-Z0-9^][A-Z0-9.\-=^]{0,19}$")


def leer_tickers():
    lineas = LISTA.read_text(encoding="utf-8").splitlines()
    return [l.strip().upper() for l in lineas if l.strip() and not l.strip().startswith("#")]


def anadir(nuevos):
    """Añade tickers al final de tickers.txt (sin repetir). Devuelve los añadidos."""
    ya = set(leer_tickers())
    buenos = []
    for t in nuevos:
        for trozo in re.split(r"[,\s]+", t.upper()):
            if trozo and VALIDO.match(trozo) and trozo not in ya and trozo not in buenos:
                buenos.append(trozo)
    if buenos:
        texto = LISTA.read_text(encoding="utf-8").rstrip("\n") + "\n" + "\n".join(buenos) + "\n"
        LISTA.write_text(texto, encoding="utf-8")
    return buenos


def moneda_por_sufijo(t):
    if t.endswith(SUFIJOS_EUR):
        return "EUR"
    if t.endswith(".L"):
        return "GBP"
    if t.endswith(".SW"):
        return "CHF"
    return "USD"


def historial(ticker):
    pet = urllib.request.Request(URL.format(urllib.parse.quote(ticker)),
                                 headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(pet, timeout=30) as r:
        res = json.load(r)["chart"]["result"][0]
    meta = res.get("meta", {})
    tiempos = res.get("timestamp") or []
    ajustado = (res.get("indicators", {}).get("adjclose") or [{}])[0].get("adjclose")
    cierre = res["indicators"]["quote"][0].get("close")
    precios = ajustado if ajustado and any(p is not None for p in ajustado) else cierre
    este_mes = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m")
    meses = {}
    for t, p in zip(tiempos, precios or []):
        if p is None or p <= 0:
            continue
        mes = datetime.datetime.fromtimestamp(t, datetime.timezone.utc).strftime("%Y-%m")
        if mes < este_mes:
            meses[mes] = p          # el último cierre de cada mes gana
    if len(meses) < 2:
        raise ValueError("sin historial suficiente")
    m = (meta.get("currency") or moneda_por_sufijo(ticker)).upper()
    if m == "GBX":
        m = "GBP"                   # peniques: para rentabilidades da igual (es ×100)
    if m == "ILA":
        m = "ILS"
    return {
        "nombre": meta.get("longName") or meta.get("shortName") or ticker,
        "moneda": m,
        "meses": [[k, float(f"{v:.7g}")] for k, v in sorted(meses.items())],
    }


def main():
    nuevos = anadir(sys.argv[1:]) if len(sys.argv) > 1 else []
    if nuevos:
        print("Añadidos a la lista:", ", ".join(nuevos))
    previo = json.loads(DESTINO.read_text(encoding="utf-8")) if DESTINO.exists() else {}
    antes = previo.get("activos", {})
    activos, fallos = {}, {}

    def bajar(t):
        try:
            activos[t] = historial(t)
        except Exception as e:      # si falla, se conserva lo que ya había
            fallos[t] = str(e)[:200]
            if t in antes:
                activos[t] = antes[t]
        time.sleep(0.7)

    lista = leer_tickers()
    for t in lista:
        bajar(t)
    for m in sorted({a["moneda"] for a in activos.values()} - {"EUR"}):
        bajar(f"EUR{m}=X")

    salida = {
        "actualizado": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes"),
        "lista": lista,
        "fallos": fallos,
        "activos": activos,
    }
    DESTINO.write_text(json.dumps(salida, ensure_ascii=False, separators=(",", ":")) + "\n",
                       encoding="utf-8")
    print(f"{len(activos)} activos guardados.")
    if fallos:
        print("Fallos:", *[f"{k}: {v}" for k, v in fallos.items()], sep="\n  ")
        if len(fallos) >= len(lista):
            sys.exit(1)


if __name__ == "__main__":
    main()
