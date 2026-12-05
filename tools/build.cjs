const fs=require('node:fs'),path=require('node:path'),root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8'),uri=(f,m)=>'data:'+m+';base64,'+fs.readFileSync(path.join(root,f)).toString('base64');
const media={};for(const name of fs.readdirSync(path.join(root,'assets'))){if(!/^(aerial-v5|plate-mask|batch|walk-galal|midan-woman|ortho-guide|bank-front|roofs)/.test(name))continue;const ext=path.extname(name);media[path.basename(name,ext)]=uri('assets/'+name,ext==='.jpg'?'image/jpeg':'image/'+ext.slice(1))}
const inject=(text,tag,value)=>text.replace(tag,()=>value);
let html=read('src/simulation.template.html');
for(const [tag,value] of Object.entries({STYLE:inject(read('src/style.css'),'__FONT__',uri('assets/galaa-lalezar.ttf','font/ttf')),VENDOR:read('vendor/three.min.js'),DATA:'const NETWORK='+read('data/final/network/network.json')+', PLATE='+read('data/final/network/plate.json')+', CONFIG='+read('config.web.json')+',MEDIA='+JSON.stringify(media)+';',SOURCE:['engine','traffic-art','art3d','environment','view','showroom','plate','app'].map(n=>read('src/'+n+'.js')).join('\n')}))html=inject(html,'/*__'+tag+'__*/',value);
fs.mkdirSync(path.join(root,'dist'),{recursive:true});
fs.writeFileSync(path.join(root,'dist/simulation.html'),html);


