# Arma la narración maestra y la línea de tiempo del video.
from __future__ import annotations
import json
import os
import wave

BASE = os.path.dirname(os.path.abspath(__file__))
AUDIO = os.path.join(BASE, 'audio')
GUION = os.path.join(BASE, 'narracion.json')
MAESTRA = os.path.join(AUDIO, 'narracion.wav')


def leer_wav(ruta):
    with wave.open(ruta, 'rb') as w:
        return w.getnchannels(), w.getframerate(), w.getsampwidth(), w.readframes(w.getnframes())


def silencio(segundos, framerate, canales, sampwidth):
    return b'\x00' * int(round(segundos * framerate)) * canales * sampwidth


def main():
    guion = json.load(open(GUION, encoding='utf-8'))
    partes = []
    inicio = 0.0
    datos = []
    formato = None
    for i, parte in enumerate(guion):
        ruta = os.path.join(AUDIO, parte['id'] + '.wav')
        canales, framerate, sampwidth, cuadros = leer_wav(ruta)
        actual = (canales, framerate, sampwidth)
        if formato is None:
            formato = actual
        elif actual != formato:
            raise SystemExit('Formato de audio distinto en ' + ruta)
        duracion_voz = len(cuadros) / (sampwidth * canales) / framerate
        # La portada y el cierre respiran más; las pantallas intermedias son ágiles.
        if i == 0:
            entrada, salida = 0.75, 1.00
        elif i == len(guion) - 1:
            entrada, salida = 0.35, 1.10
        else:
            entrada, salida = 0.28, 0.68
        duracion = entrada + duracion_voz + salida
        datos.append({
            'id': parte['id'],
            'inicio': round(inicio, 3),
            'duracion': round(duracion, 3),
            'audio': 'audio/' + parte['id'] + '.wav',
            'imagen': 'slides/' + parte['id'] + '.png',
            'texto': parte['texto'],
            'voz': round(duracion_voz, 3),
        })
        partes.append((entrada, cuadros, salida))
        inicio += duracion
    canales, framerate, sampwidth = formato
    with wave.open(MAESTRA, 'wb') as w:
        w.setnchannels(canales)
        w.setsampwidth(sampwidth)
        w.setframerate(framerate)
        for entrada, cuadros, salida in partes:
            w.writeframes(silencio(entrada, framerate, canales, sampwidth))
            w.writeframes(cuadros)
            w.writeframes(silencio(salida, framerate, canales, sampwidth))
    timeline = {
        'total': round(inicio, 3),
        'formato': {'canales': canales, 'frecuencia': framerate, 'bytesPorMuestra': sampwidth},
        'audioMaestro': 'audio/narracion.wav',
        'slides': datos,
    }
    json.dump(timeline, open(os.path.join(BASE, 'timeline.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    print('Duración total:', round(inicio, 2), 's')
    print('Narración maestra:', MAESTRA, os.path.getsize(MAESTRA), 'bytes')
    for d in datos:
        print(f"{d['id']:<18} {d['inicio']:>7.2f} -> {d['inicio']+d['duracion']:>7.2f}  ({d['duracion']:.2f}s)")


if __name__ == '__main__':
    main()
