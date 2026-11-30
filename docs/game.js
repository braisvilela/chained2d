const socket = io();
let myId = null;
let latest = [];
let platforms = [];
let hazards = [];
let status = {};
let worldData = {width:800,height:700,background:null};
let mapId = new URLSearchParams(location.search).get('map');
let ready = false;
const mapChoice=document.querySelector('#mapChoice');
PagesMaps.all().then(list=>{for(const m of list){const o=document.createElement('option');o.value=m.id;o.textContent=m.name;mapChoice.append(o)}mapChoice.value=mapId||''}).catch(e=>console.error(e));
mapChoice.onchange=()=>{mapId=mapChoice.value||null};
const players = new Map();

const platformViews = new Map();
const hazardViews = new Map();
const counts = { idle: 10, walk: 10, run: 10, jump: 6, fall: 4, fall_loop: 3 };

const menu = document.querySelector('#menu');
const message = document.querySelector('#msg');
document.querySelector('#join').addEventListener('click', () => {
  const room = document.querySelector('#room').value.trim();
  if (!room) { message.textContent = 'Digite um código de sala.'; return; }
  message.textContent = 'Conectando à sala...';
  socket.emit('join', {room, mapId});
});
socket.on('errorMessage', text => { message.textContent = text; });
socket.on('joined', data => {
  myId = data.id;
  platforms = Array.isArray(data.platforms) ? data.platforms : [];
  latest = Array.isArray(data.players) ? data.players : [];
  hazards = Array.isArray(data.hazards) ? data.hazards : [];
  ready = true;
  worldData = data.world || worldData;
  thisScene?.applyWorld?.(worldData);
  menu.hidden = true;
});
socket.on('state', data => {
  if (data.world) { worldData = data.world; }
  latest = Array.isArray(data.players) ? data.players : [];
  platforms = Array.isArray(data.platforms) ? data.platforms : [];
  hazards = Array.isArray(data.hazards) ? data.hazards : [];
  status = data;
});
socket.on('disconnect', () => {
  ready = false;
  menu.hidden = false;
  message.textContent = 'Desconectado. Entre novamente.';
});
socket.on('connect_error', err => { message.textContent = `Falha na conexão: ${err.message}`; });

let thisScene = null;
const game = new Phaser.Game({
  type: Phaser.AUTO,
  width: 800,
  height: 600,
  parent: 'game-root',
  pixelArt: true,
  antialias: false,
  backgroundColor: '#263d59',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [class GameScene extends Phaser.Scene {
    constructor() { super({ key: 'GameScene' }); thisScene=this; }
    preload() {
      this.load.on('loaderror', file => console.error('[Chained2D] Falha ao carregar:', file.key, file.src));
      for (const key of Object.keys(counts)) this.load.spritesheet(key, `assets/charactersprites/male_hero_template-${key}.png`, { frameWidth: 128, frameHeight: 128 });
      this.load.spritesheet('sawAnimated', 'assets/objects/saw-animated-38x38.png', { frameWidth: 38, frameHeight: 38 });
      this.load.image('sawStatic', 'assets/objects/saw-static-38x38.png');
      this.load.image('spikedBall', 'assets/objects/spiked-ball-28x28.png');
      this.load.image('smallSpikes', 'assets/objects/spikes-16x16.png');
      this.load.image('chainLink', 'assets/objects/chain-link.png');
      this.load.image('chainRing', 'assets/objects/chain-ring.png');
      this.load.spritesheet('springAnimated', 'assets/objects/spring-animated-28x28.png', { frameWidth: 28, frameHeight: 28 });
      this.load.image('springIdle', 'assets/objects/spring-idle-28x28.png');
      this.load.image('superSpring','assets/objects/supertrampolim.png');
    }
    create() {
      for (const [key,count] of Object.entries(counts)) { if(!this.textures.exists(key))continue; this.anims.create({key,frames:this.anims.generateFrameNumbers(key,{start:0,end:count-1}),frameRate:key==='idle'?8:12,repeat:['jump','fall'].includes(key)?0:-1}); }
      if (this.textures.exists('sawAnimated')) this.anims.create({ key: 'sawSpin', frames: this.anims.generateFrameNumbers('sawAnimated', { start: 0, end: 7 }), frameRate: 14, repeat: -1 });
      if (this.textures.exists('springAnimated')) this.anims.create({ key: 'springBounce', frames: this.anims.generateFrameNumbers('springAnimated', { start: 0, end: 7 }), frameRate: 16, repeat: 0 });
      this.keys = this.input.keyboard.addKeys('A,D,W,S,SPACE,LEFT,RIGHT,UP,DOWN');
      this.drawWorldBackground();
      this.chain = this.add.graphics().setDepth(8);
      this.chainLinks = [];
      this.hudText = this.add.text(12, 10, 'Entre em uma sala para começar', { fontFamily: 'Arial', fontSize: '14px', color: '#ffffff', stroke: '#152033', strokeThickness: 3 }).setScrollFactor(0).setDepth(30);
      this.cameras.main.setBounds(0, 0, 800, 700);
      this.cameras.main.setScroll(0, 0);
      this.cameras.main.setBackgroundColor('#263d59');
      this.add.text(12, 34, 'A/D ou setas: mover  ·  C: trocar personagem  ·  Espaço/W: pular  ·  Segure S + Espaço: superpulo  ·  Na água: W/S sobe/desce', { fontFamily: 'Arial', fontSize: '12px', color: '#ffffff', stroke: '#152033', strokeThickness: 3 }).setScrollFactor(0).setDepth(30);
    }
    applyWorld(world) {
      if (!world) return;
      const width=world.width||800,height=world.height||700;
      this.cameras.main.setBounds(0,0,width,height);
      this.defaultBg?.destroy();this.drawWorldBackground();
      this.customBg?.destroy();this.customBg=null;
      this.bgSource?.pause?.();this.bgSource=null;this.bgAnimated=false;
      this.bgCanvasTexture?.destroy?.();this.bgCanvasTexture=null;
      const bg=world.background||{};
      this.cameras.main.setBackgroundColor(bg.color||'#263d59');
      if(bg.asset){
        const url='./fundos/'+encodeURIComponent(bg.asset);
        const ext=bg.asset.split('.').pop().toLowerCase();
        const source=['mp4','webm'].includes(ext)?document.createElement('video'):new Image();
        this.bgSource=source;this.bgAnimated=source.tagName==='VIDEO'||ext==='gif';
        if(source.tagName==='VIDEO'){source.src=url;source.loop=true;source.muted=true;source.playsInline=true;source.preload='auto';source.addEventListener('loadeddata',()=>{source.play().catch(()=>{});this.buildCustomBackground(bg,width,height)},{once:true});source.load()}
        else{source.onload=()=>this.buildCustomBackground(bg,width,height);source.onerror=()=>console.warn('Fundo não encontrado:',url);source.src=url}
      }else if(bg.dataUrl){
        const source=new Image();this.bgSource=source;this.bgAnimated=false;source.onload=()=>this.buildCustomBackground(bg,width,height);source.src=bg.dataUrl;
      }
    }
    buildCustomBackground(bg,width,height){
      const source=this.bgSource;if(!source)return;
      const w=source.videoWidth||source.naturalWidth,h=source.videoHeight||source.naturalHeight;
      if(!w||!h)return;
      const key='customMapBackground';
      if(this.textures.exists(key))this.textures.remove(key);
      this.bgCanvasTexture=this.textures.createCanvas(key,w,h);
      this.bgCanvasTexture.context.drawImage(source,0,0,w,h);this.bgCanvasTexture.refresh();
      const mode=bg.mode||'screen';
      if(mode==='repeat')this.customBg=this.add.tileSprite(0,0,width,height,key).setOrigin(0).setScrollFactor(1).setDepth(-30);
      else if(mode==='screen')this.customBg=this.add.image(this.scale.width/2,this.scale.height/2,key).setOrigin(.5).setScrollFactor(0).setDepth(-30);
      else{
        this.customBg=this.add.image(0,0,key).setOrigin(0).setScrollFactor(1).setDepth(-30);
        if(mode==='cover'){const scale=Math.max(width/w,height/h);this.customBg.setScale(scale)}
      }
      this.customBg.setName('customMapBackgroundObject');
      this.scale.off('resize',this.positionScreenBackground,this);
      this.positionScreenBackground=()=>{if(this.customBg&&mode==='screen')this.customBg.setPosition(this.scale.width/2,this.scale.height/2)};
      this.scale.on('resize',this.positionScreenBackground,this);
      this.defaultBg?.setVisible(false);
    }
    updateCustomBackground(){
      if(!this.bgAnimated||!this.bgSource||!this.bgCanvasTexture)return;
      const source=this.bgSource,w=source.videoWidth||source.naturalWidth,h=source.videoHeight||source.naturalHeight;
      if(!w||!h)return;
      const c=this.bgCanvasTexture.context;c.clearRect(0,0,w,h);c.drawImage(source,0,0,w,h);this.bgCanvasTexture.refresh();
    }
    drawWorldBackground() {
      const g = this.add.graphics().setDepth(-20); this.defaultBg = g;
      g.fillStyle(0x263d59, 1); g.fillRect(0, 0, worldData.width || 800, worldData.height || 700);
      g.fillStyle(0x17243a, 0.42);
      for (let i = 0; i < Math.ceil((worldData.height||700)/275); i++) {
        const x = (i * 173) % 760;
        const y = i * 275 + 120;
        g.fillRect(x, y, 64, 8); g.fillRect(x + 12, y - 8, 32, 8);
      }
      g.fillStyle(0x344e69, 0.55);
      for (let i = 0; i < Math.ceil((worldData.height||700)/350); i++) {
        const y = i * 350 + 80;
        g.fillRect(0, y, 800, 2);
      }
      // Decorative tile samples; the main platforms are drawn separately below.
      this.backgroundDecor=[];
      if (this.textures.exists('terrainTiles')) {
        for (let row = 0; row < Math.ceil((worldData.height||700)/88); row++) {
          const y = row * 88 + 35;
          const frame = [0, 1, 22, 23, 44, 45][row % 6];
          for (const x of (row % 2 ? [8, 776] : [24, 752])) {
            this.backgroundDecor.push(this.add.image(x, y, 'terrainTiles', frame).setOrigin(0, 0).setAlpha(0.5).setDepth(-10));
          }
        }
      }
    }
    platformColor(type) {
      return ({ normal: 0x8b684b, spring: 0x9b59e8, ice: 0x63c9df, sticky: 0x83a84f, ghost: 0xb7c7ed, sinking: 0xf2cf43, water: 0x3b9bd0, climbable: 0xa58a6b, moving: 0x789e68, blink: 0x9a82c9, checkpoint: 0x3cae91, finish: 0xe0b64f })[type] || 0x8b684b;
    }
    platformFrame(type) {
      return ({ normal: 0, spring: 0, ice: 8, crumble: 16, moving: 22, blink: 8, checkpoint: 22, finish: 22 })[type] ?? 0;
    }
    getPlatformView(p) {
      let view = platformViews.get(p.id);
      if (!view) {
        const graphics = this.add.graphics().setDepth(2);
        const tiles = [];
        const count = Math.ceil(p.w / 16);
        const canTile = this.textures.exists('groundTiles') && !['water','spring','sinking'].includes(p.type);
        if (canTile) {
          for (let i = 0; i < count; i++) {
            tiles.push(this.add.image(p.x + i * 16 + 8, p.y + 8, 'groundTiles', this.platformFrame(p.type)).setDepth(2));
          }
        }
        let extra = null;
        if (p.type === 'spring' && this.textures.exists('springIdle')) extra = this.add.image(p.x + p.w / 2, p.y - 8, 'springIdle').setDepth(4).setScale(1.15);
        if (p.type === 'checkpoint' && this.textures.exists('chainRing')) extra = this.add.image(p.x + p.w / 2, p.y - 13, 'chainRing').setDepth(4).setScale(1.8);
        if (p.type === 'finish' && this.textures.exists('springIdle')) extra = this.add.image(p.x + p.w / 2, p.y - 10, 'springIdle').setDepth(4).setTint(0xffd35a).setScale(1.5);
        if (p.type === 'crumble' && this.textures.exists('fallingOn')) extra = this.add.image(p.x + p.w / 2, p.y + 3, 'fallingOn', 0).setOrigin(0.5, 0).setDisplaySize(p.w, 10).setDepth(4);
        view = { graphics, tiles, extra, type: p.type };
        platformViews.set(p.id, view);
      }
      const visible = p.active !== false;
      view.graphics.clear();
      if (p.type === 'water') { view.graphics.fillStyle(0x329bd0, 0.35); view.graphics.fillRect(p.x,p.y-p.h,p.w,p.h*2); view.graphics.lineStyle(2,0x9deaff,0.8); for(let x=p.x+8;x<p.x+p.w;x+=22){view.graphics.beginPath();view.graphics.moveTo(x,p.y-p.h+5);view.graphics.lineTo(x+8,p.y-p.h+5);view.graphics.strokePath();} }
      if (!view.tiles.length && p.type !== 'water') {
        view.graphics.fillStyle(this.platformColor(p.type), visible ? 1 : 0.25);
        view.graphics.fillRect(p.x, p.y, p.w, p.h||16);
        view.graphics.fillStyle(0xffffff, visible ? 0.3 : 0.08);
        view.graphics.fillRect(p.x, p.y, p.w, Math.min(3,p.h||16));
      }
      view.tiles.forEach((tile, i) => {
        tile.setPosition(p.x + i * 16 + 8, p.y + 8).setVisible(visible).setAlpha(visible ? 1 : 0.25);
      });
      view.graphics.setVisible(true);
      if (view.extra) {
        view.extra.setPosition(p.x + p.w / 2, p.type === 'spring' ? p.y - 8 : p.type === 'checkpoint' ? p.y - 13 : p.type === 'finish' ? p.y - 10 : p.y + 3);
        view.extra.setVisible(visible || p.type === 'crumble');
        if (p.type === 'crumble') {
          view.extra.setTexture(visible ? 'fallingOn' : 'fallingOff');
          if (visible) view.extra.setFrame(Math.min(3, Math.floor((p.crack || 0) * 2)));
          view.extra.setAlpha(visible ? 1 : 0.75);
        }
      }
    }
    getHazardView(h) {
      let view = hazardViews.get(h.id);
      if (!view) {
        if ((h.type === 'sawAnimated') && this.textures.exists('sawAnimated') && this.anims.exists('sawSpin')) view = this.add.sprite(h.x, h.y, 'sawAnimated').play('sawSpin').setDepth(6);
        else if (h.type === 'sawStatic' && this.textures.exists('sawStatic')) view = this.add.image(h.x,h.y,'sawStatic').setDepth(6);
        else if (h.type === 'spring' && this.textures.exists('springIdle')) view = this.add.image(h.x,h.y,'springIdle').setDepth(6);
        else if (h.type === 'superSpring' && this.textures.exists('superSpring')) view = this.add.image(h.x,h.y,'superSpring').setDepth(6);
        else if (h.type === 'superSpring' && this.textures.exists('superSpring')) view = this.add.image(h.x,h.y,'superSpring').setDepth(6);
        else if (h.type === 'spikes' && this.textures.exists('smallSpikes')) view = this.add.image(h.x,h.y,'smallSpikes').setDepth(6);
        else if (this.textures.exists('spikedBall')) view = this.add.image(h.x, h.y, 'spikedBall').setDepth(6);
        else view = this.add.circle(h.x, h.y, 15, 0xe85b5b).setDepth(6);
        hazardViews.set(h.id, view);
      }
      view.setPosition(h.x, h.y).setRotation((h.angle || h.rotation || 0)*Math.PI/180).setScale(h.scale || 1);
      return view;
    }
    update() {
      if (!ready) return;
      const activeIds = new Set(platforms.map(p => p.id));
      for (const p of platforms) this.getPlatformView(p);
      for (const [id, view] of platformViews) {
        if (!activeIds.has(id)) {
          view.graphics.destroy(); view.tiles.forEach(t => t.destroy()); view.extra?.destroy(); platformViews.delete(id);
        }
      }
      const hazardIds = new Set(hazards.map(h => h.id));
      if (!this.objectRopes) this.objectRopes = this.add.graphics().setDepth(5);
      this.objectRopes.clear();
      for (const h of hazards) {
        if (h.motion === 'swing') { this.objectRopes.lineStyle(2,0xd7c79e,0.95); this.objectRopes.lineBetween(h.anchorX,h.anchorY,h.x,h.y); }
        const hv=this.getHazardView(h);
        if(h.type==='spring' && latest.some(p=>Math.hypot(p.x-h.x,p.y-h.y)<34) && (!hv.lastTrigger || this.time.now-hv.lastTrigger>500)){
          const animated=this.add.sprite(h.x,h.y,'springAnimated').setDepth(6).setScale(h.scale||1);
          hv.destroy(); hazardViews.set(h.id,animated); animated.lastTrigger=this.time.now;
          animated.play('springBounce');
          animated.once('animationcomplete',()=>{if(animated.active) { animated.setTexture('springIdle'); animated.setScale(h.scale||1); }});
        }
      }
      for (const [id, view] of hazardViews) if (!hazardIds.has(id)) { view.destroy(); hazardViews.delete(id); }
      const k = this.keys;
      socket.emit('input', { left: k.A.isDown || k.LEFT.isDown, right: k.D.isDown || k.RIGHT.isDown, jump: k.W.isDown || k.SPACE.isDown || k.UP.isDown, down: k.S.isDown || k.DOWN.isDown, up: k.W.isDown || k.UP.isDown });
      for (const [id, sprite] of players) if (!latest.some(p => p.id === id)) { sprite.destroy(); players.delete(id); }
      for (const p of latest) {
        let sprite = players.get(p.id);
        if (!sprite) {
          const initialAnim=this.textures.exists('idle')?'idle':'__DEFAULT';
          sprite = this.add.sprite(p.x, p.y, initialAnim).setOrigin(0.5, 0.625).setDepth(7).setScale(1.5);
          if (p.id !== myId) sprite.setTint(0x9fcaff);
          players.set(p.id, sprite);
        }
        sprite.setPosition(p.x, p.y).setFlipX(p.face < 0).setScale(1.5, p.anim === 'crouch' ? 1.0 : 1.5);
        const anim=p.anim==='crouch'?'idle':p.anim;
        if (this.anims.exists(anim) && sprite.anims.currentAnim?.key !== anim) sprite.play(anim, true);
      }
      this.chain.clear();
      if (latest.length === 2) {
        const [a, b] = latest;
        const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy), angle = Math.atan2(dy, dx);
        const count = Math.max(0, Math.floor(dist / 9) - 1);
        while (this.chainLinks.length < count) this.chainLinks.push(this.add.image(0, 0, this.textures.exists('chainLink') ? 'chainLink' : '__DEFAULT').setDepth(6).setScale(1.05));
        this.chainLinks.forEach((link, i) => {
          if (i < count) { const d = (i + 1) * dist / (count + 1); link.setPosition(a.x + Math.cos(angle) * d, a.y - 20 + Math.sin(angle) * d).setRotation(angle).setVisible(true); }
          else link.setVisible(false);
        });
        this.chain.lineStyle(2, 0x182331, 0.75); this.chain.lineBetween(a.x, a.y - 20, b.x, b.y - 20);
      } else this.chainLinks.forEach(link => link.setVisible(false));
      for (const p of latest) if (p.charge > 0) {
        this.chain.fillStyle(0x182331, 0.9); this.chain.fillRoundedRect(p.x - 24, p.y - 68, 48, 7, 3);
        this.chain.fillStyle(0x50df91, 1); this.chain.fillRoundedRect(p.x - 23, p.y - 67, 46 * p.charge, 5, 2);
      }
      if (latest.length) {
        const mine=latest.find(p=>p.id===myId);
        if(mine){const ownSprite=players.get(myId);if(ownSprite&&!this.cameraFollowing){this.cameras.main.startFollow(ownSprite,true,0.12,0.12);this.cameraFollowing=true}}
      }
      this.updateCustomBackground();
      this.hudText.setText(`Modo individual  |  Checkpoint: ${status.checkpoint || 0}  |  Quedas: ${status.deaths || 0}${status.won ? '  |  CHEGADA!' : ''}`);
    }
  }]
});
