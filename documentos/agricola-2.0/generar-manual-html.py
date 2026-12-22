# Ensambla manual.html a partir del contenido y del estilo del manual general.
import os
import re
from pathlib import Path

BASE = Path(__file__).resolve().parent
BASE_COSTEAR = BASE.parent.parent
CSS_ORIGEN = BASE_COSTEAR / 'manual' / 'MANUAL-DE-USO.html'
CUERPO = BASE / 'manual-cuerpo.html'
SALIDA = BASE / 'manual.html'


def main():
    html_original = CSS_ORIGEN.read_text(encoding='utf-8')
    coincide = re.search(r'<style>([\s\S]*?)</style>', html_original)
    if not coincide:
        raise SystemExit('No se encontró el bloque de estilo del manual general.')
    cuerpo = CUERPO.read_text(encoding='utf-8')
    html = '''<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Costear Agrícola 2.0 · Manual de uso y bondades</title>
<style>''' + coincide.group(1) + '''</style>
</head>
<body>
''' + cuerpo + '''
</body>
</html>'''
    SALIDA.write_text(html, encoding='utf-8')
    print('Manual HTML:', SALIDA, '·', len(html), 'caracteres')
    print('Siguiente paso: python generar-manual-pdf.py')


if __name__ == '__main__':
    main()
