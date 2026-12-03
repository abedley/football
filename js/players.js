// Seeded generator for made-up American football players.
const Players = (() => {
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
  const int = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  const FIRST = [
    'Buck', 'Cole', 'Dash', 'Trey', 'Jax', 'Rocco', 'Tank', 'Brody', 'Cash', 'Duke',
    'Earl', 'Flint', 'Gage', 'Hank', 'Ike', 'Jett', 'Kade', 'Lance', 'Moose', 'Nate',
    'Otis', 'Pax', 'Quinn', 'Reese', 'Shane', 'Ty', 'Vance', 'Wes', 'Zeke', 'Amos',
    'Bo', 'Cyrus', 'Dex', 'Fritz', 'Gus', 'Hollis', 'Kip', 'Lonnie', 'Marcus', 'Darnell',
    'Andre', 'Malik', 'Tavon', 'Jalen', 'Isaiah', 'Xavier', 'Deshawn', 'Rashad', 'Cedric', 'Mateo',
  ];
  const LAST = [
    'Thunderly', 'Boulder', 'Hargrove', 'Redstone', 'Blackwood', 'Stonewall', 'McCraw', 'Okafor',
    'Pemberton', 'Vasquez', 'Kowalski', 'Lindqvist', 'Abernathy', 'Truax', 'Dunmore', 'Haskett',
    'Ironside', 'Fairbanks', 'Calloway', 'Ridley', 'Strickland', 'Wexford', 'Bramble', 'Colter',
    'Mabry', 'Oduya', 'Ballard', 'Kingsley', 'Rookwood', 'Sorensen', 'Tolliver', 'Underhill',
    'Vickers', 'Whitlock', 'Yancey', 'Zimmer', 'Archer', 'Booker', 'Castillo', 'Drummond',
    'Easley', 'Fontaine', 'Grimes', 'Holloway', 'Jessup', 'Kilgore', 'Lockhart', 'Mercer',
    'Nash', 'Pruitt', 'Rhodes', 'Sutter', 'Battle', 'Steele', 'Hammer', 'Bullock', 'Rampart',
  ];

  const TEAMS = [
    { name: 'Harbor Hawks', primary: '#1f4fa8', secondary: '#f2c230', helmet: '#1f4fa8' },
    { name: 'Iron Rams', primary: '#5a5f66', secondary: '#e07b2b', helmet: '#3d4147' },
    { name: 'Desert Vipers', primary: '#c8602e', secondary: '#2b2b2b', helmet: '#2b2b2b' },
    { name: 'Bayou Gators', primary: '#2e7d32', secondary: '#f6f1e0', helmet: '#2e7d32' },
    { name: 'Summit Bears', primary: '#6b3a1f', secondary: '#f2a23a', helmet: '#f2a23a' },
    { name: 'Metro Monarchs', primary: '#5b2a86', secondary: '#f2c230', helmet: '#f2c230' },
    { name: 'Coastal Sharks', primary: '#139a9a', secondary: '#ffffff', helmet: '#ffffff' },
    { name: 'Frost Giants', primary: '#1b2f6b', secondary: '#a8d8f0', helmet: '#a8d8f0' },
    { name: 'Crimson Knights', primary: '#b3202a', secondary: '#e6e6e6', helmet: '#c0c6cc' },
    { name: 'Prairie Bison', primary: '#1d3b2a', secondary: '#c9a36b', helmet: '#c9a36b' },
    { name: 'Storm Chasers', primary: '#2c2f3a', secondary: '#f5e663', helmet: '#2c2f3a' },
    { name: 'Canyon Cougars', primary: '#d14b1f', secondary: '#1b1b1b', helmet: '#d14b1f' },
  ];

  const POSITIONS = [
    { id: 'QB', name: 'Quarterback', side: 'O', w: 2, nums: [[1, 19]], stats: ['ARM', 'ACC', 'IQ', 'SPD'],
      abil: ['THROWS DARTS', 'DEEP BALL KING', 'ICE IN HIS VEINS', 'FIELD GENERAL', 'ESCAPE ARTIST'] },
    { id: 'RB', name: 'Running Back', side: 'O', w: 2, nums: [[20, 39]], stats: ['SPD', 'STR', 'AGI', 'HND'],
      abil: ['BREAKS TACKLES', 'SPIN CYCLE', 'FINDS THE GAP', 'BELL COW', 'HURDLES DEFENDERS'] },
    { id: 'WR', name: 'Wide Receiver', side: 'O', w: 3, nums: [[1, 19], [80, 89]], stats: ['SPD', 'HND', 'RTE', 'JMP'],
      abil: ['BURNS CORNERS', 'GLUE HANDS', 'ONE HAND GRABS', 'ROUTE TECHNICIAN', 'YARDS AFTER CATCH'] },
    { id: 'TE', name: 'Tight End', side: 'O', w: 1, nums: [[80, 89]], stats: ['HND', 'BLK', 'STR', 'SPD'],
      abil: ['SAFETY VALVE', 'RED ZONE TARGET', 'BLOCKS AND CATCHES', 'BIG BODY'] },
    { id: 'OL', name: 'Offensive Line', side: 'O', w: 2, nums: [[50, 79]], stats: ['BLK', 'STR', 'AWR', 'FTW'],
      abil: ['PANCAKE MAKER', 'BRICK WALL', 'PROTECTS THE QB', 'ROAD GRADER'] },
    { id: 'DL', name: 'Defensive Line', side: 'D', w: 2, nums: [[90, 99]], stats: ['RSH', 'STR', 'TKL', 'SPD'],
      abil: ['SACK MACHINE', 'PUSHES THE POCKET', 'SWIM MOVE', 'BULL RUSH'] },
    { id: 'LB', name: 'Linebacker', side: 'D', w: 2, nums: [[40, 59]], stats: ['TKL', 'HIT', 'SPD', 'IQ'],
      abil: ['TACKLE MACHINE', 'BLITZ HAPPY', 'READS THE PLAY', 'THUMPER', 'HEAT SEEKER'] },
    { id: 'CB', name: 'Cornerback', side: 'D', w: 2, nums: [[20, 39]], stats: ['COV', 'SPD', 'BALL', 'AGI'],
      abil: ['LOCKDOWN', 'BALL HAWK', 'PICK SIX THREAT', 'SHADOW COVER', 'PRESS JAM'] },
    { id: 'S', name: 'Safety', side: 'D', w: 1, nums: [[20, 49]], stats: ['COV', 'HIT', 'SPD', 'IQ'],
      abil: ['CENTER FIELDER', 'BIG HITTER', 'LAST LINE', 'BALL HAWK'] },
    { id: 'K', name: 'Kicker', side: 'S', w: 1, nums: [[1, 19]], stats: ['PWR', 'ACC', 'CLT', 'IQ'],
      abil: ['LEG OF STEEL', 'CLUTCH KICKER', '60 YARD RANGE', 'NEVER MISSES'] },
  ];

  const RARITIES = [
    { id: 'Common', min: 0, foil: 0.16, glow: null },
    { id: 'Rare', min: 75, foil: 0.3, glow: '#7fd3ff' },
    { id: 'Epic', min: 85, foil: 0.38, glow: '#ffd84a' },
    { id: 'Legendary', min: 92, foil: 0.5, glow: '#ff7b2e' },
  ];

  const SKINS = [
    ['#f2c9a0', '#d9a77c'], ['#e0ac7e', '#c48b5c'], ['#c68a5a', '#a46b40'],
    ['#9a6238', '#7a4a28'], ['#6e4224', '#53301a'], ['#4e2e1a', '#3a2112'],
  ];
  const MASKS = ['#9aa3ad', '#eeeeee', '#2a2a2a', null]; // null = team secondary
  const VISORS = [null, null, null, ['#20232e', '#6a7390'], ['#c99b2c', '#ffe58a'], ['#2f7fd0', '#b0f0ff']];

  function weightedPos(r) {
    const total = POSITIONS.reduce((s, p) => s + p.w, 0);
    let x = r() * total;
    for (const p of POSITIONS) { if ((x -= p.w) < 0) return p; }
    return POSITIONS[0];
  }

  function rarityFor(ovr) {
    let res = RARITIES[0];
    for (const rr of RARITIES) if (ovr >= rr.min) res = rr;
    return res;
  }

  function generate(seed) {
    const r = rng(seed);
    const pos = weightedPos(r);
    const team = pick(r, TEAMS);
    const roll = r();
    const overall = roll < 0.58 ? int(r, 60, 74) : roll < 0.86 ? int(r, 75, 84) : roll < 0.97 ? int(r, 85, 91) : int(r, 92, 99);
    const rarity = rarityFor(overall);
    const range = pick(r, pos.nums);
    const stats = pos.stats.map((k, i) => [k, clamp(overall + (i === 0 ? int(r, 0, 6) : int(r, -12, 5)), 40, 99)]);
    const mask = pick(r, MASKS) || team.secondary;
    return {
      seed,
      first: pick(r, FIRST),
      last: pick(r, LAST),
      pos,
      team,
      number: int(r, range[0], range[1]),
      overall,
      rarity: rarity.id,
      rarityRank: RARITIES.indexOf(rarity),
      foil: rarity.foil,
      glow: rarity.glow,
      stats,
      ability: pick(r, pos.abil),
      look: {
        skin: pick(r, SKINS),
        mask,
        maskStyle: pos.id === 'OL' || pos.id === 'DL' ? 2 : int(r, 0, 1),
        visor: pick(r, VISORS),
        eyeBlack: pos.side === 'D' ? r() < 0.8 : r() < 0.3,
        angry: pos.side === 'D' || r() < 0.2,
        grain: Math.floor(r() * 1e9),
        // drawn last so saved seeds keep their names/stats
        sceneRoll: r(),
        bgRoll: r(),
        flip: r() < 0.5,
        sleeve: r() < 0.3,
        vintage: r() < 0.15,
        hair: pick(r, ['buzz', 'short', 'curls', 'locs', 'braids']),
        hairColor: pick(r, ['#1a120c', '#2b1a10', '#3d2616', '#6b4528', '#b8904f', '#7a3418']),
        graffiti: r() < 0.14,
      },
    };
  }

  const newSeed = () => (Math.random() * 4294967296) >>> 0;

  // A pack: 5 players, at least one Rare or better, rarest revealed last.
  function pack(size = 5) {
    const list = [];
    for (let i = 0; i < size; i++) list.push(generate(newSeed()));
    if (!list.some((p) => p.rarityRank >= 1)) {
      let p;
      do { p = generate(newSeed()); } while (p.rarityRank < 1);
      list[size - 1] = p;
    }
    return list.sort((a, b) => a.overall - b.overall);
  }

  return { generate, pack, RARITIES };
})();
