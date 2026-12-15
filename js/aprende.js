/* Textos de los paneles «Aprende». Usan los números del propio ejemplo.
 * Formato: **negrita**, *cursiva*, líneas que empiezan por "- " son listas. */
(function (raiz) {
  "use strict";
  const M = raiz.Mates;
  const pct = (x, dec = 1) => (x * 100).toFixed(dec).replace(".", ",") + " %";
  const num = (x, dec = 2) => x.toFixed(dec).replace(".", ",");
  const euros = (x) => (x < 0 ? "−" : "") + Math.round(Math.abs(x)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".") + " €";
  const mmaaaa = (f) => `${f.slice(5, 7)}/${f.slice(0, 4)}`;

  function activos(tabla) {
    if (!tabla.fechas.length) return "";
    const ini = mmaaaa(tabla.fechas[0]), fin = mmaaaa(tabla.fechas[tabla.fechas.length - 1]);
    return `
**¿Qué datos usamos?**

Para cada activo tenemos su precio al final de cada mes. Es un precio **ajustado**:
si el fondo pagó dividendos, se suman como si los hubieras reinvertido. Así medimos
lo que de verdad habría ganado un inversor. Los descarga GitHub cada mañana; el mes
en curso no cuenta hasta que termina.

**¿Por qué el periodo empieza en ${ini}?**

Para comparar activos necesitamos los mismos meses en todos. El periodo lo marca el
activo **más joven** de tu lista. Ahora tienes ${tabla.fechas.length} meses en común
(de ${ini} a ${fin}). Si añades un ETF que nació hace 3 años, todo el
análisis se reduce a esos 3 años. Ojo con eso: 3 años es muy poco historial.`;
  }

  function estadisticas(nombres, mu, cov, corr) {
    const vol = cov.map((f, i) => Math.sqrt(f[i]));
    const ia = mu.indexOf(Math.max(...mu)), a = nombres[ia], va = vol[ia];
    let texto = `
**1 · Rentabilidad media anual**

Cada mes calculamos cuánto subió o bajó cada activo (en %). La media de esos meses,
multiplicada por 12, es la rentabilidad media anual. Por ejemplo, **${a}** ha rendido
de media un **${pct(mu[ia])}** al año en este periodo.

**2 · Volatilidad (el "riesgo")**

Es la **desviación típica**: mide cuánto se aleja cada año de su media. Para pasarla
de mensual a anual se multiplica por √12 ≈ 3,46. La volatilidad de ${a} es
**${pct(va)}**. Traducción práctica: en un año "normal" (2 de cada 3, más o menos),
su rentabilidad ha caído entre **${pct(mu[ia] - va)}** y **${pct(mu[ia] + va)}**.

**3 · Covarianza y correlación**

La **covarianza** mide si dos activos suben y bajan a la vez. Es la pieza clave de
Markowitz, pero sus números son difíciles de leer. Por eso la mostramos como
**correlación**, que es la misma idea en una escala de -1 a 1:

- **1**: se mueven exactamente igual. Mezclarlos no reduce el riesgo.
- **0**: no tienen relación. Mezclarlos reduce bastante el riesgo.
- **-1**: cuando uno sube, el otro baja. Mezclarlos reduce el riesgo al máximo.`;
    if (nombres.length >= 2) {
      let alto = [-2, 0, 1], bajo = [2, 0, 1];
      for (let i = 0; i < nombres.length; i++)
        for (let j = i + 1; j < nombres.length; j++) {
          if (corr[i][j] > alto[0]) alto = [corr[i][j], i, j];
          if (corr[i][j] < bajo[0]) bajo = [corr[i][j], i, j];
        }
      texto += `

En tu lista, la pareja que más se parece es **${nombres[alto[1]]} y ${nombres[alto[2]]}** (correlación ${num(alto[0])}),
y la que menos, **${nombres[bajo[1]]} y ${nombres[bajo[2]]}** (${num(bajo[0])}). Esa segunda pareja es la que más
ayuda a diversificar.`;
    }
    return texto;
  }

  function frontera(mu, cov, nombres, wMin, wSharpe, rf) {
    const vol = cov.map((f, i) => Math.sqrt(f[i]));
    const iSeg = vol.indexOf(Math.min(...vol));
    const rMin = M.riesgoCartera(wMin, cov), s = M.sharpe(wSharpe, mu, cov, rf);
    return `
**¿Qué es cada punto gris?**

Una cartera al azar: un reparto distinto de tu dinero entre los activos. Hay miles,
y cada una acaba en un sitio según su riesgo (eje horizontal) y su rentabilidad
(eje vertical).

**¿Qué es la curva?**

La **frontera eficiente**. Para cada nivel de rentabilidad, la cartera con el menor
riesgo posible. Cualquier punto gris por debajo de la curva es "ineficiente": hay
otra cartera que, con el mismo riesgo, rinde más.

**La magia de diversificar, con tus números**

El activo menos arriesgado de tu lista es **${nombres[iSeg]}**, con una volatilidad
de **${pct(vol[iSeg])}**. Pero la cartera de **mínimo riesgo** mezclando activos
tiene **${pct(rMin)}**. Si esa cifra es más baja, es porque los activos no se mueven
a la vez y se compensan entre ellos. Eso es exactamente lo que descubrió Markowitz.

**El ratio de Sharpe**

Responde a: ¿cuánta rentabilidad extra me llevo por cada unidad de riesgo?
Se calcula como (rentabilidad − tipo sin riesgo) ÷ volatilidad. Con un tipo sin
riesgo del ${pct(rf)}, la mejor cartera de tu lista tiene un Sharpe de
**${num(s)}**.

**¿Cómo encuentra el ordenador la mejor cartera?**

No prueba todas (son infinitas). Le pone un "premio" a la rentabilidad y un "castigo"
al riesgo, y busca el reparto con mejor nota respetando dos reglas: ningún peso
negativo y que todo sume 100 %. Con premio cero sale la cartera de **mínimo riesgo**;
subiendo poco a poco el premio, la cartera va subiendo por la frontera. Para cada
punto, prueba qué activos se quedan a 0 % (o en el máximo) y reparte el resto
resolviendo unas ecuaciones. El de **máximo Sharpe** es el punto de esa curva con la
mejor relación rentabilidad/riesgo.

**La trampa**

El optimizador se cree que el pasado se repetirá exactamente. Un pequeño cambio en
la rentabilidad media de un activo puede cambiar mucho la cartera "óptima". Prueba
a cambiar el periodo (5, 10, 20 años) y mira cómo bailan los pesos. Úsalo para
entender, no como receta.`;
  }

  function famosa(nombre, nota, r, v, rFront) {
    let t = `**${nombre}.** ${nota}\n\nEn tu periodo: rentabilidad **${pct(r)}**, volatilidad **${pct(v)}**.`;
    if (rFront !== null) {
      const dif = rFront - r;
      t += dif > 0.0005
        ? ` Con ese mismo riesgo, la frontera llega a **${pct(rFront)}**: ${pct(dif)} más al año. En este periodo concreto, había una mezcla mejor.`
        : " Está prácticamente sobre la frontera: en este periodo fue una cartera eficiente.";
    }
    return t;
  }

  function miCartera(total, r, v, rMas, vMenos, moverMas, moverMenos, meses) {
    const gana = rMas - r, baja = v - vMenos;
    let t = `
**¿Dónde está tu cartera?**

Con tus ${euros(total)} repartidos como ahora, en estos ${meses} meses tu cartera habría
rendido de media un **${pct(r)}** al año, con una volatilidad del **${pct(v)}**.
En euros: unos **${euros(total * r)}** al año de media, y en un año "normal"
(2 de cada 3) el resultado se habría movido entre **${euros(total * (r - v))}** y
**${euros(total * (r + v))}**.`;
    if (gana < 0.0005 && baja < 0.0005) t += `

**Tu cartera está prácticamente sobre la frontera.** Con estos activos y en este
periodo, no había una mezcla claramente mejor: para ganar más habría que asumir
más riesgo, y para arriesgar menos habría que aceptar ganar menos.`;
    else t += `

**Estar por debajo de la frontera** quiere decir que, con los mismos activos, otra
mezcla lo habría hecho mejor en este periodo:

- **Mismo riesgo, más rentabilidad**: con tu misma volatilidad (${pct(v)}) se podía llegar a **${pct(rMas)}** al año, un ${pct(gana)} más. Sobre tus ${euros(total)} son unos **${euros(total * gana)} más al año** de media. Para llegar ahí habría que mover unos **${euros(moverMas)}** de un activo a otro.
- **Misma rentabilidad, menos riesgo**: para ganar tu mismo ${pct(r)} bastaba una volatilidad del **${pct(vMenos)}** (un ${pct(baja)} menos). Habría que mover unos **${euros(moverMenos)}**.`;
    t += `

**Antes de mover un euro**

- Esto es lo que **habría funcionado en el pasado**. No es una recomendación ni una predicción: el futuro no tiene por qué parecerse a estos años.
- **La trampa de Markowitz**: cambia el periodo (5, 10, 20 años) en Ajustes y mira cuánto cambian las alternativas. Si bailan mucho, no te fíes de ninguna.
- Mover dinero puede tener **comisiones** y, si vendes con ganancias, **impuestos** (en España, los fondos de inversión pueden traspasarse sin pagar; los ETFs no). Eso puede comerse la mejora.
- Aquí solo cuentan los activos de tu lista. Los que no tienes aparecen con 0 %.`;
    return t;
  }

  function diagnostico(nombre, peso, contrib, vMedia, vCart) {
    return `
**Contribución al riesgo**

El dinero y el riesgo no se reparten igual. Un activo muy volátil, o que se mueve a la
vez que los demás, aporta más riesgo del que su peso haría pensar. En tu cartera,
**${nombre}** es el ${pct(peso)} del dinero y pone el **${pct(contrib)}** del riesgo.
Cómo se calcula, sin fórmulas: se mira cuánto se movería la volatilidad total si
añadieras un poquito más de ese activo, y se multiplica por lo que ya tienes de él.
Todas las contribuciones suman 100 %.

**Ratio de diversificación**

Coge la volatilidad de cada activo, haz la media según lo que tienes de cada uno
(**${pct(vMedia)}**) y compárala con la volatilidad real de la cartera (**${pct(vCart)}**).
Divide una entre otra: **${num(vMedia / vCart)}**.

- 1 quiere decir que mezclar no ha servido para nada (todos se mueven igual).
- Cuanto más alto, más se compensan unos con otros. Por encima de 1,3 suele ser una mezcla que diversifica bastante; cerca de 1, poco.`;
  }

  const divisa = () => `
**Todo está en euros.** Un fondo que cotiza en dólares puede subir un 10 % en dólares y
solo un 2 % para ti si, mientras tanto, el dólar se ha abaratado frente al euro. Por eso
cada precio se pasa a euros con el tipo de cambio de ese mes: ese vaivén del dólar es el
**riesgo de divisa**, y aquí ya está incluido en las rentabilidades y las caídas.`;

  function caidas(c, v) {
    const queda = 10000 * (1 + c.caida);
    const rec = c.meses_recuperar !== null
      ? `y tardó **${c.meses_recuperar} meses** en volver a su máximo`
      : "y al final del periodo **aún no** había vuelto a su máximo";
    return `
**¿Qué es una caída (o "drawdown")?**

Es lo que baja tu dinero desde su punto más alto hasta el más bajo antes de recuperarse.
Con tu reparto, la peor fue del **${pct(-c.caida)}**: si en el mejor momento tenías
10.000 €, en ${mmaaaa(c.valle)} llegaron a valer **${euros(queda)}**, ${rec}.

**¿Por qué mirarla si ya está la volatilidad (${pct(v)})?** La volatilidad es una media de
cuánto se mueve la cartera; la caída es la foto del peor momento, lo que de verdad se ve
en la cuenta. Los profesionales la miran porque la gente suele vender justo ahí, en lo
más bajo, y convierte una bajada temporal en una pérdida real.

**El gráfico de abajo (FIG. 5)** es esa caída mes a mes: 0 % es estar en máximos; cuanto
más abajo, más lejos del máximo.`;
  }

  function sustitutos(actuales) {
    const pares = Object.entries(actuales);
    const ya = pares.length
      ? "\n\nAhora mismo estás usando: " + pares.map(([a, b]) => `**${a}** con datos de **${b}** antes de que existiera`).join(", ") +
        ". Esos meses son **aproximados**."
      : "";
    return `
**El problema:** si un fondo nació hace 2 años, todo el análisis se queda en 2 años, y con
tan poco tiempo las medias no son fiables.

**El truco de los profesionales:** usar, para los años de antes, otro fondo que siga el
**mismo índice**. Por ejemplo, **VUAA.MI** y **VOO** siguen los dos el S&P 500 (las 500
grandes empresas de EE. UU.): antes de que existiera VUAA.MI, sus subidas y bajadas
habrían sido casi las de VOO.

**Cómo se hace:** en la tabla de Mi cartera, en la columna "Usar antes los datos de",
escribe el ticker del otro fondo (tiene que estar en la lista de precios). Se copian sus
subidas y bajadas mes a mes hacia atrás, empalmando con el primer precio real del tuyo
(sin saltos).

**Ojo:** solo vale si siguen el mismo índice. Las comisiones y la moneda pueden variar un
poco, así que esos meses son una aproximación. Si no sabes cuál usar, déjalo vacío.${ya}`;
  }

  function limite(tope) {
    const actual = tope >= 0.999 ? "Ahora no hay límite (100 %)."
      : `Ahora ninguna cartera optimizada pasa del **${(tope * 100).toFixed(0)} %** en un activo.`;
    return `
**¿Por qué limitar cuánto se pone en cada activo?**

El optimizador es muy listo con el pasado y muy ingenuo con el futuro: si un activo fue
el mejor en estos años, tiende a meter en él casi todo el dinero. Pero las medias del
pasado tienen mucho error, y una pequeña diferencia hace que cambie todo el reparto.

Por eso los profesionales ponen **topes** (por ejemplo, nada por encima del 40 %): la
cartera sale un poco "peor" con los datos del pasado, pero es mucho más repartida y
menos dependiente de que se repita exactamente la historia.

${actual} Cámbialo en Ajustes ("Máximo por activo") y mira cómo se mueve la
frontera: con un tope, se queda un poco por debajo de la de sin límite.`;
  }

  /** Mini-markdown → HTML (solo lo que usan estos textos). */
  function html(md) {
    const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const enLinea = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\*(.+?)\*/g, "<i>$1</i>");
    return md.trim().split(/\n\s*\n/).map((bloque) => {
      const lineas = bloque.split("\n");
      if (lineas.every((l) => l.trim().startsWith("- ")))
        return "<ul>" + lineas.map((l) => `<li>${enLinea(l.trim().slice(2))}</li>`).join("") + "</ul>";
      const items = lineas.filter((l) => l.trim().startsWith("- "));
      if (items.length) {
        const cab = lineas.filter((l) => !l.trim().startsWith("- ")).join(" ");
        return `<p>${enLinea(cab)}</p><ul>` + items.map((l) => `<li>${enLinea(l.trim().slice(2))}</li>`).join("") + "</ul>";
      }
      return `<p>${enLinea(lineas.join(" "))}</p>`;
    }).join("");
  }

  raiz.Aprende = { pct, num, euros, activos, estadisticas, frontera, famosa, miCartera, diagnostico, divisa, caidas, sustitutos, limite, html };
})(typeof window !== "undefined" ? window : globalThis);
