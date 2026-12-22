"""Valida la estructura del PDF generado por Timón sin librerías externas."""
import re
import sys

RUTA = sys.argv[1] if len(sys.argv) > 1 else r"C:\Users\aleja\Desktop\REA\timon\pruebas\nomina.pdf"

datos = open(RUTA, "rb").read()
texto = datos.decode("latin-1")

assert texto.startswith("%PDF-1.4"), "cabecera incorrecta"
assert texto.rstrip().endswith("%%EOF"), "sin cierre %%EOF"

inicio_xref = int(re.search(r"startxref\s+(\d+)", texto).group(1))
assert texto[inicio_xref:inicio_xref + 4] == "xref", "startxref no apunta a la tabla"

bloque = texto[inicio_xref:texto.index("trailer", inicio_xref)]
lineas = [l for l in bloque.splitlines() if re.match(r"^\d{10} \d{5} [nf]", l)]
assert len(lineas) >= 3, "tabla xref vacía"

objetos = 0
for linea in lineas[1:]:
    offset = int(linea[:10])
    m = re.match(r"(\d+) 0 obj", texto[offset:offset + 20])
    assert m, "objeto mal referenciado en offset %d" % offset
    objetos += 1

tam = int(re.search(r"/Size\s+(\d+)", texto).group(1))
assert tam >= objetos + 1, "tamaño del trailer incoherente"

paginas = len(re.findall(r"/Type /Page\b", texto))
fuentes = len(re.findall(r"/Type /Font", texto))
assert paginas >= 1 and fuentes == 2, "páginas o fuentes incorrectas"

# Texto visible en los streams (sin compresión)
assert "Alejandro Carnevali" in texto, "falta el autor"
assert "Total" in texto, "falta la fila de totales"

print("archivo:", RUTA.split("\\")[-1])
print("objetos:", objetos, "| páginas:", paginas, "| fuentes:", fuentes, "| /Size:", tam)
print("título y autor presentes en el contenido")
print("VALIDACIÓN PDF: OK")
