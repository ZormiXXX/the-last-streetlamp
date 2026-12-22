// The first level is a connected four-zone expedition. Each room has its own
// route, checkpoint, resources and gate condition; later levels can reuse this schema.
export const lanternCampaign = {
  stages: [
    { title: 'Старый двор', task: 'Найди предохранитель во дворе.', hint: 'Преследователь обходит путь в темноте. Свет отгоняет его, луч Shift оглушает.' },
    { title: 'Мастерская', task: 'Установи предохранитель и включи питание.', hint: 'Пиявка бросается из края света. Следи за вспышкой перед атакой: Z прервёт её.' },
    { title: 'Архив зеркал', task: 'Перенаправь луч к воротному механизму.', hint: 'Страж не уходит далеко от прохода. Обойди его, отвлеки Q или отгони импульсом Z.' },
    { title: 'Площадь маяка', task: 'Доберись до маяка и зажги его.', hint: 'Приманка Q меняет маршрут теней, X делает короткий рывок. Импульс Z расходует заряд.' }
  ],
  zones: [
    {
      id:'yard', theme:'courtyard', name:'Старый двор', entry:{x:58,y:320}, exit:{x:936,y:320},
      walls:[{x:216,y:72,w:210,h:178},{x:216,y:390,w:210,h:180},{x:585,y:72,w:245,h:155},{x:585,y:415,w:245,h:155},
        {x:470,y:190,w:26,h:82},{x:470,y:367,w:26,h:82},{x:740,y:275,w:24,h:36}],
      props:[{x:108,y:131,type:'lamp'},{x:517,y:320,type:'cart'},{x:866,y:320,type:'gate'}],
      fuse:{x:760,y:318}, batteries:[{x:170,y:314},{x:548,y:520}], shadows:[{x:640,y:320,type:'hunter'}],
      shelter:{x:118,y:320,r:64}, checkpoint:{x:118,y:320}, gate:'fuse'
    },
    {
      id:'workshop', theme:'workshop', name:'Мастерская', entry:{x:58,y:320}, exit:{x:936,y:320},
      walls:[{x:120,y:72,w:210,h:165},{x:120,y:405,w:210,h:165},{x:385,y:72,w:180,h:180},{x:385,y:388,w:180,h:182},
        {x:672,y:72,w:210,h:155},{x:672,y:415,w:210,h:155},{x:315,y:296,w:100,h:25},{x:565,y:345,w:103,h:25}],
      props:[{x:90,y:320,type:'door'},{x:475,y:320,type:'panel'},{x:910,y:320,type:'gate'},{x:740,y:304,type:'machine'}],
      panel:{x:475,y:320}, batteries:[{x:355,y:500},{x:615,y:500}], shadows:[{x:750,y:320,type:'leech'}],
      shelter:{x:90,y:320,r:55}, checkpoint:{x:90,y:320}, gate:'power'
    },
    {
      id:'archive', theme:'archive', name:'Архив зеркал', entry:{x:58,y:320}, exit:{x:936,y:320},
      walls:[{x:120,y:72,w:200,h:205},{x:120,y:365,w:200,h:205},{x:640,y:72,w:200,h:205},{x:640,y:365,w:200,h:205},
        {x:365,y:125,w:28,h:120},{x:365,y:395,w:28,h:145},{x:565,y:72,w:28,h:112},{x:565,y:455,w:28,h:115}],
      props:[{x:85,y:320,type:'door'},{x:474,y:476,type:'projector'},{x:500,y:300,type:'mirror'},{x:500,y:118,type:'rune'},{x:910,y:320,type:'gate'}],
      mirror:{x:500,y:300,source:{x:474,y:476},target:{x:500,y:118},targetOrientation:1,orientation:0},
      batteries:[{x:350,y:320},{x:500,y:520}], shadows:[{x:775,y:320,type:'guardian'}],
      shelter:{x:85,y:320,r:55}, checkpoint:{x:85,y:320}, gate:'mirror'
    },
    {
      id:'beacon', theme:'lighthouse', name:'Площадь маяка', entry:{x:58,y:320}, exit:{x:940,y:320},
      walls:[{x:130,y:72,w:220,h:170},{x:130,y:398,w:220,h:170},{x:420,y:72,w:160,h:170},{x:420,y:398,w:160,h:170},
        {x:675,y:72,w:195,h:170},{x:675,y:398,w:195,h:170},{x:335,y:268,w:36,h:28},{x:610,y:345,w:36,h:28}],
      props:[{x:85,y:320,type:'door'},{x:820,y:320,type:'beacon'},{x:910,y:320,type:'gate'}],
      beacon:{x:820,y:320}, batteries:[{x:370,y:520},{x:610,y:520}], shadows:[{x:470,y:300,type:'hunter'},{x:730,y:320,type:'leech'},{x:570,y:170,type:'guardian'}],
      shelter:{x:85,y:320,r:55}, checkpoint:{x:85,y:320}, gate:'beacon'
    }
  ]
};
