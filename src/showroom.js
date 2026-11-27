/* Inspect the exact model used by a live vehicle, at a readable scale. */
function openGarage(cars){
 const ordered=cars.slice().sort((a,b)=>a.design-b.design);
 panel('<h2>عربيات الميدان</h2><div id="showfloor"><div id="modelname"></div></div><div class="garage-controls"><button id="prevcar">السابق</button><span id="cardno"></span><button id="nextcar">التالي</button></div><div class="garage">'+ordered.map((c,i)=>'<button data-design="'+i+'" aria-label="'+inkModels[c.model]+' '+num(i+1)+'"><img alt="" src="'+MEDIA[spriteKey(c.design)]+'"></button>').join('')+'</div><details><summary>الخريطة والصورة الجوية</summary><img class="survey" alt="الصورة الجوية المسجّلة على خريطة الميدان" src="'+MEDIA['ortho-guide']+'"><p>مواقع المباني من OpenStreetMap وOverture. تفاصيل الواجهات والارتفاعات اللي مفيش لها قياس متقدّرة.</p></details>');
 const host=$('showfloor'),T=THREE,r=new T.WebGLRenderer({antialias:true,alpha:true});
 r.setPixelRatio(Math.min(devicePixelRatio,1.5));r.outputColorSpace=T.SRGBColorSpace;r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;
 const w=host.clientWidth,h=host.clientHeight;r.setSize(w,h,false);host.append(r.domElement);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,w/h,.05,100);
 scene.add(new T.HemisphereLight('#fff1df','#d0c3ae',1.9));const sun=new T.DirectionalLight('#ffe8c6',2.6);
 sun.position.set(6,11,5);sun.castShadow=true;sun.shadow.normalBias=.04;sun.shadow.bias=-.00025;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-8,right:8,top:8,bottom:-8});scene.add(sun);
 const baseMat=new T.MeshStandardMaterial({color:'#d8c6a8',roughness:.89});const base=new T.Mesh(Art3D.disc,baseMat);base.scale.set(12,.13,12);base.position.y=-.10;base.receiveShadow=true;scene.add(base);
 let meshes=[],idx=0,yaw=.77,pitch=.28,drag=null;
 function draw(){const l=ordered[idx].length,range=l*1.38+1.35;camera.position.set(Math.cos(yaw)*Math.cos(pitch)*range,range*Math.sin(pitch)+.86,Math.sin(yaw)*Math.cos(pitch)*range);camera.lookAt(0,l*.12+.18,0);r.render(scene,camera)}
 function show(i){idx=(i+ordered.length)%ordered.length;for(const m of meshes){scene.remove(m);m.material.dispose()}meshes=[];
  const c=ordered[idx];for(const [g,m,col,mat] of Art3D.vehicle(c)){const material=m.clone();material.color.set(col);const mesh=new T.Mesh(g,material);mesh.matrixAutoUpdate=false;mesh.matrix.copy(mat);mesh.castShadow=m!==Art3D.fakeShadow;mesh.receiveShadow=true;scene.add(mesh);meshes.push(mesh)}
  $('modelname').textContent=(c.hero==='g'?'عربية عمو جلال · ':c.hero==='s'?'عربية سيتو سميحة · ':'')+inkModels[c.model];
  $('cardno').textContent=num(idx+1)+' / '+num(ordered.length);
  document.querySelectorAll('[data-design]').forEach(b=>b.classList.toggle('chosen',Number(b.dataset.design)===idx));draw()
 }
 $('prevcar').onclick=()=>show(idx-1);$('nextcar').onclick=()=>show(idx+1);document.querySelectorAll('[data-design]').forEach(b=>b.onclick=()=>show(Number(b.dataset.design)));
 r.domElement.onpointerdown=e=>{drag=[e.clientX,e.clientY];r.domElement.setPointerCapture(e.pointerId)};
 r.domElement.onpointermove=e=>{if(!drag)return;yaw+=(e.clientX-drag[0])*.012;pitch=Math.max(.10,Math.min(.98,pitch+(e.clientY-drag[1])*.008));drag=[e.clientX,e.clientY];draw()};
 r.domElement.onpointerup=r.domElement.onpointercancel=()=>drag=null;show(0);
 $('panel').addEventListener('close',()=>{for(const m of meshes)m.material.dispose();baseMat.dispose();sun.shadow.map?.dispose();r.dispose();r.forceContextLoss()},{once:true});
}

