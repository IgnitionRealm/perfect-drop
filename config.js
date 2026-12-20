
/* Perfect Drop balance and visual configuration. Edit values here. */
window.PD_CONFIG = {
  title: "Perfect Drop",

  worldWidth: 600,
  blockHeight: 22,
  startingPlatformWidth: 230,

  // Movement balance
  startingSpeed: 135,
  speedIncrease: 5,
  maxSpeed: 310,

  levelSpeedIncrease: 6,
  mobileSpeedMultiplier: 1.2,
  mobileMaxSpeed: 370,

  perfectTolerance: 8,
  levelTargetDrops: 10,

  coinReward: {
    normal: 2,
    perfect: 5,
    chainBonusEvery: 5,
    chainBonus: 5
  },

  dailyReward: 50,
  maxParticles: 150,

  colors: {
    background: "#090611",
    pink: "#F52DB8",
    purple: "#A855F7",
    cyan: "#32E6C5",
    lime: "#D6FF4F",
    amber: "#F6B84A",
    coral: "#FF647C"
  },

  catalog: {
    blocks: [
      { id:"block_default", name:"Neon Pink", color:"#F52DB8", side:"#9C207A", price:0 },
      { id:"block_cyan", name:"Cyber Cyan", color:"#32E6C5", side:"#168E82", price:180 },
      { id:"block_violet", name:"Plasma Violet", color:"#A855F7", side:"#6534A0", price:350 },
      { id:"block_gold", name:"Solar Gold", color:"#F6B84A", side:"#A96D20", price:540 },
      { id:"block_ice", name:"Arctic Blue", color:"#62C9FF", side:"#2874A6", price:700 },
      { id:"block_coral", name:"Coral Pulse", color:"#FF647C", side:"#A83D58", price:820 }
    ],

    backgrounds: [
      { id:"bg_void", name:"Neon Void", color:"#100919", secondary:"#090611", price:0 },
      { id:"bg_abyss", name:"Deep Abyss", color:"#071B29", secondary:"#06101C", price:200 },
      { id:"bg_magenta", name:"Magenta Core", color:"#260B25", secondary:"#100718", price:340 },
      { id:"bg_emerald", name:"Emerald Grid", color:"#06251F", secondary:"#07120F", price:570 },
      { id:"bg_solar", name:"Solar Flare", color:"#28150B", secondary:"#100811", price:850 }
    ],

    effects: [
      { id:"fx_lime", name:"Precision Lime", color:"#D6FF4F", price:0 },
      { id:"fx_cyan", name:"Ion Burst", color:"#32E6C5", price:220 },
      { id:"fx_pink", name:"Pink Shock", color:"#F52DB8", price:530 },
      { id:"fx_gold", name:"Golden Pulse", color:"#F6B84A", price:770 }
    ],

    trails: [
      { id:"trail_none", name:"No Trail", color:"transparent", price:0 },
      { id:"trail_cyan", name:"Ion Trail", color:"#32E6C5", price:250 },
      { id:"trail_pink", name:"Neon Ribbon", color:"#F52DB8", price:480 },
      { id:"trail_violet", name:"Plasma Trail", color:"#A855F7", price:850 }
    ]
  }
};
