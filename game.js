import { createFrame, clearFrame, createFx, composite, torch as torchEffect, collectBurst as collectBurstEffect } from './vendor-pixelfx-effects.js';
import { levels, boundaryFor } from './levels.js';
import { lanternCampaign } from './campaign.js';
import { campaignObjectives, levelObjectives } from './objectives.js';
import { routesByLevel } from './routes.js';

const canvas = document.querySelector('#game');
const ctx = canvas.getContext('2d');
const fxCanvas = document.querySelector('#fx-layer');
const fxCtx = fxCanvas.getContext('2d');
const chargeFill = document.querySelector('#charge-fill');
const chargeValue = document.querySelector('#charge-value');
const sparkCount = document.querySelector('#spark-count b');
const resourceLabel = document.querySelector('#resource-label');
const levelCaption = document.querySelector('#scene-caption');
const objectiveLabel = document.querySelector('#objective-label');
const screen = document.querySelector('#screen');
const screenTitle = document.querySelector('#screen-title');
const screenCopy = document.querySelector('#screen-copy');
const startButton = document.querySelector('#start-button');
const levelList = document.querySelector('#level-list');
const toast = document.querySelector('#toast');
const objectiveKicker = document.querySelector('#objective-kicker');
const objectiveTitle = document.querySelector('#objective-title');
const objectiveContext = document.querySelector('#objective-context');
const objectiveSteps = document.querySelector('#objective-steps');

const W = canvas.width;
const H = canvas.height;
const keys = new Set();
const saveKey = 'last-lantern-level';
let unlockedLevel = Math.max(1,Math.min(levels.length,Number(localStorage.getItem(saveKey))||1));
let selectedLevel = 0, currentLevelIndex = 0, currentLevelData, walls = [];
let player, sparks, batteries, shadows, charge, active=false, finished=false, screenMode='menu', lastTime = 0, toastTimer;
let anchors=[], decoy=null, decoyCooldown=0, alarm=0, alarmWarned=false, alarmCriticalWarned=false, mirrorOrientation=0, mechanismLit=false;
let activeCampaign=false,currentZoneIndex=0,currentZoneData=null,campaignCheckpoint=null,fuseCollected=false,powerOn=false,beaconLit=false;
let activeRoute=false,routeRoomStates=[],routeRoomState=null,routeNoiseOn=false;
let lanternOn=true,focusHeld=false,attention=0,reinforcementSent=false,respawnGuard=0,lowChargeWarned=false,pulseTime=0;
let pulseCooldown=0,dashTime=0,dashCooldown=0,lanternFlash=0,zoneFlash=0;
let lanternFxAlpha=0;
const storySeen=new Set();
let objectiveRenderKey='';
const torchFrame = createFrame(72, 120);
const torchImage = ctx.createImageData(72, 120);
const torchCanvas = document.createElement('canvas');
torchCanvas.width = 72;
torchCanvas.height = 120;
const torchCtx = torchCanvas.getContext('2d');
const lanternFlame = createFx(torchEffect, {x:36,y:94,seed:19});
const bursts = [];
const fireflies = [
  {x:132,y:190,phase:.2,speed:.61}, {x:384,y:254,phase:2.3,speed:.48},
  {x:735,y:250,phase:1.1,speed:.55}, {x:856,y:468,phase:4.1,speed:.44},
  {x:322,y:500,phase:3.3,speed:.52}
];

function isRoomRun(){return activeCampaign||activeRoute;}

function initialShadowFacing(x,y){
  const dx=x-player.x,dy=y-player.y,length=Math.hypot(dx,dy)||1;
  return {faceX:dx/length,faceY:dy/length};
}

const storyLines = [
  ['Авария оборвала городскую цепь света. Хранитель последнего фонаря ищет способ вернуть питание.', 'В щите ещё теплится ток. Его хватит, чтобы разбудить маяк.', 'Старые зеркала хранят путь света между районами.', 'Если маяк вспыхнет, город ещё можно удержать во тьме.'],
  ['Станция погасла вместе с городом. Старые сигналы всё ещё указывают путь.', 'Платформы питаются раздельно: выбери порядок и не выдай себя патрулю.'],
  ['Мастерская замерла в момент аварии. Части механизма разбросаны по цехам.', 'Когда пресс оживёт, шум привлечёт тени. Используй его короткое окно.'],
  ['Вода скрыла улицу, но зеркала всё ещё могут провести луч.', 'На сухих островках свет держится дольше, чем на затопленной мостовой.'],
  ['Архив пережил аварию. Записи спрятаны в знаках и отражениях.', 'Порядок света записан в символах, а не в старых инструкциях.'],
  ['Рынок полон чужих огней. Не всякий свет ведёт к безопасному проходу.', 'Тени следят за рядами: отвлеки их и выбери, какую улицу вернуть городу.'],
  ['В башне цепь питания поднимается этаж за этажом.', 'Лампы гаснут быстро. Перебегай между ними, пока остаётся безопасный путь.'],
  ['У маяка сходятся все линии города. Заряда на каждую ошибку не хватит.', 'Последний свет зависит от порядка, в котором ты соберёшь цепь.']
];

function storyLine(levelIndex,zoneIndex){
  return storyLines[levelIndex]?.[Math.min(zoneIndex,storyLines[levelIndex].length-1)]||'Каждый восстановленный огонь оттесняет тьму от города.';
}

function revealStory(levelIndex,zoneIndex){
  const key=`${levelIndex}:${zoneIndex}`;
  if(storySeen.has(key))return '';
  storySeen.add(key);return `«${storyLine(levelIndex,zoneIndex)}»`;
}

function objectiveModel() {
  const levelIndex=screenMode==='menu'?selectedLevel:currentLevelIndex;
  const levelData=levels[levelIndex];
  if(!levelData)return {title:'Цели уровня',context:'Выбери уровень',steps:[]};
  const isCampaign=levelIndex===0;
  const isFinished=screenMode==='complete'&&finished;
  let context=levelData.name;
  let steps;
  if(isCampaign){
    context=screenMode==='menu'?'Экспедиция · четыре связанные зоны':`Экспедиция · зона ${currentZoneIndex+1}/4 · ${currentZoneData.name}`;
    const progress=screenMode==='menu'?[false,false,false,false]:[fuseCollected,powerOn,mechanismLit,beaconLit];
    steps=campaignObjectives.map((text,index)=>({text,done:isFinished||progress[index]}));
  }else if(routesByLevel[levelIndex]){
    const inSelectedLevel=screenMode!=='menu'&&levelIndex===currentLevelIndex;
    const route=routesByLevel[levelIndex];
    const roomData=inSelectedLevel?currentZoneData:route[0];
    context=screenMode==='menu'?`${levelData.name} · ${route.length} связанных зон`:`${levelData.name} · ${roomData.name}`;
    const steps=route.flatMap((room,roomIndex)=>room.steps.map((step,stepIndex)=>({text:step.text,done:isFinished||Boolean(inSelectedLevel&&(roomIndex<currentZoneIndex||roomIndex===currentZoneIndex&&stepIndex<routeRoomState.stepIndex))})));
    return {title:isFinished?'Итоги уровня':'Цели уровня',context,steps};
  }else{
    const index=levelIndex;
    const inSelectedLevel=screenMode!=='menu'&&index===currentLevelIndex;
    const sparksFound=inSelectedLevel?(sparks?.filter(s=>s.found).length||0):0;
    const batteriesFound=inSelectedLevel?(batteries?.filter(b=>b.collected).length||0):0;
    const anchorsLit=inSelectedLevel?(anchors?.filter(a=>a.used).length||0):0;
    const definitions=levelObjectives[index]||[levelData.goal];
    const checks=[
      [inSelectedLevel&&sparksFound>=(levelData.requiredSparks||0),isFinished],
      [inSelectedLevel&&sparksFound>=(levelData.requiredSparks||0),isFinished],
      [inSelectedLevel&&batteriesFound>=(levelData.requiredBatteries||0),isFinished],
      [inSelectedLevel&&anchorsLit>=(levelData.requiredAnchors||0),isFinished],
      [inSelectedLevel&&sparksFound>=(levelData.requiredSparks||0),isFinished],
      [inSelectedLevel&&mechanismLit,isFinished],
      [isFinished],
      [inSelectedLevel&&anchorsLit>=(levelData.requiredAnchors||0),inSelectedLevel&&mechanismLit,isFinished]
    ];
    steps=definitions.map((text,i)=>({text,done:isFinished||Boolean(checks[index]?.[i])}));
  }
  return {title:isFinished?'Итоги уровня':'Цели уровня',context,steps};
}

function updateObjectivePanel() {
  const model=objectiveModel();
  const completed=model.steps.map(step=>step.done?'1':'0').join('');
  const progressKey=`${currentLevelIndex}|${model.context}|${completed}`;
  const renderKey=`${progressKey}|${model.title}|${finished}`;
  if(renderKey===objectiveRenderKey)return;
  objectiveRenderKey=renderKey;
  const current=model.steps.findIndex(step=>!step.done);
  objectiveTitle.textContent=model.title==='Итоги уровня'?'Все задачи выполнены':model.steps[current]?.text||'Все шаги выполнены';
  objectiveKicker.textContent=model.title==='Итоги уровня'?'ИТОГ':`ШАГ ${Math.max(1,current+1)} ИЗ ${model.steps.length}`;
  objectiveContext.textContent=model.context;
  objectiveSteps.replaceChildren();
  const next=current>=0?current+1:-1;
  if(next>=0&&model.steps[next]){
    const step=model.steps[next];
    const item=document.createElement('li');
    item.className='is-next';
    const mark=document.createElement('span');mark.className='objective-mark';mark.textContent='›';
    const label=document.createElement('span');label.className='objective-step-text';label.textContent=step.text;
    item.append(mark,label);objectiveSteps.append(item);
  }
}

function renderLevelList() {
  levelList.replaceChildren();
  levels.forEach((level,index)=>{
    const button=document.createElement('button');
    const unlocked=index<unlockedLevel, cleared=index<unlockedLevel-1;
    button.type='button';button.className='level-option';
    if(index===selectedLevel)button.classList.add('selected');
    if(!unlocked)button.classList.add('locked');
    button.disabled=!unlocked;button.dataset.level=String(index);
    const status=cleared?'ПРОЙДЕН':unlocked?'ОТКРЫТ':'ЗАКРЫТ';
  button.innerHTML=`<span class="level-number">${String(index+1).padStart(2,'0')}</span><span class="level-name">${level.name}</span><span class="level-status">${status}</span>`;
    levelList.append(button);
  });
}

function showMenu() {
  active=false;finished=false;screenMode='menu';
  screenTitle.innerHTML='Последний<br>фонарь';
  screenCopy.innerHTML='После аварии город погрузился во тьму. Хранитель последнего фонаря должен восстановить цепь питания и зажечь маяк, пока тьма не поглотила улицы.';
  levelList.hidden=false;renderLevelList();
  startButton.innerHTML=`Начать · ${levels[selectedLevel].name} <span>→</span>`;
  screen.classList.add('screen-visible');
  updateObjectivePanel();
}

function startLevel(index) {
  if(index>=unlockedLevel)return;
  storySeen.clear();currentLevelIndex=index;selectedLevel=index;currentLevelData=levels[index];
  activeCampaign=index===0;
  activeRoute=!activeCampaign&&Boolean(routesByLevel[index]);
  routeRoomStates=[];routeRoomState=null;routeNoiseOn=false;
  if(activeCampaign){fuseCollected=false;powerOn=false;beaconLit=false;attention=0;reinforcementSent=false;currentZoneIndex=0;loadCampaignZone(0,true);charge=70;lanternOn=true;focusHeld=false;pulseTime=0;pulseCooldown=0;dashTime=0;dashCooldown=0;}
  else if(activeRoute){attention=0;reinforcementSent=false;currentZoneIndex=0;loadRouteRoom(0,'west');lanternOn=true;focusHeld=false;pulseTime=0;pulseCooldown=0;dashTime=0;dashCooldown=0;}
  else {
    currentZoneData=null;
    walls=[...boundaryFor(currentLevelData),...currentLevelData.structures,...currentLevelData.decor];
    player={...currentLevelData.start,r:11,step:0};
    sparks=currentLevelData.sparks.map(s=>({...s,found:false,pulse:Math.random()*6}));
    batteries=currentLevelData.batteries.map(b=>({...b,collected:false,pulse:Math.random()*6}));
    shadows=currentLevelData.shadows.map((s,i)=>({...s,r:16,phase:i*1.8,homeX:s.x,homeY:s.y,patrol:0,mode:'patrol',alert:false,fleeing:false,hitCooldown:0,warned:false,...initialShadowFacing(s.x,s.y),lastSeen:null,searchLeft:0,searchPause:0,detectionFlash:0,stun:0,attack:0,attackCooldown:1.2}));
    anchors=currentLevelData.anchors?.map(a=>({...a,active:false,remaining:0,used:false}))||[];
    lanternOn=true;focusHeld=false;
  }
  bursts.length=0;lanternFlash=0;lanternFxAlpha=lanternOn&&charge>0?1:0;
  decoy=null;decoyCooldown=0;alarm=0;alarmWarned=false;alarmCriticalWarned=false;
  mirrorOrientation=currentLevelData.mirror?.orientation||0;mechanismLit=false;
  if(!isRoomRun())charge=currentLevelData.initialCharge;else if(activeRoute)charge=currentLevelData.routeCharge||78;active=true;finished=false;screenMode='playing';
  levelList.hidden=true;screen.classList.remove('screen-visible');
  levelCaption.innerHTML=`<span class="caption-dot"></span> ${isRoomRun()?currentZoneData.name.toUpperCase():currentLevelData.caption}`;
  objectiveLabel.textContent=activeCampaign?lanternCampaign.stages[currentZoneIndex].task.toUpperCase():activeRoute?currentZoneData.steps[routeRoomState.stepIndex]?.text?.toUpperCase()||currentLevelData.goal.toUpperCase():currentLevelData.goal.toUpperCase();
  if(activeCampaign)showToast(`${lanternCampaign.stages[currentZoneIndex].hint} ${revealStory(index,currentZoneIndex)}`,4300);
  else if(activeRoute)showToast(`ЗОНА ${currentZoneIndex+1}/${routesByLevel[index].length} · ${currentZoneData.name}. ${revealStory(index,currentZoneIndex)}`,3800);
  else if(currentLevelData.intro)showToast(currentLevelData.intro,3600);
  updateHud();
}

function loadRouteRoom(index,side='west'){
  const previousChoice=routeRoomState?.chosenRoute;
  currentZoneIndex=index;currentZoneData=routesByLevel[currentLevelIndex][index];
  bursts.length=0;lanternFlash=0;
  const edge=[{x:0,y:0,w:960,h:34},{x:0,y:606,w:960,h:34},{x:0,y:0,w:34,h:254},{x:0,y:386,w:34,h:254},{x:926,y:0,w:34,h:254},{x:926,y:386,w:34,h:254}];
  walls=[...edge,...currentZoneData.walls];
  routeRoomState=routeRoomStates[index]||{stepIndex:0,activated:{},sequenceIndex:0,sequenceSolved:false,chosenRoute:null,mirrorOrientation:currentZoneData.mirror?.orientation||0,reflectorOrientations:(currentZoneData.mirrors||[]).map(m=>m.orientation),mechanismLit:false,sparksFound:[],batteriesFound:[],anchorsUsed:[],decoyUsed:false,noise:false};
  routeRoomStates[index]=routeRoomState;routeNoiseOn=routeRoomState.noise;
  const marketEntry=currentLevelIndex===5&&index===1&&previousChoice?{x:58,y:previousChoice==='north-gate'?160:480}:currentZoneData.entry;
  const spawn=side==='east'?{x:900,y:320}:marketEntry;
  player={...spawn,r:11,step:0,faceX:side==='east'?-1:1,faceY:0};
  sparks=currentZoneData.sparks.map((s,i)=>({...s,found:routeRoomState.sparksFound.includes(i),pulse:i*1.1}));
  batteries=currentZoneData.batteries.map((b,i)=>({...b,collected:routeRoomState.batteriesFound.includes(i),pulse:i*1.2}));
  shadows=currentZoneData.shadows.map((s,i)=>({...s,type:s.type||'hunter',r:16,phase:i*1.8,homeX:s.x,homeY:s.y,patrol:0,mode:'patrol',alert:false,fleeing:false,hitCooldown:0,warned:false,stun:0,attack:0,attackCooldown:1.3,...initialShadowFacing(s.x,s.y),lastSeen:null,searchLeft:0,searchPause:0,detectionFlash:0}));
  anchors=(currentZoneData.anchors||[]).map((a,i)=>({...a,active:false,remaining:0,used:routeRoomState.anchorsUsed.includes(i)}));
  mirrorOrientation=routeRoomState.mirrorOrientation;mechanismLit=routeRoomState.mechanismLit;decoy=null;
  campaignCheckpoint={...currentZoneData.checkpoint};zoneFlash=.28;
  levelCaption.innerHTML=`<span class="caption-dot"></span> ${currentZoneData.name.toUpperCase()}`;
}

function routeRoomGateOpen(){
  if(!activeRoute)return false;
  const step=currentZoneData.steps[routeRoomState.stepIndex];
  return routeRoomState.stepIndex>=currentZoneData.steps.length||step?.type==='reach';
}

function routeStepSatisfied(step){
  if(!step)return false;
  if(step.type==='collect')return (step.item==='battery'?batteries.filter(b=>b.collected).length:sparks.filter(s=>s.found).length)>=(step.count||1);
  if(step.type==='activate')return Boolean(routeRoomState.activated[step.target]);
  if(step.type==='sequence')return routeRoomState.sequenceSolved;
  if(step.type==='mirror')return mechanismLit;
  if(step.type==='mirrorChain')return (currentZoneData.mirrors||[]).every((mirror,index)=>(routeRoomState.reflectorOrientations?.[index]??mirror.orientation)===mirror.targetOrientation);
  if(step.type==='anchors')return anchors.filter(a=>a.used).length>=(step.count||1);
  if(step.type==='decoy')return routeRoomState.decoyUsed;
  return false;
}

function advanceRouteStep(reachedExit=false){
  if(!activeRoute)return;
  const step=currentZoneData.steps[routeRoomState.stepIndex];
  if(!routeStepSatisfied(step)&&!(reachedExit&&step?.type==='reach'))return;
  routeRoomState.stepIndex++;
  const next=currentZoneData.steps[routeRoomState.stepIndex];
  spawnBurst(player.x,player.y,['#211a12','#60481e','#aa7d2c','#e9c258','#fff0a4','#ffffff']);
  showToast(next?`ЦЕЛЬ ОБНОВЛЕНА · ${next.text}`:'ПРОХОД ОТКРЫТ · ИДИ К ДВЕРИ',2100);
  updateHud();
}

function routeCollectStepChanged(){
  if(!activeRoute)return;
  const step=currentZoneData.steps[routeRoomState.stepIndex];
  if(step?.type==='collect'&&routeStepSatisfied(step))advanceRouteStep();
}

function interactRouteRoom(){
  const step=currentZoneData.steps[routeRoomState.stepIndex];
  const nearby=(currentZoneData.props||[]).find(p=>Math.hypot(player.x-p.x,player.y-p.y)<48);
  if(step?.type==='sequence'){
    if(!nearby?.sequenceKey){showToast('Ищи три реле с символами на стенах');return;}
    const expected=step.order[routeRoomState.sequenceIndex];
    if(nearby.sequenceKey===expected){routeRoomState.sequenceIndex++;showToast(`Реле принято · ${routeRoomState.sequenceIndex}/${step.order.length}`);if(routeRoomState.sequenceIndex>=step.order.length){routeRoomState.sequenceSolved=true;advanceRouteStep();}}
    else{routeRoomState.sequenceIndex=0;showToast('Сигнал сбился · прочитай знаки и начни последовательность снова');}
    return;
  }
  if(step?.type==='choice'){
    if(!nearby?.id||!step.targets.includes(nearby.id)){showToast('Выбери северный или южный проход');return;}
    routeRoomState.chosenRoute=nearby.id;routeRoomState.activated[nearby.id]=true;advanceRouteStep();return;
  }
  if(step?.type==='activate'){
    if(!nearby||nearby.id!==step.target){showToast(`Найди устройство «${step.target}» и нажми E рядом`);return;}
    routeRoomState.activated[step.target]=true;
    if(nearby.type==='beacon')beaconLit=true;
    if(currentZoneData.activateNoise&&!routeRoomState.noise){routeRoomState.noise=true;routeNoiseOn=true;const spawn={x:890,y:320};shadows.push({...spawn,type:'hunter',r:16,homeX:spawn.x,homeY:spawn.y,phase:7,patrol:0,mode:'investigate',investigateAt:{x:nearby.x,y:nearby.y},searchLeft:3.5,searchPause:0,lastSeen:null,faceX:-1,faceY:0,alert:false,detectionFlash:0,fleeing:false,hitCooldown:0,warned:false,stun:0,attack:0,attackCooldown:1.2});showToast('Пресс загрохотал · тень идёт проверить шум',2000);}
    showToast(`${nearby.label||'Механизм'} включён · в помещении что-то изменилось`,1900);advanceRouteStep();return;
  }
  if(step?.type==='mirror'&&currentZoneData.mirror&&Math.hypot(player.x-currentZoneData.mirror.x,player.y-currentZoneData.mirror.y)<48){
    mirrorOrientation=(mirrorOrientation+1)%4;routeRoomState.mirrorOrientation=mirrorOrientation;mechanismLit=mirrorOrientation===currentZoneData.mirror.targetOrientation;routeRoomState.mechanismLit=mechanismLit;
    if(mechanismLit)spawnBurst(currentZoneData.mirror.target.x,currentZoneData.mirror.target.y,['#211a12','#60481e','#aa7d2c','#e9c258','#fff0a4','#ffffff']);
    showToast(mechanismLit?'Луч попал · затвор отозвался':'Зеркало повернулось · ищи отражение в окружении');if(mechanismLit)advanceRouteStep();else updateHud();return;
  }
  if(step?.type==='mirrorChain'&&currentZoneData.mirrors?.length){
    const index=currentZoneData.mirrors.findIndex(m=>Math.hypot(player.x-m.x,player.y-m.y)<48);
    if(index<0){showToast('Подойди к каменному основанию одного из отражателей');return;}
    routeRoomState.reflectorOrientations[index]=(routeRoomState.reflectorOrientations[index]+1)%4;
    if(routeStepSatisfied(step)){mechanismLit=true;routeRoomState.mechanismLit=true;const target=currentZoneData.mirrors.at(-1).target;spawnBurst(target.x,target.y,['#211a12','#60481e','#aa7d2c','#e9c258','#fff0a4','#ffffff']);showToast('Луч прошёл через два отражателя · шлюз загорелся');advanceRouteStep();}
    else{showToast(`Отражатель ${index+1} повёрнут · следи, куда уходит луч`);updateHud();}
    return;
  }
  if(nearby?.id&&routeRoomState.activated[nearby.id]){showToast('Механизм уже работает');return;}
  showToast(step?.type==='mirror'?'Подойди к зеркалу и нажми E':'Подойди к отмеченному устройству и нажми E');
}

function loadCampaignZone(index,initial=false) {
  currentZoneIndex=index;currentZoneData=lanternCampaign.zones[index];
  bursts.length=0;lanternFlash=0;
  const edge=[{x:0,y:0,w:960,h:34},{x:0,y:606,w:960,h:34},{x:0,y:0,w:34,h:254},{x:0,y:386,w:34,h:254},{x:926,y:0,w:34,h:254},{x:926,y:386,w:34,h:254}];
  walls=[...edge,...currentZoneData.walls];
  const spawn=initial?currentZoneData.entry:{x:54,y:320};
  player={...spawn,r:11,step:0,faceX:1,faceY:0};
  sparks=[];batteries=currentZoneData.batteries.map((b,i)=>({...b,collected:false,pulse:i*1.2}));
  shadows=currentZoneData.shadows.map((s,i)=>({...s,type:s.type||'hunter',r:16,phase:i*1.8,homeX:s.x,homeY:s.y,patrol:0,mode:'patrol',alert:false,fleeing:false,hitCooldown:0,warned:false,stun:0,attack:0,attackCooldown:1.4,...initialShadowFacing(s.x,s.y),lastSeen:null,searchLeft:0,searchPause:0,detectionFlash:0}));
  anchors=[];decoy=null;mirrorOrientation=currentZoneData.mirror?.orientation||0;if(index<3)mechanismLit=false;
  zoneFlash=.28;
  campaignCheckpoint={...currentZoneData.checkpoint};
  levelCaption.innerHTML=`<span class="caption-dot"></span> ${currentZoneData.name.toUpperCase()}`;
  objectiveLabel.textContent=lanternCampaign.stages[index].task.toUpperCase();
}

function restartLevel() { startLevel(currentLevelIndex); }

function updateHud() {
  chargeFill.style.width = `${charge}%`;
  chargeValue.textContent = `${Math.ceil(charge)}%`;
  const pickups=isRoomRun()?batteries:currentLevelData?.batteries.length?batteries: sparks;
  const label=isRoomRun()?'БАТАРЕИ':currentLevelData?.batteries.length?'БАТАРЕИ':'ИСКРЫ';
  resourceLabel.textContent=label;
  sparkCount.textContent = `${pickups.filter(s => s.collected||s.found).length} / ${pickups.length}`;
  const foundSparks=sparks.filter(s=>s.found).length;
  const foundBatteries=batteries.filter(b=>b.collected).length;
  if(activeCampaign){
    const stage=lanternCampaign.stages[currentZoneIndex];
    const task=currentZoneIndex===0?(fuseCollected?'ПРЕДОХРАНИТЕЛЬ НАЙДЕН · В МАСТЕРСКУЮ':stage.task):currentZoneIndex===1?(powerOn?'ПИТАНИЕ ВКЛЮЧЕНО · В АРХИВ':stage.task):currentZoneIndex===2?(mechanismLit?'ВОРОТА ОТКРЫТЫ · К МАЯКУ':stage.task):(beaconLit?'МАЯК ЗАЖЖЁН':'ДОБЕРИСЬ ДО МАЯКА');
    objectiveLabel.textContent=task.toUpperCase();
  }
  else if(activeRoute){objectiveLabel.textContent=currentZoneData.steps[routeRoomState.stepIndex]?.text?.toUpperCase()||'ДОЙДИ ДО ВЫХОДА';}
  else if(currentLevelData.requiredBatteries){objectiveLabel.textContent=foundBatteries<currentLevelData.requiredBatteries?`НАЙДИ БАТАРЕИ · ${foundBatteries}/${currentLevelData.requiredBatteries}`:'БАТАРЕИ НАЙДЕНЫ · ДОЙДИ ДО ВЫХОДА';}
  else if(currentLevelData.requiredSparks){objectiveLabel.textContent=foundSparks<currentLevelData.requiredSparks?`СОБЕРИ ИСКРЫ · ${foundSparks}/${currentLevelData.requiredSparks}`:'ИСКРЫ СОБРАНЫ · ДОЙДИ ДО ВЫХОДА';}
  else if(currentLevelData.requiredAnchors){objectiveLabel.textContent=`ОПОРНЫЕ ОГНИ · ${anchors.filter(a=>a.used).length}/${currentLevelData.requiredAnchors} · ВЫХОД`;}
  else if(currentLevelData.requiresMechanism){objectiveLabel.textContent=mechanismLit?'МЕХАНИЗМ ЗАПУЩЕН · ДОЙДИ ДО ВЫХОДА':'НАЙДИ ЗЕРКАЛО И НАПРАВЬ ЛУЧ';}
  chargeFill.classList.toggle('low', charge < 25);
  const mechanicStatus=document.querySelector('#mechanic-status');
  if(mechanicStatus){
    mechanicStatus.hidden=!(isRoomRun()||currentLevelData?.anchors?.length||currentLevelData?.decoy||currentLevelData?.mirror||currentLevelData?.alarm);
    let status='';
    if(isRoomRun())status=`${charge<=0?'РАЗРЯЖЕН':lanternOn?(focusHeld?'ЛУЧ':'F ВЫКЛ'):'F ВКЛ'} · SHIFT ЛУЧ · Z ${pulseCooldown>0?Math.ceil(pulseCooldown)+'с':'ИМПУЛЬС'} · Q ${decoyCooldown>0?Math.ceil(decoyCooldown)+'с':'ОГОНЁК'} · X ${dashCooldown>0?Math.ceil(dashCooldown)+'с':'РЫВОК'} · E ДЕЙСТВИЕ · ${Math.ceil(charge)}%`;
    if(currentLevelData?.anchors?.length)status+=`ЯКОРЯ ${anchors.filter(a=>a.used).length}/${anchors.length} · E`;
    if(currentLevelData?.decoy)status+=`${status?'　':''}ПРИМАНКА Q ${decoyCooldown>0?Math.ceil(decoyCooldown)+'с':'ГОТОВА'}`;
    if(currentLevelData?.mirror)status+=`${status?'　':''}ЗЕРКАЛО ${mechanismLit?'ЗАЖЖЕНО':'E У ОСКОЛКА'}`;
    if(currentLevelData?.alarm)status+=`${status?'　':''}ТРЕВОГА ${Math.round(alarm)}%`;
    mechanicStatus.textContent=status;
    mechanicStatus.classList.toggle('warning',alarm>=70&&currentLevelData?.alarm||activeCampaign&&charge<=20);
  }
  updateObjectivePanel();
}

function showToast(text,duration=1500) {
  toast.textContent = text;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), duration);
}

function rect(x,y,w,h,fill,stroke) {
  ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.strokeRect(x+.5,y+.5,w-1,h-1);}
}

function drawGround() {
  const theme=isRoomRun()?currentZoneData?.theme:currentLevelData?.theme||'courtyard';
  const ground={courtyard:'#202329',underpass:'#171c25',workshop:'#25211d',flood:'#17272b',market:'#27221e',archive:'#211d2a',bellcourt:'#20212b',lighthouse:'#171e2a'}[theme];
  rect(0,0,W,H,ground);
  for(let y=36,row=0;y<H-35;y+=32,row++){
    const offset=row%2?18:0;
    for(let x=37+offset;x<W-35;x+=39){
      const n=(Math.sin(x*12.989+y*78.233)*43758.5453)%1;
      const shade=Math.floor(30+Math.abs(n)*10);
      const tint=theme==='flood'?`rgb(${Math.max(18,shade-5)},${shade+8},${shade+10})`:theme==='workshop'?`rgb(${shade+7},${shade+2},${Math.max(20,shade-3)})`:theme==='archive'?`rgb(${shade+3},${Math.max(20,shade-1)},${shade+8})`:`rgb(${shade},${shade+1},${shade+5})`;
      rect(x,y,34,27,tint);
      if((x*3+y)%7===0){ctx.fillStyle='#55534e';ctx.fillRect(x+5,y+5,2,1);}
    }
  }
  // Rain-darkened courtyard paving and scattered fallen leaves.
  const puddles=[[102,153,29,8],[482,378,46,11],[848,177,25,7],[313,395,34,8],[699,246,24,6],[129,469,38,9]];
  puddles.forEach(([x,y,rx,ry])=>{ctx.fillStyle='#111b22aa';ctx.beginPath();ctx.ellipse(x,y,rx,ry,-.1,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#59646a33';ctx.stroke();});
  for(let i=0;i<19;i++){const x=55+(i*137)%840,y=58+(i*83)%520;ctx.save();ctx.translate(x,y);ctx.rotate(i*.71);ctx.fillStyle=i%2?'#6f5941':'#8a704a';ctx.globalAlpha=.43;ctx.beginPath();ctx.ellipse(0,0,3,1.3,0,0,Math.PI*2);ctx.fill();ctx.restore();}
  if(theme==='flood'){
    ctx.save();ctx.globalAlpha=.55;[[95,300,210,76],[615,307,260,94],[483,495,104,27],[482,150,82,23]].forEach(([x,y,rx,ry])=>{ctx.fillStyle='#07151aaa';ctx.beginPath();ctx.ellipse(x,y,rx,ry,.04,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#78a8a555';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(x-8,y-4,rx*.77,ry*.5,.04,0,Math.PI*2);ctx.stroke();});ctx.restore();
  } else if(theme==='underpass') {
    for(let x=80;x<900;x+=160){ctx.fillStyle='#090c12';ctx.fillRect(x,72,5,495);ctx.fillStyle='#424651';ctx.fillRect(x+5,72,8,495);}
    ctx.fillStyle='#30343c';ctx.fillRect(55,294,850,4);ctx.fillStyle='#8a5e3d';ctx.fillRect(65,302,830,2);
  } else if(theme==='archive') {
    for(let x=92;x<890;x+=170){ctx.fillStyle='#0a0b11';ctx.fillRect(x,75,9,495);ctx.fillStyle='#49414f';ctx.fillRect(x+9,75,12,495);ctx.fillStyle='#876d4e';ctx.fillRect(x+21,75,4,495);}
    ctx.strokeStyle='#9286a733';ctx.lineWidth=2;ctx.strokeRect(366,82,228,474);ctx.strokeRect(377,92,206,454);
  } else if(theme==='workshop') {
    ctx.strokeStyle='#b27b4438';ctx.lineWidth=3;for(let x=70;x<900;x+=90){ctx.beginPath();ctx.moveTo(x,68);ctx.lineTo(x,572);ctx.stroke();}
    for(let x=70;x<900;x+=180){ctx.fillStyle='#40372f';ctx.fillRect(x,62,58,10);ctx.fillStyle='#d49b49';ctx.fillRect(x+8,71,3,15);}
  } else if(theme==='market') {
    for(let x=160;x<850;x+=255){ctx.fillStyle='#4a3830';ctx.fillRect(x,65,4,85);ctx.fillRect(x+145,65,4,85);ctx.fillStyle='#563e32';ctx.beginPath();ctx.moveTo(x-8,75);ctx.lineTo(x+76,46);ctx.lineTo(x+157,75);ctx.closePath();ctx.fill();ctx.fillStyle='#b27643';ctx.fillRect(x+5,75,135,5);}
  } else if(theme==='lighthouse') {
    ctx.strokeStyle='#8d97a333';ctx.lineWidth=2;for(let r=70;r<430;r+=90){ctx.beginPath();ctx.arc(480,320,r,0,Math.PI*2);ctx.stroke();}
    ctx.fillStyle='#404653';ctx.beginPath();ctx.arc(480,320,39,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#aab3bb66';ctx.lineWidth=4;ctx.stroke();
  } else if(theme==='bellcourt') {
    ctx.strokeStyle='#88899a55';ctx.lineWidth=5;
    for(const x of [165,795]){ctx.beginPath();ctx.moveTo(x-54,220);ctx.lineTo(x-54,108);ctx.quadraticCurveTo(x,44,x+54,108);ctx.lineTo(x+54,220);ctx.stroke();ctx.fillStyle='#11131a';ctx.fillRect(x-8,106,16,32);ctx.fillStyle='#d3ad68';ctx.beginPath();ctx.arc(x,117,3,0,Math.PI*2);ctx.fill();}
    ctx.strokeStyle='#b3a27866';ctx.lineWidth=2;ctx.beginPath();ctx.arc(480,318,56,Math.PI,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.arc(480,318,68,Math.PI,Math.PI*2);ctx.stroke();
  }
}

function drawBuilding(w,index) {
  ctx.save();
  const theme=currentLevelData.theme;
  if(theme==='archive'){
    ctx.fillStyle='#0c0a12';ctx.fillRect(w.x+7,w.y+8,w.w,w.h);ctx.fillStyle='#302839';ctx.fillRect(w.x,w.y,w.w,w.h);ctx.strokeStyle='#887a92';ctx.lineWidth=3;ctx.strokeRect(w.x+2,w.y+2,w.w-4,w.h-4);
    for(let y=w.y+16,row=0;y<w.y+w.h-9;y+=18,row++){ctx.fillStyle=row%2?'#594b5f':'#6b5662';ctx.fillRect(w.x+11,y,w.w-22,12);ctx.fillStyle='#b38b5c';for(let x=w.x+18;x<w.x+w.w-18;x+=33)ctx.fillRect(x,y+2,2,8);}
    ctx.restore();return;
  }
  if(theme==='workshop'){
    ctx.fillStyle='#101012';ctx.fillRect(w.x+8,w.y+10,w.w,w.h);ctx.fillStyle='#403a35';ctx.fillRect(w.x,w.y,w.w,w.h);ctx.strokeStyle='#92714d';ctx.lineWidth=3;ctx.strokeRect(w.x+3,w.y+3,w.w-6,w.h-6);
    ctx.fillStyle='#28272a';for(let y=w.y+14;y<w.y+w.h-14;y+=25)ctx.fillRect(w.x+12,y,w.w-24,5);
    for(const [x,y] of [[w.x+11,w.y+11],[w.x+w.w-17,w.y+11],[w.x+11,w.y+w.h-17],[w.x+w.w-17,w.y+w.h-17]]){ctx.fillStyle='#cf9b4c';ctx.fillRect(x,y,6,6);}
    ctx.fillStyle='#1c2022';ctx.fillRect(w.x+w.w*.43,w.y+w.h*.28,w.w*.22,w.h*.48);ctx.strokeStyle='#77716a';ctx.strokeRect(w.x+w.w*.43,w.y+w.h*.28,w.w*.22,w.h*.48);ctx.fillStyle='#d59d4f';ctx.fillRect(w.x+w.w*.49,w.y+w.h*.4,4,4);ctx.restore();return;
  }
  if(theme==='flood'){
    ctx.fillStyle='#091519';ctx.fillRect(w.x+8,w.y+11,w.w,w.h);ctx.fillStyle='#3b4747';ctx.fillRect(w.x,w.y,w.w,w.h);ctx.fillStyle='#4b5857';ctx.fillRect(w.x+4,w.y+4,w.w-8,9);ctx.strokeStyle='#80918a';ctx.lineWidth=2;ctx.strokeRect(w.x+3,w.y+3,w.w-6,w.h-6);ctx.fillStyle='#73949455';ctx.fillRect(w.x+7,w.y+w.h-18,w.w-14,5);ctx.restore();return;
  }
  if(theme==='underpass'){
    ctx.fillStyle='#080b10';ctx.fillRect(w.x+9,w.y+12,w.w,w.h);ctx.fillStyle='#323741';ctx.fillRect(w.x,w.y,w.w,w.h);ctx.strokeStyle='#68717b';ctx.lineWidth=3;ctx.strokeRect(w.x+3,w.y+3,w.w-6,w.h-6);ctx.strokeStyle='#11151c';ctx.lineWidth=2;for(let y=w.y+18;y<w.y+w.h;y+=24){ctx.beginPath();ctx.moveTo(w.x+5,y);ctx.lineTo(w.x+w.w-5,y);ctx.stroke();}ctx.restore();return;
  }
  if(theme==='market'){
    ctx.fillStyle='#100c0b';ctx.fillRect(w.x+8,w.y+10,w.w,w.h);ctx.fillStyle='#524136';ctx.fillRect(w.x,w.y,w.w,w.h);ctx.fillStyle='#79543e';ctx.fillRect(w.x+4,w.y+4,w.w-8,10);ctx.fillStyle='#ae7147';ctx.fillRect(w.x+7,w.y+16,w.w-14,Math.max(8,w.h*.18));ctx.strokeStyle='#b78e61';ctx.lineWidth=2;ctx.strokeRect(w.x+3,w.y+3,w.w-6,w.h-6);ctx.fillStyle='#30251f';for(let x=w.x+18;x<w.x+w.w-8;x+=29)ctx.fillRect(x,w.y+w.h*.55,17,20);ctx.restore();return;
  }
  // A deep shadow gives each rooftop a readable, heavy silhouette.
  ctx.fillStyle='#090b10';ctx.fillRect(w.x+9,w.y+11,w.w,w.h);
  const grad=ctx.createLinearGradient(w.x,w.y,w.x+w.w,w.y+w.h);
  grad.addColorStop(0,index%2?'#333438':'#39383a');grad.addColorStop(.55,'#292a2f');grad.addColorStop(1,'#202329');
  ctx.fillStyle=grad;ctx.fillRect(w.x,w.y,w.w,w.h);
  ctx.strokeStyle='#77706455';ctx.lineWidth=2;ctx.strokeRect(w.x+2,w.y+2,w.w-4,w.h-4);
  ctx.strokeStyle='#111318';ctx.lineWidth=7;ctx.strokeRect(w.x+8,w.y+8,w.w-16,w.h-16);
  ctx.strokeStyle='#68635b55';ctx.lineWidth=1;ctx.strokeRect(w.x+13,w.y+13,w.w-26,w.h-26);
  // Roof tile seams.
  ctx.strokeStyle='#81796926';ctx.lineWidth=1;
  for(let x=w.x+22;x<w.x+w.w-12;x+=26){ctx.beginPath();ctx.moveTo(x,w.y+13);ctx.lineTo(x,w.y+w.h-13);ctx.stroke();}
  for(let y=w.y+24;y<w.y+w.h-10;y+=27){ctx.beginPath();ctx.moveTo(w.x+13,y);ctx.lineTo(w.x+w.w-13,y);ctx.stroke();}
  const wx=w.x+(index%2?62:43),wy=w.y+(w.y<300?40:75);
  ctx.fillStyle='#171719';ctx.fillRect(wx,wy,22,31);ctx.strokeStyle='#5d5549';ctx.strokeRect(wx,wy,22,31);
  ctx.fillStyle='#c17c3c55';ctx.fillRect(wx+4,wy+5,14,20);ctx.fillStyle='#e5a85e';ctx.fillRect(wx+10,wy+5,2,20);ctx.fillRect(wx+4,wy+14,14,2);
  // Low doorway and stone stoop facing the walkable lane.
  const doorY=w.y<300?w.y+w.h-37:w.y+10;
  ctx.fillStyle='#151518';ctx.fillRect(w.x+w.w*.68,doorY,25,35);ctx.strokeStyle='#71634f';ctx.strokeRect(w.x+w.w*.68,doorY,25,35);
  ctx.fillStyle='#4b4338';ctx.fillRect(w.x+w.w*.68-7,doorY+31,39,5);
  ctx.restore();
}

function drawCampaignWorld(time) {
  const zone=currentZoneData,theme=zone.theme;
  drawGround();
  const palette={courtyard:['#3b393b','#81786b'],workshop:['#3e3933','#9e7549'],archive:['#332d3a','#9580a0'],lighthouse:['#414956','#9aa6b7'],underpass:['#29313d','#8993a0'],flood:['#283a3b','#82a8a5'],market:['#47372f','#bd8a5c'],bellcourt:['#343642','#9697a7']}[theme]||['#34343a','#8a8175'];
  for(const w of zone.walls){
    ctx.fillStyle='#090b10';ctx.fillRect(w.x+7,w.y+9,w.w,w.h);ctx.fillStyle=palette[0];ctx.fillRect(w.x,w.y,w.w,w.h);ctx.strokeStyle=palette[1];ctx.lineWidth=2;ctx.strokeRect(w.x+2,w.y+2,w.w-4,w.h-4);
    if(theme==='workshop'){ctx.strokeStyle='#181a1c';ctx.lineWidth=4;for(let y=w.y+16;y<w.y+w.h-4;y+=24){ctx.beginPath();ctx.moveTo(w.x+6,y);ctx.lineTo(w.x+w.w-6,y);ctx.stroke();}}
    else if(theme==='archive'){ctx.strokeStyle='#c0a97966';for(let y=w.y+13;y<w.y+w.h-4;y+=20){ctx.beginPath();ctx.moveTo(w.x+6,y);ctx.lineTo(w.x+w.w-6,y);ctx.stroke();}}
    else if(theme==='lighthouse'){ctx.strokeStyle='#c2c8d233';ctx.lineWidth=1;ctx.strokeRect(w.x+8,w.y+8,w.w-16,w.h-16);}
  }
  // Door lintels and rune bars visibly change when the zone objective is done.
  const gateOpen=activeRoute?routeRoomGateOpen():zone.gate==='fuse'?fuseCollected:zone.gate==='power'?powerOn:zone.gate==='mirror'?mechanismLit:true;
  const doors=[{x:7,y:267},{x:899,y:267}];
  doors.forEach((d,i)=>{ctx.fillStyle='#0b0c10';ctx.fillRect(d.x,d.y,54,106);ctx.strokeStyle='#817667';ctx.lineWidth=4;ctx.strokeRect(d.x+2,d.y+2,50,102);ctx.fillStyle=gateOpen?'#f2c873':'#4a3b30';ctx.fillRect(d.x+4,gateOpen?365:286,46,6);if(!gateOpen){ctx.fillStyle='#b88749';for(let y=d.y+12;y<d.y+94;y+=18)ctx.fillRect(d.x+23,y,7,10);}else{ctx.fillStyle='#ffe19a';ctx.shadowColor='#ffd27a';ctx.shadowBlur=13;ctx.fillRect(d.x+22,d.y+44,9,18);ctx.shadowBlur=0;}});
  // A warm alcove is both shelter and the room's return checkpoint.
  const safe=zone.shelter;const safeGlow=ctx.createRadialGradient(safe.x,safe.y,4,safe.x,safe.y,safe.r+26);safeGlow.addColorStop(0,'#f6c97730');safeGlow.addColorStop(1,'#f6c97700');ctx.fillStyle=safeGlow;ctx.fillRect(safe.x-safe.r-28,safe.y-safe.r-28,(safe.r+28)*2,(safe.r+28)*2);
  ctx.fillStyle='#62574b';ctx.fillRect(safe.x-16,safe.y-9,32,18);ctx.fillStyle='#d1a35e';ctx.fillRect(safe.x-7,safe.y-22,14,17);ctx.fillStyle='#ffe3a2';ctx.shadowColor='#ffd274';ctx.shadowBlur=12;ctx.fillRect(safe.x-3,safe.y-18,6,9);ctx.shadowBlur=0;
  (zone.props||[]).forEach(prop=>{
    if(prop.type==='lamp'){const on=Boolean(routeRoomState?.activated[prop.id]);ctx.fillStyle='#544b42';ctx.fillRect(prop.x-7,prop.y-16,14,32);ctx.fillStyle=on?'#fff1a8':'#80694e';ctx.shadowColor=on?'#ffe38a':'#f4c873';ctx.shadowBlur=on?24:5;ctx.beginPath();ctx.arc(prop.x,prop.y-18,on?7:4,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;if(on){const glow=ctx.createRadialGradient(prop.x,prop.y,5,prop.x,prop.y,80);glow.addColorStop(0,'#ffe59a55');glow.addColorStop(1,'#ffe59a00');ctx.fillStyle=glow;ctx.fillRect(prop.x-80,prop.y-80,160,160);}}
    if(prop.type==='cart'||prop.type==='machine'){ctx.fillStyle='#302b29';ctx.fillRect(prop.x-27,prop.y-15,54,30);ctx.strokeStyle='#978064';ctx.strokeRect(prop.x-27,prop.y-15,54,30);ctx.fillStyle='#bc8749';ctx.fillRect(prop.x-19,prop.y-8,38,4);ctx.fillStyle='#131519';ctx.beginPath();ctx.arc(prop.x-15,prop.y+16,5,0,Math.PI*2);ctx.arc(prop.x+16,prop.y+16,5,0,Math.PI*2);ctx.fill();}
    if(prop.type==='panel'){ctx.fillStyle='#11161a';ctx.fillRect(prop.x-19,prop.y-28,38,56);ctx.strokeStyle=powerOn?'#ffd67d':'#8e806d';ctx.lineWidth=3;ctx.strokeRect(prop.x-17,prop.y-26,34,52);ctx.fillStyle=powerOn?'#f8cf73':'#584b3d';ctx.fillRect(prop.x-8,prop.y-12,16,7);ctx.fillStyle=powerOn?'#e8d58a':'#ad7650';ctx.beginPath();ctx.arc(prop.x,prop.y+8,4,0,Math.PI*2);ctx.fill();}
    if(prop.type==='projector'){ctx.fillStyle='#534b46';ctx.fillRect(prop.x-18,prop.y-8,36,16);ctx.fillStyle='#f3c86e';ctx.shadowColor='#f3c86e';ctx.shadowBlur=14;ctx.beginPath();ctx.arc(prop.x,prop.y,6,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;}
    if(prop.type==='rune'){ctx.fillStyle=mechanismLit?'#ffe185':'#6f5b3e';ctx.shadowColor='#ffdf85';ctx.shadowBlur=mechanismLit?18:0;ctx.save();ctx.translate(prop.x,prop.y);ctx.rotate(Math.PI/4);ctx.strokeStyle=mechanismLit?'#fff1ae':'#a88d5f';ctx.lineWidth=3;ctx.strokeRect(-11,-11,22,22);ctx.restore();ctx.shadowBlur=0;}
    if(prop.type==='beacon'){const b=beaconLit?'#ffe18e':'#776347';ctx.fillStyle='#302d31';ctx.fillRect(prop.x-23,prop.y-32,46,64);ctx.strokeStyle='#c8a969';ctx.lineWidth=3;ctx.strokeRect(prop.x-23,prop.y-32,46,64);ctx.fillStyle=b;ctx.shadowColor=b;ctx.shadowBlur=beaconLit?28:8;ctx.beginPath();ctx.arc(prop.x,prop.y-7,9,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;}
    if(['relay','gear','sequence','clue','gate','ladder'].includes(prop.type)){
      const on=Boolean(routeRoomState?.activated[prop.id]||routeRoomState?.sequenceSolved||routeRoomState?.chosenRoute===prop.id||prop.sequenceKey&&currentZoneData?.steps[routeRoomState?.stepIndex]?.order?.slice(0,routeRoomState?.sequenceIndex||0).includes(prop.sequenceKey));
      ctx.save();ctx.translate(prop.x,prop.y);
      ctx.fillStyle=prop.type==='gate'?'#312a28':'#292a31';ctx.fillRect(-20,-22,40,44);ctx.strokeStyle=on?'#f5d57f':'#827968';ctx.lineWidth=2;ctx.strokeRect(-18,-20,36,40);
      if(prop.type==='sequence'){ctx.fillStyle='#d8c08d';ctx.font='bold 15px monospace';ctx.textAlign='center';ctx.fillText(prop.label||'?',0,6);}
      else if(prop.type==='clue'){ctx.fillStyle='#e3d5a6';ctx.fillRect(-5,-10,10,20);ctx.fillRect(-9,-4,18,3);}
      else if(prop.type==='ladder'){ctx.strokeStyle='#a88d68';ctx.beginPath();ctx.moveTo(-8,-16);ctx.lineTo(-8,16);ctx.moveTo(8,-16);ctx.lineTo(8,16);for(let y=-12;y<=12;y+=8){ctx.moveTo(-8,y);ctx.lineTo(8,y);}ctx.stroke();}
      else if(prop.type==='gear'){ctx.strokeStyle='#bea26e';ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,10,0,Math.PI*2);ctx.stroke();ctx.fillStyle=on?'#ffe293':'#80694e';ctx.fillRect(-2,-13,4,26);}
      else {ctx.fillStyle=on?'#ffdc85':'#9a7650';ctx.fillRect(-4,-12,8,24);ctx.fillRect(-12,-4,24,8);}
      if(prop.label){ctx.fillStyle='#d9caaa';ctx.font='9px monospace';ctx.textAlign='center';ctx.fillText(prop.label,0,34);}ctx.restore();
    }
  });
  if(zone.fuse&&!fuseCollected){const f=zone.fuse,pulse=.48+.17*Math.sin(time*.0024);ctx.save();ctx.translate(f.x,f.y);ctx.rotate(Math.sin(time*.002)*.2);ctx.fillStyle='#b9a271';ctx.shadowColor='#d9bd7d';ctx.shadowBlur=6;ctx.fillRect(-8,-14,16,28);ctx.fillStyle='#29242a';ctx.fillRect(-3,-9,6,18);ctx.fillStyle=`rgba(231,205,139,${pulse})`;ctx.fillRect(-2,-7,4,14);ctx.restore();}
  batteries.forEach(b=>{if(b.collected)return;const g=ctx.createRadialGradient(b.x,b.y,1,b.x,b.y,25);g.addColorStop(0,'#ffe1a355');g.addColorStop(1,'#e7a64c00');ctx.fillStyle=g;ctx.fillRect(b.x-27,b.y-27,54,54);ctx.fillStyle='#b97a43';ctx.fillRect(b.x-7,b.y-11,14,22);ctx.fillStyle='#e6d3a9';ctx.fillRect(b.x-3,b.y-7,6,14);});
  if(zone.mirror){const m=zone.mirror;const dirs=[{x:m.x+205,y:m.y},{x:m.x,y:m.y-182},{x:m.x-205,y:m.y},{x:m.x,y:m.y+182}];const endpoint=mechanismLit?m.target:dirs[mirrorOrientation];ctx.save();ctx.globalCompositeOperation='lighter';ctx.strokeStyle=(powerOn||activeRoute)?'#bdeeff':'#62727a';ctx.shadowColor='#aee8ff';ctx.shadowBlur=18;ctx.globalAlpha=(powerOn||activeRoute)?.8:.3;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(m.source.x,m.source.y);ctx.lineTo(m.x,m.y);ctx.lineTo(endpoint.x,endpoint.y);ctx.stroke();ctx.restore();ctx.fillStyle='#4c4b50';ctx.fillRect(m.x-23,m.y+9,46,11);ctx.fillStyle='#7e7771';ctx.fillRect(m.x-18,m.y,36,11);ctx.save();ctx.translate(m.x,m.y);ctx.rotate(mirrorOrientation*Math.PI/2);ctx.fillStyle='#a6d8e6';ctx.beginPath();ctx.moveTo(-5,-21);ctx.lineTo(5,-21);ctx.lineTo(11,13);ctx.lineTo(-11,13);ctx.closePath();ctx.fill();ctx.strokeStyle='#edfaff';ctx.lineWidth=2;ctx.stroke();ctx.restore();ctx.fillStyle=(powerOn||activeRoute)?'#f7c969':'#6f5b3e';ctx.beginPath();ctx.arc(m.source.x,m.source.y,8,0,Math.PI*2);ctx.fill();}
  if(zone.mirrors?.length){const list=zone.mirrors,orientations=routeRoomState?.reflectorOrientations||list.map(m=>m.orientation),dirs=[{x:1,y:0},{x:0,y:1},{x:-1,y:0},{x:0,y:-1}];ctx.save();ctx.globalCompositeOperation='lighter';ctx.strokeStyle=mechanismLit?'#ffe9a6':'#aee9ff';ctx.shadowColor=mechanismLit?'#ffe394':'#aee8ff';ctx.shadowBlur=18;ctx.globalAlpha=.88;ctx.lineWidth=4;ctx.beginPath();let source=list[0].source;for(let i=0;i<list.length;i++){const m=list[i],orientation=orientations[i];ctx.moveTo(source.x,source.y);ctx.lineTo(m.x,m.y);const aligned=orientation===m.targetOrientation,end=aligned?m.target:{x:m.x+dirs[orientation].x*145,y:m.y+dirs[orientation].y*145};ctx.lineTo(end.x,end.y);if(!aligned)break;source=m.target;}ctx.stroke();ctx.restore();list.forEach((m,i)=>{ctx.fillStyle='#4c4b50';ctx.fillRect(m.x-24,m.y+10,48,13);ctx.fillStyle='#7e7771';ctx.fillRect(m.x-19,m.y,38,12);ctx.save();ctx.translate(m.x,m.y);ctx.rotate(orientations[i]*Math.PI/2);ctx.fillStyle='#a6d8e6';ctx.beginPath();ctx.moveTo(-5,-22);ctx.lineTo(5,-22);ctx.lineTo(12,14);ctx.lineTo(-12,14);ctx.closePath();ctx.fill();ctx.strokeStyle='#edfaff';ctx.lineWidth=2;ctx.stroke();ctx.restore();});}
}

function drawWorld(time) {
  if(isRoomRun()){drawCampaignWorld(time);return;}
  drawGround();
  const gateOpenState=isGateOpen();
  if(currentLevelData.edge==='east'){
    for(let y=36;y<604;y+=27){
      if(y>247&&y<387)continue;
      rect(35,y,17,22,'#48464a','#25262b');rect(908,y+4,17,22,'#47454a','#25262b');
    }
    for(let x=38;x<920;x+=27){rect(x,35,22,15,'#44434a','#28292e');rect(x,590,22,15,'#44434a','#28292e');}
  }else{
    for(let y=37;y<604;y+=27){rect(35,y,17,22,'#48464a','#25262b');rect(908,y+4,17,22,'#47454a','#25262b');}
    for(let x=0;x<920;x+=27){if(x>393&&x<543)continue;rect(x,49,22,16,'#44434a','#28292e');}
    for(let x=38;x<920;x+=27)rect(x,590,22,15,'#44434a','#28292e');
  }
  currentLevelData.structures.forEach((w,i)=>drawBuilding(w,i));
  currentLevelData.decor.forEach((w,i)=>{
    rect(w.x+4,w.y+5,w.w,w.h,'#111318');rect(w.x,w.y,w.w,w.h,'#49474a','#24262b');
    rect(w.x+4,w.y+4,Math.max(1,w.w-8),5,'#777067');
  });
  if(currentLevelData.edge==='east'){
    rect(897,249,30,8,'#776c5d');rect(897,383,30,8,'#776c5d');
    if(gateOpenState){ctx.fillStyle='#f6d47e';ctx.shadowColor='#ffd985';ctx.shadowBlur=18;for(let i=0;i<5;i++){ctx.fillRect(901+i*5,313,3,14);ctx.fillRect(901+i*5,297,3,3);}ctx.shadowBlur=0;}
    else{ctx.fillStyle='#d49a55';for(let y=264;y<376;y+=22)ctx.fillRect(918,y,5,13);ctx.fillStyle='#f2bd69';ctx.fillRect(916,260,9,4);ctx.fillRect(916,376,9,4);}
    const gateGlow=ctx.createRadialGradient(915,320,3,915,320,95);gateGlow.addColorStop(0,gateOpenState?'#ffe39466':'#e7ac5c38');gateGlow.addColorStop(1,'#e7ac5c00');ctx.fillStyle=gateGlow;ctx.fillRect(815,220,145,200);
  }else{
    rect(417,48,10,24,'#776c5d');rect(533,48,10,24,'#776c5d');
    if(gateOpenState){ctx.fillStyle='#f5d17e';ctx.shadowColor='#ffdf89';ctx.shadowBlur=17;ctx.fillRect(452,48,5,20);ctx.fillRect(464,48,5,14);ctx.fillRect(476,48,5,23);ctx.fillRect(488,48,5,17);ctx.shadowBlur=0;}else rect(424,49,112,5,'#d49a55');
    const gateGlow=ctx.createRadialGradient(480,58,2,480,58,88);gateGlow.addColorStop(0,gateOpenState?'#ffe39477':'#e7ac5c44');gateGlow.addColorStop(1,'#e7ac5c00');ctx.fillStyle=gateGlow;ctx.fillRect(392,36,176,112);
  }
  sparks.forEach(s=>{if(s.found)return;s.pulse+=.035;const pulse=1+Math.sin(s.pulse)*.15;
    const glow=ctx.createRadialGradient(s.x,s.y,1,s.x,s.y,18*pulse);glow.addColorStop(0,'#ffe8a866');glow.addColorStop(.28,'#f5c66c34');glow.addColorStop(1,'#f5c66c00');ctx.fillStyle=glow;ctx.fillRect(s.x-21,s.y-21,42,42);
    ctx.save();ctx.translate(s.x,s.y);ctx.rotate(time*.0005+s.pulse*.1);ctx.fillStyle='#e5cf9a';ctx.shadowColor='#d8b875';ctx.shadowBlur=6;ctx.beginPath();ctx.moveTo(0,-6*pulse);ctx.lineTo(3,0);ctx.lineTo(0,6*pulse);ctx.lineTo(-3,0);ctx.closePath();ctx.fill();ctx.restore();
  });
  batteries.forEach(b=>{if(b.collected)return;b.pulse+=.04;const pulse=.5+.5*Math.sin(b.pulse);
    const glow=ctx.createRadialGradient(b.x,b.y,1,b.x,b.y,23);glow.addColorStop(0,'#ffe0a066');glow.addColorStop(.3,'#e7a64c38');glow.addColorStop(1,'#e7a64c00');ctx.fillStyle=glow;ctx.fillRect(b.x-25,b.y-25,50,50);
    ctx.save();ctx.translate(b.x,b.y);ctx.rotate(Math.sin(b.pulse)*.08);ctx.fillStyle='#b97a43';ctx.fillRect(-7,-10,14,20);ctx.fillStyle='#e8c888';ctx.fillRect(-4,-7,8,14);ctx.fillStyle='#fff0c1';ctx.globalAlpha=.3+.25*pulse;ctx.fillRect(-1,-5,2,10);ctx.restore();
  });
  anchors.forEach(a=>{
    const pulse=.75+.25*Math.sin(time*.004+a.x);
    ctx.save();ctx.translate(a.x,a.y);ctx.fillStyle='#0a0c10';ctx.fillRect(-19,9,38,9);ctx.fillStyle='#55515a';ctx.fillRect(-18,1,36,8);ctx.fillStyle='#77716c';ctx.fillRect(-14,-5,28,8);ctx.strokeStyle='#a79a87';ctx.lineWidth=2;ctx.strokeRect(-17,-8,34,20);ctx.fillStyle=a.active?'#ffe3a0':'#26242a';ctx.beginPath();ctx.arc(0,-11,7,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#9f8f79';ctx.stroke();
    const ring=ctx.createRadialGradient(0,-11,2,0,-11,14);ring.addColorStop(0,a.active?`rgba(255,225,157,${pulse})`:'#e2c48077');ring.addColorStop(1,'#e8bb6900');ctx.fillStyle=ring;ctx.fillRect(-15,-26,30,30);ctx.restore();
    const radius=a.active?135:112;const g=ctx.createRadialGradient(a.x,a.y,8,a.x,a.y,radius);g.addColorStop(0,a.active?'#ffd58b44':'#caa76114');g.addColorStop(1,'#f5bd6500');ctx.fillStyle=g;ctx.fillRect(a.x-radius,a.y-radius,radius*2,radius*2);
  });
  const mirror=currentLevelData.mirror;
  if(mirror){
    const targets=[{x:mirror.x+235,y:mirror.y},{x:mirror.x,y:mirror.y-190},{x:mirror.x-235,y:mirror.y},{x:mirror.x,y:mirror.y+190}];
    const reflected=mechanismLit?mirror.target:targets[mirrorOrientation];
    ctx.save();ctx.translate(mirror.x,mirror.y);ctx.fillStyle='#080a0e';ctx.fillRect(-26,9,52,12);ctx.fillStyle='#4f4b4d';ctx.fillRect(-22,0,44,11);ctx.fillStyle='#79716b';ctx.fillRect(-17,-8,34,10);ctx.rotate(mirrorOrientation*Math.PI/2);ctx.fillStyle='#8a929a';ctx.beginPath();ctx.moveTo(-5,-19);ctx.lineTo(5,-19);ctx.lineTo(11,14);ctx.lineTo(-11,14);ctx.closePath();ctx.fill();ctx.strokeStyle=mechanismLit?'#fff0b5':'#c2e7f2';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-2,-15);ctx.lineTo(2,10);ctx.stroke();ctx.restore();
    ctx.save();ctx.globalCompositeOperation='lighter';ctx.shadowColor=mechanismLit?'#ffe394':'#b9edff';ctx.shadowBlur=17;ctx.strokeStyle=mechanismLit?'#ffe9a6':'#aee9ff';ctx.globalAlpha=mechanismLit?.92:.62;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(mirror.source.x,mirror.source.y);ctx.lineTo(mirror.x,mirror.y);ctx.lineTo(reflected.x,reflected.y);ctx.stroke();ctx.shadowBlur=0;ctx.globalAlpha=.45;ctx.lineWidth=1.5;ctx.stroke();ctx.restore();
    ctx.save();ctx.translate(mirror.source.x,mirror.source.y);ctx.fillStyle='#f0bd61';ctx.shadowColor='#ffda89';ctx.shadowBlur=13;ctx.beginPath();ctx.arc(0,0,8,0,Math.PI*2);ctx.fill();ctx.restore();
    const target=currentLevelData.mechanism;ctx.fillStyle='#292631';ctx.fillRect(target.x-17,target.y-17,34,34);ctx.strokeStyle=mechanismLit?'#fff0a8':'#b59a69';ctx.lineWidth=3;ctx.strokeRect(target.x-14,target.y-14,28,28);for(let i=0;i<4;i++){ctx.fillStyle=mechanismLit?'#ffe77c':'#71603c';ctx.fillRect(target.x-3+(i%2)*6,target.y-3+Math.floor(i/2)*6,3,3);}
    const hit=ctx.createRadialGradient(target.x,target.y,1,target.x,target.y,28);hit.addColorStop(0,mechanismLit?'#fff2aaff':'#c39b5733');hit.addColorStop(1,'#ffdd8100');ctx.fillStyle=hit;ctx.fillRect(target.x-30,target.y-30,60,60);
  }
  if(decoy){const g=ctx.createRadialGradient(decoy.x,decoy.y,1,decoy.x,decoy.y,54);g.addColorStop(0,'#fff0becc');g.addColorStop(.25,'#f7c46d88');g.addColorStop(1,'#f3b34b00');ctx.fillStyle=g;ctx.fillRect(decoy.x-56,decoy.y-56,112,112);ctx.fillStyle='#fff1bd';ctx.beginPath();ctx.arc(decoy.x,decoy.y,4,0,Math.PI*2);ctx.fill();}
  if(currentLevelData.beacon){const b=currentLevelData.beacon;ctx.fillStyle=mechanismLit?'#f8cc76':'#463e35';ctx.fillRect(b.x-10,b.y-22,20,44);ctx.strokeStyle='#c4a15e';ctx.strokeRect(b.x-10,b.y-22,20,44);if(mechanismLit){const g=ctx.createRadialGradient(b.x,b.y,4,b.x,b.y,100);g.addColorStop(0,'#ffe59a99');g.addColorStop(1,'#eab85a00');ctx.fillStyle=g;ctx.fillRect(b.x-105,b.y-105,210,210);}}
}

function questTargets() {
  if(!active)return [];
  if(activeRoute){
    const step=currentZoneData.steps[routeRoomState.stepIndex],targets=[];
    if(step?.type==='collect'){
      if(step.item==='battery')batteries.filter(b=>!b.collected).forEach(b=>targets.push({...b,w:24,h:32,kind:'battery'}));
      else sparks.filter(s=>!s.found).forEach(s=>targets.push({...s,w:20,h:24,kind:'spark'}));
    }else if(step?.type==='activate'||step?.type==='choice'||step?.type==='sequence'){
      (currentZoneData.props||[]).filter(p=>step.type==='activate'?p.id===step.target:step.type==='choice'?step.targets.includes(p.id):p.sequenceKey).forEach(p=>targets.push({...p,w:38,h:44,kind:'mechanism'}));
    }else if(step?.type==='mirror'&&currentZoneData.mirror)targets.push({...currentZoneData.mirror,w:48,h:44,kind:'mirror'});
    else if(step?.type==='mirrorChain')currentZoneData.mirrors?.forEach(m=>targets.push({...m,w:48,h:44,kind:'mirror'}));
    else if(step?.type==='anchors')anchors.filter(a=>!a.used).forEach(a=>targets.push({...a,w:42,h:38,kind:'anchor'}));
    else if(step?.type==='reach')targets.push({x:914,y:320,w:42,h:94,kind:'gate'});
    return targets;
  }
  if(activeCampaign){
    if(currentZoneIndex===0&&!fuseCollected)return [{...currentZoneData.fuse,w:24,h:38,kind:'fuse'}];
    if(currentZoneIndex===1&&!powerOn)return [{...currentZoneData.panel,w:48,h:64,kind:'panel'}];
    if(currentZoneIndex===2&&!mechanismLit)return [{...currentZoneData.mirror,w:54,h:48,kind:'mirror'}];
    if(currentZoneIndex===3&&!beaconLit)return [{...currentZoneData.beacon,w:58,h:76,kind:'beacon'}];
    if(currentZoneIndex<3)return [{x:914,y:320,w:42,h:94,kind:'gate'}];
    return [];
  }
  const targets=[];
  const sparksFound=sparks.filter(s=>s.found).length;
  const batteriesFound=batteries.filter(b=>b.collected).length;
  const anchorsUsed=anchors.filter(a=>a.used).length;
  const sparksNeeded=currentLevelData.requiredSparks||0;
  const batteriesNeeded=currentLevelData.requiredBatteries||0;
  const anchorsNeeded=currentLevelData.requiredAnchors||0;
  if(sparksFound<sparksNeeded)sparks.filter(s=>!s.found).forEach(s=>targets.push({...s,w:20,h:24,kind:'spark'}));
  else if(batteriesFound<batteriesNeeded)batteries.filter(b=>!b.collected).forEach(b=>targets.push({...b,w:24,h:32,kind:'battery'}));
  else if(anchorsUsed<anchorsNeeded)anchors.filter(a=>!a.used).forEach(a=>targets.push({...a,w:46,h:42,kind:'anchor'}));
  else if(currentLevelData.requiresMechanism&&!mechanismLit){
    if(currentLevelData.mirror)targets.push({...currentLevelData.mirror,w:54,h:48,kind:'mirror'});
  }else{
    const exit=currentLevelData.edge==='east'?{x:914,y:320,w:40,h:94}:{x:480,y:57,w:112,h:40};
    targets.push({...exit,kind:'gate'});
  }
  return targets;
}

function drawQuestHints(time) {
  if(!active)return;
  for(const target of questTargets()){
    const distance=Math.hypot(player.x-target.x,player.y-target.y);
    if(distance>190||!lineClear(player.x,player.y,target.x,target.y))continue;
    const near=1-distance/190;
    const shimmer=Math.sin(time*.0014+target.x*0.07+target.y*0.03)>.9?1:0;
    const alpha=.035+near*.22+shimmer*(.025+near*.04);
    ctx.save();ctx.globalAlpha=alpha;ctx.strokeStyle='#e4c37d';ctx.lineWidth=1;
    ctx.setLineDash([4,3]);ctx.strokeRect(target.x-target.w/2,target.y-target.h/2,target.w,target.h);ctx.setLineDash([]);
    if(distance<66){
      ctx.globalAlpha=Math.min(.42,.14+near*.22);ctx.fillStyle='#e6c579';
      ctx.beginPath();ctx.moveTo(target.x,target.y-target.h/2-8);ctx.lineTo(target.x+3,target.y-target.h/2-5);ctx.lineTo(target.x,target.y-target.h/2-2);ctx.lineTo(target.x-3,target.y-target.h/2-5);ctx.closePath();ctx.fill();
    }
    ctx.restore();
  }
}

function drawShadow(shadow) {
  ctx.save();ctx.translate(shadow.x,shadow.y);
  const sway=Math.sin(shadow.phase)*3;
  ctx.fillStyle='#03040a';ctx.beginPath();ctx.ellipse(0,9,20,9,0,0,Math.PI*2);ctx.fill();
  const aura=ctx.createRadialGradient(0,0,2,0,0,34);aura.addColorStop(0,shadow.stun>0?'#8dd9e8ee':shadow.fleeing?'#735b43dd':'#665084dd');aura.addColorStop(.5,'#34294f99');aura.addColorStop(1,'#201c3500');ctx.fillStyle=aura;ctx.fillRect(-36,-36,72,72);
  ctx.fillStyle='#100f1a';
  if(shadow.type==='leech'){
    ctx.beginPath();ctx.ellipse(0,1,14,9+Math.sin(shadow.phase*1.8)*2,.25,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#6b496f';ctx.fillRect(-12,-5,5,3);ctx.fillRect(7,-5,5,3);
    for(let i=0;i<3;i++){ctx.fillStyle=i%2?'#25152e':'#50335d';ctx.fillRect(-9+i*8,7+Math.sin(shadow.phase+i)*2,3,8);}
  }else if(shadow.type==='guardian'){
    ctx.fillRect(-16,-15,32,27);ctx.fillStyle='#353044';ctx.fillRect(-20,-10,7,18);ctx.fillRect(13,-10,7,18);ctx.fillRect(-12,-21,24,8);ctx.fillStyle='#15131f';ctx.fillRect(-9,-4,18,7);
  }else{
    ctx.beginPath();ctx.moveTo(-15,8);ctx.quadraticCurveTo(-18,-8,-8,-17+sway);ctx.lineTo(-4,-11+sway);ctx.lineTo(1,-23+sway);ctx.lineTo(6,-12+sway);ctx.quadraticCurveTo(17,-5,14,9);ctx.quadraticCurveTo(2,15,-15,8);ctx.fill();
  }
  ctx.fillStyle='#5e4a78';ctx.beginPath();ctx.moveTo(-13,7);ctx.lineTo(-19,15+Math.sin(shadow.phase)*2);ctx.lineTo(-7,12);ctx.fill();ctx.beginPath();ctx.moveTo(10,8);ctx.lineTo(18,15-Math.sin(shadow.phase)*2);ctx.lineTo(7,12);ctx.fill();
  const eyeColor=shadow.attack>0?'#ffb36c':shadow.stun>0?'#e8ffff':shadow.fleeing?'#ffd48a':shadow.type==='guardian'?'#f2bd69':'#d3a7ff';ctx.fillStyle=eyeColor;ctx.shadowColor=eyeColor;ctx.shadowBlur=shadow.stun>0||shadow.attack>0?20:10;ctx.fillRect(-7,-7,4,3);ctx.fillRect(4,-7,4,3);ctx.shadowBlur=0;
  if(shadow.attack>0){ctx.strokeStyle='#ff9a62';ctx.globalAlpha=.8;ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,24+Math.sin(shadow.phase*5)*3,0,Math.PI*2);ctx.stroke();}
  if(shadow.detectionFlash>0){ctx.globalAlpha=Math.min(1,shadow.detectionFlash*1.6);ctx.fillStyle='#ffc870';ctx.strokeStyle='#24182e';ctx.lineWidth=2;ctx.font='bold 16px monospace';ctx.textAlign='center';ctx.strokeText('!',0,-29);ctx.fillText('!',0,-29);}
  ctx.strokeStyle='#76608a';ctx.globalAlpha=.65;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-9,3);ctx.quadraticCurveTo(0,8,9,3);ctx.stroke();ctx.restore();
}

function drawPlayer(time) {
  const p=player;
  const bob=Math.sin(p.step)*1.3;
  // shadow and cloak
  ctx.fillStyle='#08090c';ctx.beginPath();ctx.ellipse(p.x,p.y+8,12,6,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#171923';ctx.beginPath();ctx.moveTo(p.x-9,p.y-2+bob);ctx.lineTo(p.x-7,p.y+9);ctx.lineTo(p.x,p.y+13);ctx.lineTo(p.x+8,p.y+8);ctx.lineTo(p.x+8,p.y-3+bob);ctx.closePath();ctx.fill();
  ctx.fillStyle='#35323a';ctx.beginPath();ctx.arc(p.x,p.y-3+bob,6,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#c5b49a';ctx.beginPath();ctx.arc(p.x+1,p.y-4+bob,2.4,0,Math.PI*2);ctx.fill();
  // Lantern carried at the hero's right side.
  ctx.strokeStyle='#b8844c';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(p.x+7,p.y+1);ctx.lineTo(p.x+12,p.y+4);ctx.stroke();
  const flame=lanternOn&&charge>0;ctx.fillStyle=flame?'#e4af5f':'#393a40';ctx.shadowColor=flame?'#f7bf67':'transparent';ctx.shadowBlur=flame?9:0;ctx.fillRect(p.x+10,p.y+3,5,7);ctx.shadowBlur=0;
}

function drawFireflies(time) {
  ctx.save();
  ctx.globalCompositeOperation='lighter';
  for (const fly of fireflies) {
    const x=fly.x+Math.sin(time*.00017*fly.speed+fly.phase)*17;
    const y=fly.y+Math.cos(time*.00013*fly.speed+fly.phase*1.7)*11;
    if(Math.hypot(player.x-x,player.y-y)<90)continue;
    const pulse=Math.max(0,Math.sin(time*.0011*fly.speed+fly.phase)-.48);
    if(pulse<.04)continue;
    const glow=ctx.createRadialGradient(x,y,0,x,y,13);
    glow.addColorStop(0,`rgba(190,220,207,${.18*pulse})`);
    glow.addColorStop(.35,`rgba(112,188,178,${.10*pulse})`);
    glow.addColorStop(1,'rgba(87,158,164,0)');
    ctx.fillStyle=glow;ctx.fillRect(x-13,y-13,26,26);
    ctx.fillStyle=`rgba(224,239,194,${.72*pulse})`;ctx.fillRect(Math.round(x),Math.round(y),2,2);
  }
  ctx.restore();
}

function drawFx() {
  fxCtx.clearRect(0,0,W,H);
  clearFrame(torchFrame);
  lanternFlame.draw(torchFrame,'front');
  composite(torchFrame,torchImage.data,null);
  torchCtx.putImageData(torchImage,0,0);
  fxCtx.imageSmoothingEnabled=false;
  const scale=.29, width=72*scale, height=120*scale;
  fxCtx.globalAlpha=.94*lanternFxAlpha;
  if(lanternFxAlpha>.01)fxCtx.drawImage(torchCanvas,player.x+12-width/2,player.y+3-94*scale,width,height);
  fxCtx.globalAlpha=1;

  for(const burst of bursts){
    clearFrame(burst.frame);
    burst.fx.draw(burst.frame,'front');
    composite(burst.frame,burst.image.data,null);
    burst.ctx.putImageData(burst.image,0,0);
    fxCtx.drawImage(burst.canvas,burst.x-56,burst.y-64);
  }
  if(lanternFlash>0){fxCtx.globalAlpha=lanternFlash/.28*.35;fxCtx.fillStyle='#ffd98a';fxCtx.fillRect(0,0,W,H);fxCtx.globalAlpha=1;}
  if(zoneFlash>0){fxCtx.globalAlpha=zoneFlash/.28*.18;fxCtx.fillStyle='#c4dcff';for(let x=0;x<W;x+=24)for(let y=(x/24%2)*12;y<H;y+=24)fxCtx.fillRect(x,y,12,12);fxCtx.globalAlpha=1;}
  if(isRoomRun()&&charge>0&&charge<=20&&Math.sin(performance.now()*.012)>0){fxCtx.fillStyle='#ff8457';fxCtx.fillRect(Math.round(player.x+11),Math.round(player.y+1),3,3);}
}

function spawnBurst(x,y,palette=['#21161b','#63353a','#b75545','#e8864f','#f7bd67','#ffe0a0','#fff0c6','#ffffff']){
  if(bursts.length>=18)bursts.shift();
  const burstCanvas=document.createElement('canvas');burstCanvas.width=112;burstCanvas.height=108;
  const burstCtx=burstCanvas.getContext('2d');
  bursts.push({x,y,fx:createFx(collectBurstEffect,{x:56,y:94,seed:Math.floor(Math.random()*100000),palette}),frame:createFrame(112,108),image:burstCtx.createImageData(112,108),canvas:burstCanvas,ctx:burstCtx});
}

function moveShadows(dt) {
  updateShadows(dt);
}

function beamHits(shadow) {
  if(!focusHeld||!lanternOn||charge<=0)return false;
  const dx=shadow.x-player.x,dy=shadow.y-player.y,dist=Math.hypot(dx,dy);
  if(dist>258||dist<1)return false;
  const dot=(dx*player.faceX+dy*player.faceY)/dist;
  if(dot<.985||!lineClear(player.x,player.y,shadow.x,shadow.y))return false;
  return true;
}

function focusedRayEnd(range=258) {
  let x=player.x+player.faceX*range,y=player.y+player.faceY*range;
  for(let d=8;d<=range;d+=8){const tx=player.x+player.faceX*d,ty=player.y+player.faceY*d;if(collides(tx,ty)){x=player.x+player.faceX*(d-8);y=player.y+player.faceY*(d-8);break;}}
  return {x,y};
}

function lineClear(x1,y1,x2,y2) {
  const steps=Math.ceil(Math.hypot(x2-x1,y2-y1)/6);
  const props=isRoomRun()?(currentZoneData.props||[]):[];
  const opaque=props.filter(p=>p.type!=='lamp'&&!(p.type==='gate'&&routeRoomState?.activated?.[p.id])).map(p=>({x:p.x-20,y:p.y-23,w:40,h:46}));
  const blockers=[...walls,...opaque];
  for(let i=1;i<steps;i++){const t=i/steps,x=x1+(x2-x1)*t,y=y1+(y2-y1)*t;if(blockers.some(w=>x>w.x&&x<w.x+w.w&&y>w.y&&y<w.y+w.h))return false;}
  return true;
}

const shadowSight={hunter:{range:390,cone:.38,speed:72},leech:{range:275,cone:.28,speed:63},guardian:{range:245,cone:.48,speed:48}};

function shadowSeesHero(shadow){
  const dx=player.x-shadow.x,dy=player.y-shadow.y,distance=Math.hypot(dx,dy);
  const profile=shadowSight[shadow.type]||shadowSight.hunter;
  if(distance>profile.range||distance<1)return false;
  const fx=shadow.faceX||-1,fy=shadow.faceY||0;
  const facing=(dx*fx+dy*fy)/distance;
  return facing>=profile.cone&&lineClear(shadow.x,shadow.y,player.x,player.y);
}

function updateShadows(dt) {
  const shelter=isRoomRun()?currentZoneData.shelter:null;
  const heroSheltered=Boolean(shelter&&Math.hypot(player.x-shelter.x,player.y-shelter.y)<shelter.r*.72);
  if(respawnGuard>0)respawnGuard=Math.max(0,respawnGuard-dt);
  for(const shadow of shadows){
    shadow.hitCooldown=Math.max(0,shadow.hitCooldown-dt);shadow.stun=Math.max(0,(shadow.stun||0)-dt);shadow.attackCooldown=Math.max(0,(shadow.attackCooldown||0)-dt);
    if(shadow.repelled>0)shadow.repelled=Math.max(0,shadow.repelled-dt);
    shadow.detectionFlash=Math.max(0,(shadow.detectionFlash||0)-dt);
    shadow.searchLeft=Math.max(0,(shadow.searchLeft||0)-dt);
    const dxp=player.x-shadow.x,dyp=player.y-shadow.y,dist=Math.hypot(dxp,dyp)||1;
    const visible= !heroSheltered&&shadowSeesHero(shadow);
    if(visible){
      if(shadow.mode!=='chase'){
        shadow.mode='chase';shadow.alert=true;shadow.detectionFlash=.9;
        showToast(shadow.type==='guardian'?'СТРАЖ ЗАМЕТИЛ ТЕБЯ':'ТЕНЬ ЗАМЕТИЛА ТЕБЯ · ОНА ИДЁТ НА ПЕРЕХВАТ',1500);
      }
      shadow.lastSeen={x:player.x,y:player.y};shadow.searchLeft=4.2;shadow.searchPause=0;
    }else if(shadow.mode==='chase'){
      shadow.mode='search';shadow.searchLeft=4.2;shadow.searchPause=0;
    }
    const lanternVisible=lanternOn&&charge>0&&dist<164&&lineClear(player.x,player.y,shadow.x,shadow.y);
    const anchorVisible=anchors.some(a=>a.active&&Math.hypot(shadow.x-a.x,shadow.y-a.y)<132&&lineClear(a.x,a.y,shadow.x,shadow.y));
    const lit=lanternVisible||anchorVisible;
    const focused=beamHits(shadow);
    if(focused){if(!shadow.beamWasHit){spawnBurst(shadow.x,shadow.y,['#10172b','#26335d','#596ca3','#9cdded','#e1f8ff','#ffffff']);shadow.stun=Math.max(shadow.stun,1.05);}shadow.beamWasHit=true;shadow.stun=Math.max(shadow.stun,.17);}else shadow.beamWasHit=false;
    shadow.fleeing=((lit&&(shadow.type!=='leech'||dist<118))||shadow.repelled>0)&&!focused;
    let target=null,investigating=false;
    const decoyNear=decoy&&Math.hypot(shadow.x-decoy.x,shadow.y-decoy.y)<340;
    if(shadow.fleeing){target={x:player.x,y:player.y};}
    else if(decoyNear){target=decoy;investigating=true;}
    else if(shadow.mode==='chase'){const flank=shadow.homeX+shadow.homeY<650?-1:1;const px=-player.faceY*flank*62,py=player.faceX*flank*62;target=dist>96?{x:shadow.lastSeen.x+px,y:shadow.lastSeen.y+py}:shadow.lastSeen;}
    else if(shadow.mode==='search'){
      target=shadow.lastSeen||{x:shadow.homeX,y:shadow.homeY};investigating=true;
      if(Math.hypot(target.x-shadow.x,target.y-shadow.y)<22){shadow.searchPause+=dt;shadow.faceX=Math.cos(shadow.searchPause*3+shadow.phase);shadow.faceY=Math.sin(shadow.searchPause*3+shadow.phase);}
      if(shadow.searchLeft<=0){shadow.mode='patrol';shadow.alert=false;shadow.lastSeen=null;shadow.searchPause=0;}
    }else if(shadow.mode==='investigate'){
      target=shadow.investigateAt||{x:shadow.homeX,y:shadow.homeY};investigating=true;
      if(Math.hypot(target.x-shadow.x,target.y-shadow.y)<20){shadow.searchLeft-=dt;shadow.searchPause+=dt;if(shadow.searchLeft<=0){shadow.mode='patrol';shadow.investigateAt=null;}}
    }else{
      shadow.patrol+=dt;const angle=shadow.patrol*(shadow.type==='guardian'?.36:.55)+shadow.phase;
      const range=shadow.type==='guardian'?22:shadow.type==='leech'?54:78;
      target={x:shadow.homeX+Math.cos(angle)*range,y:shadow.homeY+Math.sin(angle)*(shadow.type==='guardian'?16:48)};
    }
    if(shadow.type==='guardian'&&target&&!shadow.fleeing){const leash=78;const ox=target.x-shadow.homeX,oy=target.y-shadow.homeY,od=Math.hypot(ox,oy);if(od>leash)target={x:shadow.homeX+ox/od*leash,y:shadow.homeY+oy/od*leash};}
    const dx=target.x-shadow.x,dy=target.y-shadow.y,len=Math.hypot(dx,dy)||1;
    const profile=shadowSight[shadow.type]||shadowSight.hunter;
    const speed=shadow.stun>0?0:shadow.fleeing?92:shadow.type==='leech'&&shadow.attack>0?205:shadow.mode==='chase'?profile.speed*(charge<=0?1.18:1):investigating?profile.speed*.66:shadow.type==='guardian'?15:31;
    const mx=dx/len*speed*dt*(shadow.fleeing?-1:1),my=dy/len*speed*dt*(shadow.fleeing?-1:1);
    const shadowSafe=shelter&&Math.hypot(shadow.x-shelter.x,shadow.y-shelter.y)<shelter.r+26;
    let movedX=0,movedY=0;
    if(!shadowSafe){
      const candidates=[[mx,my],[mx,0],[0,my],[my,-mx],[-my,mx]];
      for(const [cx,cy] of candidates){const nx=shadow.x+cx,ny=shadow.y+cy;if(nx<42||nx>918||ny<46||ny>594||collides(nx,ny))continue;if(shelter&&Math.hypot(nx-shelter.x,ny-shelter.y)<shelter.r+26)continue;shadow.x=nx;shadow.y=ny;movedX=cx;movedY=cy;break;}
    }
    const moved=Math.hypot(movedX,movedY)>0.1;if(moved){shadow.faceX=Math.sign(movedX)||shadow.faceX;shadow.faceY=Math.sign(movedY)||shadow.faceY;}
    shadow.phase+=dt*(shadow.attack>0?8:shadow.alert?4:2);
    const contact=Math.hypot(player.x-shadow.x,player.y-shadow.y);
    if(shadow.type==='leech'){
      if(shadow.attack>0){
        shadow.attack-=dt;
        if(shadow.attack<.28&&shadow.attack>0&&contact<34&&shadow.hitCooldown<=0){charge=Math.max(0,charge-24);shadow.hitCooldown=1.8;shadow.attack=0;shadow.attackCooldown=2.8;showToast('ПИЯВКА ВЦЕПИЛАСЬ · −24% ЗАРЯДА',1800);updateHud();}
        else if(shadow.attack<=0)shadow.attackCooldown=1.6;
      }else if(visible&&!shadow.fleeing&&shadow.stun<=0&&shadow.attackCooldown<=0&&dist>56&&dist<158){shadow.attack=1.05;spawnBurst(shadow.x,shadow.y,['#180e22','#382044','#68426f','#ac6878','#f29b73','#ffd39a','#ffffff']);showToast('ПИЯВКА ГОТОВИТСЯ К БРОСКУ · ИМПУЛЬС ИЛИ РЫВОК',1500);}
    }
    if(contact<96&&!shadow.warned){shadow.warned=true;showToast('ТЕНЬ ИДЁТ НА ПЕРЕХВАТ · СВЕТ ИЛИ УВОРОТ',1500);}
    if(contact>132)shadow.warned=false;
    const leechGrab=shadow.type==='leech'&&shadow.attack>0&&contact<34;
    const hunterGrab=shadow.type==='hunter'&&contact<28;
    if(!heroSheltered&&respawnGuard<=0&&shadow.stun<=0&&(leechGrab||hunterGrab)&&shadow.hitCooldown<=0){
      shadow.hitCooldown=1.6;charge=Math.max(0,charge-22);lanternOn=false;focusHeld=false;respawnGuard=1.8;
      player.x=campaignCheckpoint.x;player.y=campaignCheckpoint.y;
      showToast('ТЕНЬ ПЕРЕХВАТИЛА ТЕБЯ · −22% ЗАРЯДА · ВОЗВРАТ В УБЕЖИЩЕ',2200);updateHud();
    }
    if(shadow.type==='guardian'&&contact<30&&shadow.stun<=0&&!shadow.fleeing){const push=34/(contact||1),px=(player.x-shadow.x)*push,py=(player.y-shadow.y)*push;if(!collides(player.x+px,player.y))player.x+=px;if(!collides(player.x,player.y+py))player.y+=py;if(shadow.hitCooldown<=0){shadow.hitCooldown=1.1;showToast('СТРАЖ ДЕРЖИТ ПРОХОД · ОТВЛЕКИ ИЛИ ОТОГНИ ВСПЫШКОЙ');}}
  }
  if(heroSheltered&&!lanternOn&&charge<100)charge=Math.min(100,charge+dt*.9);
}

function interact() {
  if(!active)return;
  if(activeRoute){
    const anchor=anchors.find(a=>!a.used&&Math.hypot(player.x-a.x,player.y-a.y)<38);
    if(anchor){anchor.active=true;anchor.used=true;anchor.remaining=anchor.duration;routeRoomState.anchorsUsed=anchors.map((a,i)=>a.used?i:-1).filter(i=>i>=0);showToast('Опорный огонь зажжён · безопасный островок появился');if(routeStepSatisfied(currentZoneData.steps[routeRoomState.stepIndex]))advanceRouteStep();else updateHud();return;}
    interactRouteRoom();return;
  }
  if(activeCampaign){
    if(currentZoneIndex===0&&Math.hypot(player.x-currentZoneData.fuse.x,player.y-currentZoneData.fuse.y)<34){
      fuseCollected=true;showToast('Предохранитель найден · мастерская отмечена светом');updateHud();return;
    }
    if(currentZoneIndex===1&&Math.hypot(player.x-currentZoneData.panel.x,player.y-currentZoneData.panel.y)<42){
      if(!fuseCollected)showToast('Щит пуст · сначала найди предохранитель во дворе');
      else if(!powerOn){powerOn=true;showToast('Питание восстановлено · архивный луч включён');updateHud();}
      else showToast('Мастерская запитана · путь в архив открыт');return;
    }
    if(currentZoneIndex===2&&Math.hypot(player.x-currentZoneData.mirror.x,player.y-currentZoneData.mirror.y)<45){
      if(!powerOn){showToast('Нет питания · вернись к щиту в мастерской');return;}
      mirrorOrientation=(mirrorOrientation+1)%4;mechanismLit=mirrorOrientation===currentZoneData.mirror.targetOrientation;
      if(mechanismLit)spawnBurst(currentZoneData.mirror.target.x,currentZoneData.mirror.target.y,['#211a12','#60481e','#aa7d2c','#e9c258','#fff0a4','#ffffff']);
      showToast(mechanismLit?'Руны вспыхнули · ворота к маяку открыты':'Зеркало повернулось · луч не попал в руну');updateHud();return;
    }
    if(currentZoneIndex===3&&Math.hypot(player.x-currentZoneData.beacon.x,player.y-currentZoneData.beacon.y)<52){
      if(!mechanismLit){showToast('Маяк без питания · сначала настрой зеркало в архиве');return;}
      beaconLit=true;showToast('Маяк зажжён · город получил свет',2300);updateHud();finish();return;
    }
    if(currentZoneData.shelter&&Math.hypot(player.x-currentZoneData.shelter.x,player.y-currentZoneData.shelter.y)<currentZoneData.shelter.r){campaignCheckpoint={...currentZoneData.checkpoint};showToast('Контрольная точка обновлена · без фонаря заряд медленно восстановится');updateHud();return;}
    if(currentZoneData.mirror)showToast('Подойди к каменному основанию зеркала');
    else if(currentZoneData.panel)showToast('Подойди к щиту питания');
    else if(currentZoneData.fuse)showToast('Подойди к предохранителю');
    else showToast('Укрытие сохранит контрольную точку');
    return;
  }
  const anchor=anchors.find(a=>!a.used&&Math.hypot(player.x-a.x,player.y-a.y)<38);
  if(anchor){anchor.active=true;anchor.used=true;anchor.remaining=anchor.duration;showToast('Опорный огонь зажжён · якорь временный');updateHud();return;}
  const mirror=currentLevelData.mirror;
  if(mirror&&Math.hypot(player.x-mirror.x,player.y-mirror.y)<38){
    mirrorOrientation=(mirrorOrientation+1)%4;
    mechanismLit=mirrorOrientation===mirror.targetOrientation;
    if(mechanismLit)spawnBurst(currentLevelData.mechanism.x,currentLevelData.mechanism.y,['#211a12','#60481e','#aa7d2c','#e9c258','#fff0a4','#ffffff']);
    showToast(mechanismLit?(currentLevelData.beacon?'Центральный маяк запущен':'Механизм открыл проход'):'Осколок повёрнут · луч не попал');updateHud();return;
  }
  if(currentLevelData.mirror)showToast('Подойди к зеркальному осколку');
  else if(anchors.length)showToast('Подойди к каменному основанию');
}

function lightPulse() {
  if(!isRoomRun()||!active)return;
  if(pulseCooldown>0){showToast(`Импульс перезаряжается · ${Math.ceil(pulseCooldown)}с`);return;}
  if(charge<12){showToast('Для импульса нужно не меньше 12% заряда');return;}
  charge-=12;pulseTime=.42;pulseCooldown=5.5;lanternFlash=.28;spawnBurst(player.x,player.y,['#10172b','#243a68','#477fc2','#8ed9ef','#d8f8ff','#ffffff']);if(charge<=0){charge=0;lanternOn=false;focusHeld=false;}
  let interrupted=0;
  for(const shadow of shadows){const d=Math.hypot(shadow.x-player.x,shadow.y-player.y);if(d<142){shadow.stun=Math.max(shadow.stun,1.05);shadow.repelled=Math.max(shadow.repelled||0,1.8);if(shadow.attack>0){shadow.attack=0;shadow.attackCooldown=2.2;interrupted++;}}}
  showToast(interrupted?'Импульс прервал бросок и оглушил тени · −12%':'Импульс оглушил ближних теней · −12%');updateHud();
}

function throwDecoy() {
  if(!active||(!isRoomRun()&&!currentLevelData.decoy))return;
  if(activeRoute&&!currentZoneData.decoy){showToast('В этой зоне приманка не поможет');return;}
  if(decoyCooldown>0){showToast(`Приманка перезаряжается · ${Math.ceil(decoyCooldown)}с`);return;}
  const fx=player.faceX||1,fy=player.faceY||0;
  const x=Math.max(58,Math.min(900,player.x+fx*125)),y=Math.max(78,Math.min(570,player.y+fy*125));
  const config=activeRoute?currentZoneData.decoy:currentLevelData.decoy;
  decoy={x,y,remaining:activeCampaign?3.8:config.duration};decoyCooldown=activeCampaign?8:config.cooldown;
  if(activeRoute){routeRoomState.decoyUsed=true;if(currentZoneData.steps[routeRoomState.stepIndex]?.type==='decoy')advanceRouteStep();}
  showToast('Световая приманка брошена · тени сменили путь');updateHud();
}

function render(time=0) {
  ctx.clearRect(0,0,W,H);
  drawWorld(time);
  drawQuestHints(time);
  drawPlayer(time);
  // Darkness closes over the scene when the lantern is off or empty.
  ctx.save();ctx.fillStyle='rgba(3,5,11,.83)';ctx.fillRect(0,0,W,H);
  ctx.globalCompositeOperation='destination-out';
  if(lanternOn&&charge>0){const cut=ctx.createRadialGradient(player.x+5,player.y+1,30,player.x+5,player.y+1,205);cut.addColorStop(0,'rgba(0,0,0,1)');cut.addColorStop(.55,'rgba(0,0,0,.88)');cut.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=cut;ctx.fillRect(player.x-215,player.y-215,440,440);}
  anchors.filter(a=>a.active).forEach(a=>{const safe=ctx.createRadialGradient(a.x,a.y,24,a.x,a.y,135);safe.addColorStop(0,'rgba(0,0,0,.96)');safe.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=safe;ctx.fillRect(a.x-140,a.y-140,280,280);});
  if(isRoomRun()){const s=currentZoneData.shelter;const safe=ctx.createRadialGradient(s.x,s.y,8,s.x,s.y,s.r);safe.addColorStop(0,'rgba(0,0,0,.98)');safe.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=safe;ctx.fillRect(s.x-s.r,s.y-s.r,s.r*2,s.r*2);}
  ctx.restore();
  if(isRoomRun()&&currentZoneData.mirror&&(powerOn||activeRoute)){const m=currentZoneData.mirror,dirs=[{x:m.x+205,y:m.y},{x:m.x,y:m.y-182},{x:m.x-205,y:m.y},{x:m.x,y:m.y+182}],to=mechanismLit?m.target:dirs[mirrorOrientation];ctx.save();ctx.globalCompositeOperation='lighter';ctx.strokeStyle=mechanismLit?'#fff0a4':'#bdeeff';ctx.shadowColor=mechanismLit?'#ffe394':'#aee8ff';ctx.shadowBlur=22;ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(m.source.x,m.source.y);ctx.lineTo(m.x,m.y);ctx.lineTo(to.x,to.y);ctx.stroke();ctx.restore();if(mechanismLit){ctx.fillStyle='#fff4b2';ctx.shadowColor='#ffdf77';ctx.shadowBlur=25;ctx.beginPath();ctx.arc(m.target.x,m.target.y,9,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;}}
  if(lanternOn&&charge>0){const glow=ctx.createRadialGradient(player.x+5,player.y+1,10,player.x+5,player.y+1,166);glow.addColorStop(0,'rgba(255,205,126,.20)');glow.addColorStop(.38,'rgba(245,183,91,.12)');glow.addColorStop(1,'rgba(239,171,76,0)');ctx.fillStyle=glow;ctx.fillRect(player.x-170,player.y-170,350,350);}
  if(isRoomRun()&&focusHeld&&lanternOn&&charge>0){const end=focusedRayEnd();ctx.save();ctx.globalCompositeOperation='lighter';ctx.strokeStyle='#ffe39a';ctx.shadowColor='#ffd16e';ctx.shadowBlur=18;ctx.lineWidth=9;ctx.globalAlpha=.8;ctx.beginPath();ctx.moveTo(player.x+10,player.y+2);ctx.lineTo(end.x,end.y);ctx.stroke();ctx.restore();}
  if(isRoomRun()&&pulseTime>0){const k=1-pulseTime/.42,r=28+k*120;ctx.save();ctx.globalCompositeOperation='lighter';ctx.strokeStyle='#fff0bc';ctx.shadowColor='#ffd36c';ctx.shadowBlur=22;ctx.globalAlpha=1-k;ctx.lineWidth=5;ctx.beginPath();ctx.arc(player.x,player.y,r,0,Math.PI*2);ctx.stroke();ctx.restore();}
  drawFireflies(time);
  shadows.forEach(drawShadow);
  drawPlayer(time);
  // A faint color beacon marks the level exit even from the dark.
  ctx.fillStyle='#e9ac5d';ctx.shadowColor='#efb865';ctx.shadowBlur=12;ctx.fillRect(919,315,3,10);ctx.shadowBlur=0;
  drawFx();
}

function collides(x,y) {
  return walls.some(w=>x+player.r>w.x&&x-player.r<w.x+w.w&&y+player.r>w.y&&y-player.r<w.y+w.h);
}

function isGateOpen() {
  const enoughSparks=sparks.filter(s=>s.found).length>=currentLevelData.requiredSparks;
  const enoughBatteries=batteries.filter(b=>b.collected).length>=(currentLevelData.requiredBatteries||0);
  const enoughAnchors=anchors.filter(a=>a.used).length>=(currentLevelData.requiredAnchors||0);
  return enoughSparks&&enoughBatteries&&enoughAnchors&&(!currentLevelData.requiresMechanism||mechanismLit);
}

function finish() {
  finished=true;active=false;screenMode='complete';
  updateObjectivePanel();
  unlockedLevel=Math.max(unlockedLevel,Math.min(levels.length,currentLevelIndex+2));
  localStorage.setItem(saveKey,String(unlockedLevel));
  renderLevelList();
  screenTitle.innerHTML=currentLevelIndex===levels.length-1?'Маяк<br>зажжён':'Путь открыт';
  const newHint=levels[currentLevelIndex+1]?.mechanic;
  screenCopy.innerHTML=currentLevelIndex===levels.length-1?'Маяк вспыхнул, и золотая цепь света побежала по улицам. Хранитель последнего фонаря вернул городу рассвет.':newHint?`Уровень ${currentLevelIndex+1} пройден.<br>${newHint}`:'Город снова видит свет.';
  levelList.hidden=true;
  startButton.innerHTML=currentLevelIndex+1<unlockedLevel?`Далее · ${levels[currentLevelIndex+1].name} <span>→</span>`:'К выбору уровней <span>↗</span>';
  screen.classList.add('screen-visible');
}

function update(dt) {
  lanternFlame.update(dt);
  const flameTarget=lanternOn&&charge>0?1:0;
  lanternFxAlpha+=(flameTarget-lanternFxAlpha)*(1-Math.exp(-dt*9));
  lanternFlash=Math.max(0,lanternFlash-dt);zoneFlash=Math.max(0,zoneFlash-dt);pulseCooldown=Math.max(0,pulseCooldown-dt);dashCooldown=Math.max(0,dashCooldown-dt);dashTime=Math.max(0,dashTime-dt);
  for(const burst of bursts)burst.fx.update(dt);
  for(let i=bursts.length-1;i>=0;i--)if(bursts[i].fx.done())bursts.splice(i,1);
  if(active){
    pulseTime=Math.max(0,pulseTime-dt);
    let dx=0,dy=0;
    if(keys.has('up'))dy--;
    if(keys.has('down'))dy++;
    if(keys.has('left'))dx--;
    if(keys.has('right'))dx++;
    if(dashTime>0&&!dx&&!dy){dx=player.faceX||1;dy=player.faceY||0;}
    const mag=Math.hypot(dx,dy)||1;const speed=dashTime>0?355:150;dx=dx/mag*speed*dt;dy=dy/mag*speed*dt;
    if(dx||dy){player.step+=dt*12;player.faceX=dx?Math.sign(dx):player.faceX;player.faceY=dy?Math.sign(dy):player.faceY;if(!collides(player.x+dx,player.y))player.x+=dx;if(!collides(player.x,player.y+dy))player.y+=dy;}
    if(isRoomRun()){
      const drain=focusHeld&&lanternOn&&charge>0?11:lanternOn&&charge>0?2.4:0;
      if(drain){charge=Math.max(0,charge-dt*drain);if(charge===0){lanternOn=false;focusHeld=false;showToast('ЗАРЯД ИСЧЁРПАН · ФОНАРЬ ПОГАС',1900);}}
      if(charge>0&&charge<=20&&!lowChargeWarned){lowChargeWarned=true;showToast('МАЛО ЗАРЯДА · ИЩИ БАТАРЕЮ ИЛИ УКРЫТИЕ',1900);}
      if(charge<=0)lowChargeWarned=true;
      if(charge>27)lowChargeWarned=false;
    }else charge=Math.max(0,charge-dt*currentLevelData.drain);
    anchors.forEach(a=>{if(a.active){a.remaining-=dt;if(a.remaining<=0){a.active=false;showToast('Опорный огонь погас');}}});
    if(decoy){decoy.remaining-=dt;if(decoy.remaining<=0){decoy=null;showToast('Световая приманка погасла');}}
    decoyCooldown=Math.max(0,decoyCooldown-dt);
    sparks.forEach((s,i)=>{if(!s.found&&Math.hypot(player.x-s.x,player.y-s.y)<24){
      s.found=true;if(activeRoute)routeRoomState.sparksFound.push(i);charge=Math.min(100,charge+22);showToast('Световая искра + заряд');spawnBurst(s.x,s.y);if(activeRoute)routeCollectStepChanged();updateHud();
    }});
    batteries.forEach((b,i)=>{if(!b.collected&&Math.hypot(player.x-b.x,player.y-b.y)<24){b.collected=true;if(activeRoute)routeRoomState.batteriesFound.push(i);const gain=isRoomRun()?28:34;charge=Math.min(100,charge+gain);spawnBurst(b.x,b.y,['#171426','#322956','#584c9b','#9682dc','#c6c5ff','#f1ecff','#ffffff']);showToast(`Батарея найдена · +${gain}% заряда`);if(activeRoute)routeCollectStepChanged();updateHud();}});
    if(activeCampaign){
      if(currentZoneData.fuse&&!fuseCollected&&Math.hypot(player.x-currentZoneData.fuse.x,player.y-currentZoneData.fuse.y)<23){fuseCollected=true;showToast('Предохранитель найден · ворота во двор открылись');updateHud();}
      if(shadows.length)moveShadows(dt);
      const atDoor=player.x>920&&player.y>268&&player.y<372;
      if(atDoor){
        const ready=currentZoneData.gate==='fuse'?fuseCollected:currentZoneData.gate==='power'?powerOn:currentZoneData.gate==='mirror'?mechanismLit:false;
        if(ready&&currentZoneIndex<lanternCampaign.zones.length-1){loadCampaignZone(currentZoneIndex+1);showToast(`${currentZoneData.name.toUpperCase()} · ${revealStory(currentLevelIndex,currentZoneIndex)}`,3900);updateHud();}
        else if(!ready){player.x=914;if(Math.random()<.045)showToast(currentZoneIndex===0?'Ворота заперты · сначала найди предохранитель':currentZoneIndex===1?'Нет питания · активируй щит клавишей E':currentZoneIndex===2?'Ворота ждут луча · настрой зеркало клавишей E':'Сначала зажги маяк');}
      }
    }else if(shadows.length)moveShadows(dt);
    if(activeRoute){
      const atDoor=player.x>920&&player.y>268&&player.y<372;
      const atWest=player.x<40&&player.y>268&&player.y<372;
      if(atWest&&currentZoneIndex>0){loadRouteRoom(currentZoneIndex-1,'east');showToast(`ВОЗВРАТ · ${currentZoneData.name.toUpperCase()} ${revealStory(currentLevelIndex,currentZoneIndex)}`,2900);updateHud();}
      if(atDoor){
        if(routeRoomGateOpen()){
          if(currentZoneData.steps[routeRoomState.stepIndex]?.type==='reach')advanceRouteStep(true);
          if(currentZoneIndex<routesByLevel[currentLevelIndex].length-1){loadRouteRoom(currentZoneIndex+1,'west');showToast(`${currentZoneData.name.toUpperCase()} · ${revealStory(currentLevelIndex,currentZoneIndex)}`,3900);updateHud();}
          else finish();
        }else{player.x=914;if(Math.random()<.035)showToast('Проход закрыт · выполни текущий шаг',1200);}
      }
    }
    if(currentLevelData.alarm){
      const safe=charge>0||anchors.some(a=>a.active&&Math.hypot(player.x-a.x,player.y-a.y)<115);
      const nearby=shadows.some(s=>Math.hypot(player.x-s.x,player.y-s.y)<150);
      if(safe&&!nearby)alarm=Math.max(0,alarm-dt*11);
      else if(charge<=0||nearby)alarm=Math.min(100,alarm+dt*(nearby?7:4));
      if(alarm>=70&&!alarmWarned){alarmWarned=true;showToast('Тревога растёт · ищи безопасный свет');}
      if(alarm>=88&&!alarmCriticalWarned){alarmCriticalWarned=true;showToast('КРИТИЧЕСКАЯ ТРЕВОГА · тени ускоряются');}
      if(alarm<60)alarmWarned=false;
      if(alarm<80)alarmCriticalWarned=false;
    }
    if(charge<=0&&Math.random()<.006)showToast('Фонарь меркнет — ищи искры');
    const atExit=!isRoomRun()&&(currentLevelData.edge==='east'?player.x>936&&player.y>252&&player.y<387:player.y<50&&player.x>420&&player.x<540);
    if(atExit){
      if(sparks.filter(s=>s.found).length<currentLevelData.requiredSparks)showToast(`Нужно собрать ещё ${currentLevelData.requiredSparks-sparks.filter(s=>s.found).length} искры`);
      else if(currentLevelData.requiredBatteries&&batteries.filter(b=>b.collected).length<currentLevelData.requiredBatteries)showToast(`Нужно найти ещё ${currentLevelData.requiredBatteries-batteries.filter(b=>b.collected).length} батарею`);
      else if(currentLevelData.requiredAnchors&&anchors.filter(a=>a.used).length<currentLevelData.requiredAnchors)showToast('Сначала зажги оба опорных огня');
      else if(currentLevelData.requiresMechanism&&!mechanismLit)showToast('Механизм не активен · направь луч зеркалом');
      else finish();
    }
    updateHud();
  }
  render(performance.now());
}

function frame(now){const dt=Math.min((now-lastTime)/1000||0,0.04);lastTime=now;update(dt);requestAnimationFrame(frame);}

levelList.addEventListener('click',event=>{
  const button=event.target.closest('[data-level]');if(!button||button.disabled)return;
  selectedLevel=Number(button.dataset.level);renderLevelList();
  startButton.innerHTML=`Начать · ${levels[selectedLevel].name} <span>→</span>`;
  updateObjectivePanel();
});
startButton.addEventListener('click',()=>{
  if(screenMode==='complete'&&currentLevelIndex+1<unlockedLevel)startLevel(currentLevelIndex+1);
  else if(screenMode==='complete')showMenu();
  else startLevel(selectedLevel);
});
window.addEventListener('keydown',e=>{
  const directionByCode={KeyW:'up',KeyA:'left',KeyS:'down',KeyD:'right',ArrowUp:'up',ArrowLeft:'left',ArrowDown:'down',ArrowRight:'right'};
  const direction=directionByCode[e.code];
  if(direction){e.preventDefault();keys.add(direction);}
  if(isRoomRun()&&(e.code==='ShiftLeft'||e.code==='ShiftRight')){focusHeld=true;e.preventDefault();}
  if(isRoomRun()&&e.code==='KeyF'&&!e.repeat){if(charge<=0){lanternOn=false;focusHeld=false;showToast('Фонарь разряжен · доберись до батареи или укрытия');}else{lanternOn=!lanternOn;lanternFlash=.2;if(lanternOn){spawnBurst(player.x+12,player.y+3,['#221709','#6f3d12','#bb7022','#e8ac48','#ffe18b','#fff1c0','#ffffff']);showToast('Фонарь включён · заряд уходит быстрее');}else{focusHeld=false;showToast('Фонарь выключен · тени ищут в темноте');}}updateHud();e.preventDefault();}
  if(isRoomRun()&&e.code==='KeyZ'&&!e.repeat){lightPulse();e.preventDefault();}
  if(isRoomRun()&&e.code==='KeyX'&&!e.repeat){if(dashCooldown>0)showToast(`Рывок перезаряжается · ${Math.ceil(dashCooldown)}с`);else{const dx=(keys.has('right')?1:0)-(keys.has('left')?1:0),dy=(keys.has('down')?1:0)-(keys.has('up')?1:0);if(dx||dy){player.faceX=Math.sign(dx);player.faceY=Math.sign(dy);}dashTime=.18;dashCooldown=2.8;showToast('Рывок · уворот не защищает от контакта');}e.preventDefault();}
  if(e.code==='KeyE'&&!e.repeat){e.preventDefault();interact();}
  if(e.code==='KeyQ'&&!e.repeat){e.preventDefault();throwDecoy();}
  if(e.code==='KeyR'){e.preventDefault();if(currentLevelData)restartLevel();return;}
  if(!active&&(e.code==='Enter'||e.code==='Space')){
    e.preventDefault();
    if(screenMode==='menu')startLevel(selectedLevel);
    else if(screenMode==='complete'&&currentLevelIndex+1<unlockedLevel)startLevel(currentLevelIndex+1);
    else if(screenMode==='complete')showMenu();
  }
});
window.addEventListener('keyup',e=>{
  const directionByCode={KeyW:'up',KeyA:'left',KeyS:'down',KeyD:'right',ArrowUp:'up',ArrowLeft:'left',ArrowDown:'down',ArrowRight:'right'};
  const direction=directionByCode[e.code];if(direction)keys.delete(direction);
  if(e.code==='ShiftLeft'||e.code==='ShiftRight')focusHeld=false;
});
window.addEventListener('blur',()=>{keys.clear();focusHeld=false;});
startLevel(0);showMenu();requestAnimationFrame(frame);
window.websim?.screenshotReady();
