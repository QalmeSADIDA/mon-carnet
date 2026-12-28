"""Fabrique les 6 sons de rappel de Mon Carnet (sons originaux, calculés ici).
Usage : python3 outils/fabriquer_sons.py  -> src/sons/*.ogg et android/.../res/raw/son_*.ogg (il faut ffmpeg)"""
import numpy as np, wave, shutil, os, subprocess, tempfile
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

# Petits sons de confirmation dans l'appli (courts et discrets, une seule intensité)
CONFIRMATIONS = {
    'ok': melange(.42, [(0, note(880, .25, BOIS), .7), (.075, note(1318.5, .34, BOIS), 1)]),
    'onglet': melange(.09, [(0, note(1174.7, .09, [(1, 1, 60), (3.93, .2, 120)]), 1)]),   # simple « tic »
    'retour': melange(.36, [(0, note(659.3, .2, BOIS), .8), (.075, note(493.9, .28, BOIS), .8)]),
}

SONS = {
    'carillon': melange(1.5, [(0, note(1046.5, 1.3, CLOCHE), .8), (.16, note(1318.5, 1.2, CLOCHE), .8), (.32, note(1975.5, 1.1, CLOCHE), .7)]),
    'cristal': melange(1.5, [(0, note(1760, 1.4, VERRE), .8), (.12, note(2637, 1.3, VERRE), .6)]),
    'marimba': melange(1.1, [(0, note(587.3, .7, BOIS), 1), (.13, note(880, .7, BOIS), 1), (.26, note(740, .8, BOIS), 1)]),
    'bulle': melange(.7, [(0, glisse(380, 900, .3, 14), 1), (.15, glisse(560, 1350, .4, 11), .9)]),
    'goutte': melange(1.2, [(0, glisse(2400, 1250, .5, 10), .9), (.22, glisse(3000, 1670, .8, 7), .7)]),
    'harpe': melange(1.7, [(i * .085, note(f, 1.3, CORDE), .7) for i, f in enumerate([523.3, 659.3, 784, 987.8, 1174.7])]),
}

# Trois intensités, à volume de téléphone égal. Un fichier son ne peut pas dépasser un maximum : on relève donc
# ses parties faibles (il s'entend plus longtemps), puis on arrondit ses crêtes, ce qui le rend aussi plus brillant.
# (p : 1 = son d'origine, plus petit = plus relevé ; crete : force de l'arrondi)
INTENSITES = {'': (1.0, 0), '_fort': (.55, 1.3), '_tresfort': (.25, 3.0)}

def renforcer(s, p, crete):
    s = s / np.abs(s).max()
    if p < 1:
        n = int(SR * .012)
        pic = np.array([np.abs(s[max(0, i - n):i + n]).max() for i in range(0, len(s), n // 2)])
        env = np.interp(np.arange(len(s)), np.arange(0, len(s), n // 2), pic)
        env = np.convolve(np.pad(env, n, mode='edge'), np.hanning(2 * n + 1) / np.hanning(2 * n + 1).sum(), 'valid')[:len(s)]
        s = s * np.maximum(env, .02) ** (p - 1)
        s = np.tanh(crete * s / np.abs(s).max()) / np.tanh(crete)
    return s * (.85 if p == 1 else .94)

for nom, s in CONFIRMATIONS.items():
    x = s / np.abs(s).max() * (.2 if nom == 'onglet' else .6)
    fin = int(SR * .05); x[-fin:] *= np.linspace(1, 0, fin)
    with tempfile.NamedTemporaryFile(suffix='.wav') as f:
        with wave.open(f.name, 'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype('<i2').tobytes())
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f.name, '-c:a', 'libvorbis', '-q:a', '6', f'{ICI}/src/sons/{nom}.ogg'], check=True)
    shutil.copy(f'{ICI}/src/sons/{nom}.ogg', f'{ICI}/android/app/src/main/res/raw/son_{nom}.ogg')

for nom, s in SONS.items():
    for suffixe, (p, crete) in INTENSITES.items():
        x = renforcer(s.copy(), p, crete)
        fin = int(SR * (.06 if p == 1 else .25)); x[-fin:] *= np.linspace(1, 0, fin) ** 1.5   # fin en douceur
        x = np.concatenate([np.zeros(int(SR * .03)), x])
        with tempfile.NamedTemporaryFile(suffix='.wav') as f:
            with wave.open(f.name, 'wb') as w:
                w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype('<i2').tobytes())
            sortie = f'{ICI}/src/sons/{nom}{suffixe}.ogg'
            subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f.name, '-c:a', 'libvorbis', '-q:a', '6', sortie], check=True)
        shutil.copy(sortie, f'{ICI}/android/app/src/main/res/raw/son_{nom}{suffixe}.ogg')
        # Force ressentie : la plus forte tranche de 0,4 s
        n = int(SR * .4); rms = max(np.sqrt((x[i:i + n] ** 2).mean()) for i in range(0, max(1, len(x) - n), 2000))
        print(f'{nom + suffixe:20s} {20 * np.log10(rms):6.1f} dB  {os.path.getsize(sortie) // 1024} Ko')
