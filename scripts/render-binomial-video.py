#!/usr/bin/env python3
"""Render the chapter's captioned Japanese 2D explainer. Requires Pillow, FFmpeg, Noto Sans CJK and pyopenjtalk-plus."""
import argparse
from functools import lru_cache
from math import comb, erf, exp, factorial, sqrt
from pathlib import Path
import subprocess
import tempfile
from PIL import Image, ImageDraw, ImageFont

W, H, FPS, DUR = 720, 864, 20, 70
BG, PANEL, AXIS = '#081825', '#102739', '#45627a'
WHITE, SOFT, MINT, GOLD = '#f2f8ff', '#b6cbd9', '#60dfca', '#ffd990'
MUTED, GRID = '#63849d', '#315064'

def binom(n,p,k):
    return comb(n,k)*p**k*(1-p)**(n-k) if 0<=k<=n else 0.0

def norm_bin(n,p,k):
    mu, sd = n*p,sqrt(n*p*(1-p))
    return (erf((k+.5-mu)/(sqrt(2)*sd))-erf((k-.5-mu)/(sqrt(2)*sd)))/2

def poisson(lam,k):
    return exp(-lam)*lam**k/factorial(k) if k>=0 else 0.0

def stages(t):
    if t<6: return ('intro',)
    if t<12: return ('coin',1)
    if t<19: return ('coin',2)
    if t<30: return ('normal',20, int(t>=25))
    if t<39: return ('normal',min(80,20+2*int((t-30)*10)),2)
    if t<49: return ('poisson',6,0)
    if t<58: return ('poisson',min(60,6+int((t-49)*16)),1)
    if t<63: return ('poisson',60,2)
    return ('recap',int(t>=67.5))

class Renderer:
    def __init__(self,fontdir):
        self.fontdir=fontdir
        self.d=None

    @lru_cache(maxsize=48)
    def font(self,sz,weight='Regular'):
        return ImageFont.truetype(str(self.fontdir/f'NotoSansCJK-{weight}.ttc'),sz,index=0)

    def text(self,x,y,msg,size=28,color=WHITE,bold=False, anchor='lt'):
        f=self.font(size,'Bold' if bold else 'Regular')
        l,t,r,b=self.d.textbbox((x,y),msg,font=f,anchor=anchor)
        if not(9<=l and r<=W-9 and 0<=t and b<=H):
            raise ValueError(f'out of frame {(l,t,r,b)}: {msg}')
        self.d.text((x,y),msg,font=f,fill=color,anchor=anchor)

    def card(self,b,fill=PANEL,outline=GRID):
        self.d.rounded_rectangle(b,radius=18,fill=fill,outline=outline,width=2)

    def heading(self,step,title,sub):
        self.text(40,38,'統計検定1級  /  確率・分布と近似',25,SOFT,True)
        self.d.line((40,84,680,84),fill=AXIS,width=2)
        self.text(42,108,step,27,MINT,True)
        self.text(40,153,title,48,WHITE,True)
        self.text(42,221,sub,27,SOFT)

    def lines(self,y,arr):
        for i,(txt,color,bold) in enumerate(arr):
            self.text(42,y+42*i,txt,28,color,bold)

    def math_line(self,y,parts,color=WHITE,bold=False):
        x=42
        for value,power in parts:
            size=19 if power else 28
            self.text(x,y-4 if power else y,value,size,color,bold)
            x+=self.font(size,'Bold' if bold else 'Regular').getlength(value)

    def legend(self,y,caption,compare=None):
        self.d.rounded_rectangle((43,y+2,62,y+22),radius=2,fill=MINT)
        self.text(72,y,caption,24,SOFT)
        if compare:
            x=343
            self.d.ellipse((x,y+5,x+14,y+19),fill=BG,outline=GOLD,width=3)
            self.text(x+24,y,compare,24,SOFT)

    def plot(self, ks, vals, comp=None, highlight=None, ymax=.30, xtick=None, center=None):
        self.card((38,276,682,594))
        self.text(53,293,'確率',23,SOFT)
        l,r,t,b=102,666,330,532
        step=(r-l)/len(ks)
        pos=lambda i:l+(i+.5)*step
        yy=lambda v:b-(b-t)*v/ymax
        for j in range(4):
            v=ymax*j/3.0
            y=yy(v)
            self.d.line((l,y,r,y),fill=AXIS if j==0 else GRID,width=2 if j==0 else 1)
            self.text(91,y,f'{v:.2f}',18,SOFT,anchor='rm')
        if center is not None:
            x=pos(ks.index(center))
            for y in range(t,b-5,16):
                self.d.line((x,y,x,y+6), fill=AXIS,width=2)
        for i,(k,v) in enumerate(zip(ks,vals)):
            x=pos(i); col=highlight(k) if highlight else MINT
            if yy(v)<=b-1:
                self.d.rounded_rectangle((x-step*.34,yy(v),x+step*.34,b-1),radius=2,fill=col)
            if not xtick or k in xtick:
                self.text(x,b+13,str(k),21,WHITE if highlight and k==3 else SOFT,anchor='mt')
        if comp:
            for i,p in enumerate(comp):
                if yy(p)>b-1: continue
                x,y=pos(i),yy(p)
                self.d.ellipse((x-6,y-6,x+6,y+6),fill=PANEL,outline=GOLD,width=3)
        self.text(r-2,565,'表の回数 k',21,SOFT,anchor='rt')

    def intro(self,caption=True):
        self.heading('動画でつかむ  /  70秒','二項分布、どっちに近づく？','表の数え方と、二つの近似の違い。')
        for y,letter,title,one,two in [
            (298,'01','正規に近づく','表の確率 p を固定する。','試行回数 n を増やす。'),
            (502,'02','ポアソンに近づく','平均 np を固定する。','n を増やし、p を小さくする。')]:
            self.card((40,y,680,y+172))
            self.text(60,y+28,letter,30,MINT,True)
            self.text(132,y+22,title,38,WHITE,True)
            self.text(132,y+78,one,27,SOFT)
            self.text(132,y+119,two,27,SOFT)
        if caption:
            self.lines(711,[('同じ「回数を増やす」でも、',WHITE,False),('何を固定したかで、行き先が変わる。',GOLD,True)])

    def coin(self,level):
        self.heading('導入  /  何を数える？','棒1本と、棒の合計','独立に8回。毎回、表の確率は 1/2。')
        color=lambda k:(GOLD if k==3 else MINT if k<3 and level==2 else MUTED)
        ks=list(range(9))
        self.plot(ks,[binom(8,.5,k) for k in ks],highlight=color)
        if level==1:
            self.lines(625,[('X は8回のうち表が出た回数。',SOFT,False),('「ちょうど3回」は金色の棒1本。',GOLD,True),
                            ('P(X = 3) = 56 / 256 ≈ 0.219',WHITE,True)])
        else:
            self.lines(625,[('「3回以下」なら 0〜3 の4本を足す。',MINT,True),
                            ('P(X ≤ 3) = (1 + 8 + 28 + 56) / 256',WHITE,True),
                            ('= 93 / 256 ≈ 0.363',WHITE,True)])

    def normal(self,n,mode):
        title='表の確率を固定する'
        sd=sqrt(n/4); mu=n//2
        self.heading('01  /  正規近似',title,f'n = {n} 回   p = 0.50   平均 = {mu}   σ ≈ {sd:.2f}')
        ks=list(range(mu-12,mu+13))
        self.plot(ks,[binom(n,.5,k) for k in ks],
                  [norm_bin(n,.5,k) for k in ks] if mode else None,
                  xtick={mu-8,mu-4,mu,mu+4,mu+8},center=mu)
        self.legend(616,'二項分布の棒','正規分布の区間面積' if mode else None)
        if mode==0:
            arr=[('p を 0.50 のまま、n だけ増やします。',GOLD,True),
                 ('中心の前後に、どんな形が見える？',WHITE,False)]
        elif mode==1:
            arr=[('回数が k の棒を、正規分布の面積で近似。',WHITE,False),
                 ('面積の範囲： k − 0.5 から k ＋ 0.5',GOLD,True),
                 ('密度の高さではなく、面積と比べます。',SOFT,False)]
        else:
            arr=[('回数を増やすと平均のまわりに広がる。',WHITE,False),
                 ('棒の高さと金色の丸の重なりを見よう。',GOLD,True),
                 ('金色の丸は、各回数を囲む1回幅の確率。',SOFT,False)]
        self.lines(671,arr)

    def pois(self,n,mode):
        p=3/n
        p_text=f'p = {p:.3f}' if abs(p-round(p,3))<1e-12 else f'p = 3/{n} ≈ {p:.3f}'
        self.heading('02  /  ポアソン近似','平均3回を固定する',f'n = {n} 回   {p_text}   np = 3')
        ks=list(range(11))
        self.plot(ks,[binom(n,p,k) for k in ks],[poisson(3,k) for k in ks],xtick=set(ks))
        self.legend(616,'二項分布の棒','ポアソン分布の確率')
        if mode==0:
            arr=[('n が増える分、p を小さくします。',GOLD,True),
                 ('平均は同じでも、0回の確率はどうなる？',WHITE,False)]
            self.lines(671,arr)
        elif mode==1:
            self.lines(671,[('棒と丸が近づいていきます。',GOLD,True)])
            self.math_line(713,[('0回の棒：(1 − p)',False),('n',True),(f' ≈ {binom(n,p,0):.4f}',False)])
            self.math_line(755,[('丸： e',False),('−3',True),(' ≈ 0.0498',False)],SOFT)
        else:
            self.math_line(671,[('0回の棒：(1 − 0.05)',False),('60',True),(' ≈ 0.0461',False)],WHITE,True)
            self.math_line(713,[('ポアソン分布では e',False),('−3',True),(' ≈ 0.0498。',False)],GOLD,True)
            self.lines(755,[('平均3回のまま、まれな成功を数える。',SOFT,False)])

    def recap(self,answer):
        self.heading('まとめ  /  何を固定する？','条件を見て選ぶ','どちらも n を増やす。違いは p。')
        for y,title,l1,l2 in [
            (294,'正規近似','p は 0 と 1 の間で固定。','回数を平均と標準偏差で標準化。'),
            (499,'ポアソン近似','p は小さくなり、np は一定。','回数そのものの分布を比べる。')]:
            self.card((40,y,680,y+173))
            self.text(62,y+22,title,37,MINT,True)
            self.text(62,y+83,l1,29,WHITE)
            self.text(62,y+126,l2,26,SOFT)
        self.lines(708,[('p = 0.50 のまま100回 → 正規' if answer else 'p = 0.50 のまま100回なら？',WHITE,False),
                         ('p = 0.03 で平均3回 → ポアソン' if answer else 'p = 0.03 にして平均3回なら？',GOLD,True)])

    def frame(self,s):
        im=Image.new('RGB',(W,H),BG)
        self.d=ImageDraw.Draw(im)
        if s[0] in ('intro','poster'): self.intro(s[0]=='intro')
        elif s[0]=='coin': self.coin(*s[1:])
        elif s[0]=='normal': self.normal(*s[1:])
        elif s[0]=='poisson': self.pois(*s[1:])
        else: self.recap(s[1])
        return im


# These time windows follow the chart transitions in stages().
NARRATION = (
    (0.25, 5.85, 'コインを投げる回数を増やすと、二項分布は何に近づくでしょう。'),
    (6.20, 11.85, '公平なコインを八回。表がちょうど三回なら、三の棒だけを見ます。'),
    (12.20, 18.85, '三回以下なら、ゼロ回から三回までの四本を足します。'),
    (19.25, 29.80, 'まず、表の確率を二分の一に固定します。正規近似では、整数一つの確率を、その整数の前後に、ゼロ点五ずつ取った区間の面積で表します。'),
    (30.25, 38.80, '二十回から八十回に増やすと、平均は十から四十に移り、棒と丸が近づきます。'),
    (39.25, 48.80, '次は、表の平均回数を三に固定します。回数を増やすほど、一回あたりの表の確率は小さくなります。'),
    (49.20, 57.80, '六十回では表の確率はゼロ点ゼロ五。棒は、平均三のポアソン分布に近づきます。'),
    (58.10, 62.80, '表がゼロ回の確率は、およそゼロ点ゼロ五に近づきます。'),
    (63.20, 69.80, '表の確率が一定なら、正規近似。平均回数を一定にして確率を下げるなら、ポアソン近似です。'),
)

def timecode(seconds):
    minutes, milliseconds = divmod(round(seconds * 1000), 60000)
    return f'00:{minutes:02}:{milliseconds // 1000:02}.{milliseconds % 1000:03}'

def render_narration(wav_path, captions):
    import numpy as np
    import pyopenjtalk
    import wave

    rate = 48000
    pcm = np.zeros(DUR * rate, dtype='<i2')
    cues = []
    for start, limit, words in NARRATION:
        samples, sr = pyopenjtalk.tts(words, speed=1.04)
        if sr != rate:
            raise ValueError(f'Unexpected speech sample rate: {sr}')
        # Keep each spoken sentence within the visuals it describes.
        # Retain the full sentence, including the final mora.
        available = int((limit - start) * rate)
        if len(samples) > available:
            factor = 1.04 * len(samples) / available * 1.045
            if factor > 1.40:
                raise ValueError(f'Speech window too short: {words}')
            samples, sr = pyopenjtalk.tts(words, speed=factor)
        if len(samples) > available:
            raise ValueError(f'Speech overflows its scene: {words}')
        offset = round(start * rate)
        peak = float(np.max(np.abs(samples)))
        if peak < 10:
            raise ValueError(f'Synthesis produced no speech for {words}')
        pcm[offset:offset + len(samples)] = np.rint(samples * (22500.0 / peak)).astype('<i2')
        spoken_end = start + len(samples) / rate
        print(f'{start:.2f}–{spoken_end:.2f} s: {words}', flush=True)
        cues.append(f'{timecode(start)} --> {timecode(spoken_end)}\n{words}\n')
    with wave.open(str(wav_path), 'wb') as output:
        output.setnchannels(1)
        output.setsampwidth(2)
        output.setframerate(rate)
        output.writeframes(pcm.tobytes())
    captions.write_text('WEBVTT\n\n' + '\n'.join(cues), encoding='utf-8')

def main():
    a=argparse.ArgumentParser(description=__doc__)
    a.add_argument('out',type=Path)
    a.add_argument('--fonts',type=Path,default=Path('/usr/share/fonts/opentype/noto'))
    args=a.parse_args()
    out=args.out
    out.mkdir(parents=True,exist_ok=True)
    r=Renderer(args.fonts)
    r.frame(('poster',)).save(out/'binomial-two-limits.jpg',quality=86,optimize=True)
    with tempfile.TemporaryDirectory() as folder:
        speech = Path(folder) / 'narration.wav'
        render_narration(speech, out/'binomial-two-limits.ja.vtt')
        cmd=['ffmpeg','-y','-hide_banner','-loglevel','error','-f','rawvideo','-pixel_format','rgb24',
             '-video_size',f'{W}x{H}','-framerate',str(FPS),'-i','pipe:0',
             '-i',str(speech),'-map','0:v:0','-map','1:a:0','-c:v','libx264',
             '-profile:v','main','-pix_fmt','yuv420p','-preset','medium','-crf','30',
             '-g','140','-c:a','aac','-b:a','32k','-ar','24000','-ac','1',
             '-metadata:s:a:0','language=jpn','-movflags','+faststart',str(out/'binomial-two-limits.mp4')]
        with subprocess.Popen(cmd,stdin=subprocess.PIPE) as enc:
            try:
                label=None
                for i in range(FPS*DUR):
                    state=stages(i/FPS)
                    if state!=label:
                        bits=r.frame(state).tobytes()
                        label=state
                    enc.stdin.write(bits)
            finally:
                enc.stdin.close()
            if enc.wait()!=0: raise SystemExit('ffmpeg could not render a valid video')

if __name__=='__main__':
    main()
