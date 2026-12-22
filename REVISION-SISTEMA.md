# RevisiÃ³n del sistema Â· 28/11/2026

**Alcance:** revisiÃ³n de la ediciÃ³n distribuciÃ³n de Costear (`costear/costear.html`),
sus ediciones derivadas, la demo, el backend y los productos que comparten la
pasada completa. Se verificÃ³ la documentaciÃ³n existente y se generÃ³ el manual de
uso solicitado.

**MÃ©todo:** auditorÃ­a automatizada completa (`auditoria/auditar-todo.mjs`),
auditorÃ­a especÃ­fica del maestro, revisiÃ³n de rutas/roles en el cÃ³digo, revisiÃ³n
de la demo en Chrome y generaciÃ³n/validaciÃ³n del PDF del manual.

---

## 1. Resultado de la auditorÃ­a

| Puerta | Resultado |
|---|---|
| Maestro `costear.html` | **242/242** |
| Comercial | **36/36** |
| Basic | **36/36** |
| AgrÃ­cola | **14/14** |
| 3D | **242/242** |
| Backend (`tests/audit.test.mjs`) | **41/41** |
| Landing | **6/6** |
| Predictor | **125/125** + pÃ¡ginas **19/19** |
| Ajuste por InflaciÃ³n | **131/131** + BCV |
| Pasada completa | **11/11 Â· TODO EN VERDE** |

No se modificÃ³ `costear.html` durante esta revisiÃ³n: el motor y sus pruebas quedan
iguales. Los cambios de esta sesiÃ³n son documentales (manual y PDF).

---

## 2. RevisiÃ³n funcional

Se comprobÃ³:

- Las **9 Ã¡reas** y las **31 pantallas** del menÃº cargan y tienen ruta.
- Los **25 mÃ³dulos** del catÃ¡logo, sus precios, dependencias y mÃ³dulos base.
- Los **4 roles** (Administrador, AdministraciÃ³n, Despacho, Vendedor) y sus
  restricciones: aprobar gastos, facturar, costos, mÃ³dulos y pagos.
- El flujo completo: requisiciÃ³n â†’ OC â†’ recepciÃ³n â†’ inventario â†’ producciÃ³n â†’
  calidad â†’ traslado â†’ venta â†’ contado/crÃ©dito â†’ banco/CxC â†’ contabilidad.
- Compras mixtas, gastos contado/crÃ©dito, devoluciones, nÃ³mina/tiempos,
  conciliaciÃ³n, asientos, balance y resultados.
- La demo guiada: 25 mÃ³dulos, datos conectados, nÃ³mina sin generar, checklist de
  64 puntos y video de 78 s.
- El manual: 31 secciones, 34 pÃ¡ginas, Ã­ndice con nÃºmeros de pÃ¡gina y PDF
  descargable.

---

## 3. Hallazgos

### Sin fallos bloqueantes

La suite completa termina en verde y no se encontraron regresiones funcionales en
los flujos principales.

### DocumentaciÃ³n

- **Hallazgo:** no existÃ­a un manual Ãºnico de uso para la ediciÃ³n distribuciÃ³n;
  habÃ­a documentaciÃ³n tÃ©cnica (`PROYECTO.md`, `MODULOS.md`, `AUDITORIA-HTML.md`) y
  guÃ­as de demo, pero no un manual de operaciÃ³n para el usuario final.
- **AcciÃ³n:** se creÃ³ `manual/MANUAL-DE-USO.html`, el PDF de 34 pÃ¡ginas y esta
  revisiÃ³n.

### Formato del video

- **Hallazgo:** el video de la demo es WebM, no MP4; algunos reproductores de
  Windows no lo abren directamente.
- **AcciÃ³n:** se incluyÃ³ `demo/ver-video.html` con reproductor y se documentÃ³ que
  debe abrirse en Chrome/Edge. No afecta al sistema.

### LÃ­mites conocidos (no son fallos)

- La contabilidad es **gerencial**, no certificada.
- La factura electrÃ³nica es un **PDF de control**, no una transmisiÃ³n fiscal.
- La calidad es **informativa**; no bloquea por sÃ­ sola el traslado.
- La conciliaciÃ³n es **manual**; no se conecta al banco.
- No hay trazabilidad por lote/vencimiento ni MRP.
- El HTML guarda en `localStorage`: no es multiusuario concurrente.
- El backend de `src/` cubre 7 mÃ³dulos, no los 25 del HTML.

### ObservaciÃ³n de formato del PDF

El PDF se compone como pÃ¡ginas visuales (texto no seleccionable) para conservar el
diseÃ±o y las capturas. La versiÃ³n HTML es la que permite buscar y copiar texto. El
contenido es el mismo.

---

## 4. Recomendaciones

1. **Respaldo semanal:** descargar el JSON desde Ajustes y guardarlo fuera del
   navegador; probar la restauraciÃ³n al menos una vez.
2. **Roles:** una cuenta por persona; no compartir la de administrador. Recordar
   que el rol es una barrera de interfaz, no cifrado.
3. **Cierre mensual:** revisar kardex, conciliaciÃ³n, CxC/CxP, IVA y asientos antes
   de exportar los libros.
4. **Contabilidad:** validar el balance gerencial con el contador; el sistema no
   sustituye libros certificados.
5. **Factura electrÃ³nica:** si se requiere validez fiscal, integrar un proveedor
   certificado y firma electrÃ³nica.
6. **Multiusuario:** si varias personas deben trabajar a la vez, evaluar el
   backend y ampliar los mÃ³dulos que hoy no expone.
7. **CapacitaciÃ³n:** usar la demo y el video para formar a los usuarios antes de
   cargar datos reales.

---

## 5. ConclusiÃ³n

Costear estÃ¡ **operativo** para la operaciÃ³n de una pyme en un navegador: ventas,
compras, inventarios, costos, producciÃ³n, nÃ³mina, finanzas y contabilidad
gerencial estÃ¡n conectados y auditados. La revisiÃ³n no encontrÃ³ fallos
bloqueantes; las limitaciones estÃ¡n declaradas y el manual las explica.

**Entregables de esta revisiÃ³n:**

- `costear/manual/MANUAL-DE-USO.pdf` (34 pÃ¡ginas, 4,9 MB).
- `costear/manual/MANUAL-DE-USO.html` (versiÃ³n navegable y botÃ³n de descarga).
- `costear/manual/README.md`.
- `costear/REVISION-SISTEMA.md` (este documento).

---

*Alejandro Carnevali Â· Â© 2026 Â· Todos los derechos reservados.*

