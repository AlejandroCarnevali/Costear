# Manual de uso de Costear

Manual completo del sistema, en dos formatos:

| Archivo | Uso |
|---|---|
| `MANUAL-DE-USO.pdf` | **PDF descargable** de 34 páginas · 4,9 MB |
| `MANUAL-DE-USO.html` | Versión navegable, con buscador del navegador y botón **Descargar PDF** |
| `img/` | Capturas usadas en el manual |
| `generar-pdf-pillow.py` | Regenera el PDF a partir del HTML |

## Abrir

- Abra `MANUAL-DE-USO.html` en Chrome o Edge.
- Pulse **Descargar PDF** o abra directamente `MANUAL-DE-USO.pdf`.

## Contenido

31 secciones: instalación, cuenta y roles, panel, clientes, productos,
inventario, proveedores, compras, requisiciones, costos, recetas, CIF,
producción, calidad, inventarios de producción, ventas, factura electrónica,
crédito, devoluciones, POS, gastos, nómina, finanzas, conciliación, contabilidad,
libros, reportes, tareas, módulos, suscripción, ajustes, respaldo, demo, FAQ,
límites, glosario, rutas y checklist de puesta en marcha.

## Regenerar el PDF

```powershell
cd C:\Users\aleja\Desktop\REA\costear\manual
& 'C:\Users\aleja\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe' generar-pdf-pillow.py
```

Requiere Pillow y lxml, que ya vienen en el runtime del proyecto. El PDF se
compone con maquetación A4 a 150 DPI: portada, créditos, índice con números de
página, 31 secciones, tablas, figuras y checklist.

## Nota

El PDF es una composición visual: conserva el diseño y las capturas, pero el texto
no es seleccionable. Para buscar o copiar texto use `MANUAL-DE-USO.html`. El
contenido es el mismo.

La contabilidad del sistema es **gerencial**, no certificada; la factura
electrónica es un PDF de control; la conciliación es manual. Ver el capítulo 29
del manual.
