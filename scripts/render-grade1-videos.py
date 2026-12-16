#!/usr/bin/env python3
"""Render self-hosted MP4 mini-lessons. Requires FFmpeg, Noto CJK, Pillow,
numpy, scipy and pyopenjtalk-plus. Use --one CHAPTER/TOPIC for a trial run."""
import argparse, concurrent.futures, json, math, pathlib, subprocess, tempfile, wave
from PIL import Image, ImageDraw, ImageFont
import numpy as np
from scipy import stats

ROOT = pathlib.Path(__file__).resolve().parents[1]
FONTDIR = pathlib.Path('/usr/share/fonts/opentype/noto')
W,H = 480,384
PAPER,INK,MUTED,TEAL,LINE,PALE = '#fbf8ef','#162638','#435667','#00685f','#cad8d8','#e3f1ec'
FR = 12

def font(size,bold=False):
    return ImageFont.truetype(str(FONTDIR / ('NotoSansCJK-Bold.ttc' if bold else 'NotoSansCJK-Regular.ttc')),size)
def wrap(draw, s, f, width):
    result=[]
    for para in s.splitlines():
        line=''
        for c in para:
            if line and draw.textlength(line+c,font=f)>width:
                result.append(line)
                line=''
            line+=c
        result.append(line)
    return result

# Same parameters as the examples spoken in the chapter. No generic/fake data.
PLOTS = {
 'uniform-discrete':(stats.randint(1,7),1,6,3), 'bernoulli':(stats.bernoulli(.3),0,1,0),
 'binomial-guide':(stats.binom(3,.5),0,3,1), 'hypergeometric':(stats.hypergeom(5,2,2),0,2,0),
 'geometric-guide':(stats.geom(.5),1,7,2), 'poisson-guide':(stats.poisson(2),0,8,1),
 'negative-binomial':(stats.nbinom(2,.5,loc=2),2,10,3), 'uniform':(stats.uniform(0,4),-.3,4.3,1),
 'normal':(stats.norm(10,2),3,17,12), 'exponential':(stats.expon(),0,5,1),
 'gamma-guide':(stats.gamma(2),0,6,1), 'beta':(stats.beta(2,1),0,1,.5),
 'cauchy':(stats.cauchy(),-5,5,1), 'lognormal':(stats.lognorm(1),0,5,1),
 'weibull':(stats.weibull_min(2,scale=2),0,5,1), 'logistic':(stats.logistic(),-5,5,math.log(3)),
 'chi-square':(stats.chi2(2),0,8,2), 'student':(stats.t(1),-5,5,1), 'fisher-f':(stats.f(2,2),0,6,1),
}

def diagram(draw, key, scene):
    if key not in PLOTS:
        if key=='mvn':
            draw.rectangle((178,227,266,293),fill=PALE)
            for r in (18,34,50): draw.ellipse((266-r,227-r,266+r,227+r),outline=TEAL,width=2)
            draw.line((172,227,344,227),fill=MUTED); draw.line((266,177,266,294),fill=MUTED)
            draw.text((30,222),'X₁ ≤ 0\nX₂ ≤ 0',font=font(18),fill=INK)
            draw.text((30,267),'左下の領域',font=font(14),fill=TEAL)
            return True
        if key=='multinomial':
            for i,a in enumerate('赤青緑'):
                for j,b in enumerate('赤青緑'):
                    x,y=182+j*63,175+i*36
                    allowed=(i,j) not in ((0,0),(1,1))
                    draw.rounded_rectangle((x,y,x+59,y+30),4,fill=PALE if allowed else '#f3dfd9')
                    draw.text((x+10,y+5),a+b,font=font(13,True),fill=INK)
            draw.text((30,210),'2回の記録',font=font(18,True),fill=INK)
            draw.text((30,239),'赤赤・青青を除く',font=font(14),fill=TEAL)
            return True
        return False
    dist,lo,hi,cut=PLOTS[key]
    l,r,y0,dh=98,442,282,103
    discrete=hasattr(dist,'pmf')
    xs=np.arange(lo,hi+1) if discrete else np.linspace(lo,hi,200)
    vals=dist.pmf(xs) if discrete else dist.pdf(xs)
    is_cdf=scene>=1
    if is_cdf: vals=dist.cdf(xs)
    peak=1 if is_cdf else max(float(max(vals)),1e-8)
    a,b=lo-(.5 if discrete else 0),hi+(.5 if discrete else 0)
    X=lambda x:l+(r-l)*(x-a)/(b-a)
    Y=lambda y:y0-dh*y/peak
    draw.line((l,y0,r,y0),fill=MUTED,width=1)
    draw.line((l,y0,l,y0-dh-3),fill=MUTED,width=1)
    if discrete and not is_cdf:
        bw=min(25,(r-l)/len(xs)*.65)
        for k,v in zip(xs,vals):
            if v>0: draw.rectangle((X(k)-bw/2,min(Y(v),y0-1),X(k)+bw/2,y0-1), fill=TEAL if k<=cut else LINE)
    elif discrete:
        x=a
        for k,v in zip(xs,vals):
            y=Y(float(dist.cdf(k-1)))
            draw.line((X(x),y,X(k),y,X(k),Y(v)),fill=TEAL,width=2)
            x=k
        draw.line((X(x),Y(vals[-1]),r,Y(vals[-1])),fill=TEAL,width=2)
    else:
        pts=[(X(x),Y(y)) for x,y in zip(xs,vals)]
        if not is_cdf:
            fill_points=[q for q,x in zip(pts,xs) if x<=cut]
            if fill_points: draw.polygon([(l,y0)]+fill_points+[(X(cut),y0)],fill=PALE)
        draw.line(pts,fill=TEAL,width=3)
    draw.line((X(cut),y0,X(cut),y0-dh),fill='#a67c4d',width=1)
    draw.text((16,185),'累積' if is_cdf else ('質量' if discrete else '密度'),font=font(15,True),fill=TEAL)
    draw.text((78,y0-dh-11),'1' if is_cdf else '',font=font(13),fill=MUTED)
    draw.text((X(cut),285),f'x={cut:.2g}',anchor='mt',font=font(13),fill=INK)
    if is_cdf:
        xc,yc=X(cut),Y(float(dist.cdf(cut)))
        draw.ellipse((xc-4,yc-4,xc+4,yc+4),fill='#a05a12')
        draw.text((20,218),f'{dist.cdf(cut):.3f}',font=font(14),fill=INK)
    return True

def picture(chapter,title,key,scenes,i,dest):
    im=Image.new('RGB',(W,H),PAPER); d=ImageDraw.Draw(im)
    d.rectangle((0,0,W,8),fill=TEAL)
    d.text((25,25),chapter,font=font(14,True),fill=TEAL)
    title_lines=wrap(d,title,font(23,True),430)
    if len(title_lines)>2: title_lines=wrap(d,title,font(19,True),430)
    for n,t in enumerate(title_lines): d.text((25,50+28*n),t,font=font(23 if len(title_lines)<3 else 19,True),fill=INK)
    d.line((25,113,455,113),fill=LINE,width=1)
    plotted=diagram(d,key,i)
    if plotted:
        sf=font(17,True)
        lines=wrap(d,scenes[i][0],sf,430)
        for j,line in enumerate(lines): d.text((25,121+j*21),line,font=sf,fill=INK)
    else:
        # Reading order is persistent; visually isolate the part being spoken.
        for j,s in enumerate(scenes):
            y=125+j*63
            d.rounded_rectangle((24,y,456,y+57),7,fill=(PALE if i==j else PAPER),outline=(TEAL if i==j else LINE),width=2 if i==j else 1)
            d.text((34,y+7),str(j+1).zfill(2),font=font(15,True),fill=TEAL)
            sf=font(15 if len(s[0])>57 else 17,True)
            lines=wrap(d,s[0],sf,371)
            if len(lines)>2 and len(s[0])<85: sf=font(14,True); lines=wrap(d,s[0],sf,371)
            step=16 if len(lines)>2 else 20
            sy=y+max(1,(53-len(lines)*step)//2)
            for n,t in enumerate(lines): d.text((69,sy+n*step),t,font=sf,fill=INK if i==j else MUTED)
    for j in range(3): d.rounded_rectangle((25+j*145,327,164+j*145,332),2,fill=TEAL if j<=i else LINE)
    im.save(dest)

def run(*cmd):
    subprocess.run(cmd,check=True,stderr=subprocess.PIPE)
def render(item):
    import pyopenjtalk
    dest=ROOT/item['path']
    if dest.is_file() and not ARGS.force: return dest
    dest.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory() as td:
        td=pathlib.Path(td)
        for i,(screen,narr) in enumerate(item['scenes']):
            picture(item['chapter'],item['title'],item['id'],item['scenes'],i,td/f'{i}.png')
            wave_data,sr=pyopenjtalk.tts(narr,speed=1.01)
            # Normalize per scene, with brief quiet lead-in/out to separate ideas.
            amp=float(np.abs(wave_data).max())
            snd=np.pad(np.int16(wave_data*(20500/max(1,amp))), (int(sr*.22),int(sr*.36)))
            with wave.open(str(td/f'{i}.wav'),'wb') as out:
                out.setnchannels(1);out.setsampwidth(2);out.setframerate(sr);out.writeframes(snd.tobytes())
            run('ffmpeg','-v','error','-nostdin','-loop','1','-framerate',str(FR),'-i',str(td/f'{i}.png'),'-i',str(td/f'{i}.wav'),
                '-c:v','libx264','-threads','1','-profile:v','main','-pix_fmt','yuv420p','-crf','24','-tune','stillimage',
                '-c:a','aac','-b:a','40k','-ac','1','-ar','24000','-shortest',str(td/f'{i}.mp4'))
        (td/'concat.txt').write_text(''.join(f"file '{i}.mp4'\n" for i in range(len(item['scenes']))))
        run('ffmpeg','-v','error','-nostdin','-f','concat','-safe','0','-i',str(td/'concat.txt'),'-c','copy','-movflags','+faststart',str(td/'all.mp4'))
        dest.write_bytes((td/'all.mp4').read_bytes())
    return dest

if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--one',help='Render only the item with this key')
    ap.add_argument('--prefix',help='Render all media keys starting with this text')
    ap.add_argument('--force',action='store_true');ap.add_argument('--jobs',type=int,default=5)
    ARGS=ap.parse_args()
    items=json.loads((ROOT/'statistics/grade-1/video-scripts.json').read_text())
    items=[i for i in items if (not ARGS.one or i['key']==ARGS.one) and (not ARGS.prefix or i['key'].startswith(ARGS.prefix))]
    assert items, 'No video matched'
    with concurrent.futures.ProcessPoolExecutor(max_workers=ARGS.jobs) as pool:
        for f in concurrent.futures.as_completed([pool.submit(render,item) for item in items]):
            print(f.result().relative_to(ROOT),flush=True)
