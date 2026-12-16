import * as T from './engine.js';

const pi = Math.PI, tau = 2*pi;
const {sin,cos} = Math;
export const styles = [
  {name:'松林绿', face:'#163e34', band:'#9d4f25', metal:0xffda9e, thread:'#efc489'},
  {name:'远海蓝', face:'#142d4a', band:'#1d2734', metal:0xf5f8ff, thread:'#9ba7b5'},
  {name:'墨黑', face:'#242222', band:'#251d1c', metal:0xf5bea0, thread:'#b79778'}
];

function canvas(w,h=w) {
  const c=document.createElement('canvas');
  c.width=w; c.height=h;
  return c;
}
function texture(image) {
  const tex = new T.CanvasTexture(image);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

// 六面摄影棚反射。用柔光箱的明暗条纹表现表圈与棱角的抛光。
function studio() {
  const n=256;
  const cube = new T.CubeTexture(Array.from({length:6},(_,f)=>{
    const img=canvas(n), ctx=img.getContext('2d'), id=ctx.createImageData(n,n);
    for(let i=0;i<n*n;i++){
      const u=(i%n+.5)/n*2-1, v=Math.floor(i/n)/n*2-1;
      const x=[1,-1,u,u,u,-u][f],y=[-v,-v,1,-1,-v,-v][f],z=[-u,u,v,-v,1,-1][f];
      const len=Math.hypot(x,y,z), a=(x*.76+y*.39+z*.52)/len, b=(x*-.41+y*.90+z*.14)/len;
      const strip=(p,center,width)=>Math.exp(-Math.pow((p-center)/width,8));
      const value=35+42*(b+1)/2+196*strip(a,-.54,.2)+162*strip(a,-.102,.034)
          +198*strip(a,.46,.16)+126*strip(a,.77,.028)+210*strip(b,.81,.123)+128*strip(b,-.79,.11);
      id.data.set([value,value*.99,value*.96,255],4*i);
    }
    ctx.putImageData(id,0,0); return img;
  }));
  cube.colorSpace=T.SRGBColorSpace; cube.needsUpdate=true; return cube;
}
function noise(seed=37) {
  return ()=>((seed=Math.imul(seed,16807)>>>0)/4294967296);
}

function dial(style) {
  const c=canvas(1536), d=c.getContext('2d'), rand=noise();
  d.translate(768,768);
  d.fillStyle=style.face;d.fillRect(-768,-768,1536,1536);
  // 放射拉丝和分钟轨道
  for(let i=0;i<4000;i++){
    const angle=i*tau/4000, shine=cos(angle*2+1.25);
    d.fillStyle=shine>0 ? 'rgba(230,250,255,'+(.12*shine+rand()*.044)+')' :
      'rgba(0,0,0,'+(-.58*shine+rand()*.10)+')';
    d.beginPath();d.moveTo(0,0);d.arc(0,0,768,angle,angle+.00185);d.fill();
  }
  const shadow=d.createRadialGradient(0,0,430,0,0,767);
  shadow.addColorStop(0,'#0000');shadow.addColorStop(.82,'#0003');shadow.addColorStop(1,'#000e');
  d.fillStyle=shadow;d.fillRect(-768,-768,1536,1536);
  const ring=(r,color,width)=>{d.strokeStyle=color;d.lineWidth=width;d.beginPath();d.arc(0,0,r,0,tau);d.stroke()};
  const label=(value,y,font,color='#f9edce')=>{d.fillStyle=color;d.textAlign='center';d.font=font;d.fillText(value,0,y)};
  ring(707,'#ffecbc90',2);ring(667,'#ffecbc55',1);
  for(let i=0;i<60;i++){
    const major=i%5===0;
    d.fillStyle=major?'#fcdfa8':'#fff7de';
    d.fillRect(major?-4:-2,-706,major?8:4,major?35:22);
    if(major){ d.save();d.translate(0,-619);label(String(i||60).padStart(2,'0'),11,'30px Arial');d.restore()}
    d.rotate(tau/60);
  }
  d.fillStyle='#f9e8c1'; d.beginPath();
  for(let i=0;i<16;i++){
    const a=tau*i/16,r=i%2?15: i%4?31:49;
    d.lineTo(r*sin(a),-362-r*cos(a));
  }
  d.fill();
  label('R O A M', -245, '600 68px Georgia,serif');
  label('A U T O M A T I C',-183,'26px Arial');
  label('M E C H A N I C A L',180,'22px Arial');
  d.save();d.translate(0,375);
  d.fillStyle='#0007';d.beginPath();d.arc(0,0,155,0,tau);d.fill();
  for(let j=4;j<155;j+=5) ring(j,'#a7b4a539',1.8);
  ring(158,'#eedcc8',4);ring(147,'#eedcc856',2);
  for(let j=0;j<60;j++){d.fillStyle='#f8e7c3';d.fillRect(-1.7,-143,3.4,j%5?9:20);d.rotate(tau/60)}
  label('60',-85,'32px Arial');label('30',110,'32px Arial');d.restore();
  d.save();d.translate(423,0);d.fillStyle='#cdb089';d.fillRect(-70,-53,140,106);
  d.fillStyle='#efe6cd';d.fillRect(-62,-45,124,90);label('16',29,'bold 83px Georgia,serif','#151614');d.restore();
  return texture(c);
}

function leather(style) {
  const c=canvas(384,1536),d=c.getContext('2d'),rand=noise(776);
  d.fillStyle=style.band;d.fillRect(0,0,384,1536);
  const g=d.createLinearGradient(0,0,384,0);
  for(const [p,v] of [[0,'#130900b0'],[.035,'#ffffe31a'],[.09,'#06020040'],[.22,'#ffdeb704'],[.37,'#ffddb520'],[.81,'#421d1311'],[.91,'#1309004c'],[.97,'#fff9e313'],[1,'#201309da']])g.addColorStop(p,v);
  d.fillStyle=g;d.fillRect(0,0,384,1536);
  for(let i=0;i<45000;i++){
    const x=rand()*384,y=rand()*1536,w=rand()*7+1;
    d.fillStyle='#13050026'; d.fillRect(x,y,w,2); d.fillStyle='#ffddb314';d.fillRect(x,y+2,w,1);
  }
  for(let y=12;y<1536;y+=48)for(let x of [33,351]){
    d.lineCap='round';d.strokeStyle='#0008';d.lineWidth=9;d.beginPath();d.moveTo(x,y);d.lineTo(x+2,y+33);d.stroke();
    d.lineWidth=5;d.strokeStyle=style.thread;d.stroke();
  }
  return texture(c);
}

// 根据真实表带的截面与弯折路径扫掠网格，手腕内侧使用独立的浅皮衬。
function band(sign) {
  const profile=[[-.50,0],[-.49,.055],[-.43,.067],[-.39,.061],[-.34,.08],[-.24,.102],[0,.114],[.24,.102],[.34,.08],[.39,.061],[.43,.067],[.49,.055],[.50,0]];
  const path=[[1.02,-.09,0],[1.13,-.09,0]];
  for(let i=1;i<=40;i++){const a=pi*i/80;path.push([1.13+sin(a)*.88,-.97+cos(a)*.88,a])}
  path.push([2.01,-1.81,pi/2]);
  for(let i=1;i<=40;i++){const a=pi/2+pi*i/80;path.push([1.13+sin(a)*.88,-1.81+cos(a)*.88,a])}
  path.push([0,-2.69,pi]);
  const geo=new T.BufferGeometry(),pos=[],uv=[],idx=[],n=profile.length;
  let length=0;
  path.forEach(([y,z,a],i)=>{
    if(i)length+=Math.hypot(path[i-1][0]-y,path[i-1][1]-z);
    profile.forEach(([x,h],j)=>{
      pos.push(x*(1-.14*Math.min(length,1)),sign*(y+sin(a)*h),z+cos(a)*h);
      uv.push(x+.5,length/5.01);
      const k=i*n+j;
      if(i&&j)idx.push(k-n-1,k-n,k,k,k-1,k-n-1);
    });
  });
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}


// 所有尺寸均以表壳半径为单位，金属件采用多段车削截面保留棱线。
export function buildWatch() {
  const root=new T.Group(), env=studio();
  const steel=new T.MeshPhongMaterial({color:0xfffcf4,envMap:env,shininess:80,specular:0x555555});
  const gold=steel.clone();
  const ivory=new T.MeshBasicMaterial({color:0xf7efda});
  const dark=new T.MeshBasicMaterial({color:0x27231c});
  const surface=new T.MeshBasicMaterial();
  const strap=new T.MeshPhongMaterial({side:T.DoubleSide,specular:0x15100b,shininess:32});
  const mesh=(geometry,material,x=0,y=0,z=0)=>{
    const m=new T.Mesh(geometry,material);
    m.position.set(x,y,z);root.add(m);return m;
  };
  const turned=(profile,material=steel)=>{
    const g=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),128);
    g.rotateX(pi/2); return mesh(g,material);
  };
  function disk(r,h,x,y,z,material=steel) {
    const g=new T.CylinderGeometry(r,r,h,64);
    g.rotateX(pi/2);return mesh(g,material,x,y,z);
  }
  const rim=(r,h,z,material=steel)=>mesh(new T.TorusGeometry(r,h,12,128),material,0,0,z);

  // 上下表带、表耳和背面带扣。
  for(const sign of [1,-1]){
    mesh(band(sign),strap);
    for(const side of [-1,1]){
      const shape=new T.Shape();
      const points=[[.48,.72],[.73,.63],[.62,1.14],[.53,1.19],[.52,.96]];
      points.forEach(([x,y],i)=>shape[i?'lineTo':'moveTo'](x*side,y*sign));
      shape.closePath();
      const geo=new T.ExtrudeGeometry(shape,{depth:.137,bevelSize:.024,bevelThickness:.038,bevelSegments:3});
      mesh(geo,steel,0,0,-.18);
      disk(.035,.008,.567*side,1.105*sign,-.006);
    }
    mesh(new T.BoxGeometry(.06,.39,.12),steel,sign*.43,0,-2.64);
    mesh(new T.BoxGeometry(.9,.05,.12),steel,0,sign*.19,-2.64);
  }
  mesh(new T.BoxGeometry(.048,.33,.11),steel,0,-.006,-2.72);

  // 金属后盖、侧壳、表圈。
  disk(.84,.10,0,0,-.225);
  rim(.81,.021,-.268);rim(.64,.015,-.274);
  disk(.605,.01,0,0,-.277,dark);
  rim(.58,.018,-.285,gold);
  const back=canvas(512),b=back.getContext('2d');
  b.fillStyle='#212528';b.fillRect(0,0,512,512);
  b.textAlign='center';b.fillStyle='#eecc98';b.font='600 54px Georgia';b.fillText('R O A M',256,260);
  b.font='21px Arial';b.fillText('S E R I E S   /   0 3',256,311);
  mesh(new T.CircleGeometry(.565,72),new T.MeshBasicMaterial({map:texture(back)}),0,0,-.284).rotation.y=pi;
  turned([[.77,-.216],[.915,-.214],[.965,-.201],[.997,-.15],[1,-.097],[1,.055],[.995,.069],[.965,.084],[.925,.094],[.8,.094],[.77,-.216]]);
  rim(.981,.012,.078,dark);
  turned([[.9,.08],[.96,.08],[.987,.09],[.993,.105],[.98,.157],[.957,.183],[.925,.2],[.903,.2],[.89,.193],[.871,.148],[.872,.08],[.9,.08]]);
  rim(.885,.009,.173,gold);rim(.947,.008,.19);
  // 表冠沿 X 轴伸出，用一圈凸纹表现防滑齿。
  for(const [x,r,w,m] of [[1,.097,.086,steel],[1.07,.127,.108,steel],[1.107,.128,.022,gold],[1.129,.105,.03,steel],[1.147,.068,.012,dark]]){
    const g=new T.CylinderGeometry(r,r,w,64);g.rotateZ(pi/2);mesh(g,m,x,0,-.034);
  }
  const knurls=[];
  for(let i=0;i<36;i++){
    const a=tau*i/36,g=new T.BoxGeometry(.085,.012,.012);
    g.rotateX(-a);g.translate(1.056,.127*sin(a),-.034+.127*cos(a));knurls.push(g);
  }
  mesh(T.mergeGeometries(knurls),steel);knurls.forEach(k=>k.dispose());
  mesh(new T.CircleGeometry(.881,128),surface,0,0,.133);
  // 金色楔形时标、浅色夜光条，12 点位设双刻度。
  for(let i=0;i<12;i++){
    const a=-i*tau/12, len=i===6?.046:i%3===0?.153:.105;
    for(const dx of (i?[0]:[-.028,.028])){
      const r=.664-len/2, x=dx*cos(a)-r*sin(a), y=dx*sin(a)+r*cos(a);
      const w=i?.055:.04;
      mesh(new T.BoxGeometry(w,len,.022),gold,x,y,.148).rotation.z=a;
      mesh(new T.BoxGeometry(w-.022,len-.024,.003),ivory,x,y,.16).rotation.z=a;
    }
  }
  function hand(x,y,z,angle,length,width,mat){
    const s=new T.Shape();
    s.moveTo(-width/3,-length*.19);s.lineTo(-width/2,length*.68);
    s.lineTo(0,length);s.lineTo(width/2,length*.68);s.lineTo(width/3,-length*.19);
    s.closePath();
    const g=new T.ExtrudeGeometry(s,{depth:.006, bevelSize:.004,bevelThickness:.003,bevelSegments:1});
    mesh(g,mat,x,y,z).rotation.z=angle;
    if(width>.03){
      const mid=length*.47;
      mesh(new T.BoxGeometry(width*.46,length*.6,.002),ivory,x-mid*sin(angle),y+mid*cos(angle),z+.011).rotation.z=angle;
    }
  }
  hand(0,0,.18,pi*55/180,.519,.069,gold);
  hand(0,0,.197,-pi/3,.747,.046,gold);
  disk(.052,.021,0,0,.217,gold);disk(.023,.006,0,0,.229,dark);
  hand(0,-.43,.174,-pi*.72,.149,.008,gold);disk(.017,.014,0,-.43,.181,gold);
  // 轻薄透镜上的微弱棚灯高光。
  const glass=canvas(512),ctx=glass.getContext('2d');
  const light=ctx.createLinearGradient(105,0,410,512);
  for(const [p,a] of [[0,.24],[.19,.065],[.24,.02],[.4,0],[.74,0],[1,.1]]) light.addColorStop(p,'rgba(255,255,255,'+a+')');
  ctx.fillStyle=light;ctx.fillRect(0,0,512,512);
  mesh(new T.CircleGeometry(.883,96),new T.MeshBasicMaterial({map:texture(glass),transparent:true,depthWrite:false}),0,0,.233);

  function paint(index){
    const style=styles[index];
    gold.color.set(style.metal);
    surface.map?.dispose();strap.map?.dispose();
    surface.map=dial(style);strap.map=leather(style);
    surface.needsUpdate=strap.needsUpdate=true;
  }
  paint(0);
  function dispose(){
    const materials=new Set();
    root.traverse(o=>{o.geometry?.dispose();if(o.material)materials.add(o.material)});
    for (const mat of materials) {mat.map?.dispose();mat.dispose()}
    env.dispose();
  }
  return {root,paint,dispose};
}
