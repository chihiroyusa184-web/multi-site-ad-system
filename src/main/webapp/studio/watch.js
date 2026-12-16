import * as T from './engine.js';
import {buildWatch,styles} from './model.js';

export function mountWatch(container){
 const canvas=document.createElement('canvas');
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true});
 const scene=new T.Scene(), camera=new T.OrthographicCamera(-3,3,3,-3,.1,100);
 camera.position.z=10;
 const watch=buildWatch(),mount=new T.Group();
 watch.root.position.z=1.3;mount.add(watch.root);scene.add(mount);
 const key=new T.DirectionalLight(0xfff8ef,2.4); key.position.set(-3,6,5);
 const fill=new T.DirectionalLight(0xdce5fa,1.8);fill.position.set(4,1,3);
 scene.add(new T.AmbientLight(0xffffff,1.6),key,fill);
 let x=-.23,y=.49,z=-.39,zoom=1;
 function draw(){
  const w=container.clientWidth,h=container.clientHeight;
  if(!w||!h)return;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));renderer.setSize(w,h,false);
  const scale=Math.min(w/4.35,h/5.48)*zoom;
  Object.assign(camera,{left:-w/2/scale,right:w/2/scale,top:h/2/scale,bottom:-h/2/scale});
  camera.updateProjectionMatrix();
  mount.rotation.set(x,y,z,'YXZ');mount.position.set(-Math.sin(y)*.73,Math.sin(x)*.7+.25,0);
  renderer.render(scene,camera);
 }
 container.innerHTML=`<div class="turn-hint">拖动旋转 · 双击复位</div><div class="studio-tools">
 ${styles.map((s,i)=>`<button data-paint="${i}" aria-label="${s.name}" title="${s.name}" aria-pressed="${i===0}" style="--tone:${s.face}"></button>`).join('')}
 <button id="front">正面</button><button id="zoom">放大</button><button id="reset">复位</button></div>`;
 container.prepend(canvas);
 canvas.setAttribute('aria-label','3D 腕表，使用方向键旋转');canvas.tabIndex=0;
 let start;
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);start=[e.clientX,e.clientY,x,y]};
 canvas.onpointermove=e=>{if(!start)return;x=start[2]+(e.clientY-start[1])*.013;y=start[3]+(e.clientX-start[0])*.013;draw()};
 canvas.onlostpointercapture=()=>start=null;
 canvas.onkeydown=e=>{if(!e.key.startsWith('Arrow'))return;e.preventDefault();x+=e.key==='ArrowUp'?-.2:e.key==='ArrowDown'?.2:0;y+=e.key==='ArrowLeft'?-.2:e.key==='ArrowRight'?.2:0;draw()};
 const tools=container.querySelector('.studio-tools');
 tools.querySelectorAll('[data-paint]').forEach(b=>b.onclick=()=>{
   tools.querySelectorAll('[data-paint]').forEach(t=>t.setAttribute('aria-pressed',String(t===b)));
   watch.paint(Number(b.dataset.paint));draw();
 });
 const front=()=>{x=y=z=0;draw()};
 tools.querySelector('#front').onclick=front;
 const scale=tools.querySelector('#zoom');
 scale.onclick=()=>{zoom=zoom===1?1.8:1;scale.textContent=zoom===1?'放大':'缩小';if(zoom>1)front();else draw()};
 canvas.ondblclick=tools.querySelector('#reset').onclick=()=>{x=-.23;y=.49;z=-.39;zoom=1;scale.textContent='放大';draw()};
 const sizing=new ResizeObserver(draw);sizing.observe(container);draw();
 return ()=>{sizing.disconnect();watch.dispose();renderer.dispose()};
}
