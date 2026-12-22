"""Llena la plantilla de carga masiva en las diez áreas, como haría un cliente."""
from openpyxl import load_workbook

RUTA = r"C:\Users\aleja\Desktop\REA\timon\pruebas\carga-inicial.xlsx"
SALIDA = r"C:\Users\aleja\Desktop\REA\timon\pruebas\carga-llenada.xlsx"

wb = load_workbook(RUTA)
print("hojas:", wb.sheetnames)


def agregar(nombre_hoja, filas):
    hoja = wb[nombre_hoja]
    for fila in filas:
        hoja.append(fila)
    print(f"  {nombre_hoja}: +{len(filas)}")


agregar("Clientes", [
    ["CL-101", "Bodega La Esperanza", "J-40111222-3", "0414-1234567", "Mérida", 30, 2500],
    ["CL-102", "Mini Market El Sol", "V-12345678-9", "0412-7654321", "Ejido", 15, 800],
])
agregar("Proveedores", [
    ["Lácteos Andinos, C.A.", "J-30555444-2", "0414-8887766", "Marta Rivas", 30],
    ["Harinas del Sur", "J-30777666-5", "0412-2223344", "Jorge Peña", 15],
])
agregar("Vendedores", [
    ["Gabriela Mora", "0414-3334455", 4500, "SI"],
])
agregar("Usuarios", [
    ["Laura Ortiz", "laura@eltrigal.com", "vendedor"],
    ["Andrés Silva", "andres@eltrigal.com", "almacen"],
])
agregar("Empleados", [
    ["Pedro Infante", "V-11222333", "Vendedor", "2025-01-10", 320],
])
agregar("Inventario", [
    ["ALI-101", "Arroz blanco 1 kg", "Alimentos", "Unidad", 0.85, 1.25, 200, 20, "SI"],
    ["LIM-101", "Jabón azul 200 g", "Limpieza", "Unidad", 1.20, 1.95, 80, 10, "NO"],
])
agregar("Bancos", [
    ["Zelle", "USD", 2200],
    ["Banco de Venezuela · Bs", "VES", 950000],
])
agregar("CxC", [
    ["CL-101", 480, "2026-12-20", "Saldo inicial"],
    ["CL-102", 150, "2026-11-30", "Saldo inicial"],
])
agregar("CxP", [
    ["Lácteos Andinos, C.A.", 640, "2026-12-10", "Saldo inicial"],
])
agregar("Gastos", [
    ["Internet y telefonía", "Servicios", 75, 12],
])

wb.save(SALIDA)
print("guardado:", SALIDA)
