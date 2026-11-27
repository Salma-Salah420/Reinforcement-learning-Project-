from pathlib import Path
import base64
import re
root=Path(__file__).resolve().parents[1]
w=root/'src/story'
out=root
out.mkdir(exist_ok=True)
page=(w/'midan-view.html').read_text(encoding='utf8')
page=page.replace('</style>', '''
.label:before{content:'';display:inline-block;width:13px;height:13px;margin-left:8px;border-radius:50%;background:#aa463b;border:1px solid #544335}
.label.green:before{background:#3b8856}
</style>''')
page=page.replace('--x:68%;--y:26%', '--x:62%;--y:24%').replace('--x:27%;--y:27%', '--x:34%;--y:25%').replace('--x:34%;--y:84%', '--x:39%;--y:85%').replace('--x:83%;--y:80%', '--x:72%;--y:87%')
page=page.replace('<span class="label" style="--x:62%', '<span class="label green" style="--x:62%').replace('<span class="label" style="--x:72%', '<span class="label green" style="--x:72%').replace('<div class="mapfooter">','<span class="label" style="--x:19%;--y:50%">مدخل النيل التاني</span><div class="mapfooter">')
page=page.replace('@RADIOBOX@',(w/'midan-radio.html').read_text(encoding='utf8')).replace('@RADIOJS@',(w/'midan-radio.js').read_text(encoding='utf8')).replace('</style>',(w/'midan-radio.css').read_text(encoding='utf8')+'</style>')
for key,file,typ in [('QURAN','radio-rahman.mp3','audio/mpeg'),('BAHR','radio-bahr.mp3','audio/mpeg'),('HAWET','radio-hawet.mp3','audio/mpeg'),('GREETG','home-greet-g.png','image/png'),('GREETS','new-smile.webp','image/webp'),('FONT','galaa-lalezar.ttf','font/ttf'),('GRAND','walk-galal.png','image/png'),('SIT','midan-woman.png','image/png'),('MAP','midan-map.png','image/png'),('PAPER','new-mainpaper.webp','image/webp'),('FOODBG','new-foodpaper.webp','image/webp'),('POSTBG','new-postpaper.webp','image/webp'),('DIALBG','new-dialpaper.webp','image/webp'),('HEILA','radio-heila.mp3','audio/mpeg'),('ESHEQT','radio-esheqt.mp3','audio/mpeg'),('CINEMA','radio-cinema.mp3','audio/mpeg')]:
    asset=root/'assets'/file
    if typ.startswith('audio/'): asset=root/'assets/radio'/file
    elif not asset.is_file(): asset=root/'assets/story'/file
    data=base64.b64encode(asset.read_bytes()).decode()
    page=page.replace('@'+key+'@','data:'+typ+';base64,'+data)
page=page.replace('@LIVE_TRAFFIC@',base64.b64encode((root/'dist/simulation.html').read_bytes()).decode('ascii'))
(out/'index.html').write_text(page,encoding='utf8')
