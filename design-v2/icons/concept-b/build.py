import sys
from icon_b import *
from PIL import ImageFont
OUTD = sys.argv[1]
GAP, LINE = int(sys.argv[2]), int(sys.argv[3])
CB, SW, TOP, BOT, CT = 290, 104, -255, 275, 136
ACC = {'foil':FOIL,'brand':BRAND,'out':OUT}[sys.argv[4]]
h = GAP//2
def sym(line_len=600):
    return [('rect',INK,-CB,TOP,-h,TOP+CT),('rect',INK,h,TOP,CB,TOP+CT),
            ('rect',INK,-h-SW,TOP+CT,-h,BOT),('rect',INK,h,TOP+CT,h+SW,BOT),
            ('rect',ACC,-LINE//2,-line_len,LINE-LINE//2,line_len)]
icon = full_icon(sym()).convert('RGB'); icon.save(f'{OUTD}/icon.png')
FS = 0.72
fg = draw_symbol(sym(600/FS), 1024, FS); fg.save(f'{OUTD}/android-icon-foreground.png')
bg = Image.new('RGB',(1024,1024),INK_BG); bg.save(f'{OUTD}/android-icon-background.png')
mono = draw_symbol(sym(600/FS), 1024, FS, mono=(255,255,255)); mono.save(f'{OUTD}/android-icon-monochrome.png')
# preview
vis = adaptive_visible(bg.convert('RGBA'), fg)
P = Image.new('RGBA',(1500,1180),(30,30,36,255)); d = ImageDraw.Draw(P)
try: f = ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf',20)
except: f=None
P.alpha_composite(icon.convert('RGBA').resize((512,512),Image.LANCZOS),(30,50)); d.text((30,18),'icon.png 512 / 192 / 96 / 48',fill=(200,200,210),font=f)
x=570
for s in (192,96,48):
    P.alpha_composite(icon.convert('RGBA').resize((s,s),Image.LANCZOS),(x,50)); x+=s+24
d.text((570,270),'raw foreground / monochrome (on grey)',fill=(200,200,210),font=f)
chk = Image.new('RGBA',(1024,1024),(90,90,100,255)); c2=chk.copy(); chk.alpha_composite(fg); c2.alpha_composite(mono)
P.alpha_composite(chk.resize((200,200)),(570,300)); P.alpha_composite(c2.resize((200,200)),(790,300))
# safe zone overlay
ov = chk.resize((200,200)).copy(); od=ImageDraw.Draw(ov); r=200*0.33; od.ellipse([100-r,100-r,100+r,100+r],outline=(255,0,0,255),width=2)
P.alpha_composite(ov,(1010,300)); d.text((1010,505),'66% safe circle',fill=(200,200,210),font=f)
for row,(name,wall,tc) in enumerate([('dark wallpaper',(28,36,52,255),(220,220,230)),('light wallpaper',(226,230,236,255),(40,40,50))]):
    y=600+row*290
    d.rectangle([0,y,1500,y+280],fill=wall); d.text((30,y+8),name+': adaptive circle / rounded-square @ 192, 96, 48',fill=tc,font=f)
    x=30
    for shp in ('circle','rounded'):
        for s in (192,96,48):
            P.alpha_composite(mask(vis,shp,s),(x,y+50)); x+=s+28
        x+=40
P.convert('RGB').save(f'{OUTD}/preview.png')
