// Local transport for the original simulation. No network server required.
(() => {
const handlers = {}, serverHandlers = {};
const socket = {id:'local',data:{},join(){},on(n,f){serverHandlers[n]=f},emit(n,v){handlers[n]?.(v)}};
window.io = () => ({on(n,f){handlers[n]=f},emit(n,v){Promise.resolve(serverHandlers[n]?.(v)).catch(e=>socket.emit('errorMessage',e.message))}});
const io = {on(n,f){if(n==='connection')f(socket)},to(){return {emit(n,v){socket.emit(n,v)}}}};
const rooms=new Map(),dt=1/60;
const fallbackPlatforms=[{id:'base',x:0,y:1680,w:800,h:16,type:'checkpoint'},...Array.from({length:18},(_,i)=>({id:`p${i}`,x:90+(i%2)*330,y:1580-i*82,w:180,h:16,type:i%6===2?'ice':i%6===3?'spring':i%6===4?'sticky':'normal'})),{id:'finish',x:310,y:80,w:180,h:16,type:'finish'}];
const fallbackObjects=[{id:'saw1',type:'sawAnimated',x:400,y:350,rotation:0,scale:1,speed:1.5,distance:90,moveAngle:0,motion:'linear',behavior:'push'},{id:'ball1',type:'spikedBall',x:300,y:50,rotation:0,scale:1,speed:1.4,distance:100,moveAngle:0,motion:'swing',behavior:'push'}];
function defaultMap(){return{id:'default',name:'Fase de treinamento',width:800,height:1800,tileSize:16,platforms:fallbackPlatforms,objects:fallbackObjects,spawns:{one:{x:350,y:550},two:{x:415,y:550}},background:{mode:'repeat',color:'#263d59',dataUrl:null}}}
function player(spawn){return{x:spawn.x,y:spawn.y,vx:0,vy:0,ground:false,on:null,onObject:null,face:1,anim:'fall_loop',input:{},jumpHeld:false,charge:0,hit:0,sink:0}}
function mapPlatforms(r){
 return r.level.platforms.map(p=>{
  const active=p.type==='ghost'?false:p.type==='blink'?Math.floor(r.t/1.7+(Number(String(p.id).replace(/\\D/g,''))||0))%3!==2:!(r.broken[p.id]>r.t);
  const sinkProgress=Math.max(0,Math.min(1,(r.sinking[p.id]||0)/(p.sinkTime||1.2)));
  let x=p.x,y=p.y;
  if(p.type==='moving'){const a=(p.moveAngle||0)*Math.PI/180;x+=Math.cos(a)*Math.sin(r.t*(p.speed||1.5)+r.phase)*(p.distance||50);y+=Math.sin(a)*Math.sin(r.t*(p.speed||1.5)+r.phase)*(p.distance||50)}
  if(p.type==='sinking')y+=sinkProgress*90;
  return {...p,x,y,active,sinkProgress,crack:r.cracks[p.id]||0};
 });
}
function mapObjects(r){
 return r.level.objects.map(o=>{
  let x=o.x,y=o.y,vx=0,vy=0,angle=(o.rotation||0)*Math.PI/180;
  if(o.motion==='linear'){
   const a=(o.moveAngle??o.rotation??0)*Math.PI/180,phase=r.t*(o.speed||2)+r.phase;
   const travel=Math.sin(phase)*(o.distance||0),v=(o.distance||0)*(o.speed||2)*Math.cos(phase);
   x+=Math.cos(a)*travel;y+=Math.sin(a)*travel;vx=Math.cos(a)*v;vy=Math.sin(a)*v;
  }else if(o.motion==='swing'){
   const len=o.distance||95,base=(o.moveAngle??0)*Math.PI/180,theta=base+Math.sin(r.t*(o.speed||1.5)+r.phase)*.85;
   const oldTheta=base+Math.sin((r.t-dt)*(o.speed||1.5)+r.phase)*.85;
   x=o.x+Math.sin(theta)*len;y=o.y+Math.cos(theta)*len;
   vx=(Math.sin(theta)-Math.sin(oldTheta))*len/dt;vy=(Math.cos(theta)-Math.cos(oldTheta))*len/dt;angle=theta*180/Math.PI;
  }
  return {...o,x,y,vx,vy,angle,anchorX:o.x,anchorY:o.y};
 });
}
function spawnAt(r,i){const s=i===0?r.level.spawns?.one:r.level.spawns?.two;return player(s||{x:80+i*50,y:r.level.height-100})}
io.on('connection',s=>{
 s.on('join',async raw=>{
  if(s.data.room)return;
  const payload=typeof raw==='string'?{room:raw}:raw||{};
  const code=String(payload.room||'DUPLA').trim().toUpperCase();
  if(!/^[A-Z0-9_-]{3,16}$/.test(code))return s.emit('errorMessage','Código de sala inválido');
  let r=rooms.get(code);
  if(!r){
   const level=payload.mapId?await PagesMaps.read(payload.mapId):null;
   if(payload.mapId&&!level)return s.emit('errorMessage','Mapa salvo não encontrado.');
   r={players:new Map(),t:0,phase:Math.random()*6,broken:{},cracks:{},sinking:{},checkpoint:null,checkpointSpawn:null,deaths:0,won:false,level:level||defaultMap()};
   rooms.set(code,r);
  }
  if(r.players.size>=2)return s.emit('errorMessage','Sala cheia');
  const index=r.players.size;r.players.set(s.id,spawnAt(r,index));s.data.room=code;s.join(code);
  s.emit('joined',{id:s.id,players:[...r.players].map(([id,p])=>({id,...p})),platforms:mapPlatforms(r),hazards:mapObjects(r),world:{width:r.level.width,height:r.level.height,background:r.level.background},mapName:r.level.name});
 });
 s.on('input',v=>{const p=rooms.get(s.data.room)?.players.get(s.id);if(p&&v&&typeof v==='object')p.input={left:v.left===true,right:v.right===true,jump:v.jump===true,down:v.down===true,up:v.up===true}});
 s.on('disconnect',()=>{const r=rooms.get(s.data.room);if(r){r.players.delete(s.id);if(!r.players.size)rooms.delete(s.data.room)}});
});
setInterval(()=>{
 for(const [code,r] of rooms){
  r.t+=dt;const qs=mapPlatforms(r),hs=mapObjects(r),ps=[...r.players.values()];let reset=false;
  for(const p of ps){
   const i=p.input,q=qs.find(v=>v.id===p.on),onFloor=q&&p.ground;
   const floorType=onFloor?q.type:'normal';
   if(onFloor&&q.type==='sinking'){p.y=q.y;p.vy=0}
   if(onFloor&&q.type==='moving'){const src=r.level.platforms.find(v=>v.id===q.id);const a=(src.moveAngle||0)*Math.PI/180,vel=Math.cos(r.t*(src.speed||1.5)+r.phase)*(src.distance||50)*(src.speed||1.5);p.x+=Math.cos(a)*vel*dt;p.y+=Math.sin(a)*vel*dt}
   if(p.onObject){const o=hs.find(v=>v.id===p.onObject);if(o){p.x+=o.vx*dt;p.y+=o.vy*dt;p.ground=true}else p.onObject=null}
   const maxSpeed=i.down?65:floorType==='sticky'?115:floorType==='mud'?95:floorType==='sand'?145:floorType==='water'?170:floorType==='ice'?210:210;
   const target=((i.right?1:0)-(i.left?1:0))*maxSpeed;
   if(floorType==='ice'&&onFloor)p.vx+=(target-p.vx)*.035;else if(floorType==='sticky'&&onFloor)p.vx+=(target-p.vx)*.07;else p.vx+=(target-p.vx)*(onFloor?.22:.12);
   if(p.vx)p.face=Math.sign(p.vx);
   p.jumpPressed=i.jump&&!p.jumpHeld;
   if(p.ground&&i.down)p.charge=Math.min(1,p.charge+dt/1.2);
   if(p.jumpPressed&&p.ground){const force=q?.type==='sticky'?Math.max(260,420):Math.sqrt(2*900*(125+125*p.charge));p.vy=-force;p.ground=false;p.on=null;p.onObject=null;p.charge=0}
   else if(!i.down||!p.ground)p.charge=0;
   p.jumpHeld=i.jump;
   if(floorType==='water'&&onFloor){p.vy+=((i.up?-260:i.down?260:-85)-p.vy)*.12}
   else p.vy+=900*dt;
   p.hit=Math.max(0,p.hit-dt);
  }
  if(ps.length===2){const[a,b]=ps,dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);if(d>155){const f=Math.min(850,(d-155)*15);for(const[p,sign]of[[a,1],[b,-1]]){const resist=p.ground&&p.input.down?.3:1;p.vx+=sign*dx/d*f*resist;p.vy+=sign*dy/d*f*dt*4*resist}}}
  for(const p of ps){
   const oldY=p.y,oldX=p.x,bodyW=24,bodyH=32,carriedObject=p.onObject;
   p.ground=!!carriedObject;p.on=null;
   const carried=carriedObject&&hs.find(v=>v.id===carriedObject);
   if(carried&&Math.abs(oldX-carried.x)<=14*(carried.scale||1)+bodyW/2){const rad=14*(carried.scale||1);p.y=carried.y-rad;p.vy=0;p.onObject=carried.id}else{p.onObject=null;if(carried)p.ground=false}
   // Horizontal collision against both sides of every solid platform.
   const nextX=Math.max(bodyW/2,Math.min(r.level.width-bodyW/2,p.x+p.vx*dt));
   let sideWall=null;
   for(const q of qs){
    if(!q.active||['ghost','water'].includes(q.type))continue;
    const overlapsY=(p.y>q.y-bodyH && p.y-bodyH<q.y+q.h);
    if(!overlapsY)continue;
    if(oldX+bodyW/2<=q.x&&nextX+bodyW/2>q.x){p.x=q.x-bodyW/2;p.vx=0;if(['normal','sticky'].includes(q.type))sideWall=q}
    else if(oldX-bodyW/2>=q.x+q.w&&nextX-bodyW/2<q.x+q.w){p.x=q.x+q.w+bodyW/2;p.vx=0;if(['normal','sticky'].includes(q.type))sideWall=q}
   }
   if(!sideWall)p.x=nextX;
   const preMoveY=p.y;p.y+=p.vy*dt;
   const inWater=qs.some(q=>q.type==='water'&&p.x>=q.x&&p.x<=q.x+q.w&&p.y>=q.y-q.h&&p.y<=q.y+q.h);
   if(inWater){const swimTarget=p.input.up?-220:p.input.down?220:-35;p.vy+=(swimTarget-p.vy)*.12;}
   // Only normal and high-friction (sticky) floors can be climbed, Transformice-style.
   if(sideWall&&(p.input.left||p.input.right)){
    p.vy=Math.max(-95,Math.min(95,p.vy));
    if(p.jumpPressed){p.vy=-390;p.vx=p.input.right?145:-145;p.ground=false;p.on=null}
   }
   // Vertical collision: land on top while falling, hit underside while jumping.
   for(const q of qs){
    if(!q.active||['ghost','water'].includes(q.type))continue;
    const overlapsX=p.x+bodyW/2>q.x&&p.x-bodyW/2<q.x+q.w;
    if(!overlapsX)continue;
    if(p.vy>=0&&preMoveY<=q.y&&p.y>=q.y){
      p.y=q.y;p.ground=true;p.on=q.id;p.vy=0;
      if(q.type==='spring'||q.type==='superSpring'){p.vy=-(q.type==='superSpring'?1250:(q.springForce||780));p.ground=false;p.on=null}
      break;
    }
    const headBefore=preMoveY-bodyH,headAfter=p.y-bodyH;
    if(p.vy<0&&headBefore>=q.y+q.h&&headAfter<=q.y+q.h){
      p.y=q.y+q.h+bodyH;p.vy=0;break;
    }
   }
   // Spiked ball behaves as a moving support surface; player is carried by its pendulum motion.
   for(const o of hs){const rad=(o.type==='sawAnimated'||o.type==='sawStatic'?19:o.type==='spikedBall'?14:o.type==='spikes'?9:14)*(o.scale||1);
    if(o.type==='spikedBall'&&o.behavior==='kill'&&p.vy>=0&&oldY<=o.y-rad&&p.y>=o.y-rad&&Math.abs(p.x-o.x)<rad+12){reset=true;continue}
    if(o.type==='spikedBall'&&o.behavior!=='kill'&&p.vy>=0&&oldY<=o.y-rad&&p.y>=o.y-rad&&Math.abs(p.x-o.x)<rad+12){p.y=o.y-rad;p.vy=0;p.ground=true;p.onObject=o.id;continue}
    if((o.type==='spring'||o.type==='superSpring')&&Math.hypot(p.x-o.x,p.y-18-o.y)<rad+12){p.vy=-(o.type==='superSpring'?1250:850);p.ground=false;p.hit=.25;continue}
    if(o.type==='spikes'&&Math.hypot(p.x-o.x,p.y-18-o.y)<rad+8&&p.hit<=0){reset=true;continue}
    if((o.type==='sawAnimated'||o.type==='sawStatic'||o.type==='spikedBall')&&Math.hypot(p.x-o.x,p.y-18-o.y)<rad+9&&p.hit<=0){
     const behavior=o.behavior||'push';
     if(behavior==='kill'){reset=true}
     else if(behavior==='bounce'){p.vx=(p.x-o.x)*8+(o.vx||0)*.35;p.vy=-430+(o.vy||0)*.4;p.ground=false;p.hit=.65}
     else if(behavior==='push'){const a=(o.rotation||o.angle||0)*Math.PI/180;p.vx=Math.cos(a)*560+(o.vx||0)*.5;p.vy=Math.sin(a)*560-120+(o.vy||0)*.35;p.ground=false;p.onObject=null;p.hit=.65}
    }
   }
   if(p.ground&&p.on){const floor=qs.find(q=>q.id===p.on);if(floor?.type==='finish')r.won=true}
   p.anim=!p.ground?(p.vy<0?'jump':'fall_loop'):p.input.down?'crouch':Math.abs(p.vx)>10?'walk':'idle';
   if(p.y>r.level.height+180||p.y< -400)reset=true;
  }
  for(const q of r.level.platforms.filter(q=>q.type==='sinking')){
   const riders=ps.filter(p=>p.ground&&p.on===q.id);
   if(riders.length){
    r.sinking[q.id]=(r.sinking[q.id]||0)+dt;
    if(r.sinking[q.id]>=(q.sinkTime||1.2)){
     r.broken[q.id]=r.t+2.5;r.sinking[q.id]=0;
     for(const p of riders){p.ground=false;p.on=null;p.vy=Math.max(p.vy,80)}
    }
   }else r.sinking[q.id]=Math.max(0,(r.sinking[q.id]||0)-dt*.5);
  }
  for(const key of Object.keys(r.broken))if(r.broken[key]<=r.t)delete r.broken[key];
  for(const q of qs.filter(q=>q.type==='checkpoint'))if(ps.length&&ps.every(p=>p.ground&&p.on===q.id)){r.checkpoint=q.id;r.checkpointSpawn=ps.map((p,i)=>({x:q.x+q.w*(i+1)/(ps.length+1),y:q.y-24}))}
  if(reset){r.deaths++;ps.forEach((p,i)=>Object.assign(p,player(r.checkpointSpawn?.[i]||((i===0?r.level.spawns?.one:r.level.spawns?.two)||{x:80+i*50,y:r.level.height-100}))))}
  io.to(code).emit('state',{players:[...r.players].map(([id,p])=>({id,x:p.x,y:p.y,face:p.face,anim:p.anim,charge:p.charge})),platforms:mapPlatforms(r),hazards:hs,checkpoint:r.checkpoint,deaths:r.deaths,won:r.won,world:{width:r.level.width,height:r.level.height,background:r.level.background},mapName:r.level.name});
 }
},1000/60);

})();
