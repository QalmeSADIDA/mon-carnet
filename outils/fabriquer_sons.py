"""Fabrique les 6 sons de rappel de Mon Carnet (sons originaux, calculés ici).
Usage : python3 outils/fabriquer_sons.py  -> src/sons/*.wav et android/.../res/raw/son_*.wav"""
import numpy as np, wave, shutil, os
SR = 44100
ICI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def note(f, duree, partiels, attaque=0.004):
    """Une note = somme de partiels (rapport de fréquence, force, vitesse d'extinction)."""
    t = np.arange(int(SR * duree)) / SR
    s = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * d) for r, a, d in partiels)
    return s * np.minimum(1, t / attaque)

CLOCHE = [(1, 1, 4), (2.0, .45, 6), (3.01, .22, 9), (5.4, .1, 16)]
VERRE = [(1, 1, 3.5), (2.76, .35, 8), (5.4, .15, 15)]
BOIS = [(1, 1, 9), (3.93, .3, 25), (9.2, .08, 50)]
CORDE = [(1, 1, 4.5), (2, .5, 7), (3, .28, 10), (4, .14, 14)]

def melange(duree, notes):
    out = np.zeros(int(SR * duree))
    for debut, s, vol in notes:
        i = int(SR * debut); n = min(len(s), len(out) - i)
        out[i:i + n] += s[:n] * vol
    return out

def glisse(f0, f1, duree, ext):
    t = np.arange(int(SR * duree)) / SR
    f = f1 + (f0 - f1) * np.exp(-t * 28)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * ext) * np.minimum(1, t / .003)

SONS = {
    'carillon': melange(1.5, [(0, note(1046.5, 1.3, CLOCHE), .8), (.16, note(1318.5, 1.2, CLOCHE), .8), (.32, note(1975.5, 1.1, CLOCHE), .7)]),
    'cristal': melange(1.5, [(0, note(1760, 1.4, VERRE), .8), (.12, note(2637, 1.3, VERRE), .6)]),
    'marimba': melange(1.1, [(0, note(587.3, .7, BOIS), 1), (.13, note(880, .7, BOIS), 1), (.26, note(740, .8, BOIS), 1)]),
    'bulle': melange(.7, [(0, glisse(380, 900, .3, 14), 1), (.15, glisse(560, 1350, .4, 11), .9)]),
    'goutte': melange(1.2, [(0, glisse(2400, 1250, .5, 10), .9), (.22, glisse(3000, 1670, .8, 7), .7)]),
    'harpe': melange(1.7, [(i * .085, note(f, 1.3, CORDE), .7) for i, f in enumerate([523.3, 659.3, 784, 987.8, 1174.7])]),
}

for nom, s in SONS.items():
    fin = int(SR * .06); s[-fin:] *= np.linspace(1, 0, fin)            # fin en douceur
    s = np.concatenate([np.zeros(int(SR * .03)), s / np.abs(s).max() * .85])
    p = f'{ICI}/src/sons/{nom}.wav'
    with wave.open(p, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((s * 32767).astype('<i2').tobytes())
    shutil.copy(p, f'{ICI}/android/app/src/main/res/raw/son_{nom}.wav')
    print(nom, round(len(s) / SR, 2), 's')
