"""Render the phone frames from record-share-rehearsal.mjs. Pass the capture directory and the Kokoro v1.0 model directory."""
from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import subprocess,json,math,wave,sys
from concurrent.futures import ThreadPoolExecutor
if len(sys.argv) != 3:
    raise SystemExit("Usage: render-share-rehearsal.py CAPTURE_DIR KOKORO_MODEL_DIR")
P = Path(sys.argv[1]).resolve()
model_dir = Path(sys.argv[2]).resolve()
voice_name = "af_heart"
# "tap" stages show the filmed destination after the instruction and a short pause.
stages=[
 ('calendar','date','tap','Open the rehearsal','In Calendar, tap the date of your rehearsal.'),
 ('drawer','more','tap','Open the event menu','On the rehearsal card, tap the three dots beside the event.'),
 ('menu','share','tap','Open sharing options','Tap Share rehearsal.'),
 ('sheet','one','look','Check the rehearsal','Check the name, date, time, and place. This is the rehearsal you are about to share.'),
 ('sheet','chat','look','Tell the whole band','Band chat posts the rehearsal details directly to everyone in your band chat.'),
 ('sheet','text','look','Send a short message','Text message prepares a short summary. Choose your messaging app and a recipient on your phone.'),
 ('sheet','email','look','Send the full details','Email prepares a longer version. Choose your email app, then review the message before sending.'),
 ('sheet','ics','look','Give someone a calendar copy','Share calendar file gives someone a copy they can open in their own calendar.'),
 ('sheet','icsdl','look','Keep a calendar copy','Download calendar file saves a copy on your phone. Open the file to add the rehearsal. Later changes will not update it.'),
 ('sheet','member','tap','Message one bandmate','To send the details privately, tap A bandmate.'),
 ('members','dana','look','Choose the recipient','The names appear below the buttons. Tapping Dana would send the rehearsal to Dana. You can close the sheet to leave without sending.'),
]
narration = P / "narration"
script = P / "sharing-script.json"
script.write_text(json.dumps({"lines": [
    {"id": str(i), "text": stage[-1]} for i, stage in enumerate(stages)
]}))
subprocess.run([
    sys.executable, str(Path(__file__).with_name("narrate.py")),
    str(script), str(model_dir), str(narration), voice_name
], check=True)
F='/usr/share/fonts/truetype/dejavu/'
FONT=lambda f,n: ImageFont.truetype(F+f,n)
title=FONT('DejaVuSans-Bold.ttf',32); body=FONT('DejaVuSans.ttf',30)
boxes=json.loads((P/'boxes.json').read_text())
def ff(*args):
 subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y',*map(str,args)],check=True)
def stamp(n):
 ms=round(n*1000);return f'{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02}.{ms%1000:03}'
def run(item):
 i,(screen,key,action,label,words)=item
 wav=narration / voice_name / f'{i}.wav'
 with wave.open(str(wav)) as w: voice=w.getnframes()/w.getframerate()
 # A new screen holds 2 s before anything moves on; the ring stays on a tap target at least 1.8 s (longer while the
 # line names it), and the tap shows for 0.6 s before the screen it opens.
 lead = 2.0 if i and screen != stages[i-1][0] else 0.5 if i == 0 else 0.2
 click = lead + max(voice + 0.2, 1.8)
 end = math.ceil((click + (0.6 if action == 'tap' else 0.3)) * 15) / 15
 im=Image.open(P/(screen+'.png')).convert('RGB').resize((720,1346),Image.Resampling.LANCZOS)
 base=Image.new('RGB',(720,1586),'#101c31');base.paste(im)
 d=ImageDraw.Draw(base);d.rectangle((0,1346,720,1350),fill='#69dfd3');d.text((28,1372),label,font=title,fill='#7ce5d9')
 row='';ls=[]
 for word in words.split():
  nxt=(row+' '+word).strip()
  if row and d.textlength(nxt,font=body)>664:ls.append(row);row=word
  else:row=nxt
 ls.append(row)
 for j,line in enumerate(ls):d.text((28,1424+j*37),line,font=body,fill='white')
 assert 1424+(len(ls)-1)*37+35<1586,(label,ls)
 b=boxes[key];x,y,w,h=[v*720/412 for v in [b['x'],b['y'],b['width'],b['height']]]
 rect=(max(4,x-4),max(3,y-4),min(716,x+w+4),min(1342,y+h+4))
 names=[]
 for step in range(3):
  frame=base.copy();q=ImageDraw.Draw(frame)
  if step:
   q.rounded_rectangle(rect,12,outline='#101927',width=10); q.rounded_rectangle(rect,12,outline='#7bfff0',width=5)
   # Short pointer outside the label, with contrast on both light and dark surfaces.
   cx=min(690,max(30,x+w*.65)); cy=y-5
   q.polygon([(cx,cy),(cx-14,cy-27),(cx+14,cy-27)],fill='#7bfff0',outline='#101927',width=3)
   if step==2 and action=='tap':
    tx=x+w*.75;ty=y+h*.65;q.ellipse((tx-16,ty-16,tx+16,ty+16),outline='#fff',width=5);q.ellipse((tx-8,ty-8,tx+8,ty+8),fill='#10736e')
  f=P/f'{i}-{step}.png';frame.save(f);names.append(f)
 manifest=P/f'{i}.ffconcat';manifest.write_text(''.join(f"file '{f}'\nduration {t:.5f}\n" for f,t in zip(names,[lead,click-lead,end-click]))+f"file '{names[-1]}'\n")
 ff('-f','concat','-safe','0','-i',manifest,'-i',wav,'-af',f'adelay={round(lead*1000)},apad','-vf','fps=15,format=yuv420p','-t',end,'-c:v','libx264','-preset','veryfast','-threads','2','-crf','21','-c:a','aac','-b:a','96k',P/f'chapter-{i}.mp4')
 return end
with ThreadPoolExecutor(max_workers=3) as ex: times=list(ex.map(run,enumerate(stages)))
lst=P/'parts';lst.write_text(''.join(f"file 'chapter-{i}.mp4'\n" for i in range(len(stages))))
out=P/'share-rehearsal-options.mp4';ff('-f','concat','-safe','0','-i',lst,'-c:v','copy','-af','loudnorm=I=-16:TP=-1.7:LRA=11,aresample=44100','-c:a','aac','-b:a','128k','-movflags','+faststart',out)
t=0; captions=['WEBVTT','']
for (i,st),duration in zip(enumerate(stages),times):
 captions += [f'{stamp(t)} --> {stamp(t+duration-.06)}',st[-1],''];t+=duration
(P/'share-rehearsal-options.vtt').write_text('\n'.join(captions))
print(round(t,1),out)
