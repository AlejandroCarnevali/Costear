"""Valida los archivos exportados por Timón con herramientas reales."""
from openpyxl import load_workbook

RUTA = r"C:\Users\aleja\Desktop\REA\timon\pruebas\nomina.xlsx"

wb = load_workbook(RUTA)
print("hojas:", wb.sheetnames)
hoja = wb[wb.sheetnames[0]]
print("dimensiones:", hoja.dimensions)
for f in range(1, min(hoja.max_row, 14) + 1):
    valores = []
    for c in range(1, min(hoja.max_column, 8) + 1):
        v = hoja.cell(row=f, column=c).value
        if v is not None:
            if isinstance(v, float):
                v = round(v, 2)
            valores.append(str(v))
    if valores:
        print(f"  fila {f}: " + " | ".join(valores))

# Comprobaciones duras
textos = []
for fila in hoja.iter_rows(values_only=True):
    textos.extend([str(v) for v in fila if v is not None])
assert any("Alejandro Carnevali" in t for t in textos), "falta el autor"
assert any("Nómina" in t for t in textos), "falta el título"
assert any("Empleado" in t for t in textos), "faltan encabezados"
numeros = [v for fila in hoja.iter_rows(values_only=True) for v in fila if isinstance(v, (int, float))]
print("celdas numéricas:", len(numeros), "· primera:", numeros[0] if numeros else None)
print("VALIDACIÓN openpyxl: OK")
