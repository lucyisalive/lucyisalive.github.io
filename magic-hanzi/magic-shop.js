(function (global) {
  'use strict';

  // This module only presents the room and purchases. The ledger owns persistence;
  // it never reads or changes lessons, handwriting, teaching or cloud progress.
  const EFFECTS = ['runes', 'chair', 'cushion', 'moon', 'books', 'cupboard',
    'rug', 'bedding', 'curtains', 'tapestry', 'mirror', 'hearth',
    'candle', 'quill', 'bottles', 'tea', 'atlas', 'cauldron',
    'crystal', 'portrait', 'broom', 'trunk', 'bird', 'cat', 'lamp'];
  const GROUPS = [
    { id: 'furniture', name: '家具' },
    { id: 'room', name: '房间布置' },
    { id: 'curios', name: '神奇物件' },
    { id: 'companions', name: '小伙伴' }
  ];
  const POSITIONS = [
    [29, 56, 37, 66], [40.5, 61, 27, 73], [65, 68, 24, 78], [49, 70, 24, 78],
    [44, 40, 25, 50], [66, 50, 15, 58], [47, 76, 53, 3], [86, 46, 29, 52],
    [23, 28, 25, 36], [53, 28, 23, 38], [68, 30, 15, 39], [58, 40.9, 24, 49]
  ];
  const PLACES = [
    { id: 'window', name: '窗台' },
    { id: 'crate', name: '书桌或木凳' },
    { id: 'shelf', name: '床头柜或桌角' }
  ];
  // Alpha contact points measured in the existing 512px square atlas cells.
  // The visible feet/base, rather than an empty sprite margin, meet a surface.
  const CONTACTS = [
    [.50, .875, .79], [.51, .961, .42], [.50, .984, .67], [.50, .895, .72],
    [.52, .986, .50], [.50, .965, .57], [.50, .842, .87], [.50, .99, .82],
    [.50, .984, .80], [.50, .973, .67], [.50, .98, .57], [.50, .936, .82],
    [.51, .947, .31], [.55, .965, .30], [.49, .928, .62], [.50, .871, .69],
    [.50, .818, .73], [.50, .889, .66], [.50, .969, .49], [.50, .941, .67],
    [.50, .965, .60], [.50, .83, .80], [.50, .928, .61], [.57, .941, .55]
  ];
  const HIT_BOUNDS = [
    [21,95,495,449], [113,17,395,492], [49,15,455,504], [11,85,492,458],
    [115,13,417,505], [73,47,431,494], [18,98,495,431], [10,23,501,510],
    [10,11,501,504], [57,16,453,498], [63,11,446,502], [21,47,488,479],
    [113,23,405,485], [119,23,448,494], [42,27,454,475], [29,54,502,446],
    [8,87,503,419], [33,59,475,455], [77,31,440,496], [43,9,456,482],
    [40,6,481,494], [6,62,492,425], [30,39,479,475], [101,3,479,482]
  ];
  const FLOOR_EFFECTS = new Set(['runes', 'chair', 'cushion', 'moon', 'cupboard', 'rug', 'trunk', 'cat', 'broom', 'lamp']);
  const WALL_EFFECTS = new Set(['books', 'tapestry', 'mirror', 'portrait']);
  // Room-only registered overlays can have a different crop/aspect ratio from
  // their shop portraits. Coordinates are percentages of the original cottage.
  function registeredRoomArt(src, box, clip, restore) {
    const [x, y, width, height] = box;
    const polygon = points => 'polygon(' + points.map(point =>
      ((point[0] - x) / width * 100).toFixed(5) + '% ' + ((point[1] - y) / height * 100).toFixed(5) + '%').join(',') + ')';
    return Object.freeze({ src, x: x / 1086 * 100, y: y / 1448 * 100,
      width: width / 1086 * 100, height: height / 1448 * 100, fullFrame: true,
      clip: polygon(clip), restore: restore ? polygon(restore) : null });
  }
  const ROOM_FIT_ART = Object.freeze({
    'star-moon-bedding': registeredRoomArt('assets/shop/room-bedding-fitted.webp', [784, 549, 302, 235],
      [[792,549],[966,549],[970,589],[1086,611],[1086,686],[1018,688],[1019,784],[983,784],[950,773],[890,747],[835,721],[798,702],[784,672],[784,607],[797,603]],
      [[983,650],[1018,651],[1021,822],[985,825]]),
    'blue-velvet-curtains': registeredRoomArt('assets/shop/room-curtains-fitted.webp', [77, 245, 317, 405],
      [[88,245],[384,245],[394,650],[305,650],[304,586],[319,531],[328,486],[333,465],[313,422],[296,366],[285,304],[281,277],[195,277],[185,327],[174,371],[156,419],[133,465],[139,499],[150,550],[164,609],[169,650],[77,650]])
  });
  // The new room keeps its glass doors and the walk to them free. Coordinates
  // register to the 1086 × 1448 painting, not to a device's screen dimensions.
  const ROOM_V2_GEOMETRY = Object.freeze({
    topBeam: [[2.8,13.4],[97.2,13.4],[96.5,16.5],[3.1,16.7]],
    leftPillar: [[.8,16.7],[5,17],[5,58.7],[1.8,59.5]],
    rightPillar: [[93.4,16.9],[97,16.7],[97.3,59],[93.8,59]],
    doorLeftPost: [[26.1,17.2],[29.6,17.4],[30,58.5],[26.1,58.7]],
    doorRightPost: [[72.8,17.2],[76.5,16.8],[76.2,58.5],[73,58.4]]
  });
  const ROOM_V2_FIT_ART = Object.freeze({
    'star-moon-bedding': registeredRoomArt('assets/shop/cottage-room-dressed-v2.webp', [843,645,243,395],
      [[855,657],[1039,645],[1060,716],[1086,718],[1086,947],[1021,965],[999,941],[959,917],[907,887],[857,857],[848,828],[852,778],[867,743]],
      [[1008,815],[1040,817],[1039,1031],[1005,1035]]),
    'blue-velvet-curtains': registeredRoomArt('assets/shop/cottage-room-dressed-v2.webp', [258,238,580,623],
      [[258,857],[273,608],[286,566],[290,383],[294,362],[336,314],[399,275],[478,248],[543,240],[611,244],[683,267],[751,305],[799,347],[818,365],[834,857],[740,857],[739,802],[756,623],[746,589],[713,530],[689,419],[670,276],[615,262],[545,255],[480,263],[438,278],[415,419],[386,528],[349,589],[342,624],[353,806],[354,857]])
  });
  const ROOM_V2_DEFAULTS = Object.freeze({
    runes: { x: 21.5, foot: 86, width: 31 },
    chair: { x: 25, foot: 91.5, width: 28 },
    cushion: { x: 87.5, foot: 88, width: 21 },
    moon: { x: 74, foot: 93, width: 20 },
    books: { x: 23.3, foot: 58.7, width: 17, support: 'back-wall', z: 81 },
    cupboard: { x: 76, foot: 69, width: 12 },
    rug: { x: 77, foot: 96.5, width: 44, z: 3 },
    tapestry: { x: 87.5, y: 34, width: 19, support: 'wall' },
    mirror: { x: 10, y: 43.2, width: 8.5, support: 'wall' },
    hearth: { x: 10, foot: 58.7, width: 19, support: 'back-wall' },
    portrait: { x: 87.5, y: 20.7, width: 10.8, support: 'wall' },
    broom: { x: 95, foot: 90, width: 9 },
    trunk: { x: 10.5, foot: 69.5, width: 14 },
    bird: { x: 19.4, foot: 37.1, width: 9.5, support: 'window' },
    cat: { x: 13.8, foot: 96.5, width: 13 },
    lamp: { x:9.8,foot:86.7,width:18.2 }
  });
  const ROOM_V2_SMALL_WIDTHS = Object.freeze({ candle: 8.7, quill: 8.2, bottles: 7.2,
    tea: 13, atlas: 12.5, cauldron: 10.5, crystal: 7 });
  const ROOM_V2_FLOOR_ZONES = Object.freeze({
    runes: [.20,.23,.85,.87], chair: [.24,.27,.90,.925], cushion: [.865,.89,.87,.90],
    moon: [.725,.75,.92,.94], cupboard: [.75,.77,.68,.705], rug: [.76,.78,.955,.975],
    trunk: [.09,.12,.685,.71], cat: [.13,.15,.95,.975], broom: [.94,.96,.88,.92], lamp:[.095,.18,.72,.94]
  });
  // V4 is a different camera, with true side walls. Every paid furnishing is
  // still an independent transparent sprite; only the empty architecture and
  // the two purchased architectural dressings use registered full frames.
  const ROOM_V4_GEOMETRY = Object.freeze({
    art: 'assets/shop/cottage-wall-room-v4.webp',
    beams: [
      { polygon: [[13.1,11.3],[92.5,12.2],[92.1,15.2],[14.9,15.7]], origin:[53,13.5], dx:3.2, dy:-2.2, rotate:-2.2 },
      { polygon: [[21.8,18.8],[44,18.8],[44.3,48.3],[41.9,48.3],[41.7,20.5],[24.3,20.5],[24.1,48.4],[21.7,48.5]], origin:[33,32], dx:-3, dy:1.5, rotate:-2 },
      { polygon: [[78.5,19.1],[81.3,18.9],[81.1,47.8],[78.5,47.8]], origin:[80,34], dx:3, dy:1.7, rotate:2.6 },
      { polygon: [[0,3.8],[21.9,18.7],[23.9,21],[20.1,20.8],[0,7.7]], origin:[13,14], dx:-2.2, dy:-1.7, rotate:-2.6 },
      { polygon: [[91.5,12.8],[100,10.1],[100,13.7],[83,20.9],[81,20.2]], origin:[93,15], dx:2.4, dy:-1.8, rotate:3 }
    ]
  });
  const ROOM_V4_DEFAULTS = Object.freeze({
    runes: { x:16.9, foot:81.4, width:31.5 },
    chair: { x:28, foot:80, width:15.8, z:83 },
    cushion: { x:85.5, foot:81.2, width:27.5, z:82 },
    moon: { x:68.5, foot:84.3, width:19.5, z:84 },
    books: { x:23.2, foot:48.3, width:14.2, support:'back-wall', z:48 },
    cupboard: { x:89.6, foot:59.5, width:18.2, z:61 },
    rug: { x:73.2, foot:90.5, width:44.5, z:3 },
    tapestry: { x:85.7, y:29.2, width:12, support:'wall', z:39 },
    mirror: { x:4.8, y:47, width:6.3, support:'wall', z:40 },
    hearth: { x:37.4, foot:48.4, width:14, support:'back-wall', z:49 },
    portrait: { x:93.6, y:23.1, width:9.3, support:'wall', z:39 },
    broom: { x:12.2, foot:56, width:10.4, z:56 },
    trunk: { x:24.5, foot:52.4, width:13.5, z:55 },
    bird: { x:10.4, foot:40.1, width:6.8, support:'window', z:43 },
    cat: { x:90.8, foot:86.3, width:12, z:91 },
    lamp: { x:9.3,foot:82.8,width:18.2,z:83 }
  });
  const ROOM_V4_SMALL_WIDTHS = Object.freeze({ candle:7.6, quill:7, bottles:6.6,
    tea:11.8, atlas:13.5, cauldron:7, crystal:6.2 });
  // [left, right, rear-foot, front-foot]. These are usable wall-side strips,
  // rather than arbitrary spots around the middle of the floor.
  const ROOM_V4_FLOOR_ZONES = Object.freeze({
    runes:[.16,.205,.73,.94], chair:[.235,.35,.76,.96],
    cushion:[.83,.875,.79,.91], moon:[.683,.75,.80,.95],
    cupboard:[.875,.905,.59,.66], rug:[.67,.77,.87,.97],
    trunk:[.20,.275,.516,.66], cat:[.878,.924,.85,.93],
    broom:[.09,.14,.55,.66], cauldron:[.37,.409,.5,.61], lamp:[.093,.20,.69,.94]
  });
  function roomSprite(src, imageWidth, imageHeight, box, extra) {
    const [x,y,width,height] = box;
    return Object.freeze({ src, imageWidth, imageHeight, x,y,width,height,
      aspect:width/height, contact:[.5,.985,.7], ...extra });
  }
  const V4_FURNITURE = 'assets/shop/cottage-wall-furniture-v4.webp';
  const V4_PROPS = 'assets/shop/cottage-wall-props-v4.webp';
  const ROOM_V4_SPRITES = Object.freeze({
    runes:roomSprite('assets/shop/cottage-wall-desk-v4.webp',1254,1254,[100,78,1099,1105]),
    chair:roomSprite(V4_FURNITURE,887,1774,[526.5,13,316,426]),
    cushion:roomSprite(V4_FURNITURE,887,1774,[46,453.5,374,431]),
    moon:roomSprite(V4_FURNITURE,887,1774,[468.5,517.5,391,325]),
    books:roomSprite(V4_FURNITURE,887,1774,[109,895,229,432],{heightFactor:1.17}),
    trunk:roomSprite(V4_FURNITURE,887,1774,[469.5,947,381,339]),
    cupboard:roomSprite(V4_FURNITURE,887,1774,[21,1399.5,399,336]),
    hearth:roomSprite(V4_FURNITURE,887,1774,[483.5,1350.5,367,406]),
    cauldron:roomSprite(V4_PROPS,1254,1254,[123,739,384,376]),
    rug:roomSprite(V4_PROPS,1254,1254,[689,761,475,344],{heightFactor:.73,contact:[.5,.97,.9]}),
    lamp:roomSprite(V4_PROPS,1254,1254,[230,72,198,510]),
    basket:roomSprite(V4_PROPS,1254,1254,[697,159,455,355])
  });
  const ROOM_V4_FIT_ART = Object.freeze({
    'star-moon-bedding':registeredRoomArt('assets/shop/cottage-wall-dressed-v4.webp',[835,505,251,356],
      [[857,510],[1015,510],[1035,549],[1068,590],[1086,628],[1086,859],[876,859],[873,778],[849,751],[835,690],[840,641],[848,588]]),
    'blue-velvet-curtains':registeredRoomArt('assets/shop/cottage-wall-dressed-v4.webp',[479,274,367,426],
      [[479,699],[486,507],[492,393],[510,352],[549,316],[593,292],[649,277],[701,275],[757,287],[801,311],[837,343],[846,381],[844,699],[791,699],[790,638],[801,564],[797,518],[774,457],[759,375],[752,294],[704,284],[650,285],[599,299],[580,377],[566,459],[535,522],[533,565],[542,640],[541,699]])
  });
  const ART = ['furniture-atlas.webp', 'room-atlas.webp', 'curios-atlas.webp', 'companions-atlas.webp'];
  const SVG_START = '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">';
  const STAR = '<path d="m50 8 9 29 30 1-24 18 8 29-23-17-24 17 9-29-24-18 30-1Z"/>';

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, char =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  }

  function magicMarkup(effect) {
    const sparks = '<span class="magic-sparks"><i></i><i></i><i></i><i></i><i></i><i></i></span>';
    const forms = {
      runes: '<span class="magic-rune-line">ᛁ ᚷ ᛉ ᚨ</span><span class="magic-drawer-glow"></span>',
      chair: SVG_START + '<path class="magic-star-mark" d="m50 20 6 18 19 1-15 12 5 18-15-11-15 11 5-18-15-12 19-1Z"/></svg>',
      cushion: '<span class="magic-cushion-glow"></span>',
      moon: SVG_START + '<circle class="magic-moon" cx="50" cy="49" r="19"/><circle class="magic-moon-shadow" cx="61" cy="43" r="19"/></svg>',
      books: '<span class="magic-book-spines"><i></i><i></i><i></i><i></i><i></i></span>',
      cupboard: SVG_START + '<circle class="magic-turning-handle" cx="50" cy="46" r="8" fill="none" stroke="currentColor" stroke-width="3"/><path class="magic-drawer-seam" d="M23 58h54"/></svg>' + sparks,
      rug: SVG_START + '<path class="magic-constellation" d="m17 62 19-25 20 19 24-23M36 37l15-15" fill="none" stroke="currentColor" stroke-width="1.6"/><g class="magic-rug-stars"><circle cx="17" cy="62" r="2"/><circle cx="36" cy="37" r="2"/><circle cx="56" cy="56" r="2"/><circle cx="80" cy="33" r="2"/><circle cx="51" cy="22" r="2"/></g></svg>',
      bedding: '<span class="magic-bed-stars"><i></i><i></i><i></i><i></i><i></i></span>',
      curtains: '<span class="magic-curtain-silver"></span>',
      tapestry: SVG_START + '<path class="magic-tapestry-bird" d="M15 54q18-27 35 0 17-27 35 0-18-9-35 12-17-21-35-12Z"/></svg>' + sparks,
      mirror: SVG_START + '<ellipse class="magic-mirror-forest" cx="50" cy="45" rx="22" ry="30"/><g class="magic-forest-trees"><path d="m31 63 8-24 8 24Zm13 1 9-34 10 34Zm14 1 8-22 7 22Z"/><circle cx="58" cy="25" r="6"/></g></svg>',
      hearth: SVG_START + '<path class="magic-fire-dragon" d="M19 70q8-26 32-20l9-16 15 3-9 8 15 12-18-3q-9 29-29 14 12 2 14-7-17-5-29 9Z"/></svg>' + sparks,
      candle: '<span class="magic-candle-flame"></span>',
      quill: SVG_START + '<path class="magic-written-runes" d="m19 69 10-22 10 22m-15-8h11m13 8V46l17 23V46m9 1h12L74 69h12" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
      bottles: '<span class="magic-bubbles"><i></i><i></i><i></i><i></i></span>',
      tea: SVG_START + '<path class="magic-tea-stream" d="M23 31q-3 16-1 33" fill="none" stroke="#edc783" stroke-width="1.2"/><path class="magic-tea-steam" d="M23 61q-5-6 0-11m6 11q-4-5 0-9" fill="none" stroke="#fff1c8" stroke-width="1"/></svg>',
      atlas: SVG_START + '<path class="magic-turning-page" d="M48 31q21-9 32 1v39q-15-6-32 0Z" fill="#d5c099" stroke="#997445"/><path class="magic-atlas-lines" d="m25 50 15-9 20 18 15-11m-35-7 7 23" fill="none" stroke="#fff0b6" stroke-width="2"/></svg>',
      cauldron: '<span class="magic-cauldron-moon"></span>' + '<span class="magic-star-rise">' + SVG_START + STAR + '</svg></span>' + '<span class="magic-bubbles"><i></i><i></i><i></i><i></i></span>',
      crystal: SVG_START + '<circle class="magic-crystal-nebula" cx="50" cy="43" r="25"/><path class="magic-crystal-castle" d="M33 62V40h7v-8h8v13h8V35h7v27Zm-2-22 6-10 5 10m12-5 6-11 6 11" fill="#d5d9e8"/></svg>',
      portrait: sparks,
      broom: '<span class="magic-broom-trail"></span>' + sparks,
      trunk: SVG_START + '<ellipse class="magic-trunk-sky" cx="50" cy="38" rx="43" ry="11"/><g class="magic-trunk-stars"><circle cx="29" cy="36" r="1.1"/><circle cx="45" cy="31" r="1.5"/><circle cx="67" cy="38" r="1.2"/><path d="m56 35 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"/></g><path class="magic-trunk-cloud" d="M19 43q6-5 13-2 7-6 16-1 9-3 16 3Z"/></svg>',
      bird: '<span class="magic-bird-feather"></span>' + sparks,
      cat: SVG_START + '<g class="magic-cat-sleep"><path d="m21 20 8-4-4 11 9-3m3-16 8-4-4 11 9-3" fill="none" stroke="#e3d4b2" stroke-width="1.4"/></g></svg>',
      lamp: '<span class="magic-lamp-glow"></span>' + sparks
    };
    return '<span class="magic-effect magic-effect-' + effect + '" aria-hidden="true">' +
      (forms[effect] || sparks) + '</span><span class="magic-item-aura" aria-hidden="true"></span>';
  }

  function create(options) {
    const doc = options && options.document;
    const cottage = options && options.cottage;
    const ledger = options && options.ledger;
    const sourceCatalog = options && options.catalog;
    if (!doc || !cottage || !ledger || !sourceCatalog) return {};
    const source = Array.isArray(sourceCatalog) ? sourceCatalog : sourceCatalog.items;
    if (!Array.isArray(source) || !source.length) return {};
    const items = source.map((item, index) => ({ ...item, _index: index,
      _effect: EFFECTS[index] || item.effect || 'runes',
      _group: ({ '家具': 'furniture', '布置': 'room', '奇物': 'curios', '伙伴': 'companions' })[item.category] ||
        (index < 6 ? 'furniture' : index < 12 ? 'room' : index < 22 ? 'curios' : 'companions') }));
    const byId = new Map(items.map(item => [String(item.id), item]));
    const exit = cottage.querySelector('#herbCottageExit');
    let panel = 'room';
    let category = 'all';
    let selected = null;
    let inspected = null;
    let buying = false;
    let recovering = false;
    let ready = false;
    let destroyed = false;
    let successful = null;
    let detailNotice = null;
    let placing = false;
    let placementNotice = null;
    let displayIsAuthoritative = false;
    let arranging = false;
    let dragging = null;
    let roomSaveNotice = null;
    let failedRoomMove = null;
    let ignoreSyntheticClickUntil = 0;
    let state = { balance: 0, owned: [] };
    let unsubscribe;
    let openCollection = false;
    let animationTimers = [];
    let householdBusy = false;
    let householdNotice = null;
    let householdOpening = false;
    let householdAnimation = '';
    let householdAnimationTimer;
    let householdCueTimers = [];
    let householdAnimationDeadline = 0, householdAnimationRemaining = 0, householdPaused = false;
    let householdUsesStoryAudio = false;
    let lastOutcomeSeen = null;
    let householdOutcomeInitialized = false;
    let pendingHouseholdOutcome = null;
    let operationNumber = 0;
    let householdViewEpoch = 0;
    let renderedRoomSignature = null;
    const householdArtFailed = new Set();
    const displayed = Object.create(null);
    const artBlobUrls = new Map();
    const view = doc.defaultView || global;
    const objectUrls = view.URL || global.URL;

    function artUrl(source) {
      const original = String(source);
      const src = typeof options.resolveArt === 'function' ? String(options.resolveArt(original)) : original;
      const comma = src.indexOf(',');
      const header = comma < 0 ? '' : src.slice(0, comma);
      if (!/^data:image\/[^,]+;base64$/i.test(header)) return src;
      if (artBlobUrls.has(src)) return artBlobUrls.get(src);
      try {
        const decode = view.atob || global.atob;
        const BlobType = view.Blob || global.Blob;
        if (typeof decode !== 'function' || typeof BlobType !== 'function' || typeof objectUrls?.createObjectURL !== 'function') return src;
        const binary = decode.call(view, src.slice(comma + 1));
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
        const blob = new BlobType([bytes], { type: header.slice(5).split(';')[0] });
        const url = objectUrls.createObjectURL(blob);
        artBlobUrls.set(src, url);
        return url;
      } catch (_) { return src; }
    }

    const motionArtUrl = artUrl('assets/shop/special-motion-atlas.webp');
    const householdArtEntries = [
      ['assets/shop/household-care-atlas-v1.webp', 'household-care-ready', '--hh-care-art'],
      ['assets/shop/household-tools-atlas-v1.webp', 'household-extra-ready', '--hh-extra-art'],
      ['assets/story/enchant-actors-atlas-v1.webp', 'household-sprite-ready', '--hh-sprite-art'],
      ['assets/shop/household-werewolf-v1.webp', 'household-werewolf-ready', '--hh-werewolf-art'],
      ['assets/shop/cottage-room-v2.webp', 'cottage-v2-ready', '--cottage-room-art'],
      ['assets/shop/cottage-room-dressed-v2.webp', 'cottage-dressings-ready', '--cottage-dressed-art'],
      ['assets/shop/cottage-werewolf-full-v2.webp', 'cottage-werewolf-full-ready', '--cottage-werewolf-art'],
      ['assets/shop/cottage-chair-back-v3.webp', 'cottage-chair-back-ready', '--cottage-chair-back-art'],
      ['assets/shop/cottage-wall-room-v4.webp', 'cottage-wall-base-ready', '--cottage-wall-room-art'],
      ['assets/shop/cottage-wall-furniture-v4.webp', 'cottage-wall-furniture-ready', '--cottage-wall-furniture-art'],
      ['assets/shop/cottage-wall-props-v4.webp', 'cottage-wall-props-ready', '--cottage-wall-props-art'],
      ['assets/shop/cottage-wall-desk-v4.webp', 'cottage-wall-desk-ready', '--cottage-wall-desk-art'],
      ['assets/shop/cottage-wall-dressed-v4.webp', 'cottage-wall-dressings-ready', '--cottage-wall-dressed-art']
    ];
    let householdArtStarted = false, householdArtSources = [], careEffects = null, dragonRoom = null;
    let careRoomMode = null;
    const householdProbes = [], householdArtGeneration = householdArtEntries.map(() => 0), householdArtTimers = householdArtEntries.map(() => null);
    const lampArtIndex = householdArtEntries.findIndex(([source]) => source === V4_PROPS);
    const roomV4Ready = () => cottage.classList.contains('cottage-v4-ready');
    const syncRoomArtMode = () => cottage.classList.toggle('cottage-v4-ready',
      ['cottage-wall-base-ready','cottage-wall-furniture-ready','cottage-wall-props-ready','cottage-wall-desk-ready'].every(name => cottage.classList.contains(name)));
    const roomV2Ready = () => roomV4Ready() || cottage.classList.contains('cottage-v2-ready');
    const rearChairReady = item => !roomV4Ready() && item._effect === 'chair' && owns(byId.get('oak-desk')) && roomV2Ready() && cottage.classList.contains('cottage-chair-back-ready');
    const lampArtReady = () => cottage.classList.contains('cottage-wall-props-ready');
    const roomSpriteFor = item => item._effect === 'lamp' ? lampArtReady() ? ROOM_V4_SPRITES.lamp : null : roomV4Ready() ? ROOM_V4_SPRITES[item._effect] : null;
    const itemContact = item => (item._effect === 'lamp' ? ROOM_V4_SPRITES.lamp.contact : roomSpriteFor(item)?.contact) || (rearChairReady(item) ? [.5, .974, .48] : CONTACTS[item._index] || [.5, .95, .6]);
    const spriteHeight = (item, width) => { const sprite = item._effect === 'lamp' ? ROOM_V4_SPRITES.lamp : roomSpriteFor(item); return width * .75 / (sprite?.aspect || 1) * (sprite?.heightFactor || 1); };
    const roomSignature = () => JSON.stringify([state.owned, state.roomPositions, state.displayPlaces,
      state.household?.pets, roomV2Ready(), roomV4Ready(), lampArtReady(), cottage.classList.contains('cottage-dressings-ready'), cottage.classList.contains('cottage-wall-dressings-ready'), cottage.classList.contains('cottage-chair-back-ready')]);

    cottage.classList.add('magic-shop-enabled');
    cottage.dataset.shopReady = 'false';
    const motionPreload = doc.createElement('img');
    motionPreload.addEventListener('load', () => { if (!destroyed) cottage.classList.add('magic-motion-ready'); });
    motionPreload.src = motionArtUrl;
    function loadHouseholdArt(retryOnly = false) {
      if (destroyed || (householdArtStarted && !retryOnly)) return;
      if (!householdArtStarted) {
        householdArtStarted = true;
        householdArtSources = householdArtEntries.map(([source]) => artUrl(source));
      }
      householdArtEntries.forEach(([, name, variable], index) => {
        const original = householdArtSources[index];
        if (retryOnly && !householdArtFailed.has(index)) return;
        clearTimeout(householdArtTimers[index]);
        const token = ++householdArtGeneration[index], image = doc.createElement('img');
        householdProbes[index] = image;
        const live = () => !destroyed && token === householdArtGeneration[index];
        const fail = () => { if (live()) { clearTimeout(householdArtTimers[index]); householdArtTimers[index] = null; const hadLayout = roomV2Ready(); cottage.classList.remove(name); syncRoomArtMode(); householdArtFailed.add(index); if (index >= 4 && hadLayout) { if (dragging) cancelRoomDrag(); renderedRoomSignature = null; renderRoom(); } else renderHousehold(); if(index===lampArtIndex) refreshLampArtViews(); } };
        image.addEventListener('load', () => {
          if (!live()) return;
          Promise.resolve(typeof image.decode === 'function' ? image.decode() : null).then(() => {
            if (!live()) return;
            if (!(image.naturalWidth > 0)) { fail(); return; }
            clearTimeout(householdArtTimers[index]); householdArtTimers[index] = null;
            cottage.classList.add(name); syncRoomArtMode(); householdArtFailed.delete(index);
            if (index >= 4) { if (dragging) cancelRoomDrag(); renderedRoomSignature = null; renderRoom(); } else renderHousehold();
            if(index===lampArtIndex) refreshLampArtViews();
          }, fail);
        });
        image.addEventListener('error', fail);
        householdArtTimers[index] = setTimeout(() => {
          if (!live() || cottage.classList.contains(name)) return;
          // A hanging request may never emit error. Offer a fresh attempt,
          // while a late success from this live attempt can still recover.
          householdArtFailed.add(index); renderHousehold(); if(index===lampArtIndex) refreshLampArtViews();
        }, 8000);
        const src = !retryOnly || /^(?:blob:|data:)/i.test(original) ? original : original + (original.includes('?') ? '&' : '?') + 'household_art_retry=' + Date.now() + '-' + token;
        const cssSource = 'url("' + src.replace(/["\\\n\r]/g, '') + '")';
        if (cottage.style.getPropertyValue(variable) !== cssSource) cottage.classList.remove(name);
        cottage.style.setProperty(variable, cssSource);
        image.src = src;
      });
    }
    cottage.innerHTML = `
      <div class="magic-house-shell">
        <header class="magic-house-header">
          <div><p class="magic-eyebrow" id="magicShopEyebrow">旅途中的归处</p>
            <h2 id="herbCottageName">我的巫师房间</h2></div>
          <div class="magic-wallet"><span class="magic-coin" aria-hidden="true"></span>
            <span><strong id="magicShopBalance">—</strong><small>古银币</small></span></div>
        </header>
        <div class="magic-storage-alert" id="magicShopStorageAlert" hidden><p id="magicShopStorageCopy">藏品账本暂时无法保存。你的学习可以继续。</p><button type="button" class="magic-button magic-button-small" id="magicShopRetryStorage">重新读取账本</button></div>
        <div class="hh-art-alert magic-lamp-art-alert" id="magicLampArtAlert" hidden><span>落地灯图片暂未加载，已购藏品和古银币仍保留。</span><button type="button" id="magicLampArtRetry" class="magic-button magic-button-small">重载台灯图片</button></div>
        <div class="magic-house-content">
          <section class="magic-panel magic-room-panel" data-shop-panel="room" aria-label="我的巫师房间">
            <div class="magic-room-toolbar"><span id="magicShopOwnedCount">已收藏 0 / ${items.length}</span>
              <div class="magic-room-toolbar-actions"><button id="magicDragonRoomEntry" class="magic-button" type="button">养龙小站</button><button id="magicHouseholdEntry" class="magic-button" type="button">小屋照料</button><button id="magicRoomArrange" class="magic-button" type="button" aria-pressed="false">布置房间</button><button id="magicShopEntry" class="magic-button magic-button-primary" type="button">去商店选购 <span aria-hidden="true">→</span></button></div></div>
            <div class="magic-arrange-guidance" id="magicRoomArrangeGuidance" hidden><p id="magicRoomArrangeHint">家具可在各自的布置区域内拖动，门前和伙伴身边会留出通道。小摆件靠近桌面或窗台会自动放稳，并随家具移动。床品和窗帘会贴合床铺与门窗。松手保存，空白处仍可上下滑动。</p><p id="magicRoomPositionStatus" role="status" aria-live="polite"></p><button type="button" class="magic-button magic-button-small" id="magicRoomPositionRetry" hidden>重试保存位置</button></div>
            <div class="hh-art-alert" id="magicHouseholdRoomArtAlert" hidden><span>照料画面暂未加载，账本与学习不受影响。</span><button type="button" id="magicHouseholdRoomArtRetry" class="magic-button magic-button-small">重载照料图片</button></div>
            <div class="magic-room-stage" id="magicRoomStage" aria-label="可点按藏品的巫师房间">
              <div class="magic-room-background" aria-hidden="true"></div>
              <div class="magic-room-objects" id="magicRoomObjects"></div>
              <div class="magic-room-household" id="magicRoomHousehold" aria-hidden="true"><div class="hh-dust"></div><div class="hh-room-fragment hh-roof"></div><div class="hh-room-fragment hh-left-wall"></div><div class="hh-room-fragment hh-right-wall"></div><span class="hh-goblin hh-goblin-a"></span><span class="hh-goblin hh-goblin-b"></span><span class="hh-goblin hh-goblin-c"></span><span class="hh-wolf-window"><span class="hh-wolf"></span><span class="hh-window-shield"></span></span><span class="hh-door-wood hh-door-centre"></span><span class="hh-door-wood hh-door-crossbar"></span><span class="hh-small-window-shield"></span><span class="hh-ward-seal hh-ward-seal-window"></span><span class="hh-ward-seal hh-ward-seal-door"></span><div class="hh-claw-mark"></div><span class="hh-cleaning-broom"></span><span class="hh-fed-food"></span><div class="hh-sweep-vortex"></div><div class="hh-perfume-mist"></div><div class="hh-protective-light"></div><div class="hh-pet-affection"></div></div>
              <div class="hh-foreground-magic" id="magicHouseholdForeground" aria-hidden="true"><span class="hh-perfume"></span></div>
              <div class="hh-ward-targets" id="magicWardTargets" aria-label="门窗防狼符" hidden><button type="button" data-ward-place="window" aria-label="给窗户贴防狼符">窗符</button><button type="button" data-ward-place="door" aria-label="给门口贴防狼符">门符</button></div>
              <div class="magic-room-empty" id="magicRoomEmpty"><strong>小屋等着你的第一件藏品</strong><span>攒下古银币，挑一件喜欢的奇物。<br>买下后点「布置房间」，就能拖动摆放。</span></div>
              <p class="magic-room-hint" id="magicRoomHint" hidden>点一下藏品，看看它的小魔法</p>
            </div>
            <p class="magic-live-message" id="magicRoomMagicStatus" aria-live="polite">点一下藏品，看看它的小魔法。每件藏品都有默认位置，也可以亲手重新布置。</p>
            <div class="hh-room-note" id="magicHouseholdRoomNote" hidden></div>
            <div class="magic-collection">
              <button class="magic-collection-toggle" id="magicCollectionToggle" type="button" aria-expanded="false" aria-controls="magicCollectionBody">我的藏品 <span id="magicCollectionCount">0 件</span><span class="magic-chevron" aria-hidden="true">⌄</span></button>
              <div id="magicCollectionBody" hidden>
                <p class="magic-collection-note">选一件查看小魔法，或点「布置这件藏品」把它摆进房间。</p>
                <div class="magic-collection-list" id="magicCollectionList"></div>
                <div id="magicRoomInspector" class="magic-room-inspector" hidden></div>
              </div>
            </div>
          </section>
          <section class="magic-panel magic-store-panel" data-shop-panel="shop" aria-label="午夜奇物铺" hidden>
            <div class="magic-store-intro"><button id="magicShopBackRoom" class="magic-text-button" type="button">← 回房间</button><p>旧木架上，每件奇物都藏着一点小魔法。</p><button id="magicDragonShopEntry" class="magic-button magic-button-small" type="button">龙蛋与养龙 →</button><button id="magicShopHouseholdEntry" class="magic-button magic-button-small" type="button">维护与饲料 →</button></div>
            <nav class="magic-categories" aria-label="商品分类"><button type="button" data-shop-category="all" aria-pressed="true">全部 ${items.length} 件</button>${GROUPS.map(group => '<button type="button" data-shop-category="' + group.id + '" aria-pressed="false">' + group.name + '</button>').join('')}</nav>
            <p id="magicShopStoreStatus" class="magic-store-status" aria-live="polite">每件只收藏一次，买下就会摆进房间。</p>
            <div class="magic-product-grid" id="magicShopProducts"></div>
          </section>
          <section class="magic-panel magic-detail-panel" data-shop-panel="detail" aria-label="查看一件商品" hidden>
            <button id="magicShopBackStore" class="magic-text-button" type="button">← 继续逛商店</button>
            <div id="magicShopDetail"></div>
          </section>
          <section class="magic-panel magic-dragon-panel" data-shop-panel="dragon" id="magicDragonPanel" aria-label="龙蛋与养龙小站" hidden><p class="hh-status">正在读取养龙小站……</p></section>
          <section class="magic-panel magic-household-panel" data-shop-panel="care" aria-label="小屋照料与物资" hidden>
            <div class="hh-panel-intro"><button id="magicHouseholdBackRoom" class="magic-text-button" type="button">← 回房间</button><p>买好物资，亲手照料小屋。家具和伙伴永久属于你。</p></div>
            <p id="magicHouseholdStatus" class="hh-status" role="status" aria-live="polite"></p>
            <div class="hh-art-alert" id="magicHouseholdArtAlert" hidden><span>照料图片暂未加载，可以重试；物资与余额以账本为准。</span><button type="button" id="magicHouseholdArtRetry" class="magic-button magic-button-small">重载照料图片</button></div>
            <div id="magicHouseholdSummary"></div><div id="magicHouseholdPets" class="hh-pets"></div>
            <div class="hh-shelf-heading"><h3>维护与饲料</h3><span>库存不过期 · 使用才消耗</span></div>
            <div id="magicHouseholdShelf" class="hh-shelf"></div>
            <div class="hh-saving-note"><p>照料、物资和古银币保存在这台设备的小屋账本中。学习进度的云端同步不包含这份小屋账本。</p><button id="magicHouseholdBackup" class="magic-button magic-button-small" type="button">下载小屋备份</button><p>每周最多一次积灰和一个轮换事件，离线不补欠账。宠物由小屋精灵照看，不会离家，也不倒扣成长。</p></div>
          </section>
        </div>
        <footer class="magic-house-footer"><span>古银币来自每一次正式通过</span><span id="magicShopExitSlot"></span></footer>
      </div>`;
    if (exit) {
      cottage.querySelector('#magicShopExitSlot').appendChild(exit);
      exit.classList.add('magic-button', 'magic-exit');
    }

    const el = id => cottage.querySelector('#' + id);
    const tap = (element, handler) => {
      if (!element) return;
      let start, moved = false;
      element.addEventListener('pointerdown', event => { start = { x: event.clientX, y: event.clientY }; moved = false; }, { passive: true });
      element.addEventListener('pointermove', event => { if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) moved = true; }, { passive: true });
      element.addEventListener('pointercancel', () => { moved = true; }, { passive: true });
      const activate = event => {
        if (event?.type === 'click' && event.detail !== 0 && Date.now() < ignoreSyntheticClickUntil) return;
        if (moved && event?.type !== 'keydown' && !(event?.type === 'click' && event.detail === 0)) return;
        // A touch pointerup can replace this panel before WebKit emits click.
        // Suppress that compatibility click even if it targets a NEW card below.
        if (event?.type === 'pointerup') ignoreSyntheticClickUntil = Date.now() + 450;
        handler(event);
      };
      if (typeof options.onTap === 'function') options.onTap(element, activate);
      else element.addEventListener('click', activate);
    };
    const ownedIds = () => new Set((Array.isArray(state.owned) ? state.owned : []).map(record =>
      String(typeof record === 'string' ? record : record.itemId || record.id)));
    const owns = item => ownedIds().has(String(item.id));
    const balance = () => Math.max(0, Number(state.balance) || 0);
    const healthy = () => ready && state.ready !== false && !state.error;
    const smallItem = item => item._index >= 12 && item._index <= 18;
    const format = number => Number(number).toLocaleString('zh-CN');
    const householdPolicy = () => view.HanziMagicHousehold || global.HanziMagicHousehold;
    const householdSupported = () => Boolean(householdPolicy()?.summary && typeof ledger.refreshHousehold === 'function' && typeof ledger.buySupply === 'function' && typeof ledger.useSupply === 'function');
    const householdSupplies = () => householdPolicy()?.SUPPLIES || [];

    function householdSummary() {
      if (!householdSupported() || !state.household) return null;
      try { return householdPolicy().summary(state.household, { owned: state.owned, today: typeof ledger.today === 'function' ? ledger.today() : undefined }); }
      catch (_) { return null; }
    }

    function householdArtMarkup(id) {
      if (id === 'goblin-charm') return '<span class="hh-supply-art hh-sprite-art" style="--hh-col:0;--hh-row:1" aria-hidden="true"></span>';
      const cells = { 'cat-food': [0, 0], 'bird-food': [1, 0], 'cleaning-ticket': [2, 0], 'calming-perfume': [1, 1], 'repair-charm': [0, 0, true], 'wolf-ward': [0, 0, true], 'mirror-salt': [1, 0, true], 'portrait-oil': [2, 0, true] };
      const cell = cells[id] || cells['cleaning-ticket'];
      return '<span class="hh-supply-art' + (cell[2] ? ' hh-extra-art' : '') + '" style="--hh-col:' + cell[0] + ';--hh-row:' + cell[1] + '" aria-hidden="true"></span>';
    }

    function householdReason(reason) {
      return ({ 'insufficient-balance': '古银币还不够，先继续探险，物资会等你。', 'insufficient-stock': '储物柜里还没有这份物资，请先购买。', 'pet-not-owned': '先在商店迎接这位小伙伴，再为它准备食物。', 'practice-required': '今天正式通过一个字后，再来喂伙伴。', 'already-fed': '今天已经照料过，不再消耗口粮；明天来还能继续成长。', 'no-event': '这个小麻烦已经解决，物资继续留在储物柜。', 'no-dust': '房间已经打扫好了，打扫券继续留在储物柜。', 'wrong-supply': '这件物资暂时用不上，先留在储物柜。', 'item-not-owned': '这件物资要等对应的藏品来到小屋后才能使用。', 'already-placed': '这处已经贴好，不会再消耗符咒。', 'invalid-target': '这处小麻烦已变化，请重新查看小屋状态后使用。' })[reason] || '这次还没有确认保存成功。请先重新读取账本核对，再试一次。';
    }

    function careProgressCopy(pet) {
      const care = Math.max(0, Number(pet?.care) || 0);
      if (care >= 30) return '星夜伙伴 · 已学会陪你看星星';
      if (care >= 15) return '亲密伙伴 · 会主动靠近你';
      if (care >= 5) return '熟悉伙伴 · 开始回应你';
      return '初识伙伴 · 再照料 ' + (5 - care) + ' 次就更熟悉了';
    }

    function householdEventCopy(summary) {
      const event = summary?.event;
      if (!event) return { title: '小屋安宁', detail: '这一轮没有待处理的小麻烦。离线不会累积几周的账。' };
      const protectedDoor = Boolean(event.ward?.door), protectedWindow = Boolean(event.ward?.window);
      if (event.kind === 'wolf') return event.phase === 'repair' ? { title: '门窗留下了抓痕', detail: '狼人已离开，35 枚的修补咒能还原门窗。本次不会再收防护费。' } : { title: '月影中的来访预告', detail: '再过一个实际练习日，狼人就会来访。防狼咒一套25枚，包含门和全部窗户。' + (protectedDoor || protectedWindow ? '符咒已经启动。狼人仍会在窗外活动，但结界会挡住它，门窗不会受伤。' : '买入后请亲手贴在门窗上。') };
      return ({ goblin: { title: '捣蛋小精灵把小屋弄乱了', detail: '用精灵清理符20枚，请这些乱飞的小捣蛋鬼离开。家具会回到你原先摆放的位置。' }, temper: { title: '房子正在闹脾气', detail: '安抚香水20枚一瓶。洒下香气，屋顶和墙面就会重新拼好。' }, mirror: { title: '铜镜里的影子不肯离开', detail: '用镜面盐10枚擦亮铜镜，让影子回到镜中。' }, portrait: { title: '画像的颜色偷偷跑了', detail: '用补色油15枚，帮老巫师找回原来的颜色。' } })[event.kind] || { title: '小屋有一点魔法动静', detail: '挑选对应的物资，就能把小屋恢复原样。' };
    }

    function supplyUseState(item, summary) {
      const stock = Math.max(0, Number(summary?.stock?.[item.id]) || 0), event = summary?.event;
      if (!summary) return { disabled: true, text: '正在读取照料账本', target: '' };
      if (item.id === 'cat-food' || item.id === 'bird-food') {
        const target = item.id === 'cat-food' ? 'cat' : 'bird', pet = summary.pets?.[target];
        return { target, disabled: !pet?.owned || !pet?.canFeed || !stock, text: !pet?.owned ? '先迎接这位伙伴' : pet.fedToday ? '今天已照料' : !summary.practiceToday ? '先正式通过一个字' : !stock ? '请先买入口粮' : '喂给' + (target === 'cat' ? '巫师猫' : '金羽小鸟') };
      }
      if (item.id === 'cleaning-ticket') return { target: 'dust', disabled: !summary.dust || !stock, text: !summary.dust ? '房间现在很干净' : !stock ? '先买打扫券' : '施法打扫' };
      const matching = { 'goblin-charm': 'goblin', 'calming-perfume': 'temper', 'mirror-salt': 'mirror', 'portrait-oil': 'portrait' };
      if (item.id === 'repair-charm') return { target: event?.id || '', disabled: !(event?.kind === 'wolf' && event.phase === 'repair') || !stock, text: event?.kind === 'wolf' && event.phase === 'repair' ? stock ? '修补门窗' : '先买修补咒' : '门窗不需要修补' };
      if (item.id === 'wolf-ward') return { target: 'door', disabled: !event || event.kind !== 'wolf' || event.phase !== 'warning' || !stock, text: event?.kind === 'wolf' && event.phase === 'warning' ? '贴在门窗' : '等待狼人预告' };
      const usable = event && matching[item.id] === event.kind;
      return { target: event?.id || '', disabled: !usable || !stock, text: !usable ? '暂时用不上，先存着' : !stock ? '请先买入物资' : ({ 'goblin-charm': '请走小精灵', 'calming-perfume': '洒香水哄小屋', 'mirror-salt': '擦亮魔镜', 'portrait-oil': '给画像补色' })[item.id] };
    }

    function renderHousehold() {
      const supported = householdSupported(), summary = householdSummary();
      el('magicHouseholdEntry').hidden = !supported;
      el('magicShopHouseholdEntry').hidden = !supported;
      const v2 = view.HanziCottageCareEffectsV2 || global.HanziCottageCareEffectsV2;
      if (supported && !careEffects && typeof v2?.create === 'function') careEffects = v2.create({
        document: doc, cottage, resolveArt: artUrl, roomGeometry: roomV4Ready() ? ROOM_V4_GEOMETRY : ROOM_V2_GEOMETRY,
        onCue(kind, cueOptions) { try { return view.HanziGameFeedback?.playHouseholdCue?.(kind, cueOptions) || 0; } catch (_) { return 0; } },
        onArtStatus() { if (!destroyed) renderHousehold(); }
      });
      const roomMode = roomV4Ready() ? 'v4' : 'v2';
      if (careEffects && careRoomMode !== roomMode) {
        careEffects.setRoomGeometry?.(roomMode === 'v4' ? ROOM_V4_GEOMETRY : ROOM_V2_GEOMETRY);
        careRoomMode = roomMode;
      }
      careEffects?.render?.({ summary, arranging, visible: Boolean(cottage.open && panel === 'room' && !doc.hidden),
        today: typeof ledger.today === 'function' ? ledger.today() : undefined });
      const failedArtCount = Array.from(householdArtFailed).filter(index => !(index === 3 && roomV2Ready() && cottage.classList.contains('cottage-werewolf-full-ready'))).length + (Number(careEffects?.getArtStatus?.()?.failedCount) || 0);
      el('magicHouseholdArtAlert').hidden = !failedArtCount;
      el('magicHouseholdRoomArtAlert').hidden = !failedArtCount;
      el('magicLampArtAlert').hidden = !householdArtFailed.has(lampArtIndex);
      renderDragon();
      const stage = el('magicRoomStage'), overlay = el('magicRoomHousehold');
      const event = summary?.event, copy = householdEventCopy(summary);
      stage.classList.toggle('hh-is-dusty', Boolean(summary?.dust));
      stage.dataset.householdEvent = event?.kind || '';
      stage.dataset.householdPhase = event?.phase || '';
      overlay.dataset.event = event?.kind || '';
      overlay.dataset.phase = event?.phase || '';
      overlay.className = 'magic-room-household' + (householdAnimation ? ' hh-animation-' + householdAnimation : '');
      el('magicHouseholdForeground').className = 'hh-foreground-magic' + (householdAnimation ? ' hh-animation-' + householdAnimation : '');
      const wolfWarning = event?.kind === 'wolf' && event.phase === 'warning';
      // The visual ward follows the committed event, never a separate timer or
      // storage field. A whole-house set stays visible while the visitor waits.
      const warded = Boolean(wolfWarning && (event.ward?.door || event.ward?.window)) || householdAnimation === 'wolf-blocked';
      stage.dataset.warded = overlay.dataset.warded = String(warded);
      overlay.dataset.wardDoor = String(Boolean(wolfWarning && event.ward?.door) || householdAnimation === 'wolf-blocked');
      overlay.dataset.wardWindow = String(Boolean(wolfWarning && event.ward?.window) || householdAnimation === 'wolf-blocked');
      el('magicWardTargets').hidden = !wolfWarning || arranging;
      el('magicWardTargets').querySelectorAll('[data-ward-place]').forEach(button => {
        const placed = Boolean(event?.ward?.[button.dataset.wardPlace]);
        button.classList.toggle('is-posted', placed);
        button.textContent = (button.dataset.wardPlace === 'door' ? '门' : '窗') + (placed ? '符已贴' : '口贴符');
        button.disabled = householdBusy || !healthy() || placed;
      });
      const note = el('magicHouseholdRoomNote');
      note.hidden = !summary || (!summary.dust && !event && !householdNotice?.error);
      note.textContent = householdNotice?.error ? householdNotice.message : (summary?.dust ? '小屋积了一层灰。' : '') + (event ? copy.title + '。点“小屋照料”准备对应物资。' : '点“小屋照料”使用打扫券。');
      if (!supported) return;
      const notice = householdNotice;
      el('magicHouseholdStatus').textContent = householdBusy ? '正在记入小屋账本……' : notice?.message || (householdOpening ? '正在打开照料账本……' : '先买入物资存进储物柜，使用时才消耗。每一笔费用都由你决定。');
      el('magicHouseholdStatus').classList.toggle('is-error', Boolean(notice?.error));
      const outcome = summary?.lastOutcome;
      if (!householdOutcomeInitialized && summary) { lastOutcomeSeen = outcome?.id || outcome?.eventId || null; householdOutcomeInitialized = true; }
      else if (outcome && (outcome.id || outcome.eventId) !== lastOutcomeSeen) {
        lastOutcomeSeen = outcome.id || outcome.eventId;
        if (outcome.effect === 'wolf-blocked') pendingHouseholdOutcome = 'wolf-blocked';
      }
      const lastText = outcome?.effect === 'wolf-blocked' ? '<p class="hh-outcome">上次来访已被防狼咒挡回月影。一套符已消耗，门窗完好。</p>' : '';
      el('magicHouseholdSummary').innerHTML = '<section class="hh-event-card"><div><span class="hh-kicker">每周小屋日记</span><h3>' + escapeHtml(copy.title) + '</h3><p>' + escapeHtml(copy.detail) + '</p>' + lastText + '</div><div class="hh-dust-status"><strong>' + (summary?.dust ? '该打扫啦' : '房间整洁') + '</strong><span>' + (summary?.dust ? '打扫券15枚，施法后还原布置' : '下次维护日期：' + escapeHtml(summary?.nextDueDay || '准备中')) + '</span></div></section>';
      el('magicHouseholdPets').innerHTML = ['cat', 'bird'].map(key => {
        const pet = summary?.pets?.[key], name = key === 'cat' ? '巫师猫' : '金羽小鸟';
        return '<article class="hh-pet-card" data-pet="' + key + '"><strong>' + name + '</strong><p>' + (!pet?.owned ? '还没来到小屋。去午夜奇物铺迎接它。' : '累计照料 ' + format(pet.care || 0) + ' 次 · ' + (pet.fedToday ? '今天已吃饱' : summary.practiceToday ? '今天可以喂一次' : '先完成今天的正式练习')) + '</p><span>' + (pet?.owned ? escapeHtml(careProgressCopy(pet)) : '伙伴永久拥有，不用重复购买') + '</span></article>';
      }).join('');
      const supplies = householdSupplies().filter(item => item.id !== 'mirror-salt' || ownedIds().has('rose-copper-mirror')).filter(item => item.id !== 'portrait-oil' || ownedIds().has('answering-portrait'));
      el('magicHouseholdShelf').innerHTML = supplies.map(item => {
        const use = supplyUseState(item, summary), stock = Math.max(0, Number(summary?.stock?.[item.id]) || 0);
        const disabledBuy = householdBusy || !healthy() || balance() < item.price;
        const useMarkup = item.id === 'wolf-ward' && wolfWarning ? ['door', 'window'].map(place => '<button type="button" class="magic-button magic-button-small" data-supply-use="wolf-ward" data-supply-target="' + place + '"' + (householdBusy || !healthy() || !stock || event.ward?.[place] ? ' disabled' : '') + '>' + (event.ward?.[place] ? '已贴' : '贴') + (place === 'door' ? '门符' : '窗符') + '</button>').join('') : '<button type="button" class="magic-button magic-button-small" data-supply-use="' + escapeHtml(item.id) + '" data-supply-target="' + escapeHtml(use.target) + '"' + (householdBusy || !healthy() || use.disabled ? ' disabled' : '') + '>' + escapeHtml(use.text) + '</button>';
        return '<article class="hh-supply-card" data-supply-id="' + escapeHtml(item.id) + '"><div class="hh-supply-heading">' + householdArtMarkup(item.id) + '<div><h4>' + escapeHtml(item.name) + '</h4><p>' + escapeHtml(item.description) + '</p><span class="hh-stock">库存 ' + stock + ' 份</span></div></div><div class="hh-supply-actions"><button type="button" class="magic-button magic-button-primary magic-button-small" data-supply-buy="' + escapeHtml(item.id) + '"' + (disabledBuy ? ' disabled' : '') + '>买1份 · ' + format(item.price) + ' 枚</button>' + useMarkup + '</div></article>';
      }).join('');
      cottage.querySelectorAll('[data-supply-buy]').forEach(button => tap(button, () => householdAction('buy', button.dataset.supplyBuy)));
      cottage.querySelectorAll('[data-supply-use]').forEach(button => tap(button, () => householdAction('use', button.dataset.supplyUse, button.dataset.supplyTarget)));
      el('magicHouseholdBackup').disabled = householdBusy || !healthy() || typeof ledger.exportBackup !== 'function';
    }

    function finishHouseholdEffect() {
      householdAnimation = ''; householdAnimationDeadline = 0; householdAnimationRemaining = 0;
      if (!destroyed) renderHousehold();
    }

    function clearHouseholdCueTimers() {
      householdCueTimers.forEach(job => clearTimeout(job.timer)); householdCueTimers = [];
    }

    function queueHouseholdCue(delay, callback) {
      const job = { remaining: delay, due: Date.now() + delay, callback, timer: null };
      job.timer = setTimeout(() => { householdCueTimers = householdCueTimers.filter(other => other !== job); if (!householdPaused) callback(); }, delay);
      householdCueTimers.push(job);
    }

    function pauseHouseholdEffects() {
      if (destroyed || householdPaused) return;
      householdPaused = true; cottage.classList.add('cottage-effects-paused'); careEffects?.pause?.(); dragonRoom?.pause?.();
      clearTimeout(householdAnimationTimer);
      householdAnimationRemaining = Math.max(0, householdAnimationDeadline - Date.now());
      householdCueTimers.forEach(job => { clearTimeout(job.timer); job.remaining = Math.max(0, job.due - Date.now()); });
      try { if (householdUsesStoryAudio) view.HanziGameFeedback?.stopStoryAudio?.(); else view.HanziGameFeedback?.stopHouseholdAudio?.(); } catch (_) {}
    }

    function resumeHouseholdEffects() {
      if (destroyed || !householdPaused || !cottage.open || doc.hidden || !['room','dragon'].includes(panel)) return;
      householdPaused = false; cottage.classList.remove('cottage-effects-paused'); careEffects?.resume?.(); dragonRoom?.resume?.();
      if (householdAnimation) { householdAnimationDeadline = Date.now() + householdAnimationRemaining; householdAnimationTimer = setTimeout(finishHouseholdEffect, householdAnimationRemaining); }
      const jobs = householdCueTimers; householdCueTimers = []; jobs.forEach(job => queueHouseholdCue(job.remaining, job.callback));
    }

    function playHouseholdEffect(effect, message) {
      // A completed save may update the summary while the review is paused;
      // it must not restart movement or sound behind the frozen frame.
      if (destroyed || householdPaused || !effect || !cottage.open || doc.hidden) return;
      if (householdUsesStoryAudio) { try { view.HanziGameFeedback?.stopStoryAudio?.(); } catch (_) {} }
      householdUsesStoryAudio = false;
      careEffects?.stop?.();
      clearHouseholdCueTimers(); householdPaused = false; cottage.classList.remove('cottage-effects-paused');
      householdAnimation = effect;
      clearTimeout(householdAnimationTimer);
      renderHousehold();
      if (message) el('magicRoomMagicStatus').textContent = message;
      const sound = ({ clean: 'unfold', goblin: 'tiptoe', temper: 'awaken', 'wolf-ward': 'unlock', 'wolf-blocked': 'portal', repair: 'kneel', mirror: 'jewel', portrait: 'delight', 'feed-cat': 'delight', 'feed-bird': 'fairy' })[effect];
      const v2 = view.HanziCottageCareEffectsV2 || global.HanziCottageCareEffectsV2;
      const staged = Boolean(roomV2Ready() && careEffects?.getArtStatus?.()?.ready && careEffects?.play &&
        (effect !== 'feed-cat' || careEffects?.getArtStatus?.()?.catReady));
      try {
        view.HanziGameFeedback?.unlock?.();
        if (staged && !['wolf-ward', 'wolf-blocked'].includes(effect)) careEffects.play(effect);
        if (sound && (!staged || ['wolf-ward', 'wolf-blocked', 'feed-bird'].includes(effect))) {
          view.HanziGameFeedback?.playStoryCue?.(sound, 1); householdUsesStoryAudio = true;
        }
        if (effect === 'wolf-blocked') [2300, 4500].forEach(delay => queueHouseholdCue(delay, () => {
          if (!destroyed && cottage.open && !doc.hidden && householdAnimation === effect) view.HanziGameFeedback?.playHouseholdCue?.('ward-hit');
        }));
      } catch (_) {}
      if (effect === 'feed-cat' || effect === 'feed-bird') {
        const target = el('magicRoomObjects').querySelector('[data-item-id="' + (effect === 'feed-cat' ? 'wizard-cat' : 'golden-bird') + '"]');
        if (target) {
          const r = target.getBoundingClientRect(), box = el('magicRoomStage').getBoundingClientRect();
          if (box.width && box.height) { el('magicRoomHousehold').style.setProperty('--hh-pet-x', ((r.left + r.width / 2 - box.left) / box.width * 100) + '%'); el('magicRoomHousehold').style.setProperty('--hh-pet-y', ((r.top + r.height / 2 - box.top) / box.height * 100) + '%'); }
          if (!staged || effect === 'feed-bird') playMagic(target, byId.get(effect === 'feed-cat' ? 'wizard-cat' : 'golden-bird'));
        }
      }
      if (effect === 'goblin' && ownedIds().has('wizard-cat')) {
        const cat = el('magicRoomObjects').querySelector('[data-item-id="wizard-cat"]');
        if (cat) playMagic(cat, byId.get('wizard-cat'));
        el('magicRoomMagicStatus').textContent = (message || '地精正在离开。') + ' 巫师猫也赶来帮你盯住了这群捣蛋鬼。';
      }
      const duration = effect === 'wolf-blocked' ? 10400 : staged ? Number(v2?.durations?.[effect]) ||
        ({ clean: 8400, goblin: 8200, temper: 10000, 'feed-cat': 11200, 'feed-bird': 8000, mirror: 6200, portrait: 6600, repair: 6500 })[effect] || 5200 : 5200;
      householdAnimationRemaining = duration + (staged ? 100 : 0); householdAnimationDeadline = Date.now() + householdAnimationRemaining;
      householdAnimationTimer = setTimeout(finishHouseholdEffect, householdAnimationRemaining);
    }

    async function refreshHousehold() {
      if (!householdSupported() || householdOpening || destroyed || !healthy()) return;
      householdOpening = true;
      const requestedView = householdViewEpoch;
      renderHousehold();
      try {
        const result = await ledger.refreshHousehold();
        if (destroyed) return;
        householdOpening = false;
        takeSnapshot();
        if (result && !result.ok) householdNotice = { message: householdReason(result.reason), error: true };
        refresh();
        if (cottage.open && householdViewEpoch === requestedView && pendingHouseholdOutcome) { const effect = pendingHouseholdOutcome; pendingHouseholdOutcome = null; if (!doc.hidden) { showPanel('room'); playHouseholdEffect(effect, '狼人正在窗外试探。门窗符文守住了小屋，它进不来，也留不下抓痕。'); } }
      } catch (_) {
        if (destroyed) return;
        householdOpening = false;
        householdNotice = { message: '照料账本暂未打开。已有家具和学习保留，可以稍后再试。', error: true };
        renderHousehold();
      }
    }

    async function householdAction(action, id, target) {
      if (destroyed || householdBusy || !healthy()) return;
      try { view.HanziGameFeedback?.unlock?.(); void view.HanziGameFeedback?.preloadHouseholdAudio?.(); } catch (_) {}
      const item = householdSupplies().find(candidate => candidate.id === id);
      if (!item) return;
      householdBusy = true; householdNotice = null; renderHousehold();
      const requestedView = householdViewEpoch;
      const operationId = 'house-ui-' + Date.now() + '-' + (++operationNumber) + '-' + (view.crypto?.randomUUID?.() || Math.random().toString(36).slice(2));
      try {
        const result = action === 'buy' ? await ledger.buySupply(id, operationId) : await ledger.useSupply(id, target, operationId);
        if (destroyed) return;
        householdBusy = false; takeSnapshot(); syncHeader();
        householdNotice = { message: result?.ok ? action === 'buy' ? item.name + '已存进物资柜。现在可以亲手使用。' : id === 'wolf-ward' ? (target === 'door' ? '门符' : '窗符') + '已贴好。这套符咒会守护整间小屋，挡住一次来访后消耗。' : item.name + '已使用，照料已记入小屋账本。' : householdReason(result?.reason), error: !result?.ok };
        refresh();
        if (result?.ok && action === 'use' && cottage.open && householdViewEpoch === requestedView) {
          showPanel('room');
          el('magicRoomStage').scrollIntoView?.({ block: 'center', behavior: 'auto' });
          playHouseholdEffect(result.effect, householdNotice.message);
        }
      } catch (_) {
        if (destroyed) return;
        householdBusy = false; takeSnapshot(); syncHeader();
        householdNotice = { message: '还没有确认保存成功。请重新读取账本核对；不会自动再发起购买。', error: true };
        renderHousehold();
      }
    }

    function openCare() {
      if (!householdSupported()) return;
      loadHouseholdArt();
      refresh(); showPanel('care', '#magicHouseholdBackRoom'); void refreshHousehold();
      if (!cottage.open && typeof cottage.showModal === 'function') cottage.showModal();
    }

    async function exportHouseholdBackup() {
      if (householdBusy || !healthy() || typeof ledger.exportBackup !== 'function') return;
      householdBusy = true; householdNotice = null; renderHousehold();
      try {
        const backup = await ledger.exportBackup();
        if (!backup?.ledger || backup.format !== 'hanzi-magic-cottage-backup') throw new Error('incomplete-backup');
        const blob = new (view.Blob || global.Blob)([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8' });
        if (typeof objectUrls?.createObjectURL !== 'function') throw new Error('download-unavailable');
        const url = objectUrls.createObjectURL(blob), link = doc.createElement('a');
        link.href = url; link.download = '魔法小屋备份_' + (typeof ledger.today === 'function' ? ledger.today() : householdPolicy()?.dayKey?.() || new Date().toISOString().slice(0, 10)) + '.json';
        doc.body.appendChild(link); link.click(); link.remove();
        animationTimers.push(setTimeout(() => objectUrls.revokeObjectURL(url), 1000));
        householdBusy = false; householdNotice = { message: '小屋备份已交给浏览器下载，请保留这份文件。学习存档仍由原来的同步功能保存。', error: false }; renderHousehold();
      } catch (_) {
        if (destroyed) return;
        householdBusy = false; householdNotice = { message: '这次没有成功下载小屋备份。请保留当前页面，重新读取账本后再试。', error: true }; renderHousehold();
      }
    }

    function retryHouseholdArt() {
      loadHouseholdArt(true);
      careEffects?.retryArt?.();
    }

    function renderDragon() {
      const module = view.HanziMagicDragonRoom || global.HanziMagicDragonRoom;
      if (!dragonRoom && typeof module?.create === 'function') dragonRoom = module.create({
        document:doc,cottage,ledger,host:el('magicDragonPanel'),resolveArt:artUrl,
        onOpen:openDragon,onBack:openRoom,
        onChange(snapshot) { if(!destroyed) refresh(snapshot); },
        onStop() { try { view.HanziGameFeedback?.stopStoryAudio?.(); } catch(_) {} },
        onCue(kind) { try { view.HanziGameFeedback?.unlock?.(); return view.HanziGameFeedback?.playStoryCue?.(kind,1); } catch(_) { return 0; } }
      });
      dragonRoom?.render?.({opened:Boolean(cottage.open&&panel==='dragon'),roomVisible:Boolean(cottage.open&&panel==='room'&&!doc.hidden),arranging});
    }

    function openDragon() {
      loadHouseholdArt(Boolean(householdArtStarted&&householdArtFailed.size));
      refresh();showPanel('dragon');
      if(!cottage.open&&typeof cottage.showModal==='function')cottage.showModal();
      renderHousehold();
    }

    function artStyle(item) {
      const art = item.art || {};
      const src = artUrl(art.src || 'assets/shop/' + ART[Math.floor(item._index / 6)]).replace(/["\\\n\r]/g, '');
      const col = Number.isFinite(art.col) ? art.col : item._index % 2;
      const row = Number.isFinite(art.row) ? art.row : Math.floor(item._index % 6 / 2);
      return '--shop-art:url(&quot;' + escapeHtml(src) + '&quot;);--shop-col:' + col + ';--shop-row:' + row;
    }

    function artMarkup(item, interactive) {
      if (item._effect === 'lamp') return lampArtReady() ? spriteMarkup(ROOM_V4_SPRITES.lamp,'magic-lamp-portrait') + (interactive ? magicMarkup('lamp') : '') :
        '<span class="magic-item-art magic-lamp-art-placeholder" aria-hidden="true">落地灯图片' + (householdArtFailed.has(lampArtIndex) ? '暂未加载<br>请点重载台灯图片' : '加载中') + '</span>';
      const style = artStyle(item);
      const motionStyle = (col, row) => {
        // The action painting uses complete, uneven-height rows. Crop only the
        // transparent atlas windows; never cut into a kettle, frame or wing.
        const crop = [{ y: 0, height: 448 }, { y: 452, height: 524 }, { y: 976, height: 560 }][row];
        return '--shop-art:url(&quot;' + escapeHtml(motionArtUrl) + '&quot;);--shop-col:' + col +
          ';--shop-row:' + row + ';--shop-motion-sy:' + (1536 / crop.height * 100) +
          '%;--shop-motion-y:' + (crop.y / (1536 - crop.height) * 100) + '%';
      };
      let parts = '';
      if (interactive && item._effect === 'tea') parts = '<span class="magic-item-part magic-tea-pot-art" style="' + motionStyle(0, 0) + '" aria-hidden="true"></span><span class="magic-item-part magic-tea-cup-art" style="' + motionStyle(1, 0) + '" aria-hidden="true"></span>';
      if (interactive && item._effect === 'portrait') parts = '<span class="magic-item-part magic-portrait-nod-art" style="' + motionStyle(1, 1) + '" aria-hidden="true"></span><span class="magic-item-part magic-portrait-sip-art" style="' + motionStyle(0, 1) + '" aria-hidden="true"></span>';
      if (interactive && item._effect === 'trunk') parts = '<span class="magic-item-part magic-trunk-lid-art" style="' + style + '" aria-hidden="true"></span>';
      if (interactive && item._effect === 'bird') parts = '<span class="magic-item-part magic-bird-flight-art" style="' + motionStyle(0, 2) + '" aria-hidden="true"></span>';
      if (interactive && item._effect === 'cat') parts = '<span class="magic-item-part magic-cat-stretch-art" style="' + motionStyle(1, 2) + '" aria-hidden="true"></span>';
      if (interactive && ['cat', 'bird'].includes(item._effect)) parts += '<span class="hh-pet-growth-sky" aria-hidden="true"><svg viewBox="0 0 100 100"><path d="m12 61 21-31 23 14 28-25m-51 11 8 45 15-31 26 30" fill="none" stroke="#cfd8f3" stroke-width=".8"/><g fill="#fff0bf"><circle cx="12" cy="61" r="1.8"/><circle cx="33" cy="30" r="2"/><circle cx="56" cy="44" r="1.6"/><circle cx="84" cy="19" r="2.1"/><circle cx="41" cy="75" r="1.4"/><circle cx="82" cy="74" r="1.6"/></g></svg></span>';
      return '<span class="magic-item-art" style="' + style + '" aria-hidden="true"></span>' +
        (interactive ? magicMarkup(item._effect) + parts : '');
    }

    function refreshLampArtViews() {
      if (panel === 'shop') renderStore();
      else if (panel === 'detail' && selected === 'brass-floor-lamp') renderDetail();
    }

    function takeSnapshot(snapshot) {
      try {
        state = snapshot && typeof snapshot === 'object' && 'balance' in snapshot ? snapshot : ledger.snapshot();
      } catch (_) { /* Keep the last known state so the current lesson is untouched. */ }
      if (!state || typeof state !== 'object') state = { balance: 0, owned: [] };
      const savedPlaces = state.displayPlaces;
      displayIsAuthoritative = Boolean(savedPlaces && typeof savedPlaces === 'object' && Object.keys(savedPlaces).length);
      Object.keys(displayed).forEach(key => { delete displayed[key]; });
      if (displayIsAuthoritative) PLACES.forEach(place => {
        const id = savedPlaces[place.id];
        const item = byId.get(String(id));
        if (item && smallItem(item) && owns(item)) displayed[place.id] = String(id);
      });
    }

    function syncHeader() {
      const count = items.filter(owns).length;
      el('magicShopBalance').textContent = ready ? format(balance()) : '—';
      el('magicShopOwnedCount').textContent = '已收藏 ' + count + ' / ' + items.length;
      el('magicCollectionCount').textContent = count + ' 件';
      el('magicShopStorageAlert').hidden = !ready || healthy();
      el('magicShopStorageCopy').textContent = recovering ? '正在重新读取藏品账本……' : '藏品账本暂时无法保存。重新读取后，还需再次确认兑换。';
      el('magicShopRetryStorage').disabled = recovering;
      syncArrangeControls();
      if (typeof options.onBalance === 'function') options.onBalance(balance(), state);
    }

    function playMagic(target, item) {
      if (!target || !item) return;
      target.classList.remove('is-playing');
      target.classList.remove('hh-growth-familiar', 'hh-growth-close', 'hh-growth-stars');
      // Restart even if the child taps an item twice in succession.
      void target.offsetWidth;
      target.classList.add('is-playing');
      const pet = ['cat', 'bird'].includes(item._effect) ? householdSummary()?.pets?.[item._effect] : null;
      const level = pet?.owned ? Math.max(0, Math.min(3, Number(pet.level) || 0)) : 0;
      if (pet) target.dataset.careLevel = String(level);
      if (level > 0 && !arranging) {
        target.classList.add(level >= 3 ? 'hh-growth-stars' : level >= 2 ? 'hh-growth-close' : 'hh-growth-familiar');
        animationTimers.push(setTimeout(() => target.classList.remove('hh-growth-familiar', 'hh-growth-close', 'hh-growth-stars'), 4800));
      }
      target.dataset.magicPlayed = String(Date.now());
      el('magicRoomMagicStatus').textContent = item.name + '：' + (item.magic || item.description || '小魔法在柔光中醒来。');
      const message = cottage.querySelector('#magicDetailMagicStatus');
      if (message) message.textContent = item.magic || item.description || '小魔法在柔光中醒来。';
      animationTimers.push(setTimeout(() => target.classList.remove('is-playing'), item._effect === 'bird' ? 5400 : 4200));
    }

    function chooseDisplayDefaults() {
      if (displayIsAuthoritative) return;
      if (roomV2Ready()) { Object.keys(displayed).forEach(key => { delete displayed[key]; }); return; }
      const owned = items.filter(item => owns(item) && smallItem(item) && !state.roomPositions?.[item.id]);
      PLACES.forEach(place => { if (displayed[place.id] && !owns(byId.get(displayed[place.id]) || {})) delete displayed[place.id]; });
      const shown = new Set(Object.values(displayed));
      PLACES.forEach(place => {
        if (displayed[place.id]) return;
        const next = owned.find(item => !shown.has(String(item.id)));
        if (next) { displayed[place.id] = String(next.id); shown.add(String(next.id)); }
      });
    }

    function roomArt(item) {
      if (item._effect === 'lamp') return null;
      if (roomV4Ready()) return ROOM_V4_FIT_ART[item.id] || null;
      if (roomV2Ready() && (item._effect === 'bedding' || item._effect === 'curtains')) return ROOM_V2_FIT_ART[item.id];
      return options.roomFitArt?.[item.id] || item.roomArt || ROOM_FIT_ART[item.id];
    }

    function spriteMarkup(sprite, extraClass) {
      const variables = { [V4_FURNITURE]:'--cottage-wall-furniture-art', [V4_PROPS]:'--cottage-wall-props-art',
        'assets/shop/cottage-wall-desk-v4.webp':'--cottage-wall-desk-art' };
      const source = variables[sprite.src] ? 'var(' + variables[sprite.src] + ')' : 'url(&quot;' + escapeHtml(artUrl(sprite.src)) + '&quot;)';
      const position = (offset, full, crop) => full === crop ? 50 : offset / (full - crop) * 100;
      return '<span class="magic-item-art magic-room-sprite-art' + (extraClass ? ' ' + extraClass : '') + '" aria-hidden="true" style="--room-sprite-art:' + source +
        ';--room-sprite-size:' + sprite.imageWidth / sprite.width * 100 + '% ' + sprite.imageHeight / sprite.height * 100 +
        '%;--room-sprite-position:' + position(sprite.x,sprite.imageWidth,sprite.width) + '% ' + position(sprite.y,sprite.imageHeight,sprite.height) + '%"></span>';
    }

    function roomArtMarkup(item) {
      if (roomV4Ready() && ['bedding','curtains'].includes(item._effect) && !cottage.classList.contains('cottage-wall-dressings-ready')) {
        return '<span class="magic-item-art magic-room-art-pending" aria-hidden="true"></span>';
      }
      const sprite = roomSpriteFor(item);
      if (sprite) return spriteMarkup(sprite) + magicMarkup(item._effect);
      const art = roomArt(item);
      if (!art) return artMarkup(item, true);
      const src = artUrl(art.src).replace(/["\\\n\r]/g, '');
      const registered = art.fullFrame ? ';--room-fit-size:' + (10000 / art.width) + '% ' + (10000 / art.height) + '%;--room-fit-position:' +
        (art.x / (100 - art.width) * 100) + '% ' + (art.y / (100 - art.height) * 100) + '%' : '';
      const restore = art.restore ? '<span class="magic-room-bed-post-restore" style="--shop-art:url(&quot;' + escapeHtml(artUrl(roomV4Ready() ? 'assets/shop/cottage-wall-room-v4.webp' : roomV2Ready() ? 'assets/shop/cottage-room-v2.webp' : 'assets/herbalist/cottage.webp')) + '&quot;)' + registered + ';clip-path:' + art.restore + '" aria-hidden="true"></span>' : '';
      return '<span class="magic-item-art magic-room-fit-art" style="--shop-art:url(&quot;' + escapeHtml(src) + '&quot;)' + registered + '" aria-hidden="true"></span>' + magicMarkup(item._effect) + restore;
    }

    function roomButton(item, position, place) {
      const contact = itemContact(item);
      const art = roomArt(item);
      const saved = state.roomPositions?.[item.id];
      const bounds = art || roomSpriteFor(item) || item._effect === 'lamp' ? [0,0,512,512] : rearChairReady(item) ? [130,15,375,499] : HIT_BOUNDS[item._index] || [0,0,512,512];
      const hitStyle = ';--hit-x:' + (bounds[0] + bounds[2]) / 1024 * 100 + '%;--hit-y:' + (bounds[1] + bounds[3]) / 1024 * 100 +
        '%;--hit-w:' + (bounds[2] - bounds[0]) / 512 * 100 + '%;--hit-h:' + (bounds[3] - bounds[1]) / 512 * 100 + '%';
      const careLevel = ['cat', 'bird'].includes(item._effect) ? Number(householdSummary()?.pets?.[item._effect]?.level) || 0 : null;
      return '<button type="button" class="magic-room-item magic-room-' + item._effect + (roomArt(item) ? ' has-room-fit-art' : '') + (roomSpriteFor(item) ? ' has-wall-room-sprite' : '') + (rearChairReady(item) ? ' has-chair-back-art' : '') + (arranging && inspected === String(item.id) ? ' is-selected' : '') + '" data-item-id="' + escapeHtml(item.id) + '" data-effect="' + item._effect + '"' + (careLevel !== null ? ' data-care-level="' + careLevel + '"' : '') +
        (place ? ' data-display-place="' + place + '"' : '') +
        (saved ? ' data-room-saved-x="' + saved.x + '" data-room-saved-y="' + saved.y + '"' : '') +
        ' data-room-x="' + position[0] / 100 + '" data-room-y="' + position[1] / 100 + '" data-room-support="' + position[5] + '" data-room-contact-y="' + (position[1] + (contact[1] - .5) * position[4]) / 100 + '" aria-label="' + escapeHtml(item.name) + (arranging ? '，按住拖动摆放，也可用方向键微调' : '，点按施展魔法') + '" style="--room-x:' + position[0] + ';--room-y:' + position[1] + ';--room-w:' + position[2] + ';--room-h:' + position[4] + ';--room-z:' + position[3] + ';--contact-x:' + contact[0] * 100 + '%;--contact-y:' + contact[1] * 100 + '%;--contact-w:' + contact[2] * 100 + '%' + hitStyle + (art?.clip ? ';--room-fit-clip:' + art.clip : '') + '">' +
        '<span class="magic-room-hit-area" aria-hidden="true"></span><span class="magic-room-contact-shadow" aria-hidden="true"></span>' + roomArtMarkup(item) + '<span class="magic-room-item-name">' + escapeHtml(item.name) + '</span></button>';
    }

    function basePlacement(item) {
      const art = roomArt(item);
      if (art) return [art.x + art.width / 2, art.y + art.height / 2, art.width, item._effect === 'bedding' ? 53 : 38, art.height];
      if (roomV4Ready()) {
        const p = ROOM_V4_DEFAULTS[item._effect] || {x:20,foot:75,width:ROOM_V4_SMALL_WIDTHS[item._effect] || 12};
        const height = spriteHeight(item,p.width), contact = itemContact(item);
        const y = Number.isFinite(p.y) ? p.y : p.foot - (contact[1] - .5) * height;
        return [p.x,y,p.width,p.z || Math.round(p.foot || y),height];
      }
      if (roomV2Ready()) {
        const p = ROOM_V2_DEFAULTS[item._effect] || { x: 20, foot: 82, width: ROOM_V2_SMALL_WIDTHS[item._effect] || 12 };
        const height = spriteHeight(item,p.width), contact = itemContact(item);
        const y = Number.isFinite(p.y) ? p.y : p.foot - (contact[1] - .5) * height;
        return [p.x, y, p.width, p.z || Math.round(p.foot || y), height];
      }
      if(item._effect === 'lamp') {
        const p = ROOM_V2_DEFAULTS.lamp, height = spriteHeight(item,p.width);
        return [p.x,p.foot-(itemContact(item)[1]-.5)*height,p.width,Math.round(p.foot),height];
      }
      const initial = [...(POSITIONS[item._index] || ({ bird: [18, 33.569, 11, 43], cat: [67, 84, 20, 91],
        portrait: [81, 27, 16, 39], broom: [88, 64, 14, 73], trunk: [23, 78, 22, 85] })[item._effect] || [50, 68, 12, 75])];
      // These defaults leave a visible gap when both back-wall furnishings are
      // owned. Saved coordinates still take precedence in roomPlacement below.
      if (owns(byId.get('whisper-bookshelf')) && owns(byId.get('little-fireplace'))) {
        if (item._effect === 'books') initial[0] = 41;
        if (item._effect === 'hearth') initial[0] = 61;
      }
      return [...initial, initial[2] * .75];
    }

    function placeSurface(placeId) {
      const desk = byId.get('oak-desk');
      const cabinet = byId.get('brass-bedside-cabinet');
      const surface = (item, x, y, id, name) => {
        const p = roomPlacement(item);
        return { id: placeId, support: id, name, x: p[0] / 100 + (x - .5) * p[2] / 100,
          y: p[1] / 100 + (y - .5) * p[4] / 100, z: p[3] + 2 };
      };
      if (roomV4Ready()) {
        if (placeId === 'window') return {id:placeId,support:'window',name:'左窗台',x:.071,y:.405,z:44};
        if (placeId === 'crate') return owns(desk) ? surface(desk,.70,.24,'oak-desk','书写区桌面') :
          {id:placeId,support:'floor',name:'左侧靠墙地板',x:.15,y:.74,z:75};
        if (owns(cabinet)) return surface(cabinet,.5,.10,'brass-bedside-cabinet','床尾柜面');
        if (owns(desk)) return surface(desk,.40,.27,'oak-desk','书桌左侧');
        return {id:placeId,support:'floor',name:'右侧靠墙地板',x:.92,y:.66,z:67};
      }
      if (roomV2Ready()) {
        if (placeId === 'window') return { id: placeId, support: 'window', name: '左窗台', x: .112, y: .371, z: 43 };
        if (placeId === 'crate') return owns(desk) ? surface(desk, .7, .29, 'oak-desk', '书桌右侧') :
          { id: placeId, support: 'floor', name: '左侧地板', x: .17, y: .83, z: 84 };
        if (owns(cabinet)) return surface(cabinet, .5, .15, 'brass-bedside-cabinet', '床头柜面');
        if (owns(desk)) return surface(desk, .35, .33, 'oak-desk', '书桌左侧');
        return { id: placeId, support: 'floor', name: '右侧地板', x: .79, y: .75, z: 76 };
      }
      if (placeId === 'window') return { id: placeId, support: 'window', name: '窗台', x: .263, y: .371, z: 43 };
      if (placeId === 'crate') return owns(desk) ? surface(desk, .53, .265, 'oak-desk', '书桌左侧') :
        { id: placeId, support: 'stool', name: '原木凳面', x: .076, y: .469, z: 56 };
      if (owns(cabinet)) return surface(cabinet, .5, .16, 'brass-bedside-cabinet', '床头柜');
      if (owns(desk)) return surface(desk, .76, .29, 'oak-desk', '书桌右角');
      return { id: placeId, support: 'floor', name: '靠墙地板', x: .56, y: .57, z: 62 };
    }

    function supportedPlacement(item, surface) {
      const widths = [10, 11, 13, 16, 17, 14, 13];
      const width = roomV4Ready() ? ROOM_V4_SMALL_WIDTHS[item._effect] || 12 : roomV2Ready() ? ROOM_V2_SMALL_WIDTHS[item._effect] || 12 : widths[item._index - 12] || 12;
      const contact = itemContact(item);
      const height = spriteHeight(item,width);
      return [surface.x * 100 - (contact[0] - .5) * width, surface.y * 100 - (contact[1] - .5) * height,
        width, surface.z, height, surface.support];
    }

    function defaultSmallSurface(item) {
      const surface = (id, x, y, name) => {
        const supportItem = byId.get(id);
        if (!supportItem || !owns(supportItem)) return null;
        const p = roomPlacement(supportItem);
        return { support: id, name, x: p[0] / 100 + (x - .5) * p[2] / 100,
          y: p[1] / 100 + (y - .5) * p[4] / 100, z: p[3] + 2 };
      };
      const floor = (x, y) => ({ support: 'floor', name: '地板', x, y, z: Math.round(y * 100) + 1 });
      if (roomV4Ready()) switch (item._effect) {
        case 'candle': return {support:'window',name:'左窗台',x:.062,y:.406,z:44};
        case 'quill': return surface('oak-desk',.70,.24,'书写区桌面') || floor(.17,.69);
        case 'atlas': return surface('oak-desk',.40,.27,'书桌左侧') || floor(.26,.72);
        case 'bottles': return surface('brass-bedside-cabinet',.68,.10,'床尾柜面') || floor(.93,.65);
        case 'tea': return surface('moon-tea-table',.5,.24,'月相茶桌') || floor(.77,.75);
        case 'crystal': return surface('whisper-bookshelf',.55,.12,'书架顶层') || floor(.24,.48);
        case 'cauldron': return floor(.408,.505);
        default: return floor(.18,.73);
      }
      switch (item._effect) {
        case 'candle': return { support: 'window', name: '左窗台', x: .112, y: .371, z: 44 };
        case 'quill': return surface('oak-desk', .7, .29, '书桌右侧') || floor(.14, .83);
        case 'atlas': return surface('oak-desk', .35, .33, '书桌左侧') || floor(.27, .855);
        case 'bottles': return surface('brass-bedside-cabinet', .5, .15, '床头柜面') || floor(.13, .67);
        case 'tea': return surface('moon-tea-table', .48, .28, '月相茶桌') || floor(.76, .84);
        case 'crystal': return surface('whisper-bookshelf', .55, .43, '书架中层') || floor(.79, .74);
        case 'cauldron': return floor(.29, .64);
        default: return floor(.2, .82);
      }
    }

    function roomPlacementV2(item, initial, saved) {
      if (item._effect === 'bedding' || item._effect === 'curtains') return [...initial, item._effect === 'bedding' ? 'bed' : 'door'];
      if (!saved && smallItem(item)) return supportedPlacement(item, defaultSmallSurface(item));
      const p = ROOM_V2_DEFAULTS[item._effect] || {};
      const point = saved || { x: initial[0] / 100, y: initial[1] / 100 };
      const floor = FLOOR_EFFECTS.has(item._effect) || smallItem(item);
      const scale = floor ? Math.max(.88, Math.min(1.14, 1 + (point.y - initial[1] / 100) * .65)) : 1;
      const width = initial[2] * scale, height = initial[4] * scale;
      const contact = itemContact(item);
      let x = point.x, y = point.y, support = p.support || (floor ? 'floor' : 'wall');
      if (!saved) return [initial[0], initial[1], width, initial[3], height, support];
      if (item._effect === 'hearth' || item._effect === 'books') {
        // Project old saved wall coordinates into the side of the new room.
        // Never migrate or silently replace those original ledger coordinates.
        const limits = item._effect === 'hearth' ? [.095,.105] : [.223,.243];
        x = Math.max(limits[0], Math.min(limits[1], x));
        const foot = .587;
        y = foot - (contact[1] - .5) * height / 100;
        support = 'back-wall';
      } else if (floor) {
        const zone = ROOM_V2_FLOOR_ZONES[item._effect];
        let foot = Math.max(zone?.[2] || .61, Math.min(zone?.[3] || .972, y + (contact[1] - .5) * height / 100));
        if (zone) x = Math.max(zone[0], Math.min(zone[1], x));
        // A saved piece may sit further forward, but cannot obstruct the glass
        // or the first stretch of the central door approach.
        if (foot < .79 && x + width * .004 > .32 && x - width * .004 < .73) {
          x = x < .52 ? .31 - width * .004 : .74 + width * .004;
        }
        y = foot - (contact[1] - .5) * height / 100;
      } else if (item._effect === 'bird') {
        x = Math.max(.095, Math.min(.212, x));
        y = .371 - (contact[1] - .5) * height / 100;
        support = 'window';
      } else {
        // Wall art belongs to a side panel. The central arch is glass.
        const zone = ({ mirror: [.085,.12,.395,.468], tapestry: [.845,.91,.267,.415], portrait: [.845,.91,.174,.25] })[item._effect];
        x = Math.max(zone?.[0] || .815, Math.min(zone?.[1] || .935, x));
        const limits = zone ? [zone[2], zone[3]] : [.174, .423];
        y = Math.max(limits[0] + height / 200, Math.min(limits[1] - height / 200, y));
      }
      x = Math.max(width / 200, Math.min(1 - width / 200, x));
      const foot = y + (contact[1] - .5) * height / 100;
      return [x * 100, y * 100, width, item._effect === 'rug' ? 3 : p.z || Math.round(foot * 100), height, support];
    }

    function roomPlacementV4(item, initial, saved, requested) {
      if (['bedding','curtains'].includes(item._effect)) return [...initial,item._effect === 'bedding' ? 'bed' : 'door'];
      if (!saved && smallItem(item)) return supportedPlacement(item,defaultSmallSurface(item));
      const p = ROOM_V4_DEFAULTS[item._effect] || {};
      const floor = FLOOR_EFFECTS.has(item._effect) || smallItem(item);
      const contact = itemContact(item);
      // Saved positions remain the original ledger evidence. Reproject only
      // their visible placement into this camera's corresponding usable zone.
      const scale = saved && floor ? Math.max(.97,Math.min(1.04,1+(saved.y-initial[1]/100)*.30)) : 1;
      const width = initial[2]*scale, height = initial[4]*scale;
      let x = saved?.x ?? initial[0]/100, y = saved?.y ?? initial[1]/100;
      let support = p.support || (floor ? 'floor' : 'wall');
      if (!saved) return [initial[0],initial[1],width,initial[3],height,support];
      const floorZone = ROOM_V4_FLOOR_ZONES[item._effect] ||
        (['bottles','tea'].includes(item._effect) ? [.87,.94,.64,.715] : [.13,.29,.67,.75]);
      const wallZone = ({mirror:[.043,.056,.445,.49],tapestry:[.848,.871,.268,.31],portrait:[.929,.946,.215,.245]})[item._effect] || [.85,.95,.25,.38];
      const backRange = item._effect === 'books' ? [.195,.26] : [.35,.375];
      const savedFoot = y+(contact[1]-.5)*height/100;
      // Coordinates from a different camera can lie in the middle of this
      // room. Show the exact new default instead of pushing that old point to
      // a distant zone edge. New intentional drags are clamped below, and any
      // saved point already inside its new side zone is restored as entered.
      const belongs = floor ? x>=floorZone[0]-.001 && x<=floorZone[1]+.001 && savedFoot>=floorZone[2]-.002 && savedFoot<=floorZone[3]+.002 :
        ['books','hearth'].includes(item._effect) ? x>=backRange[0] && x<=backRange[1] && Math.abs(savedFoot-p.foot/100)<.016 :
        item._effect === 'bird' ? x>=.097 && x<=.115 && Math.abs(savedFoot-.401)<.016 :
        x>=wallZone[0] && x<=wallZone[1] && y>=wallZone[2] && y<=wallZone[3];
      if (!requested && !belongs) return smallItem(item) ? supportedPlacement(item,defaultSmallSurface(item)) :
        [initial[0],initial[1],initial[2],initial[3],initial[4],support];
      if (['books','hearth'].includes(item._effect)) {
        x = Math.max(backRange[0],Math.min(backRange[1],x));
        y = p.foot/100-(contact[1]-.5)*height/100;
        support = 'back-wall';
      } else if (item._effect === 'bird') {
        x = Math.max(.097,Math.min(.115,x));
        y = .401-(contact[1]-.5)*height/100; support = 'window';
      } else if (floor) {
        const zone = floorZone;
        x = Math.max(zone[0],Math.min(zone[1],x));
        const foot = Math.max(zone[2],Math.min(zone[3],y+(contact[1]-.5)*height/100));
        y = foot-(contact[1]-.5)*height/100;
      } else {
        const zone = wallZone;
        x = Math.max(zone[0],Math.min(zone[1],x)); y = Math.max(zone[2],Math.min(zone[3],y));
      }
      x = Math.max(width/200,Math.min(1-width/200,x));
      const foot = y+(contact[1]-.5)*height/100;
      const depthZ = p.z && floor ? Math.round(foot*100+p.z-(p.foot || initial[1]+(contact[1]-.5)*initial[4])) : p.z || Math.round(foot*100);
      return [x*100,y*100,width,item._effect === 'rug' ? 3 : depthZ,height,support];
    }

    function roomPlacement(item, requested) {
      const place = PLACES.find(candidate => displayed[candidate.id] === String(item.id));
      const initial = basePlacement(item);
      const saved = requested || (dragging?.item.id === item.id ? dragging.position : state.roomPositions?.[item.id]);
      if (saved?.placeId && smallItem(item)) return supportedPlacement(item, placeSurface(saved.placeId));
      if (!saved && place) return supportedPlacement(item, placeSurface(place.id));
      if (roomV4Ready()) return roomPlacementV4(item,initial,saved,Boolean(requested || dragging?.item.id === item.id));
      if (roomV2Ready()) return roomPlacementV2(item, initial, saved);
      // An architectural dressing remains registered to its original bed/window.
      // Existing saved coordinates are deliberately left unchanged in the ledger.
      if (item._effect === 'bedding' || item._effect === 'curtains') return [...initial, item._effect === 'bedding' ? 'bed' : 'window'];
      const point = saved || { x: initial[0] / 100, y: initial[1] / 100 };
      const floor = FLOOR_EFFECTS.has(item._effect) || smallItem(item);
      const scale = floor ? Math.max(.82, Math.min(1.22, 1 + (point.y - initial[1] / 100) * .9)) : 1;
      const width = initial[2] * scale, height = initial[4] * scale;
      let x = point.x, y = point.y;
      const contact = itemContact(item);
      let support = floor ? 'floor' : WALL_EFFECTS.has(item._effect) ? 'wall' : 'window';
      if (item._effect === 'hearth') {
        x = Math.max(.46, Math.min(.64, x));
        y = .486 - (contact[1] - .5) * height / 100;
        support = 'back-wall';
      } else if (item._effect === 'books') {
        y = .489 - (contact[1] - .5) * height / 100;
        support = 'back-wall';
      } else if (floor) {
        y = Math.max(.54 - (contact[1] - .5) * height / 100, Math.min(.955 - (contact[1] - .5) * height / 100, y));
      } else if (WALL_EFFECTS.has(item._effect)) {
        y = Math.max(.20 + height / 200, Math.min(.47 - height / 200, y));
      }
      x = Math.max(width / 200, Math.min(1 - width / 200, x));
      const foot = y + (contact[1] - .5) * height / 100;
      return [x * 100, y * 100, width, item._effect === 'rug' ? 3 : Math.round(foot * 100), height, support];
    }

    function syncArrangeControls() {
      const control = el('magicRoomArrange');
      if (!control) return;
      cottage.classList.toggle('is-arranging', arranging);
      cottage.dataset.roomArranging = String(arranging);
      control.textContent = arranging ? '完成布置' : '布置房间';
      control.setAttribute('aria-pressed', String(arranging));
      control.disabled = placing || !healthy() || !items.some(owns);
      el('magicRoomArrangeGuidance').hidden = !arranging && !failedRoomMove;
      el('magicRoomArrangeHint').hidden = !arranging;
      el('magicRoomPositionStatus').textContent = roomSaveNotice?.message || '只移动藏品，不会消耗古银币。';
      el('magicRoomPositionStatus').classList.toggle('is-error', Boolean(roomSaveNotice?.error));
      el('magicRoomPositionRetry').hidden = !failedRoomMove;
      el('magicRoomPositionRetry').disabled = placing || recovering;
      el('magicRoomHint').textContent = arranging ? '按住物品拖动，松手保存位置' : '点一下藏品，看看它的小魔法';
    }

    function cancelRoomDrag() {
      if (!dragging) return;
      const active = dragging;
      dragging = null;
      try { if (active.button.hasPointerCapture(active.pointerId)) active.button.releasePointerCapture(active.pointerId); } catch (_) {}
      renderRoom();
    }

    function setArranging(value) {
      cancelRoomDrag();
      arranging = Boolean(value);
      syncArrangeControls();
      renderRoom();
    }

    function clampRoomPoint(point, button, item) {
      if (smallItem(item)) {
        const near = PLACES.map(place => ({ place, position: supportedPlacement(item, placeSurface(place.id)) }))
          .map(candidate => ({ ...candidate, distance: Math.hypot((candidate.position[0] / 100 - point.x) * .75, candidate.position[1] / 100 - point.y) }))
          .sort((a, b) => a.distance - b.distance)[0];
        if (near && near.distance < .065) return { x: near.position[0] / 100, y: near.position[1] / 100, placeId: near.place.id };
      }
      const p = roomPlacement(item, point);
      return { x: p[0] / 100, y: p[1] / 100 };
    }

    function updateRoomButton(button, item, position) {
      const contact = itemContact(item);
      ['x', 'y', 'w', 'z', 'h'].forEach((key, index) => button.style.setProperty('--room-' + key, position[index]));
      button.dataset.roomX = String(position[0] / 100);
      button.dataset.roomY = String(position[1] / 100);
      button.dataset.roomContactY = String((position[1] + (contact[1] - .5) * position[4]) / 100);
      button.dataset.roomSupport = position[5];
    }

    function accessoryPlacement(kind, owner) {
      const p = roomPlacement(owner), contact = itemContact(owner);
      const foot = p[1]+(contact[1]-.5)*p[4];
      const sprite = ROOM_V4_SPRITES.basket;
      const width = 18.5;
      const height = width*.75/sprite.aspect;
      const x = Math.max(width/2+.2,Math.min(99.8-width/2,p[0]-.3));
      const base = Math.min(99.5-(1-sprite.contact[1])*height,foot+2.7);
      return [x,base-(sprite.contact[1]-.5)*height,width,
        p[3]+(kind === 'cat-bed-front' ? 1 : -1),height];
    }

    function roomAccessoriesMarkup() {
      if (!roomV4Ready()) return '';
      return [['cat-bed','wizard-cat'],['cat-bed-front','wizard-cat']].map(([kind,id]) => {
        const owner = byId.get(id);
        if (!owns(owner)) return '';
        const p = accessoryPlacement(kind,owner);
        return '<span class="magic-room-accessory magic-room-accessory-' + kind + '" data-room-accessory="' + kind + '" data-room-owner="' + id +
          '" aria-hidden="true" style="--room-x:' + p[0] + ';--room-y:' + p[1] + ';--room-w:' + p[2] + ';--room-z:' + p[3] + ';--room-h:' + p[4] + '">' +
          spriteMarkup(ROOM_V4_SPRITES.basket) + '</span>';
      }).join('');
    }

    function updateRoomAccessories(ownerId) {
      if (!roomV4Ready()) return;
      el('magicRoomObjects').querySelectorAll('[data-room-accessory]').forEach(node => {
        if (ownerId && node.dataset.roomOwner !== ownerId) return;
        const owner = byId.get(node.dataset.roomOwner);
        if (!owner || !owns(owner)) return;
        const p = accessoryPlacement(node.dataset.roomAccessory,owner);
        ['x','y','w','z','h'].forEach((key,index) => node.style.setProperty('--room-'+key,p[index]));
      });
    }

    async function saveRoomPosition(item, point) {
      if (placing || destroyed) return false;
      if (item._effect === 'bedding' || item._effect === 'curtains') {
        roomSaveNotice = { message: item.name + '会贴合原来的' + (item._effect === 'bedding' ? '床铺。' : '窗户。'), error: false };
        syncArrangeControls();
        renderRoom();
        return true;
      }
      placing = true;
      roomSaveNotice = { message: '正在保存' + item.name + '的位置……', error: false };
      syncArrangeControls();
      try {
        const result = point.placeId && typeof ledger.setDisplayPlace === 'function' ? await ledger.setDisplayPlace(point.placeId, item.id) :
          typeof ledger.setRoomPosition === 'function' ? await ledger.setRoomPosition(item.id, point) : null;
        if (destroyed) return false;
        placing = false;
        takeSnapshot(result?.snapshot);
        if (result?.ok) {
          failedRoomMove = null;
          roomSaveNotice = { message: item.name + '的位置已保存。' + (point.placeId ? '已放稳在' + placeSurface(point.placeId).name + '，会随家具移动。' : ''), error: false };
        } else {
          failedRoomMove = { itemId: item.id, position: point };
          roomSaveNotice = { message: '摆放没有保存，原位置保留。请点「重试保存位置」，不会扣币。', error: true };
        }
        syncHeader();
        renderRoom();
        return Boolean(result?.ok);
      } catch (_) {
        if (destroyed) return false;
        placing = false;
        takeSnapshot();
        failedRoomMove = { itemId: item.id, position: point };
        roomSaveNotice = { message: '摆放没有保存，原位置保留。请点「重试保存位置」，不会扣币。', error: true };
        syncHeader();
        renderRoom();
        return false;
      }
    }

    function bindRoomItem(button, item) {
      let press = null;
      let ignoreClickUntil = 0;
      const select = () => {
        inspected = String(item.id);
        cottage.querySelectorAll('.magic-room-item.is-selected').forEach(candidate => candidate.classList.remove('is-selected'));
        button.classList.add('is-selected');
        roomSaveNotice = { message: '按住' + item.name + '拖动，或用方向键微调位置。', error: false };
        syncArrangeControls();
      };
      button.addEventListener('pointerdown', event => {
        if (event.isPrimary === false || event.button > 0 || placing) return;
        press = { x: event.clientX, y: event.clientY, moved: false };
        if (!arranging || !healthy() || dragging) return;
        inspected = String(item.id);
        const stage = el('magicRoomStage').getBoundingClientRect();
        const rect = button.getBoundingClientRect();
        dragging = { pointerId: event.pointerId, button, item, start: press,
          offsetX: event.clientX - rect.x - rect.width / 2, offsetY: event.clientY - rect.y - rect.height / 2,
          position: { x: (rect.x + rect.width / 2 - stage.x) / stage.width, y: (rect.y + rect.height / 2 - stage.y) / stage.height } };
        try { button.setPointerCapture(event.pointerId); } catch (_) {}
        if (event.cancelable) event.preventDefault();
      });
      button.addEventListener('pointermove', event => {
        if (!press) return;
        if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > 6) press.moved = true;
        if (!dragging || dragging.button !== button || dragging.pointerId !== event.pointerId || !press.moved) return;
        if (event.cancelable) event.preventDefault();
        const stage = el('magicRoomStage').getBoundingClientRect();
        const point = clampRoomPoint({ x: (event.clientX - stage.x - dragging.offsetX) / stage.width,
          y: (event.clientY - stage.y - dragging.offsetY) / stage.height }, button, item);
        dragging.position = point;
        button.classList.remove('is-playing');
        button.classList.add('is-dragging');
        updateRoomButton(button, item, roomPlacement(item, point));
        updateRoomAccessories(item.id);
        // Keep mounted objects on their moving tabletop without replacing the
        // captured node or persisting a second, potentially conflicting write.
        if (['oak-desk', 'brass-bedside-cabinet', 'whisper-bookshelf', 'moon-tea-table'].includes(item.id)) cottage.querySelectorAll('.magic-room-item').forEach(child => {
          const childItem = byId.get(child.dataset.itemId);
          if (child !== button && smallItem(childItem) && !state.roomPositions?.[childItem.id]) updateRoomButton(child, childItem, roomPlacement(childItem));
        });
      });
      button.addEventListener('pointerup', event => {
        const tapped = press && !press.moved;
        const active = dragging?.button === button && dragging.pointerId === event.pointerId ? dragging : null;
        press = null;
        ignoreClickUntil = Date.now() + 500;
        if (active) {
          dragging = null;
          try { if (button.hasPointerCapture(event.pointerId)) button.releasePointerCapture(event.pointerId); } catch (_) {}
          button.classList.remove('is-dragging');
          if (active.start.moved) { void saveRoomPosition(item, active.position); return; }
        }
        if (tapped) { if (arranging) select(); else playMagic(button, item); }
      });
      const cancel = () => { press = null; if (dragging?.button === button) cancelRoomDrag(); };
      button.addEventListener('pointercancel', cancel);
      button.addEventListener('lostpointercapture', cancel);
      button.addEventListener('click', event => {
        if (Date.now() < ignoreClickUntil || placing) return;
        if (arranging) select(); else playMagic(button, item);
      });
      button.addEventListener('keydown', event => {
        if (!arranging || placing || !healthy() || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
        event.preventDefault();
        const position = roomPlacement(item);
        const step = event.shiftKey ? .05 : .02;
        const point = { x: position[0] / 100, y: position[1] / 100 };
        point.x += event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0;
        point.y += event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0;
        void saveRoomPosition(item, clampRoomPoint(point, button, item));
      });
    }

    function renderRoom() {
      if (dragging) return;
      el('magicRoomStage').classList.toggle('cottage-v2-ready', roomV2Ready());
      el('magicRoomStage').classList.toggle('cottage-v4-ready', roomV4Ready());
      el('magicRoomStage').dataset.roomLayout = roomV4Ready() ? 'wall-v4' : roomV2Ready() ? 'v3' : 'original';
      chooseDisplayDefaults();
      const owned = items.filter(owns);
      const visibleItems = owned.filter(item => roomV4Ready() || !roomV2Ready() || !['bedding', 'curtains'].includes(item._effect) ||
        cottage.classList.contains(roomV4Ready() ? 'cottage-wall-dressings-ready' : 'cottage-dressings-ready'));
      const room = visibleItems.filter(item => roomV2Ready() || !smallItem(item) || state.roomPositions?.[item.id]).map(item => {
        return roomButton(item, roomPlacement(item));
      });
      if (!roomV2Ready()) PLACES.forEach(place => {
        const item = byId.get(displayed[place.id]);
        if (item && owns(item) && !state.roomPositions?.[item.id]) room.push(roomButton(item, roomPlacement(item), place.id));
      });
      el('magicRoomObjects').innerHTML = roomAccessoriesMarkup()+room.join('');
      cottage.querySelectorAll('.magic-room-item').forEach(button => bindRoomItem(button, byId.get(button.dataset.itemId)));
      el('magicRoomEmpty').hidden = owned.length > 0;
      el('magicRoomHint').hidden = owned.length === 0;
      el('magicCollectionList').innerHTML = owned.map(item => '<button type="button" class="magic-collection-item" data-item-id="' + escapeHtml(item.id) + '" aria-pressed="' + (inspected === String(item.id)) + '">' + artMarkup(item, false) + '<span>' + escapeHtml(item.name) + '</span></button>').join('') || '<p class="magic-no-collection">还没有藏品。去商店看看，15 枚就能挑第一件奇物。</p>';
      cottage.querySelectorAll('.magic-collection-item').forEach(button => tap(button, () => {
        inspected = button.dataset.itemId;
        placementNotice = null;
        renderInspector();
        cottage.querySelectorAll('.magic-collection-item').forEach(candidate => candidate.setAttribute('aria-pressed', String(candidate === button)));
        const reduced = doc.defaultView && typeof doc.defaultView.matchMedia === 'function' && doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches;
        el('magicRoomInspector').scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
      }));
      renderInspector();
      renderedRoomSignature = roomSignature();
      renderHousehold();
    }

    function renderInspector() {
      const item = byId.get(inspected);
      const inspector = el('magicRoomInspector');
      inspector.hidden = !item || !owns(item);
      if (inspector.hidden) { inspector.innerHTML = ''; return; }
      const place = PLACES.find(place => displayed[place.id] === String(item.id));
      const notice = placementNotice && placementNotice.itemId === String(item.id) ? placementNotice : null;
      inspector.innerHTML = '<div class="magic-inspector-main"><button type="button" class="magic-inspector-preview magic-interactive-preview" data-item-id="' + escapeHtml(item.id) + '" data-effect="' + item._effect + '" aria-label="点按' + escapeHtml(item.name) + '施展魔法">' + artMarkup(item, true) + '</button><div><h3>' + escapeHtml(item.name) + '</h3><p>' + escapeHtml(item.magic || item.description || '点按藏品，唤醒它的小魔法。') + '</p><div class="magic-inspector-actions"><button type="button" class="magic-button magic-button-small" id="magicInspectorPlay">看看小魔法</button><button type="button" class="magic-button magic-button-small" id="magicRoomArrangeItem"' + (placing || !healthy() ? ' disabled' : '') + '>布置这件藏品</button></div></div></div>' +
        (smallItem(item) ? '<div class="magic-place-options" aria-label="选择陈列位置"><span>快速摆放' + (place ? '（现在：' + placeSurface(place.id).name + '）' : '') + '</span>' + PLACES.map(target => '<button type="button" class="magic-place-button" data-place="' + target.id + '" aria-pressed="' + (place && place.id === target.id ? 'true' : 'false') + '"' + (placing || !healthy() ? ' disabled' : '') + '>' + placeSurface(target.id).name + '</button>').join('') + '</div><p class="magic-place-note' + (notice && notice.error ? ' is-error' : '') + '" id="magicPlacementStatus" aria-live="polite">' + escapeHtml(notice && notice.message || '也可以点「布置这件藏品」自由拖动。位置会保存，不消耗银币。') + '</p>' : '<p class="magic-place-note">点「布置这件藏品」，可以把它拖到喜欢的位置；位置会保存。</p>');
      const preview = inspector.querySelector('.magic-inspector-preview');
      tap(preview, () => playMagic(preview, item));
      tap(el('magicInspectorPlay'), () => playMagic(preview, item));
      tap(el('magicRoomArrangeItem'), async () => {
        if (placing || !healthy()) return;
        setArranging(true);
        if (!Array.from(el('magicRoomObjects').querySelectorAll('[data-item-id]')).some(button => button.dataset.itemId === String(item.id))) {
          if (!(await saveRoomPosition(item, clampRoomPoint({ x: .5, y: .68 }, null, item)))) return;
        }
        el('magicRoomStage').scrollIntoView({ block: 'center', behavior: 'auto' });
        const target = Array.from(el('magicRoomObjects').querySelectorAll('[data-item-id]')).find(button => button.dataset.itemId === String(item.id));
        target?.focus({ preventScroll: true });
      });
      inspector.querySelectorAll('[data-place]').forEach(button => tap(button, async () => {
        if (placing || !healthy()) return;
        const destination = PLACES.find(place => place.id === button.dataset.place);
        placing = true;
        placementNotice = { itemId: String(item.id), message: '正在保存陈列位置……', error: false };
        renderInspector();
        try {
          const result = typeof ledger.setDisplayPlace === 'function' ? await ledger.setDisplayPlace(destination.id, item.id) : null;
          if (destroyed) return;
          placing = false;
          takeSnapshot(result && result.snapshot);
          placementNotice = { itemId: String(item.id), message: result && result.ok ? '位置已保存。' + item.name + '摆在' + placeSurface(destination.id).name + '。' : '摆放没有保存，原位置保留。可以重新读取账本后重试，不会扣币。', error: !(result && result.ok) };
          syncHeader();
          renderRoom();
          if (result && result.ok) el('magicRoomMagicStatus').textContent = item.name + '已经摆在' + placeSurface(destination.id).name + '，位置已保存。';
        } catch (_) {
          if (destroyed) return;
          placing = false;
          takeSnapshot();
          placementNotice = { itemId: String(item.id), message: '摆放没有保存，原位置保留。可以重新读取账本后重试，不会扣币。', error: true };
          syncHeader();
          renderRoom();
        }
      }));
    }

    function renderStore() {
      const filtered = items.filter(item => category === 'all' || item._group === category);
      cottage.querySelectorAll('[data-shop-category]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.shopCategory === category)));
      el('magicShopProducts').innerHTML = filtered.map(item => {
        const owned = owns(item);
        return '<button type="button" class="magic-product' + (owned ? ' is-owned' : '') + '" data-item-id="' + escapeHtml(item.id) + '" aria-label="' + escapeHtml(item.name) + '，' + (owned ? '已拥有' : item.price + '枚古银币，查看详情') + '"><span class="magic-product-art">' + artMarkup(item, false) + '</span><span class="magic-product-copy"><strong>' + escapeHtml(item.name) + '</strong><span class="magic-product-bottom"><span class="magic-price"><i class="magic-coin" aria-hidden="true"></i>' + format(item.price) + '</span><span class="magic-product-state">' + (owned ? '已拥有' : '看看 →') + '</span></span></span></button>';
      }).join('');
      cottage.querySelectorAll('.magic-product').forEach(button => tap(button, () => openDetail(button.dataset.itemId)));
      el('magicShopStoreStatus').textContent = !ready ? '正在打开藏品账本……' : state.error ? '暂时读不到本机藏品账本。已有学习仍可继续，稍后可重试购买。' :
        (category === 'all' ? '共 ' + items.length + ' 件奇物。' : '本架 ' + filtered.length + ' 件奇物。') + '每件只收藏一次，买下就会摆进房间。';
    }

    function purchaseCopy(item) {
      if (!ready) return '正在打开账本……';
      if (!healthy()) return '请先重新读取账本';
      if (owns(item)) return '已拥有';
      if (balance() < Number(item.price)) return '还差 ' + format(Number(item.price) - balance()) + ' 枚古银币';
      return '用 ' + format(item.price) + ' 枚古银币兑换';
    }

    function renderDetail(message, error) {
      const item = byId.get(selected);
      if (!item) return;
      const owned = owns(item);
      const isSuccess = successful === String(item.id);
      if (message) detailNotice = { message, error: Boolean(error) };
      const notice = detailNotice;
      const disabled = buying || !healthy() || owned || balance() < Number(item.price);
      el('magicShopDetail').innerHTML = '<p class="magic-detail-kicker">' + GROUPS.find(group => group.id === item._group).name + ' · 第 ' + (item._index + 1) + ' 件奇物</p><h3 id="magicShopItemTitle">' + escapeHtml(item.name) + '</h3>' +
        '<button type="button" class="magic-detail-art magic-interactive-preview" data-item-id="' + escapeHtml(item.id) + '" data-effect="' + item._effect + '" aria-label="点按预览' + escapeHtml(item.name) + '的小魔法">' + artMarkup(item, true) + '<span class="magic-preview-label">点一下，看看小魔法</span></button>' +
        '<p class="magic-detail-description">' + escapeHtml(item.description || item.magic || '') + '</p><p id="magicDetailMagicStatus" class="magic-detail-magic" aria-live="polite">' + escapeHtml(item.magic || '每一件藏品都有自己的小魔法。') + '</p>' +
        '<div class="magic-detail-price"><span><i class="magic-coin" aria-hidden="true"></i>' + format(item.price) + '<small> 古银币</small></span><span>你有 ' + format(balance()) + ' 枚</span></div>' +
        '<div class="magic-purchase-message' + (notice && notice.error ? ' is-error' : '') + '" id="magicShopPurchaseStatus" role="status" aria-live="polite">' + escapeHtml(notice && notice.message || (isSuccess ? '已摆进你的房间。点它，就有小魔法回应你。' : owned ? '这件奇物已经属于你，可以回房间找它。' : '兑换后会保存到这台设备的房间里。')) + '</div>' +
        '<div class="magic-detail-actions">' + (isSuccess || owned ? '<button type="button" class="magic-button magic-button-primary" id="magicShopViewRoom">回房间看看</button><button type="button" class="magic-button" id="magicShopKeepShopping">留在商店继续选</button>' : '<button type="button" class="magic-button magic-button-primary" id="magicShopPurchase"' + (disabled ? ' disabled' : '') + '>' + (buying ? '正在记入藏品账本……' : purchaseCopy(item)) + '</button>') +
        '<button type="button" class="magic-text-button" id="magicShopCancel"' + (buying ? ' disabled' : '') + '>' + (isSuccess || owned ? '返回商品列表' : '先不兑换，继续逛') + '</button></div>' +
        (!owned && balance() < Number(item.price) ? '<p class="magic-earning-note">每正式通过一个字得 1 枚，完整走完一关再得 5 枚。攒够再来，奇物会等你。</p>' : '');
      const preview = el('magicShopDetail').querySelector('.magic-detail-art');
      tap(preview, () => playMagic(preview, item));
      tap(el('magicShopPurchase'), buySelected);
      tap(el('magicShopCancel'), () => showPanel('shop', '#magicShopBackRoom'));
      tap(el('magicShopViewRoom'), () => { inspected = String(item.id); openRoom(); });
      tap(el('magicShopKeepShopping'), () => showPanel('shop', '#magicShopBackRoom'));
    }

    async function buySelected() {
      const item = byId.get(selected);
      if (!item || buying || !healthy()) return;
      takeSnapshot();
      if (owns(item)) { renderDetail('你已经拥有这件奇物，不会再次扣币。'); return; }
      if (balance() < Number(item.price)) { renderDetail('古银币还没攒够，先去继续探险吧。'); return; }
      buying = true;
      detailNotice = null;
      renderDetail();
      try {
        const result = await ledger.purchase(item.id);
        takeSnapshot(result && (result.snapshot || result.state));
        if (destroyed) return;
        buying = false;
        syncHeader();
        if (result && result.ok) {
          successful = String(item.id);
          renderRoom();
          renderStore();
          renderDetail('已摆进你的房间。点它，就有小魔法回应你。');
          el('magicShopViewRoom').focus({ preventScroll: true });
        } else if (result && result.reason === 'already-owned') {
          renderDetail('你已经拥有这件奇物，不会再次扣币。');
        } else if (result && result.reason === 'insufficient-balance') {
          renderDetail('古银币还不够，账本没有扣币。');
        } else {
          renderDetail('这次没能保存，古银币没有扣除。请先点上方「重新读取账本」，再确认兑换。', true);
        }
      } catch (_) {
        if (destroyed) return;
        buying = false;
        takeSnapshot();
        syncHeader();
        renderDetail('这次没能保存，请先点上方「重新读取账本」。账本会核对这件藏品，避免重复扣币。', true);
      }
    }

    function showPanel(next, focusSelector) {
      if (buying && next !== panel) return;
      if (next !== panel) householdViewEpoch++;
      if(panel==='dragon'&&next!=='dragon')dragonRoom?.stop?.();
      if (next !== 'room' && householdAnimation) cancelHouseholdEffect();
      if (next !== 'room') { careEffects?.stop?.(); try { view.HanziGameFeedback?.stopHouseholdAudio?.(); } catch (_) {} }
      if (next !== 'room' && arranging) setArranging(false);
      panel = next;
      cottage.dataset.shopPanel = next;
      cottage.querySelectorAll('[data-shop-panel]').forEach(section => { section.hidden = section.dataset.shopPanel !== next; });
      el('herbCottageName').textContent = next === 'room' ? '我的巫师房间' : '午夜奇物铺';
      el('magicShopEyebrow').textContent = next === 'room' ? '旅途中的归处' : '为你的小屋挑一件奇物';
      if (next === 'room') renderRoom();
      if (next === 'shop') renderStore();
      if (next === 'care') renderHousehold();
      if (next !== 'room' && next !== 'care') renderHousehold();
      if (next === 'care') {
        el('herbCottageName').textContent = '小屋照料';
        el('magicShopEyebrow').textContent = '喂养伙伴 · 打理魔法小屋';
      }
      if(next==='dragon') {
        el('herbCottageName').textContent='养龙小站';
        el('magicShopEyebrow').textContent='孵化、陪伴、亲手放飞';
        renderDragon();
      }
      const content = cottage.querySelector('.magic-house-content');
      if (content) content.scrollTop = 0;
      if (focusSelector) {
        const focusTarget = cottage.querySelector(focusSelector);
        if (focusTarget) focusTarget.focus({ preventScroll: true });
      }
    }

    function openDetail(id) {
      if (!byId.has(String(id))) return;
      selected = String(id);
      successful = null;
      detailNotice = null;
      renderDetail();
      showPanel('detail', '#magicShopBackStore');
    }

    function openRoom() {
      loadHouseholdArt(Boolean(householdArtStarted && householdArtFailed.size));
      try { view.HanziGameFeedback?.unlock?.(); void view.HanziGameFeedback?.preloadHouseholdAudio?.(); } catch (_) {}
      refresh();
      showPanel('room', '#magicShopEntry');
      if (!cottage.open && typeof cottage.showModal === 'function') cottage.showModal();
      renderHousehold();
      if (cottage.open) void refreshHousehold();
    }

    function openShop() {
      loadHouseholdArt(Boolean(householdArtStarted && householdArtFailed.size));
      refresh();
      showPanel('shop', '#magicShopBackRoom');
      if (!cottage.open && typeof cottage.showModal === 'function') cottage.showModal();
    }

    function refresh(snapshot) {
      if (destroyed) return;
      takeSnapshot(snapshot);
      syncHeader();
      const afterRoom = roomSignature();
      // Reading an unchanged ledger must not replace a pet the child just
      // tapped, discard an in-progress magic animation, or reset a drag target.
      if (renderedRoomSignature !== afterRoom) renderRoom();
      else renderHousehold();
      renderStore();
      if (selected && panel === 'detail') renderDetail();
    }

    function onCancel(event) {
      if (buying) { event.preventDefault(); return; }
      if (arranging) { event.preventDefault(); setArranging(false); return; }
      if (panel !== 'room') {
        event.preventDefault();
        showPanel(panel === 'detail' ? 'shop' : 'room', panel === 'detail' ? '#magicShopBackRoom' : '#magicShopEntry');
      }
    }

    tap(el('magicShopEntry'), openShop);
    tap(el('magicHouseholdEntry'), openCare);
    tap(el('magicShopHouseholdEntry'), openCare);
    tap(el('magicHouseholdBackRoom'), openRoom);
    tap(el('magicHouseholdBackup'), exportHouseholdBackup);
    tap(el('magicHouseholdArtRetry'), retryHouseholdArt);
    tap(el('magicHouseholdRoomArtRetry'), retryHouseholdArt);
    tap(el('magicLampArtRetry'), retryHouseholdArt);
    tap(el('magicDragonRoomEntry'), openDragon);
    tap(el('magicDragonShopEntry'), openDragon);
    el('magicWardTargets').querySelectorAll('[data-ward-place]').forEach(button => tap(button, () => {
      const summary = householdSummary();
      if (!Number(summary?.stock?.['wolf-ward'])) { householdNotice = { message: '先买一套防狼咒，25枚就包含门和全部窗户。', error: false }; openCare(); return; }
      return householdAction('use', 'wolf-ward', button.dataset.wardPlace);
    }));
    tap(el('magicRoomArrange'), () => setArranging(!arranging));
    tap(el('magicRoomPositionRetry'), async () => {
      if (!failedRoomMove || placing || recovering) return;
      const pending = failedRoomMove;
      recovering = true;
      syncArrangeControls();
      try {
        const snapshot = await ledger.retry();
        if (destroyed) return;
        recovering = false;
        takeSnapshot(snapshot);
        syncHeader();
        if (healthy()) await saveRoomPosition(byId.get(String(pending.itemId)), pending.position);
        else { roomSaveNotice = { message: '账本还没有恢复，原位置保留。稍后可再重试，不会扣币。', error: true }; syncArrangeControls(); }
      } catch (_) {
        recovering = false;
        roomSaveNotice = { message: '账本还没有恢复，原位置保留。稍后可再重试，不会扣币。', error: true };
        syncArrangeControls();
      }
    });
    tap(el('magicShopBackRoom'), openRoom);
    tap(el('magicShopBackStore'), () => showPanel('shop', '#magicShopBackRoom'));
    tap(el('magicShopRetryStorage'), async () => {
      if (recovering || buying) return;
      recovering = true;
      syncHeader();
      try {
        const snapshot = await (typeof ledger.retry === 'function' ? ledger.retry() : ledger.ready());
        if (destroyed) return;
        recovering = false;
        takeSnapshot(snapshot);
        detailNotice = { message: healthy() ? '账本已重新读取。看看余额，再确认是否兑换这件奇物。' : '账本还没有恢复。可以继续探险，稍后再来重新读取。', error: !healthy() };
        householdNotice = { message: healthy() ? '小屋账本已重新读取。核对库存后，可以继续照料。' : '小屋账本还没有恢复，先保留当前页面。', error: !healthy() };
        refresh();
        void refreshHousehold();
      } catch (_) {
        if (destroyed) return;
        recovering = false;
        syncHeader();
        el('magicShopStorageCopy').textContent = '账本还没有恢复。可以继续探险，稍后再来重新读取。';
      }
    });
    tap(el('magicCollectionToggle'), () => {
      openCollection = !openCollection;
      el('magicCollectionBody').hidden = !openCollection;
      el('magicCollectionToggle').setAttribute('aria-expanded', String(openCollection));
    });
    cottage.querySelectorAll('[data-shop-category]').forEach(button => tap(button, () => {
      category = button.dataset.shopCategory;
      renderStore();
    }));
    cottage.addEventListener('cancel', onCancel);
    function cancelHouseholdEffect() {
      careEffects?.stop?.();
      dragonRoom?.stop?.();
      clearHouseholdCueTimers(); householdPaused = false; cottage.classList.remove('cottage-effects-paused');
      try { if (householdUsesStoryAudio) view.HanziGameFeedback?.stopStoryAudio?.(); else if (typeof view.HanziGameFeedback?.stopHouseholdAudio === 'function') view.HanziGameFeedback.stopHouseholdAudio(); else if (householdAnimation) view.HanziGameFeedback?.stopStoryAudio?.(); } catch (_) {}
      householdUsesStoryAudio = false;
      clearTimeout(householdAnimationTimer); householdAnimation = ''; householdAnimationDeadline = 0; householdAnimationRemaining = 0; pendingHouseholdOutcome = null; renderHousehold();
    }
    const onRoomClose = () => {
      householdViewEpoch++;
      setArranging(false);
      cancelHouseholdEffect();
    };
    const onHouseholdVisibility = () => { if (doc.hidden) { householdViewEpoch++; cancelHouseholdEffect(); } else if (cottage.open) renderHousehold(); };
    const onHouseholdOnline = () => { if (!destroyed && cottage.open) { loadHouseholdArt(true); careEffects?.retryArt?.(); } };
    const onRoomResize = () => { if (dragging) cancelRoomDrag(); };
    const onRoomTouchMove = event => {
      // The main writing page blocks document-wide touchmove. A native scroll
      // inside this dialog must stop before that listener without being canceled.
      if (event.target?.closest?.('.magic-house-content')) event.stopPropagation();
    };
    cottage.addEventListener('close', onRoomClose);
    doc.addEventListener('visibilitychange', onHouseholdVisibility);
    cottage.addEventListener('touchmove', onRoomTouchMove, { passive: true });
    view.addEventListener?.('resize', onRoomResize);
    view.addEventListener?.('online', onHouseholdOnline);
    takeSnapshot();
    refresh();
    showPanel('room');
    if (typeof ledger.subscribe === 'function') unsubscribe = ledger.subscribe(snapshot => refresh(snapshot));
    Promise.resolve(typeof ledger.ready === 'function' ? ledger.ready() : null).then(snapshot => {
      if (destroyed) return;
      ready = true;
      cottage.dataset.shopReady = 'true';
      refresh(snapshot);
      if (cottage.open) void refreshHousehold();
    }).catch(() => {
      if (destroyed) return;
      ready = true;
      cottage.dataset.shopReady = 'true';
      refresh();
      el('magicShopStoreStatus').textContent = '藏品账本暂时没有打开。你可以继续探险，稍后再来重试。';
    });

    return {
      openRoom, openShop, openCare, openDragon, refresh, pauseHouseholdEffects, resumeHouseholdEffects,
      getPanel: () => panel,
      destroy() {
        destroyed = true;
        careEffects?.destroy?.(); careEffects = null;
        dragonRoom?.destroy?.();dragonRoom=null;
        clearHouseholdCueTimers(); cottage.classList.remove('cottage-effects-paused');
        try { view.HanziGameFeedback?.stopHouseholdAudio?.(); } catch (_) {}
        if (householdAnimation) { try { view.HanziGameFeedback?.stopStoryAudio?.(); } catch (_) {} }
        householdAnimation = ''; pendingHouseholdOutcome = null;
        clearTimeout(householdAnimationTimer);
        householdArtTimers.forEach(timer => clearTimeout(timer));
        householdProbes.forEach(image => { image.removeAttribute('src'); });
        animationTimers.forEach(timer => clearTimeout(timer));
        animationTimers = [];
        if (typeof unsubscribe === 'function') unsubscribe();
        cottage.removeEventListener('cancel', onCancel);
        cottage.removeEventListener('close', onRoomClose);
        doc.removeEventListener('visibilitychange', onHouseholdVisibility);
        cottage.removeEventListener('touchmove', onRoomTouchMove);
        view.removeEventListener?.('resize', onRoomResize);
        view.removeEventListener?.('online', onHouseholdOnline);
        artBlobUrls.forEach(url => { try { objectUrls.revokeObjectURL(url); } catch (_) {} });
        artBlobUrls.clear();
      }
    };
  }

  global.HanziMagicShop = Object.freeze({ create });
})(typeof window !== 'undefined' ? window : globalThis);
