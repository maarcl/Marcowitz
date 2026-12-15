# Marcowitz

Compara carteras de inversión con datos del pasado (teoría de Markowitz:
rentabilidades medias + covarianzas → frontera eficiente). **No predice nada.**

Web app instalable: funciona sin conexión una vez abierta.

- Los precios mensuales los descarga GitHub cada mañana (`scripts/precios.py`,
  `.github/workflows/precios.yml`) para los activos de `tickers.txt`, y los guarda en
  `precios.json`.
- La cartera, las listas y los ajustes de cada persona se guardan solo en su
  navegador. Este repositorio no contiene importes ni datos personales.
