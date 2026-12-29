"""Fabrique les sonneries des tâches qui insistent (mélodies originales, composées et calculées ici).
Usage : python3 outils/fabriquer_sonneries.py -> src/sons/sonnerie_*.ogg et android/.../res/raw/sonnerie_*.ogg (il faut ffmpeg)
Chaque sonnerie tourne en boucle : la fin des notes retombe sur le début du fichier, sans coupure."""
import numpy as np, wave, shutil, os, subprocess, tempfile
SR = 44100
ICI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RNG = np.random.default_rng(7)
midi = lambda n: 440 * 2 ** ((n - 69) / 12)
temps = lambda d: np.arange(int(SR * d)) / SR

def note(n, d, partiels, attaque=.004):
    t = temps(d)
    s = sum(a * np.sin(2 * np.pi * midi(n) * r * t) * np.exp(-t * v) for r, a, v in partiels)
    s *= np.minimum(1, t / attaque)
    s[-400:] *= np.linspace(1, 0, 400)
    return s
MARIMBA = [(1, 1, 7), (3.93, .3, 22), (9.2, .07, 45)]
CLOCHE = [(1, 1, 3.2), (2, .5, 5), (3.01, .25, 8), (5.4, .12, 15)]
PIANO = [(1, 1, 3), (2, .55, 4.5), (3, .3, 6.5), (4, .16, 9), (5, .08, 12)]
BASSE = [(1, 1, 5), (2, .5, 7), (3, .2, 10)]

def corde(n, d, brillance=.5):
    """Corde pincée façon oud / guitare (méthode Karplus-Strong)."""
    f = midi(n); N = int(SR / f); L = int(SR * d)
    b = RNG.uniform(-1, 1, N); b = brillance * b + (1 - brillance) * np.convolve(np.r_[b, b], np.ones(8) / 8, 'same')[:N]; b -= b.mean()
    out = np.zeros(L); out[:N] = b
    for i in range(N, L, N):   # une période à la fois : moyenne de la précédente, un peu plus faible
        p = out[i - N:i]; q = .996 * .5 * (p + np.r_[out[i - N - 1] if i > N else p[-1], p[:-1]]); out[i:i + N] = q[:L - i]
    out[-600:] *= np.linspace(1, 0, 600)
    return out / np.abs(out).max()

def synthe(n, d, ext=5):
    t = temps(d); f = midi(n)
    s = sum(np.sin(2 * np.pi * f * k * (1 + e) * t) / k * np.exp(-t * (ext + k * 1.2)) for k in range(1, 9) for e in (-.0025, .0025))
    s *= np.minimum(1, t / .003); s[-400:] *= np.linspace(1, 0, 400)
    return s / 2
def dum(d=.3): t = temps(d); return np.sin(2 * np.pi * np.cumsum(62 + 90 * np.exp(-t * 45)) / SR) * np.exp(-t * 13)
def tak(d=.1, v=55): t = temps(d); b = RNG.normal(size=len(t)); b = b - np.convolve(b, np.ones(6) / 6, 'same'); return (b * .5 + .6 * np.sin(2 * np.pi * 900 * t)) * np.exp(-t * v)
def shaker(d=.06): t = temps(d); b = np.diff(RNG.normal(size=len(t) + 1)); return b * np.exp(-t * 70) * .4

def boucle(duree, evenements):
    n = int(SR * duree); out = np.zeros(n)
    for debut, s, vol in evenements:
        idx = (int(SR * debut) + np.arange(len(s))) % n   # ce qui dépasse revient au début
        np.add.at(out, idx, s * vol)
    return out

def aube():       # douce, piano et cloches qui montent
    T = .29; ev = []
    for m, acc in enumerate([(60, 64, 67, 71), (57, 60, 64, 67), (53, 57, 60, 64), (55, 59, 62, 67)]):
        b = m * 8 * T
        ev += [(b, note(acc[0] - 12, 2.4, PIANO), .7)]
        ev += [(b + i * T, note(acc[k] + (12 if i > 3 else 0), 1.5, PIANO), .55) for i, k in enumerate([0, 1, 2, 3, 1, 2, 3, 2])]
    for i, (p, n) in enumerate([(0, 79), (3, 76), (6, 74), (8, 76), (11, 72), (14, 74), (16, 77), (19, 76), (22, 72), (24, 74), (27, 79), (30, 83)]): ev.append((p * T, note(n + 12, 1.8, CLOCHE), .38))
    return boucle(32 * T, ev)
def soleil():     # joyeuse, marimba qui danse
    T = .135; ev = []; mel = [72, 0, 76, 79, 0, 76, 81, 79, 0, 76, 0, 74, 76, 0, 72, 0, 74, 0, 77, 81, 0, 77, 84, 81, 0, 79, 0, 77, 79, 0, 74, 0]
    for tour in range(2):
        for i, n in enumerate(mel):
            if n: ev.append(((i + 32 * tour) * T, note(n + (12 if tour and i % 8 == 6 else 0), .8, MARIMBA), .9))
        for i, n in enumerate([48, 55, 53, 55] if not tour else [45, 52, 53, 55]):
            for k in (0, 3, 6): ev.append(((i * 8 + k + 32 * tour) * T, note(n, .5, BASSE), .6))
        ev += [((i + 32 * tour) * T, shaker(), .5 if i % 4 == 2 else .22) for i in range(32)]
    return boucle(64 * T, ev)
def medina():     # orientale : oud et darbouka, gamme hijaz sur ré
    T = .15; ev = []
    mel = [(0, 62), (2, 63), (3, 66), (4, 67), (6, 69), (8, 70), (9, 69), (10, 67), (11, 66), (12, 67), (14, 66), (16, 69), (18, 70), (19, 72), (20, 74), (22, 72), (23, 70), (24, 69), (26, 67), (27, 66), (28, 63), (29, 66), (30, 62)]
    for tour in range(2):
        for p, n in mel:
            ev.append(((p + 32 * tour) * T, corde(n, 1.3), .85))
            if tour: ev.append(((p + 32 * tour) * T, corde(n + 12, .9, .8), .35))
        for m in range(4):   # rythme maqsoum : dum tak . tak dum . tak .
            b = (m * 8 + 32 * tour) * T
            ev += [(b, dum(), 1.1), (b + T, tak(), .5), (b + 3 * T, tak(), .55), (b + 4 * T, dum(), 1.0), (b + 6 * T, tak(), .6), (b + 7 * T, tak(.06, 90), .22)]
            ev.append((b, corde(38 if m % 2 == 0 else 45, 1.2), .5))
    return boucle(64 * T, ev)
def neon():       # moderne, synthé rapide
    T = .115; ev = []
    for m, acc in enumerate([(57, 60, 64, 69), (53, 57, 60, 65), (60, 64, 67, 72), (55, 59, 62, 67)]):
        b = m * 16 * T
        ev += [(b + i * T, synthe(acc[k] + 12, .5), .5 if i % 4 else .75) for i, k in enumerate([0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 3, 2, 1])]
        ev += [(b + k * T, dum(), 1.1) for k in (0, 4, 8, 12)] + [(b + k * T, tak(.08, 60), .35) for k in (4, 12)] + [(b + k * T, shaker(), .3) for k in range(2, 16, 4)]
        ev += [(b + k * T, synthe(acc[0] - 12, .4, 7), .7) for k in (0, 3, 6, 10)]
    return boucle(64 * T, ev)
def retro():      # le vieux téléphone à cloche : dring dring
    def dring(d):
        t = temps(d); s = sum(a * np.sin(2 * np.pi * f * t) for f, a in ((1180, 1), (1490, .8), (2960, .35), (3720, .2)))
        s *= .55 + .45 * np.sign(np.sin(2 * np.pi * 21 * t)) * np.exp(-((t * 21 * 2) % 1) * 1.2)
        e = np.minimum(1, t / .01) * np.where(t < d - .35, 1, np.exp(-(t - d + .35) * 11)); return s * e
    return boucle(4.2, [(0, dring(.85), .8), (.75, dring(1.25), .8)])
def alerte():     # pressante, impossible à rater
    ev = []
    for m in range(4):
        b = m * 1.1
        ev += [(b + i * .13, synthe(n, .22, 3), 1) for i, n in enumerate([84, 88, 84, 88])]
        ev += [(b + .62, synthe(91, .35, 3), .9), (b, dum(), .9), (b + .52, dum(), .7)]
    return boucle(4.4, ev)

SONNERIES = {'aube': (aube, .5), 'soleil': (soleil, .55), 'medina': (medina, .55), 'neon': (neon, .6), 'retro': (retro, .6), 'alerte': (alerte, .6)}
for nom, (faire, cible) in SONNERIES.items():
    x = faire(); x /= np.abs(x).max()
    # Assez fort pour réveiller : on monte le niveau moyen, et on arrondit les crêtes
    g = 1.0
    for _ in range(30):
        y = np.tanh(g * x); rms = np.sqrt((y ** 2).mean())
        g *= (.24 * cible / .55) / rms
    y = np.tanh(g * x); y *= .93 / max(.93, np.abs(y).max())
    with tempfile.NamedTemporaryFile(suffix='.wav') as f:
        with wave.open(f.name, 'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y * 32767).astype('<i2').tobytes())
        s = f'{ICI}/src/sons/sonnerie_{nom}.ogg'
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f.name, '-c:a', 'libvorbis', '-q:a', '5', s], check=True)
    shutil.copy(s, f'{ICI}/android/app/src/main/res/raw/sonnerie_{nom}.ogg')
    saut = abs(y[0] - y[-1]); print(f'{nom:8s} {len(y) / SR:5.2f} s  moyenne {20 * np.log10(np.sqrt((y ** 2).mean())):6.1f} dB  crête {np.abs(y).max():.2f}  raccord {saut:.3f}  {os.path.getsize(s) // 1024} Ko')
