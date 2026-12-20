
(() => {
"use strict";

const CFG = window.PD_CONFIG;
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d", { alpha: false });
const $ = id => document.getElementById(id);

const screens = [
  "mainMenu",
  "pauseScreen",
  "resultScreen",
  "shopScreen",
  "profileScreen",
  "dailyScreen",
  "settingsScreen"
];

const SAVE_KEY = "ignitionRealm_perfectDrop_vanilla_v1";

const defaultSave = () => ({
  version:1,
  coins:0,
  bestScore:0,
  totalDrops:0,
  perfectDrops:0,
  gamesPlayed:0,
  totalCoinsEarned:0,
  bestChain:0,
  currentLevel:1,
  levelsPlayed:0,
  highestLevelPlayed:0,
  levelsCompleted:0,
  dailyClaimed:"",
  settings:{music:true,sound:true,vibration:true},
  owned:{
    blocks:["block_default"],
    backgrounds:["bg_void"],
    effects:["fx_lime"],
    trails:["trail_none"]
  },
  equipped:{
    blocks:"block_default",
    backgrounds:"bg_void",
    effects:"fx_lime",
    trails:"trail_none"
  }
});

let save = loadSave();

function loadSave(){
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");

    if(!raw || raw.version !== 1) {
      return defaultSave();
    }

    const base = defaultSave();

    const loaded = {
      ...base,
      ...raw,
      settings:{...base.settings,...raw.settings},
      owned:{...base.owned,...raw.owned},
      equipped:{...base.equipped,...raw.equipped}
    };

    loaded.currentLevel = Math.max(
      1,
      Number(loaded.currentLevel)||1
    );

    loaded.levelsCompleted = Math.max(
      0,
      Number(loaded.levelsCompleted) || loaded.currentLevel-1
    );

    loaded.highestLevelPlayed = Math.max(
      Number(loaded.highestLevelPlayed)||0,
      loaded.currentLevel-1
    );

    loaded.levelsPlayed = Math.max(
      Number(loaded.levelsPlayed)||0,
      loaded.highestLevelPlayed
    );

    return loaded;

  } catch(e){
    return defaultSave();
  }
}

function persist(){
  try{
    localStorage.setItem(SAVE_KEY,JSON.stringify(save));
  }catch(e){
    toast("Save storage unavailable");
  }
}

function item(category,id){
  return CFG.catalog[category].find(x=>x.id===id) || CFG.catalog[category][0];
}

function equipped(category){
  return item(category,save.equipped[category]);
}

/* Device detection */

function detectMobile(){
  return (
    window.matchMedia("(pointer: coarse)").matches ||
    window.innerWidth <= 768
  );
}

let isMobile = detectMobile();

let W=1,H=1,DPR=1,raf=0,lastTime=0,state="menu";

let score=0,
    drops=0,
    chain=0,
    runBestChain=0,
    runCoins=0,
    speed=CFG.startingSpeed;

let cameraY=0,
    targetCameraY=0,
    moving=null,
    stack=[],
    particles=[],
    stars=[];

let screenScale=1,
    worldCenter=0,
    toastTimeout=null;

let audioCtx=null,
    musicOsc=null,
    musicGain=null,
    musicTimer=null;

let lastRunCompleted=false;
let completedRunLevel=1;

/* Responsive canvas */

function resize(){
  const rect=canvas.getBoundingClientRect();

  W=Math.max(1,rect.width);
  H=Math.max(1,rect.height);

  isMobile=detectMobile();

  // Slightly lower backing resolution on mobile to reduce GPU load.
  DPR=Math.min(
    window.devicePixelRatio||1,
    isMobile?1.5:2
  );

  canvas.width=Math.round(W*DPR);
  canvas.height=Math.round(H*DPR);

  ctx.setTransform(DPR,0,0,DPR,0,0);

  screenScale=Math.min(W/360,H/640);
  worldCenter=W/2;

  makeStars();

  if(state==="playing"){
    draw();
  }
}

function makeStars(){
  stars=Array.from({length:48},()=>({
    x:Math.random()*W,
    y:Math.random()*H,
    r:Math.random()*1.4+.3,
    a:Math.random()*.35+.08,
    phase:Math.random()*6
  }));
}

function showScreen(id){
  screens.forEach(s=>{
    $(s).classList.toggle("hidden",s!==id);
  });

  $("topHud").classList.toggle("hidden",id!=="__game");

  $("tapHint").classList.toggle(
    "hidden",
    id!=="__game" || state!=="playing"
  );
}

function showGameUI(){
  screens.forEach(s=>{
    $(s).classList.add("hidden");
  });

  $("topHud").classList.remove("hidden");
  $("tapHint").classList.remove("hidden");
  $("tapHint").textContent="TAP TO DROP";
}

function toast(message){
  const el=$("toast");

  el.textContent=message;
  el.classList.add("show");

  clearTimeout(toastTimeout);

  toastTimeout=setTimeout(()=>{
    el.classList.remove("show");
  },1800);
}

function updateWallets(){
  $("coinValue").textContent=save.coins;
  $("shopCoins").textContent=save.coins;
  $("menuLevel").textContent=save.currentLevel;
}

function updateHud(){
  $("levelValue").textContent=save.currentLevel;
  $("scoreValue").textContent=score;
  $("coinValue").textContent=save.coins;
}

function roundedRect(c,x,y,w,h,r){
  r=Math.max(0,Math.min(r,w/2,h/2));

  c.beginPath();
  c.moveTo(x+r,y);
  c.arcTo(x+w,y,x+w,y+h,r);
  c.arcTo(x+w,y+h,x,y+h,r);
  c.arcTo(x,y+h,x,y,r);
  c.arcTo(x,y,x+w,y,r);
  c.closePath();
}

function hexToRgb(hex){
  const n=parseInt((hex||"#ffffff").replace("#",""),16);

  return {
    r:(n>>16)&255,
    g:(n>>8)&255,
    b:n&255
  };
}

function shade(hex,amount){
  const c=hexToRgb(hex);

  return `rgb(${Math.max(0,Math.min(255,c.r+amount))},${Math.max(0,Math.min(255,c.g+amount))},${Math.max(0,Math.min(255,c.b+amount))})`;
}

function screenY(worldY){
  return H*.80-(worldY-cameraY)*screenScale;
}

function blockColor(index){
  const palette=[
    CFG.colors.pink,
    CFG.colors.purple,
    CFG.colors.cyan,
    CFG.colors.amber,
    CFG.colors.coral
  ];

  return palette[index%palette.length];
}

function makeBlock(x,y,width,color,movingBlock=false){
  const cosmetic=equipped("blocks");

  return {
    x,
    y,
    w:width,
    h:CFG.blockHeight,
    color:cosmetic.color||color,
    side:cosmetic.side||shade(color,-65),
    moving:movingBlock,
    dir:1,
    active:true,
    scaleX:1,
    scaleY:1,
    impact:0
  };
}

/* Speed calculation */

function getMaximumSpeed(){
  return isMobile
    ?CFG.mobileMaxSpeed
    :CFG.maxSpeed;
}

function getLevelSpeedBonus(){
  const increase=CFG.levelSpeedIncrease||6;
  return (save.currentLevel-1)*increase;
}

function getStartingSpeed(){
  const base=CFG.startingSpeed+getLevelSpeedBonus();

  const multiplier=isMobile
    ?(CFG.mobileSpeedMultiplier||1.2)
    :1;

  return Math.min(
    getMaximumSpeed(),
    base*multiplier
  );
}

function increaseSpeed(){
  const increase=CFG.speedIncrease;
  const multiplier=isMobile
    ?(CFG.mobileSpeedMultiplier||1.2)
    :1;

  speed=Math.min(
    getMaximumSpeed(),
    speed+(increase*multiplier)
  );
}

/* Game start */

function startGame(){
  score=0;
  drops=0;
  chain=0;
  runBestChain=0;
  runCoins=0;

  // Faster starting speed on higher levels.
  speed=getStartingSpeed();

  cameraY=0;
  targetCameraY=0;
  particles=[];
  stack=[];

  if(save.currentLevel>save.highestLevelPlayed){
    save.highestLevelPlayed=save.currentLevel;
    save.levelsPlayed++;
  }

  persist();

  stack.push(makeBlock(
    0,
    0,
    CFG.startingPlatformWidth,
    CFG.colors.cyan,
    false
  ));

  spawnMoving();

  state="playing";

  showGameUI();
  updateHud();
  startAudio();

  lastTime=performance.now();

  if(!raf){
    raf=requestAnimationFrame(loop);
  }
}

function spawnMoving(){
  const target=stack[stack.length-1];
  const width=target.w;

  const edge=Math.max(
    0,
    (CFG.worldWidth-width)/2-12
  );

  const fromLeft=drops%2===0;
  const x=fromLeft?-edge:edge;

  const spawnY=
    cameraY+
    (H*.55)/screenScale-
    CFG.blockHeight;

  moving=makeBlock(
    x,
    spawnY,
    width,
    blockColor(drops),
    true
  );

  moving.dir=fromLeft?1:-1;
  moving.speed=speed;
}

function startDrop(){
  if(state!=="playing" || !moving || moving.dropping){
    return;
  }

  moving.dropping=true;
  moving.dropVelocity=0;

  $("tapHint").textContent="DROPPING…";

  playTone(180,.045,"sine");
}

/* Drop resolution */

function resolveDrop(){
  const target=stack[stack.length-1];

  const left=Math.max(
    moving.x-moving.w/2,
    target.x-target.w/2
  );

  const right=Math.min(
    moving.x+moving.w/2,
    target.x+target.w/2
  );

  const overlap=right-left;

  if(overlap<=0){
    endRun(false);
    return;
  }

  const offset=Math.abs(moving.x-target.x);
  const perfect=offset<=CFG.perfectTolerance;

  const placedWidth=perfect?target.w:overlap;
  const placedX=perfect?target.x:(left+right)/2;

  const placed=makeBlock(
    placedX,
    target.y+target.h,
    placedWidth,
    moving.color,
    false
  );

  stack.push(placed);

  drops++;
  score+=perfect?2:1;

  if(perfect){
    chain++;

    runBestChain=Math.max(
      runBestChain,
      chain
    );

    spawnBurst(
      placedX,
      placed.y+placed.h/2,
      equipped("effects").color,
      18
    );

    playTone(660,.08,"triangle");

  }else{
    chain=0;

    spawnBurst(
      placedX,
      placed.y+placed.h/2,
      CFG.colors.cyan,
      7
    );

    playTone(340,.06,"sine");
  }

  const reward=perfect
    ?CFG.coinReward.perfect
    :CFG.coinReward.normal;

  addRunCoins(reward);

  if(
    perfect &&
    chain%CFG.coinReward.chainBonusEvery===0
  ){
    addRunCoins(CFG.coinReward.chainBonus);
  }

  save.totalDrops++;

  if(perfect){
    save.perfectDrops++;
  }

  save.bestChain=Math.max(
    save.bestChain,
    runBestChain
  );

  // Speed increases after every successful placement.
  increaseSpeed();

  targetCameraY=Math.max(
    0,
    stack.length*CFG.blockHeight-CFG.blockHeight*4
  );

  updateHud();

  if(drops>=CFG.levelTargetDrops){
    endRun(true);
    return;
  }

  spawnMoving();

  $("tapHint").textContent="TAP TO DROP";
}

function addRunCoins(amount){
  runCoins+=amount;
  save.coins+=amount;
  save.totalCoinsEarned+=amount;
  persist();
}

function endRun(completed){
  state="result";

  lastRunCompleted=completed;
  completedRunLevel=save.currentLevel;

  save.gamesPlayed++;
  save.bestScore=Math.max(save.bestScore,score);

  if(completed){
    save.levelsCompleted++;
    save.currentLevel++;
  }

  persist();
  stopAudio();

  $("resultLevel").textContent=completedRunLevel;
  $("resultScore").textContent=score;
  $("resultCoins").textContent=runCoins;
  $("resultChain").textContent=runBestChain;

  if(completed){
    $("resultEyebrow").textContent="LEVEL COMPLETED";
    $("resultTitle").textContent="PERFECT STACK";
    $("retryButton").textContent="NEXT LEVEL";
  }else{
    $("resultEyebrow").textContent="LEVEL FAILED";
    $("resultTitle").textContent="STACK ENDED";
    $("retryButton").textContent="RETRY LEVEL";
  }

  showScreen("resultScreen");
  updateWallets();
}

/* Pause and resume */

function pauseGame(){
  if(state!=="playing")return;

  state="paused";

  stopAudio();
  showScreen("pauseScreen");
}

function resumeGame(){
  if(state!=="paused")return;

  state="playing";

  showGameUI();

  lastTime=performance.now();

  startAudio();
}

/* Particles */

function addParticle(x,y,color,vx,vy,life,size){
  if(particles.length>=CFG.maxParticles){
    particles.shift();
  }

  particles.push({
    x,
    y,
    color,
    vx,
    vy,
    life,
    maxLife:life,
    size
  });
}

function spawnBurst(x,y,color,count){
  for(let i=0;i<count;i++){
    const a=Math.random()*Math.PI*2;
    const s=35+Math.random()*150;

    addParticle(
      x,
      y,
      color,
      Math.cos(a)*s,
      Math.sin(a)*s,
      .35+Math.random()*.45,
      1.5+Math.random()*3
    );
  }
}

/* Rendering */

function drawBackground(time){
  const bg=equipped("backgrounds");

  const g=ctx.createLinearGradient(0,0,W,H);

  g.addColorStop(0,bg.secondary||"#090611");
  g.addColorStop(.5,bg.color||"#100919");
  g.addColorStop(1,bg.secondary||"#090611");

  ctx.fillStyle=g;
  ctx.fillRect(0,0,W,H);

  for(const s of stars){
    ctx.globalAlpha=s.a*(.7+.3*Math.sin(time*.001+s.phase));
    ctx.fillStyle="#d9c8ff";
    ctx.fillRect(s.x,s.y,s.r,s.r);
  }

  ctx.globalAlpha=1;

  const sideW=W*.075;

  ctx.fillStyle="rgba(168,85,247,.07)";

  ctx.beginPath();
  ctx.moveTo(0,H*.17);
  ctx.lineTo(sideW,H*.21);
  ctx.lineTo(sideW,H*.72);
  ctx.lineTo(0,H*.77);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(W,H*.17);
  ctx.lineTo(W-sideW,H*.21);
  ctx.lineTo(W-sideW,H*.72);
  ctx.lineTo(W,H*.77);
  ctx.fill();

  ctx.strokeStyle="rgba(50,230,197,.16)";
  ctx.lineWidth=1;

  ctx.beginPath();
  ctx.moveTo(W*.12,H*.91);
  ctx.lineTo(W*.88,H*.91);
  ctx.stroke();

  const vignette=ctx.createRadialGradient(
    W/2,
    H/2,
    Math.min(W,H)*.15,
    W/2,
    H/2,
    Math.max(W,H)*.7
  );

  vignette.addColorStop(0,"rgba(0,0,0,0)");
  vignette.addColorStop(1,"rgba(0,0,0,.42)");

  ctx.fillStyle=vignette;
  ctx.fillRect(0,0,W,H);
}

function drawBlock(block,isMoving=false){
  if(!block)return;

  const x=W/2+(block.x-block.w/2)*screenScale;
  const y=screenY(block.y+block.h);

  const w=block.w*screenScale;
  const h=block.h*screenScale;
  const depth=Math.max(3,6*screenScale);
  const color=block.color;

  ctx.save();

  if(
    isMoving &&
    equipped("trails").color!=="transparent"
  ){
    ctx.globalAlpha=.32;
    ctx.fillStyle=equipped("trails").color;

    ctx.shadowColor=equipped("trails").color;
    ctx.shadowBlur=18;

    ctx.fillRect(
      x-12*screenScale,
      y+h*.3,
      w+24*screenScale,
      h*.4
    );

    ctx.globalAlpha=1;
  }

  ctx.shadowColor=color;
  ctx.shadowBlur=isMoving?18:10;

  ctx.fillStyle=shade(block.side,-15);

  ctx.beginPath();
  ctx.moveTo(x+w,y+3);
  ctx.lineTo(x+w+depth,y-depth+3);
  ctx.lineTo(x+w+depth,y+h-depth);
  ctx.lineTo(x+w,y+h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle=shade(color,35);

  ctx.beginPath();
  ctx.moveTo(x,y);
  ctx.lineTo(x+depth,y-depth);
  ctx.lineTo(x+w+depth,y-depth);
  ctx.lineTo(x+w,y);
  ctx.closePath();
  ctx.fill();

  const grad=ctx.createLinearGradient(
    x,y,x+w,y+h
  );

  grad.addColorStop(0,shade(color,22));
  grad.addColorStop(.55,color);
  grad.addColorStop(1,shade(color,-28));

  ctx.fillStyle=grad;

  roundedRect(
    ctx,
    x,
    y,
    w,
    h,
    Math.min(5,w*.07,h*.2)
  );

  ctx.fill();

  ctx.shadowBlur=0;
  ctx.strokeStyle="rgba(255,255,255,.6)";
  ctx.lineWidth=Math.max(1,screenScale);

  ctx.beginPath();
  ctx.moveTo(x+4,y+2);
  ctx.lineTo(x+w-4,y+2);
  ctx.stroke();

  ctx.strokeStyle="rgba(255,255,255,.12)";

  ctx.strokeRect(
    x+3,
    y+3,
    Math.max(0,w-6),
    Math.max(0,h-6)
  );

  ctx.restore();
}

function drawArenaGuide(){
  if(!moving||moving.dropping)return;

  const target=stack[stack.length-1];
  const y=screenY(target.y+target.h);

  const left=W/2+(target.x-target.w/2)*screenScale;
  const right=W/2+(target.x+target.w/2)*screenScale;

  ctx.save();

  ctx.strokeStyle="rgba(214,255,79,.65)";
  ctx.lineWidth=1;
  ctx.setLineDash([4,6]);

  ctx.beginPath();
  ctx.moveTo(left,y);
  ctx.lineTo(right,y);
  ctx.stroke();

  ctx.setLineDash([]);

  ctx.fillStyle=equipped("effects").color;

  ctx.fillRect(
    (left+right)/2-2,
    y-2,
    4,
    4
  );

  ctx.restore();
}

function drawParticles(dt){
  for(let i=particles.length-1;i>=0;i--){
    const p=particles[i];

    // Particle simulation is performed here only once per frame.
    p.x+=p.vx*dt;
    p.y+=p.vy*dt;
    p.vy+=190*dt;
    p.life-=dt;

    if(p.life<=0){
      particles.splice(i,1);
      continue;
    }

    ctx.globalAlpha=Math.max(
      0,
      p.life/p.maxLife
    );

    ctx.fillStyle=p.color;

    const sx=W/2+p.x*screenScale;
    const sy=screenY(p.y);

    ctx.shadowColor=p.color;
    ctx.shadowBlur=8;

    ctx.fillRect(
      sx,
      sy,
      p.size*screenScale,
      p.size*screenScale
    );
  }

  ctx.globalAlpha=1;
  ctx.shadowBlur=0;
}

function draw(time=0,dt=0){
  drawBackground(time);

  ctx.save();

  for(let i=0;i<stack.length;i++){
    drawBlock(stack[i],false);
  }

  if(moving){
    drawBlock(moving,true);
  }

  drawArenaGuide();
  drawParticles(dt);

  ctx.restore();
}

/* Game update */

function update(dt){
  if(state!=="playing")return;

  if(moving){
    if(moving.dropping){
      moving.dropVelocity+=1500*dt;
      moving.y-=moving.dropVelocity*dt;

      const target=stack[stack.length-1];

      if(moving.y<=target.y+target.h){
        moving.y=target.y+target.h;
        resolveDrop();
      }

    }else{
      moving.x+=moving.dir*moving.speed*dt;

      const edge=(CFG.worldWidth-moving.w)/2-12;

      if(moving.x>=edge){
        moving.x=edge;
        moving.dir=-1;
      }

      if(moving.x<=-edge){
        moving.x=-edge;
        moving.dir=1;
      }
    }
  }

  cameraY+=(targetCameraY-cameraY)*(1-Math.exp(-5*dt));

  // Particle updates are intentionally not performed here.
  // drawParticles() handles them once per rendered frame.
}

/* Animation loop */

function loop(now){
  raf=0;

  if(state!=="playing")return;

  // Preserve elapsed time better on slower devices.
  // The previous 0.04 cap caused slow-motion movement at low FPS.
  const dt=Math.min(
    .1,
    Math.max(0,(now-lastTime)/1000)
  );

  lastTime=now;

  update(dt);
  draw(now,dt);

  raf=requestAnimationFrame(loop);
}

function stopLoop(){
  if(raf){
    cancelAnimationFrame(raf);
    raf=0;
  }
}

/* Sound */

function playTone(freq,duration,type="sine"){
  if(!save.settings.sound)return;

  try{
    audioCtx=audioCtx||new (
      window.AudioContext||window.webkitAudioContext
    )();

    if(audioCtx.state==="suspended"){
      audioCtx.resume();
    }

    const osc=audioCtx.createOscillator();
    const gain=audioCtx.createGain();

    osc.type=type;
    osc.frequency.setValueAtTime(
      freq,
      audioCtx.currentTime
    );

    gain.gain.setValueAtTime(
      .0001,
      audioCtx.currentTime
    );

    gain.gain.exponentialRampToValueAtTime(
      .08,
      audioCtx.currentTime+.008
    );

    gain.gain.exponentialRampToValueAtTime(
      .0001,
      audioCtx.currentTime+duration
    );

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start();
    osc.stop(audioCtx.currentTime+duration+.02);

  }catch(e){}
}

function startAudio(){
  if(!save.settings.music)return;

  try{
    audioCtx=audioCtx||new (
      window.AudioContext||window.webkitAudioContext
    )();

    if(audioCtx.state==="suspended"){
      audioCtx.resume();
    }

    stopMusic();

    musicOsc=audioCtx.createOscillator();
    musicGain=audioCtx.createGain();

    musicOsc.type="sine";
    musicOsc.frequency.value=55;
    musicGain.gain.value=.012;

    musicOsc.connect(musicGain);
    musicGain.connect(audioCtx.destination);

    musicOsc.start();

    musicTimer=setInterval(()=>{
      if(musicOsc&&audioCtx){
        musicOsc.frequency.setTargetAtTime(
          55+Math.random()*8,
          audioCtx.currentTime,
          .3
        );
      }
    },1800);

  }catch(e){}
}

function stopMusic(){
  if(musicTimer){
    clearInterval(musicTimer);
  }

  musicTimer=null;

  try{
    musicOsc?.stop();
  }catch(e){}

  musicOsc=null;
  musicGain=null;
}

function stopAudio(){
  stopMusic();
}

/* Shop */

function renderShop(category="blocks"){
  $("shopItems").innerHTML="";

  $("shopTabs").querySelectorAll("button").forEach(b=>{
    b.classList.toggle(
      "active",
      b.dataset.category===category
    );
  });

  CFG.catalog[category].forEach(it=>{
    const owned=save.owned[category].includes(it.id);
    const isEquipped=save.equipped[category]===it.id;
    const color=it.color||it.secondary||"#A855F7";

    const card=document.createElement("article");
    card.className="shopItem";

    card.innerHTML=`
      <div class="swatch" style="--swatch:${color}"></div>
      <h3>${it.name}</h3>
      <p>${owned?"OWNED":`◈ ${it.price} COINS`}</p>
      <button class="${isEquipped?"equipped":""}">
        ${isEquipped?"EQUIPPED":owned?"EQUIP":`BUY · ${it.price}`}
      </button>
    `;

    card.querySelector("button").addEventListener("click",()=>{
      if(!owned){
        if(save.coins<it.price){
          toast("Not enough coins");
          return;
        }

        save.coins-=it.price;
        save.owned[category].push(it.id);

        toast(`${it.name} unlocked`);
      }

      save.equipped[category]=it.id;

      persist();
      updateWallets();
      renderShop(category);
    });

    $("shopItems").appendChild(card);
  });
}

/* Profile */

function renderProfile(){
  $("profileCurrentLevel").textContent=save.currentLevel;
  $("profileLevelsPlayed").textContent=save.levelsPlayed;
  $("profileLevelsCompleted").textContent=save.levelsCompleted;
  $("profileBest").textContent=save.bestScore;
  $("profileDrops").textContent=save.totalDrops;
  $("profilePerfect").textContent=save.perfectDrops;
  $("profileChain").textContent=save.bestChain;
  $("profileGames").textContent=save.gamesPlayed;
  $("profileEarned").textContent=save.totalCoinsEarned;
}

/* Daily reward */

function openDaily(){
  const today=new Date().toISOString().slice(0,10);
  const claimed=save.dailyClaimed===today;

  $("dailyMessage").textContent=claimed
    ?"Today's reward has already been claimed. Come back tomorrow."
    :"Your daily reward is ready.";

  $("claimDailyButton").disabled=claimed;

  $("claimDailyButton").textContent=claimed
    ?"ALREADY CLAIMED"
    :"CLAIM REWARD";

  $("claimDailyButton").style.opacity=claimed?".45":"1";

  showScreen("dailyScreen");
}

function claimDaily(){
  const today=new Date().toISOString().slice(0,10);

  if(save.dailyClaimed===today)return;

  save.dailyClaimed=today;
  save.coins+=CFG.dailyReward;
  save.totalCoinsEarned+=CFG.dailyReward;

  persist();

  $("dailyMessage").textContent="Reward added to your wallet.";
  $("claimDailyButton").disabled=true;
  $("claimDailyButton").textContent="CLAIMED";

  updateWallets();
  toast(`+${CFG.dailyReward} coins`);
}

/* Main menu */

function openMenu(){
  state="menu";

  stopLoop();
  stopAudio();

  showScreen("mainMenu");
  updateWallets();
  draw(performance.now(),0);
}

/* Input and buttons */

canvas.addEventListener("pointerdown",e=>{
  if(state==="playing"){
    e.preventDefault();
    startDrop();
  }
});

$("playButton").addEventListener("click",()=>{
  startGame();
});

$("pauseButton").addEventListener("click",pauseGame);

$("hudHome").addEventListener("click",()=>{
  openMenu();
});

$("resumeButton").addEventListener("click",resumeGame);

$("restartButton").addEventListener("click",()=>{
  startGame();
});

$("pauseHomeButton").addEventListener("click",openMenu);

$("retryButton").addEventListener("click",()=>{
  startGame();
});

$("resultHomeButton").addEventListener("click",openMenu);

$("shopButton").addEventListener("click",()=>{
  renderShop();
  showScreen("shopScreen");
});

$("profileButton").addEventListener("click",()=>{
  renderProfile();
  showScreen("profileScreen");
});

$("dailyButton").addEventListener("click",openDaily);

$("settingsButton").addEventListener("click",()=>{
  showScreen("settingsScreen");
});

$("claimDailyButton").addEventListener("click",claimDaily);

$("shopTabs").addEventListener("click",e=>{
  const b=e.target.closest("[data-category]");

  if(b){
    renderShop(b.dataset.category);
  }
});

document.querySelectorAll("[data-back]").forEach(b=>{
  b.addEventListener("click",openMenu);
});

/* Settings */

$("musicToggle").checked=save.settings.music;
$("soundToggle").checked=save.settings.sound;
$("vibrationToggle").checked=save.settings.vibration;

$("musicToggle").addEventListener("change",e=>{
  save.settings.music=e.target.checked;
  persist();

  if(state==="playing"){
    e.target.checked?startAudio():stopAudio();
  }
});

$("soundToggle").addEventListener("change",e=>{
  save.settings.sound=e.target.checked;
  persist();
});

$("vibrationToggle").addEventListener("change",e=>{
  save.settings.vibration=e.target.checked;
  persist();
});

/* Keyboard */

window.addEventListener("keydown",e=>{
  if(e.code==="Space"||e.code==="Enter"){
    if(state==="playing"){
      e.preventDefault();
      startDrop();
    }
  }

  if(e.code==="Escape"){
    if(state==="playing"){
      pauseGame();
    }else if(state==="paused"){
      resumeGame();
    }
  }
});

/* Device events */

window.addEventListener("resize",resize);

window.addEventListener("orientationchange",()=>{
  setTimeout(resize,120);
});

document.addEventListener("visibilitychange",()=>{
  if(document.hidden&&state==="playing"){
    pauseGame();
  }
});

window.addEventListener("contextmenu",e=>{
  e.preventDefault();
});

/* Initialization */

resize();
updateWallets();
openMenu();

})();
