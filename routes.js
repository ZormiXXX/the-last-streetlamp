const room = (name, theme, walls, steps, extras={}) => {
  const usableWalls=walls.filter(w=>!(w.w<55&&w.h<100&&w.x>260&&w.x<650&&w.y>=270&&w.y<370));
  const landmarks=[...(extras.props||[]),...(extras.sparks||[]),...(extras.batteries||[]),...(extras.anchors||[]),...(extras.mirrors||[]),...(extras.mirror?[extras.mirror]:[])];
  // Each room gets a different pair of low baffles. They leave a way around
  // each end, so the player must weave through the room without blocking its
  // doors, puzzle objects, or pickups.
  let seed=[...name].reduce((n,ch)=>(n*31+ch.charCodeAt(0))>>>0,7);
  const baffles=[];
  for(let n=0;n<2;n++){
    let placed=false;
    for(let tries=0;tries<30&&!placed;tries++){
      seed=(seed*1664525+1013904223)>>>0;
      const x=220+(seed%18)*36;
      const y=(seed&8)?278:326;
      const candidate={x,y,w:32,h:48};
      const overlapsWall=usableWalls.some(w=>candidate.x<w.x+w.w+12&&candidate.x+candidate.w>w.x-12&&candidate.y<w.y+w.h+12&&candidate.y+candidate.h>w.y-12);
      const overlapsLandmark=landmarks.some(p=>Math.abs(p.x-(x+16))<52&&Math.abs(p.y-(y+24))<52);
      if(!overlapsWall&&!overlapsLandmark){baffles.push(candidate);placed=true;}
    }
  }
  return {
  name,theme,entry:{x:58,y:320},exit:{x:936,y:320},walls:[...usableWalls,...baffles,...(extras.obstacles||[])],props:[],sparks:[],batteries:[],shadows:[],
  shelter:{x:88,y:320,r:54},checkpoint:{x:88,y:320},steps,...extras
  };
};

export const routesByLevel = [null,
  [
    room('Платформа сигналов','underpass',[
      {x:120,y:72,w:190,h:180},{x:120,y:390,w:190,h:180},{x:390,y:72,w:150,h:196},{x:390,y:372,w:150,h:198},
      {x:642,y:72,w:210,h:150},{x:642,y:418,w:210,h:152},{x:335,y:285,w:25,h:70},{x:575,y:285,w:25,h:70}
    ],[
      {text:'Найти два сигнальных обломка в боковых нишах',type:'collect',item:'spark',count:2},
      {text:'Сопоставить сигналы и включить реле I → II → III',type:'sequence',order:['west','center','east']},
      {text:'Перевести питание на дальний фонарь',type:'activate',target:'platform-lamp'}
    ],{
      props:[{x:230,y:320,type:'clue',label:'I → II → III'},{x:470,y:320,type:'clue',label:'СЛЕДУЙ СИГНАЛАМ'},{x:700,y:320,type:'sequence',sequenceKey:'west',label:'I'},{x:780,y:320,type:'sequence',sequenceKey:'center',label:'II'},{x:860,y:320,type:'sequence',sequenceKey:'east',label:'III'},{x:880,y:380,type:'relay',id:'platform-lamp',label:'ДАЛЬНИЙ СВЕТ'}],
      sparks:[{x:270,y:330},{x:380,y:320},{x:735,y:320}],batteries:[{x:570,y:520}],shadows:[{x:590,y:320,type:'hunter'}],alarm:true
    }),
    room('Тихая платформа','underpass',[
      {x:110,y:72,w:180,h:175},{x:110,y:393,w:180,h:177},{x:350,y:72,w:155,h:225},{x:350,y:343,w:155,h:227},
      {x:567,y:72,w:155,h:180},{x:567,y:388,w:155,h:182},{x:785,y:72,w:95,h:180},{x:785,y:388,w:95,h:182}
    ],[
      {text:'Отвлечь патруль приманкой от центрального щита',type:'decoy'},
      {text:'Перевести питание на дальний фонарь',type:'activate',target:'platform-lamp'}
    ],{
      props:[{x:470,y:320,type:'relay',id:'platform-lamp',label:'ПЛАТФОРМА'},{x:850,y:320,type:'lamp',id:'platform-lamp'}],decoy:{duration:4,cooldown:8},
      batteries:[{x:320,y:520},{x:620,y:320}],shadows:[{x:660,y:320,type:'hunter'},{x:850,y:500,type:'leech'}],alarm:true
    })
  ],
  [
    room('Склад деталей','workshop',[
      {x:130,y:72,w:220,h:165},{x:130,y:403,w:220,h:167},{x:405,y:72,w:185,h:195},{x:405,y:375,w:185,h:195},
      {x:660,y:72,w:200,h:165},{x:660,y:403,w:200,h:167},{x:355,y:285,w:38,h:70},{x:600,y:285,w:38,h:70}
    ],[
      {text:'Найти две шестерни в боковых мастерских',type:'collect',item:'spark',count:2},
      {text:'Установить детали в сборочный механизм',type:'activate',target:'gear-press'}
    ],{
      props:[{x:280,y:320,type:'gear'},{x:700,y:320,type:'gear'},{x:850,y:320,type:'relay',id:'gear-press',label:'СБОРКА'}],sparks:[{x:330,y:320},{x:550,y:320},{x:700,y:320}],
      batteries:[{x:470,y:320}],shadows:[{x:550,y:320,type:'hunter'}]
    }),
    room('Испытательный цех','workshop',[
      {x:110,y:72,w:190,h:160},{x:110,y:410,w:190,h:160},{x:355,y:72,w:195,h:210},{x:355,y:360,w:195,h:210},
      {x:610,y:72,w:250,h:160},{x:610,y:410,w:250,h:160},{x:290,y:285,w:40,h:70},{x:575,y:285,w:32,h:70}
    ],[
      {text:'Запустить собранный пресс',type:'activate',target:'press'}
    ],{
      props:[{x:470,y:320,type:'machine',id:'press',label:'ПРЕСС'}],batteries:[{x:315,y:500},{x:580,y:500}],
      shadows:[{x:740,y:320,type:'hunter'}],activateNoise:true
    }),
    room('Горячий проход','workshop',[
      {x:130,y:72,w:205,h:155},{x:130,y:415,w:205,h:155},{x:405,y:72,w:180,h:205},{x:405,y:365,w:180,h:205},
      {x:655,y:72,w:210,h:155},{x:655,y:415,w:210,h:155},{x:350,y:285,w:34,h:70},{x:615,y:285,w:34,h:70}
    ],[
      {text:'Бросить приманку, чтобы увести тень от пресса',type:'decoy'},
      {text:'Пробежать к восточным воротам до возвращения патруля',type:'reach'}
    ],{
      props:[{x:190,y:290,type:'lamp'},{x:500,y:320,type:'machine'},{x:820,y:320,type:'gate'}],decoy:{duration:4,cooldown:8},
      batteries:[{x:390,y:520}],shadows:[{x:510,y:320,type:'hunter'},{x:780,y:300,type:'leech'}],alarm:true
    })
  ],
  [
    room('Зеркальный затвор','flood',[
      {x:100,y:72,w:210,h:170},{x:100,y:398,w:210,h:172},{x:360,y:72,w:150,h:205},{x:360,y:430,w:150,h:140},
      {x:580,y:72,w:140,h:172},{x:580,y:430,w:140,h:140},{x:790,y:72,w:80,h:180},{x:790,y:390,w:80,h:180}
    ],[
      {text:'Провести луч через два отражателя к шлюзу',type:'mirrorChain'},
      {text:'Открыть затвор у восточной галереи',type:'activate',target:'flood-gate'}
    ],{
      props:[{x:180,y:320,type:'projector'},{x:860,y:320,type:'rune'},{x:890,y:270,type:'gate',id:'flood-gate',label:'ШЛЮЗ'}],
      mirrors:[
        {x:410,y:320,source:{x:180,y:320},target:{x:650,y:320},targetOrientation:0,orientation:1},
        {x:650,y:320,source:{x:410,y:320},target:{x:860,y:320},targetOrientation:0,orientation:2}
      ],
      batteries:[{x:270,y:320}],shadows:[{x:730,y:320,type:'leech'}],alarm:true
    }),
    room('Сухие островки','flood',[
      {x:110,y:72,w:200,h:160},{x:110,y:410,w:200,h:160},{x:380,y:72,w:165,h:205},{x:380,y:365,w:165,h:205},
      {x:615,y:72,w:220,h:160},{x:615,y:410,w:220,h:160},{x:328,y:285,w:35,h:70},{x:566,y:285,w:35,h:70}
    ],[
      {text:'Зажечь опорный огонь на каждом островке',type:'anchors',count:2},
      {text:'Собрать световую искру на центральном сухом острове',type:'collect',item:'spark',count:1}
    ],{
      props:[{x:295,y:320,type:'lamp'},{x:680,y:320,type:'lamp'}],anchors:[{x:300,y:320,duration:34},{x:690,y:320,duration:34}],
      sparks:[{x:500,y:320}],shadows:[{x:520,y:320,type:'leech'},{x:780,y:320,type:'guardian'}],alarm:true
    })
  ],
  [
    room('Зал примет','archive',[
      {x:100,y:72,w:210,h:185},{x:100,y:385,w:210,h:185},{x:360,y:72,w:170,h:215},{x:360,y:355,w:170,h:215},
      {x:590,y:72,w:270,h:170},{x:590,y:400,w:270,h:170},{x:320,y:300,w:28,h:60},{x:555,y:300,w:28,h:60}
    ],[
      {text:'Найти две архивные метки в боковых залах',type:'collect',item:'spark',count:2},
      {text:'Сопоставить знаки по фреске и выставить порядок',type:'sequence',order:['moon','eye','flame']},
      {text:'Активировать каменный глаз после верной последовательности',type:'activate',target:'archive-eye'}
    ],{
      props:[{x:260,y:320,type:'clue',label:'☾ → ◉ → ◇'},{x:650,y:320,type:'sequence',sequenceKey:'moon',label:'☾'},{x:735,y:320,type:'sequence',sequenceKey:'eye',label:'◉'},{x:820,y:320,type:'sequence',sequenceKey:'flame',label:'◇'},{x:880,y:520,type:'relay',id:'archive-eye',label:'КАМЕННЫЙ ГЛАЗ'}],
      sparks:[{x:250,y:320},{x:540,y:320},{x:675,y:320}],shadows:[{x:520,y:320,type:'hunter'}],alarm:true
    }),
    room('Зал отклика','archive',[
      {x:100,y:72,w:210,h:190},{x:100,y:380,w:210,h:190},{x:365,y:72,w:145,h:210},{x:365,y:360,w:145,h:210},
      {x:590,y:72,w:260,h:165},{x:590,y:405,w:260,h:165},{x:330,y:285,w:28,h:70},{x:555,y:285,w:28,h:70}
    ],[
      {text:'Отразить луч в каменный глаз',type:'mirror'},
      {text:'Зажечь якорь и пройти через освещённый коридор',type:'anchors',count:1}
    ],{
      props:[{x:530,y:320,type:'projector'},{x:815,y:320,type:'rune'}],anchors:[{x:740,y:320,duration:30}],
      mirror:{x:645,y:320,source:{x:530,y:320},target:{x:815,y:320},targetOrientation:0,orientation:2},
      batteries:[{x:300,y:320}],shadows:[{x:730,y:320,type:'guardian'}]
    })
  ],
  [
    room('Рыночные ряды','market',[
      {x:100,y:72,w:225,h:170},{x:100,y:398,w:225,h:172},{x:380,y:72,w:175,h:205},{x:380,y:365,w:175,h:205},
      {x:620,y:72,w:240,h:170},{x:620,y:398,w:240,h:172},{x:340,y:280,w:28,h:80},{x:585,y:280,w:28,h:80}
    ],[
      {text:'Бросить ложный огонёк и увести пиявку от прохода',type:'decoy'},
      {text:'Выбрать и открыть один из двух проходов',type:'choice',targets:['north-gate','south-gate']}
    ],{
      props:[{x:650,y:260,type:'gate',id:'north-gate',label:'СЕВЕР'},{x:650,y:380,type:'gate',id:'south-gate',label:'ЮГ'}],
      sparks:[{x:565,y:320}],shadows:[{x:560,y:320,type:'leech'},{x:760,y:320,type:'guardian'}],decoy:{duration:4,cooldown:8},alarm:true
    }),
    room('Переулок торговцев','market',[
      {x:100,y:72,w:190,h:170},{x:100,y:398,w:190,h:172},{x:350,y:72,w:180,h:185},{x:350,y:385,w:180,h:185},
      {x:590,y:72,w:210,h:170},{x:590,y:398,w:210,h:172},{x:830,y:72,w:50,h:170},{x:830,y:398,w:50,h:172},
      {x:305,y:280,w:28,h:80},{x:555,y:280,w:28,h:80}
    ],[
      {text:'Отвлечь патруль приманкой',type:'decoy'},
      {text:'Активировать боковой рычаг и открыть обход',type:'activate',target:'market-latch'},
      {text:'Пройти выбранный обход и покинуть рынок',type:'reach'}
    ],{
      props:[{x:250,y:320,type:'lamp'},{x:820,y:320,type:'gate',label:'ОБХОД'},{x:500,y:320,type:'relay',id:'market-latch',label:'РЫЧАГ'}],batteries:[{x:315,y:500}],decoy:{duration:4,cooldown:8},
      shadows:[{x:620,y:320,type:'hunter'},{x:790,y:300,type:'leech'}],alarm:true
    })
  ],
  [
    room('Нижний пролёт','lighthouse',[
      {x:110,y:72,w:200,h:170},{x:110,y:398,w:200,h:172},{x:380,y:72,w:160,h:195},{x:380,y:375,w:160,h:195},
      {x:610,y:72,w:230,h:170},{x:610,y:398,w:230,h:172},{x:330,y:285,w:30,h:70},{x:570,y:285,w:30,h:70}
    ],[
      {text:'Прочитать сигнальную табличку у входа',type:'activate',target:'tower-clue'},
      {text:'Повернуть нижний фонарь к лестнице',type:'activate',target:'lower-lamp'}
    ],{
      props:[{x:180,y:320,type:'clue',id:'tower-clue',label:'НИЗ → ВЕРХ'},{x:480,y:320,type:'relay',id:'lower-lamp',label:'НИЖНИЙ ФОНАРЬ'},{x:820,y:320,type:'ladder'}],
      batteries:[{x:330,y:510}],shadows:[{x:650,y:320,type:'hunter'}]
    }),
    room('Средний пролёт','lighthouse',[
      {x:110,y:72,w:195,h:175},{x:110,y:395,w:195,h:175},{x:360,y:72,w:180,h:210},{x:360,y:360,w:180,h:210},
      {x:600,y:72,w:240,h:175},{x:600,y:395,w:240,h:175},{x:320,y:285,w:30,h:70},{x:565,y:285,w:30,h:70}
    ],[
      {text:'Зажечь временный огонь на площадке',type:'anchors',count:1},
      {text:'Активировать лестничный привод в безопасном свете',type:'activate',target:'mid-drive'}
    ],{
      props:[{x:480,y:320,type:'lamp'},{x:810,y:320,type:'ladder',id:'mid-drive',label:'ПРИВОД'}],anchors:[{x:480,y:320,duration:30}],
      batteries:[{x:280,y:320}],shadows:[{x:700,y:320,type:'guardian'}],alarm:true
    }),
    room('Верхняя галерея','lighthouse',[
      {x:100,y:72,w:205,h:165},{x:100,y:405,w:205,h:165},{x:365,y:72,w:180,h:190},{x:365,y:380,w:180,h:190},
      {x:610,y:72,w:240,h:165},{x:610,y:405,w:240,h:165},{x:325,y:285,w:30,h:70},{x:575,y:285,w:30,h:70}
    ],[
      {text:'Включить три лампы по знакам на галерее',type:'sequence',order:['lamp-a','lamp-b','lamp-c']},
      {text:'Пробежать мимо патруля к верхним воротам',type:'reach'}
    ],{
      props:[{x:180,y:320,type:'lamp'},{x:620,y:320,type:'clue',label:'I → II → III'},{x:340,y:160,type:'sequence',sequenceKey:'lamp-a',label:'I'},{x:500,y:320,type:'sequence',sequenceKey:'lamp-b',label:'II'},{x:720,y:320,type:'sequence',sequenceKey:'lamp-c',label:'III'},{x:820,y:320,type:'gate',label:'ВЫХОД'}],sparks:[{x:550,y:320}],
      shadows:[{x:620,y:320,type:'hunter'},{x:780,y:480,type:'leech'}],alarm:true
    })
  ],
  [
    room('Кабельный двор','lighthouse',[
      {x:100,y:72,w:190,h:175},{x:100,y:395,w:190,h:175},{x:350,y:72,w:180,h:200},{x:350,y:370,w:180,h:200},
      {x:590,y:72,w:265,h:175},{x:590,y:395,w:265,h:175},{x:315,y:285,w:28,h:70},{x:560,y:285,w:28,h:70}
    ],[
      {text:'Собрать две батареи для подъёма маячного подъёмника',type:'collect',item:'battery',count:2},
      {text:'Подать питание на подъёмник',type:'activate',target:'lift'}
    ],{
      props:[{x:480,y:320,type:'relay',id:'lift',label:'ПОДЪЁМНИК'},{x:820,y:320,type:'ladder'}],
      batteries:[{x:285,y:320},{x:545,y:320},{x:700,y:320}],shadows:[{x:660,y:320,type:'hunter'}]
    }),
    room('Зеркальный ярус','archive',[
      {x:100,y:72,w:195,h:175},{x:100,y:395,w:195,h:175},{x:350,y:72,w:175,h:200},{x:350,y:370,w:175,h:200},
      {x:595,y:72,w:255,h:175},{x:595,y:395,w:255,h:175},{x:315,y:285,w:28,h:70},{x:560,y:285,w:28,h:70}
    ],[
      {text:'Свести луч на линзу маяка',type:'mirror'},
      {text:'Открыть заслонку линзы',type:'activate',target:'lens-shutter'}
    ],{
      props:[{x:545,y:320,type:'projector'},{x:815,y:320,type:'rune'},{x:880,y:520,type:'relay',id:'lens-shutter',label:'ЗАСЛОНКА'}],
      mirror:{x:625,y:320,source:{x:545,y:320},target:{x:815,y:320},targetOrientation:0,orientation:2},
      batteries:[{x:300,y:320}],shadows:[{x:730,y:320,type:'guardian'}]
    }),
    room('Линза маяка','lighthouse',[
      {x:100,y:72,w:190,h:175},{x:100,y:395,w:190,h:175},{x:350,y:72,w:175,h:195},{x:350,y:375,w:175,h:195},
      {x:590,y:72,w:255,h:175},{x:590,y:395,w:255,h:175},{x:315,y:285,w:28,h:70},{x:560,y:285,w:28,h:70}
    ],[
      {text:'Зажечь три опорных огня вокруг линзы',type:'anchors',count:3},
      {text:'Включить центральный маяк',type:'activate',target:'beacon-core'}
    ],{
      props:[{x:825,y:320,type:'beacon',id:'beacon-core',label:'СЕРДЦЕ МАЯКА'}],
      anchors:[{x:300,y:320,duration:40},{x:600,y:320,duration:40},{x:800,y:320,duration:40}],
      batteries:[{x:545,y:320}],shadows:[{x:620,y:320,type:'hunter'},{x:800,y:380,type:'leech'}],alarm:true
    })
  ]
];
