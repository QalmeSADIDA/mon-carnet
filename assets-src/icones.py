# Génère les icônes de l'appli (lancement, notification, écran de démarrage).
import os, glob
from PIL import Image, ImageDraw
VERT=(31,122,92,255); BLANC=(255,255,255,255)
RES='android/app/src/main/res'

def carnet(taille, couleur_fond=None, trait=BLANC, marge=0.25):
    S=taille*4
    im=Image.new('RGBA',(S,S),couleur_fond or (0,0,0,0)); d=ImageDraw.Draw(im)
    m=int(S*marge); x0,y0,x1,y1=m+int(S*0.04),m,S-m,S-m
    w=max(2,int(S*0.045))
    d.rounded_rectangle([x0,y0,x1,y1],radius=int(S*0.06),outline=trait,width=w)
    # reliure
    for k in range(4):
        y=y0+int((y1-y0)*(0.18+0.21*k)); d.line([x0-int(S*0.06),y,x0+int(S*0.05),y],fill=trait,width=w)
    # coche
    cx0=x0+int((x1-x0)*0.24); cy=y0+int((y1-y0)*0.52)
    d.line([(cx0,cy),(cx0+int(S*0.08),cy+int(S*0.08)),(cx0+int(S*0.24),cy-int(S*0.1))],fill=trait,width=int(w*1.4),joint='curve')
    return im.resize((taille,taille),Image.LANCZOS)

dens={'mdpi':1,'hdpi':1.5,'xhdpi':2,'xxhdpi':3,'xxxhdpi':4}
for k,f in dens.items():
    n=int(48*f)
    ic=carnet(n,VERT,marge=0.24)
    mask=Image.new('L',(n*4,n*4),0); ImageDraw.Draw(mask).rounded_rectangle([0,0,n*4-1,n*4-1],radius=n,fill=255)
    ic.putalpha(mask.resize((n,n),Image.LANCZOS)); ic.save(f'{RES}/mipmap-{k}/ic_launcher.png')
    rond=carnet(n,VERT,marge=0.27); mr=Image.new('L',(n*4,n*4),0); ImageDraw.Draw(mr).ellipse([0,0,n*4-1,n*4-1],fill=255); rond.putalpha(mr.resize((n,n),Image.LANCZOS)); rond.save(f'{RES}/mipmap-{k}/ic_launcher_round.png')
    carnet(int(108*f),None,marge=0.33).save(f'{RES}/mipmap-{k}/ic_launcher_foreground.png')
    os.makedirs(f'{RES}/drawable-{k}',exist_ok=True)
    carnet(int(24*f),None,marge=0.12).save(f'{RES}/drawable-{k}/ic_stat_carnet.png')
open(f'{RES}/values/ic_launcher_background.xml','w').write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#1F7A5C</color>\n</resources>\n')
# écrans de démarrage
for f in glob.glob(f'{RES}/drawable*/splash.png'):
    w,h=Image.open(f).size
    im=Image.new('RGBA',(w,h),VERT); s=int(min(w,h)*0.32)
    im.alpha_composite(carnet(s,None,marge=0.1),((w-s)//2,(h-s)//2)); im.convert('RGB').save(f)
print('icônes ok')
