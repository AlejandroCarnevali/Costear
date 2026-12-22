"""Valida el libro completo de nómina (4 hojas) y el reporte de prestaciones."""
from openpyxl import load_workbook

BASE = r"C:\Users\aleja\Desktop\REA\timon\pruebas"
LIBRO = BASE + r"\nomina-completa.xlsx"
PREST = BASE + r"\prestaciones.xlsx"

wb = load_workbook(LIBRO)
print("HOJAS:", wb.sheetnames)
assert wb.sheetnames == ["Nomina", "Datos de entrada", "Resumen Total Pagos", "Prestaciones"], "hojas"

nom = wb["Nomina"]
print("Nomina dimensiones:", nom.dimensions)
encabezados = [c.value for c in nom[5] if c.value]
print("encabezados:", len(encabezados), "->", ", ".join(str(e) for e in encabezados[:6]), "...")
assert "Nombre y Apellido" in encabezados, "encabezado de nombre"
assert "Neto a cobrar" in encabezados, "encabezado de neto"
assert len(encabezados) == 40, "40 columnas, hay %d" % len(encabezados)

primera = [c.value for c in nom[6]]
print("fila 1:", primera[1], "| salario:", primera[11], "| integral:", primera[26], "| neto:", primera[39])
assert primera[1] == "Ana Rangel", "primer empleado"
assert primera[39] == 429.4, "neto de la primera empleada"

total = [c.value for c in nom[nom.max_row]]
print("totales:", "días prest =", total[10], "| neto =", total[39])
assert total[39] == 2082.53, "neto total"

ent = wb["Datos de entrada"]
print("Datos de entrada:", ent.dimensions, "| primera fila:", ent["A5"].value, "=", ent["B5"].value)
filas_ent = sum(1 for f in range(5, ent.max_row + 1) if ent.cell(row=f, column=1).value)
print("parámetros:", filas_ent)
assert filas_ent >= 20, "parámetros insuficientes"

res = wb["Resumen Total Pagos"]
conceptos = [res.cell(row=f, column=1).value for f in range(5, res.max_row + 1)]
print("resumen:", res.dimensions, "| conceptos:", len([c for c in conceptos if c]))
assert "Neto a pagar" in conceptos, "concepto neto"

pr = wb["Prestaciones"]
print("Prestaciones dimensiones:", pr.dimensions)
filas = [f for f in range(6, pr.max_row + 1)
         if pr.cell(row=f, column=1).value and pr.cell(row=f, column=1).value != "Total"]
print("empleados con prestaciones:", len(filas))
suma = 0
for f in filas:
    dias = pr.cell(row=f, column=6).value
    sd = pr.cell(row=f, column=7).value
    monto = pr.cell(row=f, column=8).value
    assert abs(monto - dias * sd) < 0.02, "fila %d no cuadra: %s x %s != %s" % (f, dias, sd, monto)
    suma += monto
print("total calculado: %.2f" % suma)

wb2 = load_workbook(PREST)
h = wb2[wb2.sheetnames[0]]
print("reporte prestaciones:", wb2.sheetnames, h.dimensions)
assert h.max_row >= 7, "filas insuficientes"
print("VALIDACIÓN LIBRO COMPLETO: OK")
