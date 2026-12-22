# Demo guiada de Costear

Esta carpeta contiene una demo reproducible con **26 módulos activos** y datos ya
conectados. No modifica el producto ni los estados reales: todo vive en el
`localStorage` del navegador que abra la demo.

## Abrir

```powershell
cd C:\Users\aleja\Desktop\REA\costear
.\abrir-demo.cmd
```

Se abre `http://127.0.0.1:4175/`. Pulse **Abrir demo**.

| Dato | Valor |
|---|---|
| Correo | `demo@costear.test` |
| Clave | `demo1234` |
| Rol | Administrador |

## Archivos

| Archivo | Para qué |
|---|---|
| `index.html` | Página de la demo, resumen y checklist |
| `ver-video.html` | Reproductor del video explicativo |
| `demo-costear.webm` | Video de 78 s, 1280 × 720, con textos y música |
| `poster.png` | Portada del video |
| `GUION-VIDEO.md` | Escenas y guion para locución |
| `GUIA-DEMO.md` | Guía completa paso a paso (24 comprobaciones) |
| `../manual/MANUAL-DE-USO.pdf` | Manual de uso completo, 34 páginas |
| `estado-demo.json` | Estado listo para cargar en `costear.estado.v1` |
| `resumen.json` | Cifras que muestra la página |
| `generar-demo.mjs` | Vuelve a construir el estado demo desde cero |
| `servidor.mjs` | Servidor local del puerto 4175 |
| `../abrir-demo.cmd` | Lanzador para Windows |

## Regenerar

```powershell
cd C:\Users\aleja\Desktop\REA\costear
& 'C:\Users\aleja\.dsh\runtimes\node-24.22.3\node.exe' demo/generar-demo.mjs
```

El generador crea la cuenta, activa los 26 módulos y ejecuta acciones reales:
tiempos, compra mixta, compra de contado, gastos, producción, calidad, traslado,
venta de contado con factura electrónica, venta a crédito, devoluciones,
conciliación y asientos. La nómina se deja **sin generar** para que sea la primera
acción interactiva de la demo.

## Límites

La contabilidad es gerencial, la factura electrónica es un PDF de control, la
calidad es informativa y la conciliación es manual. No use datos reales.
