# Simulador de toma de ramos

Página web para que los estudiantes de **Ingeniería Civil Informática (U. Autónoma de Chile)** armen su horario sin topes:

1. **Planificación**: suben el Excel de planificación que envía la facultad cada semestre. La página lo lee en el navegador (no se envía a ningún servidor) y muestra un resumen: período, ramos reconocidos, si trae NRC ligados y qué ramos ignoró.
2. **Tu avance**: marcan en la malla los ramos aprobados.
3. **Ramos**: el sistema propone los ramos a tomar por prioridad (atrasados y los que desbloquean más ramos), respetando el máximo de créditos.
4. **Horarios**: genera todas las combinaciones de secciones sin topes y las resume en destacados (más días libres, carga pareja, menos ventanas, etc.) y en grupos por día libre. Cada horario muestra los NRC a inscribir.

La cátedra, el laboratorio y la ayudantía siempre se inscriben juntos: se ligan por NRC cuando el Excel lo indica (`RAMO (NRC_HIJO-NRC_CÁTEDRA)`) y por número de sección cuando no.

Todo funciona en el navegador. No hay servidor ni base de datos: el Excel, el avance y las preferencias quedan solo en el navegador de cada estudiante (para no tener que subir el Excel en cada visita). El botón "Borrar planificaciones cargadas" los elimina.

## Estructura

```
index.html              página
css/estilos.css         estilos
js/app.js               interfaz (pasos, tarjetas, grilla)
js/malla.js             malla de la carrera y equivalencias de nombres del Excel → ramo
js/parser.js            lee las grillas de horario de cada hoja (3 formatos de Excel conocidos)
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

Si el Excel nuevo trae un ramo con un nombre distinto (por ejemplo, una abreviación nueva), la página lo muestra en "Se ignoraron…". Para reconocerlo, agrega la equivalencia en `ALIAS` dentro de `js/malla.js` y sube el cambio.

## Pruebas

Copia uno o más Excel de planificación en la carpeta `excel/` y corre:

```bash
npm test
```

Revisan, para cada planificación: que ninguna opción se inscriba sin su cátedra, que la ayudantía sea obligatoria cuando la cátedra la tiene, que cada laboratorio cuelgue del NRC correcto y que ningún horario generado tenga topes.

## Datos

- Malla: folleto oficial de la carrera; créditos y prerrequisitos de mallapp.cl.
- Horarios: Excel de planificación de la escuela. El repositorio no incluye ningún Excel ni datos de horarios: los `.xlsx` traen RUT de docentes y cada estudiante sube el suyo.

Prototipo hecho por estudiantes. Siempre revisa tu horario en el sistema oficial antes de inscribir.

## Autores
- Martín Salinas ([@msalinasd444] (https://github.com/msalinasd444))
- Vicente Sepúlveda ([@vic3mjk] (https://github.com/vic3mjk)) 
