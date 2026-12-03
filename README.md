# Simulador de toma de ramos

Página web para que los estudiantes de **Ingeniería Civil Informática (U. Autónoma de Chile)** armen su horario sin topes:

1. **Planificación**: suben el Excel de planificación que envía la facultad cada semestre. La página lo lee en el navegador (no se envía a ningún servidor) y muestra un reporte de advertencias separado en **revisar** (lo que falta o no se pudo deducir) y **corregido automáticamente** (lo que el lector arregló solo), con hoja, sección, celda y ramo.
2. **Tu avance**: marcan en la malla los ramos aprobados.
3. **Ramos**: primero los atrasados y los del semestre actual (el del ramo pendiente más atrasado), después los que se pueden adelantar. No se pueden marcar ramos que hagan pasar el límite de créditos; las prácticas no cuentan para el límite.
4. **Horarios**: genera todas las combinaciones de secciones sin topes y las resume en destacados (más días libres, carga pareja, menos ventanas, etc.) y en grupos por día libre. Cada horario muestra los NRC a inscribir.

La cátedra, el laboratorio y la ayudantía siempre se inscriben juntos: se ligan por NRC cuando el Excel lo indica (`RAMO (NRC_HIJO-NRC_CÁTEDRA)`) y por número de sección cuando no.

Todo funciona en el navegador. No hay servidor ni base de datos: el Excel, el avance y las preferencias quedan solo en el navegador de cada estudiante (para no tener que subir el Excel en cada visita). El botón "Borrar planificaciones cargadas" los elimina.

## Estructura

```
index.html              página
css/estilos.css         estilos
js/app.js               interfaz (pasos, tarjetas, grilla)
js/carrera.js           registro de carreras y utilidades de la malla (créditos por semestre, límite, prerrequisitos)
js/carreras/icinf-ua.js malla, equivalencias de nombres y máximo de créditos de Ing. Civil Informática
js/parser.js            lee las grillas de cada hoja, tolera errores de llenado y genera advertencias
js/horarios.js          arma las opciones inscribibles, prioriza, enumera combinaciones y calcula métricas
js/xlsx.js              lector de .xlsx sin librerías (navegador y Node)
excel/                  Excel para correr las pruebas (no se suben a GitHub)
tests/pruebas.mjs       pruebas automáticas
```

## Probar en tu computador

La página usa módulos de JavaScript, así que hay que abrirla con un servidor local (abrir el `index.html` con doble clic no funciona):

```bash
npm run dev          # o: python3 -m http.server 8000
```

y abrir <http://localhost:8000>.

## Cada semestre

No hay que tocar el código: cada estudiante sube el Excel nuevo en el paso 1.

Si el Excel nuevo trae un ramo con un nombre distinto (por ejemplo, una abreviación nueva), aparece en el reporte como "Ramos que no están en la malla". Para reconocerlo, agrega la equivalencia en `equivalencias` dentro de `js/carreras/icinf-ua.js` y sube el cambio.

## Créditos

- Créditos SCT por semestre (Ing. Civil Informática): S1 30 · S2 29 · S3 27 · S4 33 · S5 32 · S6 28 · S7 29 · S8 43 · S9 28 · S10 44 · S11 22. S8 y S10 incluyen las prácticas (12 SCT cada una), que no cuentan para el límite: sin ellas quedan en 31 y 32.
- **Pendiente:** el máximo inscribible por semestre según el reglamento (`maxInscribible` en `js/carreras/icinf-ua.js`). Mientras no se complete se usa un valor provisorio de 33 SCT (la mayor carga semestral sin prácticas), y la página lo indica.
- El estudiante puede usar otro límite desde "Cambiar el límite" en el paso Ramos.

## Agregar otra carrera

1. Copia `js/carreras/icinf-ua.js` con otro nombre y cambia la malla, las equivalencias, `carreraExcel` (cómo aparece la carrera en la celda CARRERA del Excel) y el máximo de créditos.
2. Impórtala en `js/carrera.js` y agrégala a `CARRERAS`. Aparece sola en el selector de carrera del paso "Tu avance".

## Pruebas

Copia uno o más Excel de planificación en la carpeta `excel/` y corre:

```bash
npm test
```

Revisan, para cada planificación: que ninguna opción se inscriba sin su cátedra, que la ayudantía sea obligatoria cuando la cátedra la tiene, que cada laboratorio cuelgue del NRC correcto, que ningún horario generado tenga topes, que la recomendación respete el límite de créditos y el orden (atrasados y actuales antes que adelantar), y que cada error conocido de los Excel de 202520, 202610 y 202620 se detecte en el reporte.

## Datos

- Malla: folleto oficial de la carrera; créditos y prerrequisitos de mallapp.cl.
- Horarios: Excel de planificación de la escuela. El repositorio no incluye ningún Excel ni datos de horarios: los `.xlsx` traen RUT de docentes y cada estudiante sube el suyo.

Prototipo hecho por estudiantes. Siempre revisa tu horario en el sistema oficial antes de inscribir.

## Autores
- Martín Salinas ([@msalinasd444](https://github.com/msalinasd444))
- Vicente Sepúlveda ([@vic3mjk](https://github.com/vic3mjk))
