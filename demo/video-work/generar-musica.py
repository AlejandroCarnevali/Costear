import math, wave, struct
import numpy as np

SR = 44100
DUR = 80.0
n = int(SR * DUR)
t = np.arange(n) / SR

# Progresión suave: Cmaj7 · G · Am7 · Fmaj7, 8 s por acorde.
acordes = [
    [261.63, 329.63, 392.00, 493.88],
    [196.00, 246.94, 293.66, 392.00],
    [220.00, 261.63, 329.63, 392.00],
    [174.61, 220.00, 261.63, 329.63],
]
audio = np.zeros(n, dtype=np.float64)
for i, acorde in enumerate(acordes):
    inicio = i * 8.0
    for f in acorde:
        # Pad con ataque y caída suaves.
        env = np.clip((t - inicio) / 2.0, 0, 1) * np.clip((inicio + 8.6 - t) / 2.0, 0, 1)
        audio += 0.055 * env * np.sin(2 * math.pi * f * t)
        audio += 0.018 * env * np.sin(2 * math.pi * f * 2 * t)
    # Arpegio tenue cada dos segundos.
    for k in range(4):
        ini = inicio + k * 2.0
        env = np.clip((t - ini) / 0.02, 0, 1) * np.exp(-np.clip(t - ini, 0, 4) * 2.2)
        audio += 0.035 * env * np.sin(2 * math.pi * acorde[k % len(acorde)] * 2 * t)

# Repetir la progresión hasta el final.
for ciclo in range(1, int(DUR // 32) + 1):
    base = ciclo * 32.0
    if base >= DUR:
        break
    for i, acorde in enumerate(acordes):
        inicio = base + i * 8.0
        if inicio >= DUR:
            break
        for f in acorde:
            env = np.clip((t - inicio) / 2.0, 0, 1) * np.clip((inicio + 8.6 - t) / 2.0, 0, 1)
            audio += 0.035 * env * np.sin(2 * math.pi * f * t)

# Fade global y normalización suave.
fade = np.clip(t / 2.0, 0, 1) * np.clip((DUR - t) / 3.0, 0, 1)
audio *= fade
audio = np.tanh(audio * 1.4) * 0.55
pcm = (audio * 32767).astype(np.int16)

with wave.open(r'C:\Users\aleja\Desktop\REA\costear\demo\video-work\audio\musica.wav', 'wb') as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print('duracion', DUR, 'muestras', n, 'bytes', pcm.nbytes)
