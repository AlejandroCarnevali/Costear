// Auditoría de la landing (index.html): estructura, beneficios, ediciones,
// contacto, planes, imágenes locales y ausencia de recursos externos no previstos.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const RUTA = join(aqui, '..', 'index.html');
const html = readFileSync(RUTA, 'utf8');

const pruebas = [];
let fallos = 0;

function prueba(nombre, fn) {
  try {
    fn();
    pruebas.push({ nombre, ok: true });
  } catch (err) {
    pruebas.push({ nombre, ok: false, error: err.message });
    fallos += 1;
  }
}
function afirmar(condicion, mensaje) {
  if (!condicion) throw new Error(mensaje);
}
const contar = (re) => (html.match(re) || []).length;
const MODULOS = [
  'Centro de control', 'Módulos', 'Suscripción', 'Ajustes',
  'Ventas y pedidos', 'Órdenes y despacho', 'Clientes', 'Vendedores y metas',
  'Cobranza', 'Caja y punto de venta', 'Devoluciones', 'Finanzas', 'Gastos',
  'Cuentas por pagar', 'Inventario', 'Compras', 'Proveedores', 'Flota y transporte',
  'Costos y activos', 'Libros de IVA e ISLR', 'Reportes', 'Relaciones y kardex',
  'Nómina', 'Carga masiva', 'Tareas', 'Mensajes',
];

prueba('la landing es un documento completo', () => {
  afirmar(/^<!doctype html>/i.test(html.trim()), 'empieza con doctype');
  afirmar(html.includes('<html lang="es">'), 'idioma declarado');
  afirmar(html.includes('<meta charset="utf-8">'), 'juego de caracteres');
  afirmar(/<meta name="viewport"/.test(html), 'viewport para móvil');
  afirmar(/<title>Costear · Costos, ventas y gestión para pymes<\/title>/.test(html), 'título');
  afirmar(/<meta name="description"[^>]+content="[^"]+"/.test(html), 'descripción para buscadores');
  afirmar(html.includes('</html>'), 'cierra el documento');
});

prueba('la imagen corporativa está presente', () => {
  afirmar(html.includes('class="marca"'), 'marca en la barra');
  afirmar(contar(/<svg viewBox="0 0 64 64"/g) >= 1, 'logo vectorial');
  afirmar(html.includes('linearGradient'), 'degradado del logo');
  afirmar(html.includes('© 2026 Alejandro Carnevali'), 'aviso de autoría');
  afirmar(html.includes('Costos, ventas y gestión para pymes'), 'propuesta de valor');
});

prueba('navegación y secciones principales', () => {
  ['#beneficios', '#ediciones', '#como', '#planes', '#contacto'].forEach((ancla) => {
    afirmar(html.includes('href="' + ancla + '"'), 'enlace a ' + ancla);
    afirmar(html.includes('id="' + ancla.slice(1) + '"'), 'sección ' + ancla);
  });
  afirmar(html.includes('id="modulos"'), 'ancla histórica #modulos conservada');
  afirmar(html.includes('costear.html#/entrar'), 'botón Entrar');
  afirmar(contar(/costear\.html#\/registro/g) >= 2, 'varios llamados a registrarse');
  afirmar(!/href="costear\.html"/.test(html), 'no enlaza a la app sin ruta');
});

prueba('los 26 módulos y beneficios están descritos', () => {
  MODULOS.forEach((modulo) => {
    afirmar(html.includes(modulo), 'falta el módulo: ' + modulo);
  });
  ['CIF', 'productos base', 'inventario de producción', 'contabilidad gerencial',
    'asientos automáticos', 'NIC 41', 'kardex', 'conciliación', 'Nómina',
    'Productos base en materia prima', 'Cotizaciones y backorders',
    'llamadas de cobranza', 'Reporte diario por Telegram'].forEach((termino) => {
    afirmar(html.toLowerCase().includes(termino.toLowerCase()), 'falta el beneficio: ' + termino);
  });
  afirmar(html.includes('Seis frentes operativos y la base de control'), 'organización de beneficios');
  afirmar(html.includes('Un documento alimenta al siguiente'), 'flujo conectado');
  const almacen = /<article class="tarjeta tarjeta--area area--almacen">([\s\S]*?)<\/article>/.exec(html);
  const finanzas = /<article class="tarjeta tarjeta--area area--finanzas">([\s\S]*?)<\/article>/.exec(html);
  afirmar(almacen && !almacen[1].includes('<strong>Proveedores</strong>'),
    'Proveedores fuera de la tarjeta de Almacén y logística');
  afirmar(finanzas && finanzas[1].includes('<strong>Proveedores</strong>'),
    'Proveedores dentro de la tarjeta de Administración y finanzas');
});

prueba('Costear Full, Comercial, Basic y Agrícola están explicadas', () => {
  afirmar(html.includes('Costear Full, Comercial, Basic y Agrícola 2.0'), 'título de las ediciones');
  afirmar(html.includes('<h3>Costear Full</h3>') && html.includes('costear.html#/registro'), 'edición Full');
  afirmar(html.includes('landing/capturas/full.jpg'), 'captura de Full');
  afirmar(html.includes('Catálogo completo de 26 módulos'), 'descripción de Full');
  afirmar(html.includes('Pedidos, despacho, vendedores y flota'), 'operación completa de Full');
  afirmar(html.includes('Costear Comercial') && html.includes('costear-comercial.html#/registro'), 'edición Comercial');
  afirmar(html.includes('Costear Basic') && html.includes('costear-basic.html#/registro'), 'edición Basic');
  afirmar(html.includes('23 de 26 módulos'), 'módulos de Comercial');
  afirmar(html.includes('22 de 26 módulos'), 'módulos de Basic');
  afirmar(html.includes('Sin Costos y activos, Flota, Nómina ni Vendedores y metas'), 'módulos excluidos de Basic');
  afirmar(html.includes('Costear Agrícola 2.0') && html.includes('costear-agricola.html'), 'edición Agrícola');
  afirmar(html.includes('Siembra, engorde y ordeño'), 'producción agrícola');
  afirmar(html.includes('Edición independiente, sin licencia por módulos'), 'independencia de la edición agrícola');
  afirmar(html.includes('documentos/agricola-2.0/manual.html'), 'guía y video agrícola');
  afirmar(html.includes('landing/capturas/comercial.jpg'), 'captura de Comercial');
  afirmar(html.includes('landing/capturas/basic.jpg'), 'captura de Basic');
  afirmar(html.includes('landing/capturas/agricola.jpg'), 'captura de Agrícola');
});

prueba('el contacto, el plugin de WhatsApp y el Instagram están publicados', () => {
  afirmar(html.includes('href="tel:+584123233562"'), 'enlace de llamada al contacto');
  afirmar(html.includes('+58 412-323-3562'), 'teléfono visible');
  afirmar(html.includes('href="https://wa.me/584123233562"'), 'enlace de WhatsApp en contacto');
  afirmar(html.includes('class="wa-flotante"'), 'plugin flotante de WhatsApp');
  afirmar(html.includes('https://wa.me/584123233562?text='), 'plugin con mensaje precargado');
  afirmar(html.includes('aria-label="Escríbanos por WhatsApp al +58 412-323-3562"'), 'plugin accesible');
  afirmar(html.includes('href="https://www.instagram.com/costear.app/"'), 'enlace de Instagram');
  afirmar(html.includes('@costear.app'), 'usuario de Instagram visible');
  afirmar(html.includes('Usted merece') || html.includes('Su negocio merece'), 'sección de contacto');
});

prueba('los planes y precios son coherentes', () => {
  ['Plan Básico', 'Plan Profesional', 'Plan Empresa'].forEach((nombre) => {
    afirmar(html.includes(nombre), 'falta ' + nombre);
  });
  afirmar(html.includes('$19') && html.includes('$39') && html.includes('$79'), 'precios de planes');
  afirmar(html.includes('26 módulos disponibles'), 'módulos disponibles en planes');
  afirmar(html.includes('Licencia de módulos por separado'), 'licencia modular explicada');
  afirmar(!html.includes('21 módulos') && !html.includes('25 módulos disponibles'), 'sin conteos antiguos de módulos');
});

prueba('usa imágenes locales y no carga recursos externos', () => {
  afirmar(!/<script[^>]+src=/i.test(html), 'sin scripts externos');
  afirmar(!/<link[^>]+href=["']https?:/i.test(html), 'sin hojas externas');
  afirmar(!/<img[^>]+src=["']https?:/i.test(html), 'sin imágenes externas');
  afirmar(!/url\(\s*["']?https?:/i.test(html), 'sin fondos externos');
  afirmar(!/<script/i.test(html), 'la landing no necesita JavaScript');
  const etiquetasImg = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
  afirmar(etiquetasImg.length >= 4, 'imágenes de ediciones');
  etiquetasImg.forEach((etiqueta) => {
    afirmar(/\balt="[^"]+"/.test(etiqueta), 'imagen sin texto alternativo: ' + etiqueta.slice(0, 70));
  });
  const imagenes = [...html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);
  afirmar(imagenes.length >= 3, 'imágenes de ediciones');
  imagenes.forEach((src) => {
    afirmar(!/^https?:/i.test(src), 'imagen externa: ' + src);
    afirmar(existsSync(join(aqui, '..', src)), 'imagen local inexistente: ' + src);
  });
  const urls = html.match(/https?:\/\/[^\s"'`)]+/g) || [];
  const permitidas = new Set([
    'https://www.instagram.com/costear.app/',
    'https://wa.me/584123233562',
  ]);
  const externas = urls.filter((u) => !permitidas.has(u)
    && !u.startsWith('https://wa.me/584123233562?')
    && !/w3\.org|schema\.org/.test(u));
  afirmar(externas.length === 0, 'URLs no permitidas: ' + externas.slice(0, 3).join(', '));
});

prueba('el marcado está balanceado', () => {
  ['div', 'section', 'article', 'nav', 'main', 'header', 'footer', 'form', 'ul', 'li', 'a', 'span', 'strong', 'i'].forEach((etiqueta) => {
    const abre = contar(new RegExp('<' + etiqueta + '(\\s|>)', 'g'));
    const cierra = contar(new RegExp('</' + etiqueta + '>', 'g'));
    afirmar(abre === cierra, etiqueta + ': ' + abre + ' abren, ' + cierra + ' cierran');
  });
});

const ancho = 56;
console.log('\nAUDITORÍA DE index.html\n' + '─'.repeat(ancho));
for (const p of pruebas) {
  console.log((p.ok ? '  ✔ ' : '  ✖ ') + p.nombre + (p.ok ? '' : '\n      → ' + p.error));
}
console.log('─'.repeat(ancho));
console.log(`  ${pruebas.length - fallos}/${pruebas.length} pruebas en verde`);
console.log('  Tamaño del archivo: ' + Math.round(html.length / 1024) + ' KB');
console.log('─'.repeat(ancho) + '\n');

process.exit(fallos === 0 ? 0 : 1);
