import {
  getIndustryForLanguage,
  isIndustryCategory,
  normalizeLanguageCode,
} from './languages'

const COMEDY_VARIANTS = [
  {
    name: 'Raunchy Comedy',
    keywords: [
      'raunchy',
      'crude',
      'vulgar',
      'bachelor',
      'hangover',
      'frat',
      'sex comedy',
      'debauchery',
      'wild night',
      'r-rated comedy',
      'irreverent',
      'naughty',
      'lewd',
      'bro comedy',
      'stoner',
    ],
  },
  {
    name: 'Slapstick Comedy',
    keywords: [
      'slapstick',
      'physical comedy',
      'bumbling',
      'clumsy',
      'zany',
      'farce',
      'farcical',
      'pratfall',
      'buffoon',
      'screwball',
      'goofy',
      'wacky',
      'cartoonish',
      'madcap',
    ],
  },
  {
    name: 'Dark Comedy',
    keywords: [
      'dark comedy',
      'black comedy',
      'satire',
      'satirical',
      'morbid',
      'gallows',
      'cynical',
      'class discrimination',
      'macabre',
      'absurdist',
    ],
  },
  {
    name: 'Romantic Comedy',
    keywords: ['rom-com', 'romantic comedy', 'meet-cute', 'dating', 'wedding', 'falling in love'],
  },
  {
    name: 'Action Comedy',
    keywords: ['action comedy', 'buddy cop', 'art thief', 'heist comedy', 'popcorn'],
  },
]

const SUBGENRE_RULES = [
  {
    name: 'Crime & Heist',
    genres: ['crime'],
    keywords: [
      'crime',
      'heist',
      'thief',
      'mafia',
      'cartel',
      'gangster',
      'mob',
      'interpol',
      'detective',
      'murder',
      'homicide',
      'underworld',
      'syndicate',
      'robbery',
      'criminal',
    ],
  },
  {
    name: 'Psychological Thriller',
    genres: [],
    keywords: [
      'psychological',
      'subconscious',
      'mind-bending',
      'paranoia',
      'hallucination',
      'obsession',
      'surgically divided',
      'memories',
      'amnesia',
      'psyche',
    ],
  },
  {
    name: 'Mystery & Noir',
    genres: ['mystery'],
    keywords: [
      'noir',
      'neo-noir',
      'unearths',
      'long-buried secret',
      'whodunit',
      'investigat',
      'missing person',
      'clues',
      'conspiracy',
    ],
  },
  {
    name: 'Cyberpunk & Dystopian',
    genres: [],
    keywords: [
      'dystopian',
      'cyberpunk',
      'blade runner',
      'replicant',
      'android',
      'post-apocalyptic',
      'totalitarian',
      'futuristic',
      'artificial intelligence',
      'cyborg',
    ],
  },
  {
    name: 'Space & First Contact',
    genres: [],
    keywords: [
      'alien',
      'space',
      'galaxy',
      'galactic',
      'planet',
      'astronaut',
      'interstellar',
      'wormhole',
      'fremen',
      'sandworm',
      'starship',
      'extraterrestrial',
      'galactic empire',
    ],
  },
  {
    name: 'Time & Mind-Bender',
    genres: [],
    keywords: [
      'time loop',
      'time travel',
      'multiverse',
      'parallel universe',
      'dream-sharing',
      'timeline',
      'alternate reality',
    ],
  },
  {
    name: 'Horror & Supernatural',
    genres: ['horror'],
    keywords: [
      'horror',
      'haunted',
      'ghost',
      'demon',
      'occult',
      'slasher',
      'supernatural',
      'curse',
      'nightmare',
      'zombie',
      'vampire',
    ],
  },
  {
    name: 'Action & Spectacle',
    genres: ['action', 'adventure'],
    keywords: [
      'action',
      'battle',
      'warpath',
      'combat',
      'martial arts',
      'assassin',
      'revenge',
      'titans',
      'superhero',
      'mission',
    ],
  },
  {
    name: 'Prestige Drama',
    genres: ['drama'],
    keywords: [
      'drama',
      'biopic',
      'character study',
      'tragedy',
      'family drama',
      'historical',
      'coming-of-age',
    ],
  },
]

const GAME_CATEGORY_RULES = [
  {
    name: 'Soulslike & Action RPG',
    genres: ['soulslike', 'action rpg'],
    keywords: ['soulslike', 'souls', 'tarnished', 'fromsoftware', 'elden', 'sekiro', 'bloodborne'],
  },
  {
    name: 'Open World',
    genres: ['open world'],
    keywords: ['open world', 'open-world', 'sandbox', 'exploration', 'megalopolis', 'frontier'],
  },
  {
    name: 'Story-Driven',
    genres: ['narrative'],
    keywords: ['story-driven', 'narrative', 'cinematic', 'outlaws', 'kratos', 'vengeance'],
  },
  {
    name: 'RPG',
    genres: ['rpg', 'role-playing'],
    keywords: ['rpg', 'role-playing', 'skill tree', 'mercenary', 'quests'],
  },
  {
    name: 'FPS & Tactical',
    genres: ['fps', 'shooter'],
    keywords: ['fps', 'first-person shooter', 'shooter', 'tactical', 'gunplay', 'halo'],
  },
  {
    name: 'Sci-Fi & Cyberpunk',
    genres: ['sci-fi', 'cyberpunk'],
    keywords: ['cyberpunk', 'sci-fi', 'futuristic', 'space', 'android', 'night city'],
  },
  {
    name: 'Stealth & Espionage',
    genres: ['stealth'],
    keywords: ['stealth', 'assassin', 'espionage', 'infiltrat', 'samurai', 'ghost'],
  },
  {
    name: 'Horror & Survival',
    genres: ['horror', 'survival horror'],
    keywords: ['horror', 'survival', 'resident evil', 'silent hill', 'zombies'],
  },
  {
    name: 'Indie & Metroidvania',
    genres: ['indie', 'metroidvania', 'platformer', 'roguelike'],
    keywords: ['indie', 'metroidvania', 'platformer', 'roguelike', 'hollow knight'],
  },
  {
    name: 'Strategy & Tactics',
    genres: ['strategy', 'tactics'],
    keywords: ['strategy', 'turn-based', 'rts', '4x', 'civilization'],
  },
  {
    name: 'Racing & Sports',
    genres: ['racing', 'sports'],
    keywords: ['racing', 'forza', 'gran turismo', 'motorsport', 'fifa', 'sports'],
  },
  {
    name: 'Co-op & Multiplayer',
    genres: ['multiplayer', 'co-op'],
    keywords: ['multiplayer', 'co-op', 'online', 'pvp', 'raid'],
  },
  {
    name: 'Action & Adventure',
    genres: ['action', 'adventure'],
    keywords: ['action', 'adventure', 'combat', 'hack and slash'],
  },
]

export const STUDIO_CATEGORIES = ['Marvel Studios', 'DC Studios', 'Pixar']
const STUDIO_SET = new Set(STUDIO_CATEGORIES)

function normalizeStudioTitle(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/·/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const PIXAR_TITLES = new Map([
  ['toy story', []],
  ['toy story 2', []],
  ['toy story 3', []],
  ['toy story 4', []],
  ['toy story 5', []],
  ['a bugs life', []],
  ['monsters inc', []],
  ['monsters university', []],
  ['finding nemo', []],
  ['finding dory', []],
  ['the incredibles', []],
  ['incredibles 2', []],
  ['cars', ['2006']],
  ['cars 2', []],
  ['cars 3', []],
  ['ratatouille', []],
  ['wall e', []],
  ['walle', []],
  ['up', ['2009']],
  ['brave', ['2012']],
  ['inside out', ['2015']],
  ['inside out 2', []],
  ['the good dinosaur', []],
  ['coco', ['2017']],
  ['onward', ['2020']],
  ['soul', ['2020']],
  ['luca', ['2021']],
  ['turning red', []],
  ['lightyear', ['2022']],
  ['elemental', ['2023']],
  ['elio', ['2025']],
  ['win or lose', []],
  ['dream productions', []],
])

const MARVEL_STUDIOS_TITLES = new Map([
  ['iron man', ['2008']],
  ['iron man 2', []],
  ['iron man 3', []],
  ['the incredible hulk', ['2008']],
  ['thor', ['2011']],
  ['thor the dark world', []],
  ['thor ragnarok', []],
  ['thor love and thunder', []],
  ['captain america the first avenger', []],
  ['captain america the winter soldier', []],
  ['captain america civil war', []],
  ['captain america brave new world', []],
  ['the avengers', ['2012']],
  ['avengers age of ultron', []],
  ['avengers infinity war', []],
  ['avengers endgame', []],
  ['guardians of the galaxy', []],
  ['guardians of the galaxy vol 2', []],
  ['guardians of the galaxy vol 3', []],
  ['ant man', []],
  ['ant man and the wasp', []],
  ['ant man and the wasp quantumania', []],
  ['doctor strange', ['2016']],
  ['doctor strange in the multiverse of madness', []],
  ['spider man homecoming', []],
  ['spider man far from home', []],
  ['spider man no way home', []],
  ['black panther', ['2018']],
  ['black panther wakanda forever', []],
  ['captain marvel', []],
  ['the marvels', []],
  ['black widow', ['2021']],
  ['shang chi and the legend of the ten rings', []],
  ['eternals', ['2021']],
  ['deadpool and wolverine', []],
  ['thunderbolts', ['2025']],
  ['the fantastic four first steps', []],
  ['wandavision', []],
  ['the falcon and the winter soldier', []],
  ['loki', ['2021']],
  ['what if', ['2021']],
  ['hawkeye', ['2021']],
  ['moon knight', []],
  ['ms marvel', []],
  ['she hulk attorney at law', []],
  ['secret invasion', []],
  ['agatha all along', []],
  ['daredevil born again', []],
  ['werewolf by night', []],
  ['i am groot', []],
  ['x men 97', []],
])

const DC_STUDIOS_TITLES = new Map([
  ['batman', ['1989']],
  ['batman returns', []],
  ['batman forever', []],
  ['batman and robin', []],
  ['batman begins', []],
  ['the dark knight', []],
  ['the dark knight rises', []],
  ['the batman', ['2022']],
  ['batman v superman dawn of justice', []],
  ['man of steel', ['2013']],
  ['superman', ['1978', '2025']],
  ['superman ii', []],
  ['superman returns', []],
  ['justice league', ['2017']],
  ['zack snyders justice league', []],
  ['wonder woman', ['2017']],
  ['wonder woman 1984', []],
  ['aquaman', ['2018']],
  ['aquaman and the lost kingdom', []],
  ['shazam', ['2019']],
  ['shazam fury of the gods', []],
  ['suicide squad', ['2016']],
  ['the suicide squad', ['2021']],
  ['birds of prey', ['2020']],
  ['black adam', ['2022']],
  ['the flash', ['2023', '2014']],
  ['blue beetle', ['2023']],
  ['joker', ['2019']],
  ['joker folie a deux', []],
  ['green lantern', ['2011']],
  ['constantine', ['2005']],
  ['watchmen', ['2009', '2019']],
  ['v for vendetta', []],
  ['peacemaker', ['2022']],
  ['creature commandos', []],
  ['the penguin', ['2024']],
  ['the lego batman movie', []],
  ['teen titans go to the movies', []],
  ['dc league of super pets', []],
])

function matchesStudioTitleMap(titleMap, normTitle, releaseYear, hasStudioCue) {
  if (!titleMap.has(normTitle)) return false
  const allowedYears = titleMap.get(normTitle)
  if (!allowedYears || allowedYears.length === 0) return true
  if (hasStudioCue) return true
  if (!releaseYear) return true
  return allowedYears.includes(String(releaseYear))
}

function detectStudioCategories(item, genresLower, textBlob) {
  const studios = []
  const normTitle = normalizeStudioTitle(item.title)
  const year = String(item.releaseYear || '').trim()

  const isPixarCue =
    textBlob.includes('pixar') ||
    genresLower.includes('animation') ||
    genresLower.includes('family')
  if (
    textBlob.includes('pixar') ||
    matchesStudioTitleMap(PIXAR_TITLES, normTitle, year, isPixarCue)
  ) {
    studios.push('Pixar')
  }

  const isMarvelCue = containsAny(textBlob, [
    'marvel studios',
    'marvel cinematic universe',
    'mcu',
    'tony stark',
    'steve rogers',
    'wakanda',
    'thanos',
    'infinity stones',
    'asgard',
    'wandavision',
    'agatha all along',
    'moon knight',
    'ms. marvel',
    'she-hulk',
  ])
  if (isMarvelCue || matchesStudioTitleMap(MARVEL_STUDIOS_TITLES, normTitle, year, isMarvelCue)) {
    studios.push('Marvel Studios')
  }

  const isDcCue = containsAny(textBlob, [
    'dc studios',
    'dc films',
    'dc entertainment',
    'dc comics',
    'dceu',
    'justice league',
    'gotham',
    'bruce wayne',
    'clark kent',
    'metropolis',
    'arkham',
    'krypton',
    'peacemaker',
    'arthur fleck',
    'barry allen',
  ])
  if (isDcCue || matchesStudioTitleMap(DC_STUDIOS_TITLES, normTitle, year, isDcCue)) {
    studios.push('DC Studios')
  }

  return studios
}

const GAME_STUDIO_RULES = [
  {
    name: 'Rockstar Games',
    developers: ['rockstar'],
    titles: ['grand theft auto', 'gta', 'red dead', 'bully', 'l a noire', 'la noire', 'max payne 3'],
  },
  {
    name: 'FromSoftware',
    developers: ['fromsoftware', 'from software'],
    titles: ['elden ring', 'dark souls', 'sekiro', 'bloodborne', 'demon s souls', 'demons souls', 'armored core'],
  },
  {
    name: 'CD Projekt Red',
    developers: ['cd projekt'],
    titles: ['the witcher', 'cyberpunk 2077', 'thronebreaker'],
  },
  {
    name: 'Naughty Dog',
    developers: ['naughty dog'],
    titles: ['the last of us', 'uncharted'],
  },
  {
    name: 'Santa Monica Studio',
    developers: ['santa monica'],
    titles: ['god of war'],
  },
  {
    name: 'Insomniac Games',
    developers: ['insomniac'],
    titles: ['marvel s spider man', 'marvels spider man', 'spider man miles morales', 'ratchet and clank'],
  },
  {
    name: 'Sucker Punch',
    developers: ['sucker punch'],
    titles: ['ghost of tsushima', 'ghost of yotei', 'infamous'],
  },
  {
    name: 'Valve',
    developers: ['valve'],
    titles: ['half life', 'portal 2', 'portal', 'left 4 dead', 'counter strike', 'dota 2'],
  },
  {
    name: 'Bethesda',
    developers: ['bethesda', 'id software', 'arkane'],
    titles: ['skyrim', 'oblivion', 'morrowind', 'starfield', 'fallout 3', 'fallout 4', 'doom eternal', 'doom', 'dishonored'],
  },
  {
    name: 'Obsidian',
    developers: ['obsidian'],
    titles: ['fallout new vegas', 'the outer worlds', 'pillars of eternity', 'pentiment'],
  },
  {
    name: 'Capcom',
    developers: ['capcom'],
    titles: ['resident evil', 'monster hunter', 'devil may cry', 'street fighter', 'dragon s dogma', 'dragons dogma'],
  },
  {
    name: 'Larian Studios',
    developers: ['larian'],
    titles: ['baldur s gate 3', 'baldurs gate 3', 'divinity original sin'],
  },
  {
    name: 'Supergiant Games',
    developers: ['supergiant'],
    titles: ['hades', 'hades ii', 'bastion', 'transistor', 'pyre'],
  },
  {
    name: 'Team Cherry',
    developers: ['team cherry'],
    titles: ['hollow knight'],
  },
  {
    name: 'Remedy Entertainment',
    developers: ['remedy'],
    titles: ['alan wake', 'control', 'quantum break'],
  },
  {
    name: 'Atlus',
    developers: ['atlus'],
    titles: ['persona 5', 'persona 4', 'persona 3', 'metaphor refantazio', 'shin megami tensei'],
  },
  {
    name: 'Square Enix',
    developers: ['square enix', 'platinumgames'],
    titles: ['nier automata', 'final fantasy'],
  },
  {
    name: 'BioWare',
    developers: ['bioware'],
    titles: ['mass effect', 'dragon age'],
  },
  {
    name: 'Kojima Productions',
    developers: ['kojima'],
    titles: ['death stranding', 'metal gear solid'],
  },
  {
    name: 'Xbox / Halo Studios',
    developers: ['343 industries', 'bungie', 'halo studios'],
    titles: ['halo infinite', 'halo the master chief collection', 'halo reach', 'halo'],
  },
  {
    name: 'Nintendo',
    developers: ['nintendo'],
    titles: ['the legend of zelda', 'super mario', 'metroid', 'mario kart'],
  },
  {
    name: 'Game Science',
    developers: ['game science'],
    titles: ['black myth wukong'],
  },
  {
    name: 'Hazelight',
    developers: ['hazelight'],
    titles: ['it takes two', 'a way out', 'split fiction'],
  },
  {
    name: 'ZA/UM',
    developers: ['za/um', 'zaum'],
    titles: ['disco elysium'],
  },
  {
    name: 'Mobius Digital',
    developers: ['mobius digital'],
    titles: ['outer wilds'],
  },
  {
    name: 'Studio MDHR',
    developers: ['mdhr'],
    titles: ['cuphead'],
  },
  {
    name: 'ConcernedApe',
    developers: ['concernedape'],
    titles: ['stardew valley'],
  },
  {
    name: 'Unknown Worlds',
    developers: ['unknown worlds'],
    titles: ['subnautica'],
  },
]

const GAME_FRANCHISE_RULES = [
  { name: 'Grand Theft Auto (GTA)', keywords: ['grand theft auto', 'gta v', 'gta iv', 'gta 5', 'gta 4', 'gta san andreas', 'gta vice city', 'gta iii'] },
  { name: 'Red Dead', keywords: ['red dead'] },
  { name: 'The Witcher', keywords: ['the witcher', 'witcher 3', 'witcher 2'] },
  { name: 'Soulsborne', keywords: ['dark souls', 'demon s souls', 'demons souls', 'bloodborne', 'sekiro', 'elden ring'] },
  { name: 'God of War', keywords: ['god of war'] },
  { name: 'The Last of Us', keywords: ['the last of us'] },
  { name: 'Resident Evil', keywords: ['resident evil', 'biohazard'] },
  { name: 'Halo', keywords: ['halo infinite', 'halo reach', 'halo the master chief', 'halo 2', 'halo 3', 'halo 4', 'halo combat evolved'] },
  { name: 'Half-Life & Portal', keywords: ['half life', 'portal 2', 'portal'] },
  { name: 'Fallout', keywords: ['fallout'] },
  { name: 'The Elder Scrolls', keywords: ['elder scrolls', 'skyrim', 'oblivion', 'morrowind'] },
  { name: 'Mass Effect', keywords: ['mass effect'] },
  { name: 'Metal Gear', keywords: ['metal gear'] },
  { name: "Marvel's Spider-Man", keywords: ['spider man remastered', 'miles morales', 'spider man 2'] },
  { name: 'Horizon', keywords: ['horizon zero dawn', 'horizon forbidden west'] },
  { name: 'BioShock', keywords: ['bioshock'] },
  { name: 'Persona', keywords: ['persona 3', 'persona 4', 'persona 5'] },
  { name: 'Cyberpunk', keywords: ['cyberpunk 2077'] },
  { name: 'DOOM', keywords: ['doom eternal', 'doom 2016', 'doom the dark ages'] },
  { name: 'Final Fantasy', keywords: ['final fantasy'] },
  { name: 'Hades', keywords: ['hades ii', 'hades'] },
  { name: 'Alan Wake & Control', keywords: ['alan wake', 'control'] },
  { name: 'Uncharted', keywords: ['uncharted'] },
  { name: "Assassin's Creed", keywords: ['assassin s creed', 'assassins creed'] },
  { name: 'The Legend of Zelda', keywords: ['legend of zelda'] },
]

const CINEMA_FRANCHISE_RULES = [
  {
    name: 'MCU (Marvel)',
    titles: MARVEL_STUDIOS_TITLES,
    keywords: ['marvel cinematic universe', 'mcu', 'avengers', 'iron man', 'captain america', 'guardians of the galaxy', 'black panther', 'doctor strange', 'ant man', 'wandavision', 'shang chi'],
  },
  {
    name: 'DC / Batman & Superman',
    titles: DC_STUDIOS_TITLES,
    keywords: ['dc studios', 'dc films', 'dceu', 'dark knight', 'batman', 'superman', 'justice league', 'wonder woman', 'aquaman', 'joker', 'peacemaker', 'the penguin'],
  },
  {
    name: 'Spider-Man',
    keywords: ['spider man', 'spider verse'],
  },
  {
    name: 'Star Wars',
    keywords: ['star wars', 'mandalorian', 'andor', 'obi wan kenobi', 'ahsoka', 'rogue one'],
  },
  {
    name: 'The Lord of the Rings',
    keywords: ['lord of the rings', 'the hobbit', 'rings of power'],
  },
  {
    name: 'John Wick',
    keywords: ['john wick', 'ballerina'],
  },
  {
    name: 'Dune',
    keywords: ['dune', 'fremen', 'arrakis'],
  },
  {
    name: 'James Bond',
    keywords: ['james bond', 'casino royale', 'skyfall', 'no time to die', 'goldeneye'],
  },
  {
    name: 'Mission: Impossible',
    keywords: ['mission impossible'],
  },
  {
    name: 'The Matrix',
    keywords: ['the matrix'],
  },
  {
    name: 'Harry Potter',
    keywords: ['harry potter', 'fantastic beasts'],
  },
  {
    name: 'Fast & Furious',
    keywords: ['fast and furious', 'fast five', 'furious 7', 'tokyo drift'],
  },
  {
    name: 'Jurassic Park',
    keywords: ['jurassic park', 'jurassic world'],
  },
  {
    name: 'Mad Max',
    keywords: ['mad max', 'furiosa'],
  },
  {
    name: 'Toy Story',
    keywords: ['toy story', 'lightyear'],
  },
  {
    name: 'Inside Out',
    keywords: ['inside out'],
  },
  {
    name: 'Baahubali',
    keywords: ['baahubali'],
  },
  {
    name: 'LCU (Lokesh Universe)',
    keywords: ['kaithi', 'vikram', 'lokesh cinematic'],
  },
  {
    name: 'K.G.F',
    keywords: ['k g f', 'kgf'],
  },
  {
    name: 'Pushpa',
    keywords: ['pushpa'],
  },
  {
    name: 'Drishyam',
    keywords: ['drishyam'],
  },
]

const ALL_GAME_STUDIOS_SET = new Set(GAME_STUDIO_RULES.map((r) => r.name))
const ALL_FRANCHISES_SET = new Set([
  ...GAME_FRANCHISE_RULES.map((r) => r.name),
  ...CINEMA_FRANCHISE_RULES.map((r) => r.name),
])

export function isFranchiseCategory(categoryName) {
  return ALL_FRANCHISES_SET.has(categoryName)
}

export function isAnyStudioCategory(categoryName) {
  return STUDIO_SET.has(categoryName) || ALL_GAME_STUDIOS_SET.has(categoryName)
}

function hasWordPhrase(haystack, phrase) {
  if (!haystack || !phrase) return false
  return (
    haystack === phrase ||
    haystack.startsWith(`${phrase} `) ||
    haystack.endsWith(` ${phrase}`) ||
    haystack.includes(` ${phrase} `)
  )
}

function detectGameStudios(item, normTitle) {
  const devsLower = (item.cast || []).map((c) => String(c).toLowerCase()).join(' ')
  const customLower = (item.customTags || []).map((t) => String(t).toLowerCase()).join(' ')
  const matches = []
  for (const rule of GAME_STUDIO_RULES) {
    const devMatch = rule.developers.some((d) => devsLower.includes(d) || customLower.includes(d))
    const titleMatch = rule.titles.some((t) =>
      t === 'control' || t === 'portal'
        ? normTitle === t || normTitle.startsWith(`${t} `)
        : hasWordPhrase(normTitle, t)
    )
    if (devMatch || titleMatch) {
      matches.push(rule.name)
    }
  }
  return matches
}

function detectGameFranchises(item, normTitle) {
  const customLower = (item.customTags || []).map((t) => String(t).toLowerCase()).join(' ')
  const matches = []
  for (const rule of GAME_FRANCHISE_RULES) {
    if (
      rule.keywords.some(
        (kw) =>
          (kw === 'control' || kw === 'portal' || kw === 'hades'
            ? normTitle === kw || normTitle.startsWith(`${kw} `)
            : hasWordPhrase(normTitle, kw)) || customLower.includes(kw)
      )
    ) {
      matches.push(rule.name)
    }
  }
  return matches
}

function detectCinemaFranchises(item, normTitle, textBlob) {
  const year = String(item.releaseYear || '').trim()
  const matches = []
  for (const rule of CINEMA_FRANCHISE_RULES) {
    if (rule.titles && matchesStudioTitleMap(rule.titles, normTitle, year, false)) {
      matches.push(rule.name)
      continue
    }
    if (
      rule.keywords.some((kw) => {
        if (kw === 'dune') {
          return normTitle === 'dune' || normTitle.startsWith('dune ') || textBlob.includes('arrakis')
        }
        if (kw === 'kaithi' || kw === 'vikram') {
          return (
            (normTitle === 'kaithi' && (!year || year === '2019')) ||
            (normTitle === 'vikram' && (!year || year === '2022'))
          )
        }
        return normTitle === kw || normTitle.startsWith(`${kw} `) || normTitle.includes(kw) || textBlob.includes(kw)
      })
    ) {
      matches.push(rule.name)
    }
  }
  return matches
}

function containsAny(haystack, terms) {
  return terms.some((term) => haystack.includes(term))
}

function deriveGameCategories(item, genresLower, textBlob) {
  const detected = new Set()
  const normTitle = normalizeStudioTitle(item.title)

  for (const rule of GAME_CATEGORY_RULES) {
    const genreMatch = rule.genres.some((g) => genresLower.some((ig) => ig.includes(g)))
    const keywordMatch = containsAny(textBlob, rule.keywords)
    if (genreMatch || keywordMatch) {
      detected.add(rule.name)
    }
  }
  if (detected.size === 0) {
    detected.add(item.genres?.[0] || 'Action & Adventure')
  }

  for (const studio of detectGameStudios(item, normTitle)) {
    detected.add(studio)
  }
  for (const franchise of detectGameFranchises(item, normTitle)) {
    detected.add(franchise)
  }

  return cacheAndReturn(Array.from(detected))
}

const facetsCache = new WeakMap()
const categoriesCache = new WeakMap()

function getLanguagesCacheKey(preferredLanguages) {
  if (!Array.isArray(preferredLanguages) || preferredLanguages.length === 0) return ''
  return preferredLanguages.join(',')
}

export function deriveItemFacets(item, preferredLanguages = []) {
  const langKey = getLanguagesCacheKey(preferredLanguages)
  let byLang = facetsCache.get(item)
  if (byLang && byLang.has(langKey)) {
    return byLang.get(langKey)
  }

  const genresLower = (item.genres || []).map((g) => g.toLowerCase())
  const normTitle = normalizeStudioTitle(item.title)
  const textBlob = [
    item.title,
    item.overview,
    item.memoryNote,
    ...(item.genres || []),
    ...(item.customTags || []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

  if (item.mediaType === 'game') {
    const genres = []
    for (const rule of GAME_CATEGORY_RULES) {
      const genreMatch = rule.genres.some((g) => genresLower.some((ig) => ig.includes(g)))
      const keywordMatch = containsAny(textBlob, rule.keywords)
      if (genreMatch || keywordMatch) {
        genres.push(rule.name)
      }
    }
    if (genres.length === 0) {
      genres.push(item.genres?.[0] || 'Action & Adventure')
    }
    const result = {
      industries: [],
      genres,
      studios: detectGameStudios(item, normTitle),
      franchises: detectGameFranchises(item, normTitle),
      isAnime: false,
    }
    if (!byLang) {
      byLang = new Map()
      facetsCache.set(item, byLang)
    }
    byLang.set(langKey, result)
    return result
  }

  const isAnime =
    item.source === 'anilist' ||
    genresLower.includes('anime') ||
    (item.customTags || []).some((t) => t.toLowerCase() === 'anime')

  if (isAnime) {
    const result = {
      industries: [],
      genres: ['Anime'],
      studios: [],
      franchises: [],
      isAnime: true,
    }
    if (!byLang) {
      byLang = new Map()
      facetsCache.set(item, byLang)
    }
    byLang.set(langKey, result)
    return result
  }

  const industry = getIndustryForLanguage(item.originalLanguage)
  const preferredIndustrySet = new Set(
    (preferredLanguages || []).map((code) => getIndustryForLanguage(code)).filter(Boolean)
  )
  const industries = industry ? [industry] : []

  const genresSet = new Set()
  if (genresLower.includes('animation')) genresSet.add('Animation')

  const hasComedy = genresLower.some((g) => g.includes('comedy')) || textBlob.includes('comedy')
  if (hasComedy) {
    let matchedComedyVariant = false
    for (const variant of COMEDY_VARIANTS) {
      if (
        containsAny(textBlob, variant.keywords) ||
        (variant.name === 'Romantic Comedy' && genresLower.includes('romance')) ||
        (variant.name === 'Action Comedy' && genresLower.includes('action'))
      ) {
        genresSet.add(variant.name)
        matchedComedyVariant = true
      }
    }
    if (!matchedComedyVariant) genresSet.add('Comedy')
  }

  for (const rule of SUBGENRE_RULES) {
    const genreMatch = rule.genres.some((g) => genresLower.some((ig) => ig.includes(g)))
    const keywordMatch = containsAny(textBlob, rule.keywords)
    if (genreMatch || keywordMatch) genresSet.add(rule.name)
  }

  const hasSciFi = genresLower.some((g) => g.includes('sci-fi') || g.includes('science fiction'))
  const hasSpecificSciFi =
    genresSet.has('Cyberpunk & Dystopian') ||
    genresSet.has('Space & First Contact') ||
    genresSet.has('Time & Mind-Bender')
  if (hasSciFi && !hasSpecificSciFi) genresSet.add('Sci-Fi')

  if (genresLower.includes('thriller') && !genresSet.has('Psychological Thriller') && !genresSet.has('Crime & Heist')) {
    genresSet.add('Thriller')
  }

  const studios = detectStudioCategories(item, genresLower, textBlob)
  const franchises = detectCinemaFranchises(item, normTitle, textBlob)

  if (genresSet.size === 0 && industries.length === 0 && studios.length === 0 && franchises.length === 0) {
    if (item.genres?.length > 0) genresSet.add(item.genres[0])
    else genresSet.add('Uncategorized')
  }

  // Keep preferred industries first when ordering
  industries.sort((a, b) => (preferredIndustrySet.has(b) ? 1 : 0) - (preferredIndustrySet.has(a) ? 1 : 0))

  const result = {
    industries,
    genres: Array.from(genresSet),
    studios,
    franchises,
    isAnime: false,
  }
  if (!byLang) {
    byLang = new Map()
    facetsCache.set(item, byLang)
  }
  byLang.set(langKey, result)
  return result
}

export function sortItemsByOrder(items, sortOrder = 'added') {
  const list = [...items]
  if (sortOrder === 'newest' || sortOrder === 'oldest') {
    const dir = sortOrder === 'newest' ? -1 : 1
    return list.sort((a, b) => {
      const ya = parseInt(a.releaseYear, 10)
      const yb = parseInt(b.releaseYear, 10)
      const validA = !Number.isNaN(ya) && ya > 0
      const validB = !Number.isNaN(yb) && yb > 0
      if (validA && validB && ya !== yb) return (ya - yb) * dir
      if (validA !== validB) return validA ? -1 : 1
      return (b.addedAt || 0) - (a.addedAt || 0)
    })
  }
  return list.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))
}

export function deriveItemCategories(item, preferredLanguages = []) {
  const langKey = getLanguagesCacheKey(preferredLanguages)
  let byLang = categoriesCache.get(item)
  if (byLang && byLang.has(langKey)) {
    return byLang.get(langKey)
  }

  const cacheAndReturn = (result) => {
    if (!byLang) {
      byLang = new Map()
      categoriesCache.set(item, byLang)
    }
    byLang.set(langKey, result)
    return result
  }

  const genresLower = (item.genres || []).map((g) => g.toLowerCase())
  const textBlob = [
    item.title,
    item.overview,
    item.memoryNote,
    ...(item.genres || []),
    ...(item.customTags || []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

  if (item.mediaType === 'game') {
    return cacheAndReturn(deriveGameCategories(item, genresLower, textBlob))
  }

  const isAnime =
    item.source === 'anilist' ||
    genresLower.includes('anime') ||
    (item.customTags || []).some((t) => t.toLowerCase() === 'anime')

  if (isAnime) {
    return cacheAndReturn(['Anime'])
  }

  const detected = new Set()
  const industry = getIndustryForLanguage(item.originalLanguage)
  const preferredIndustrySet = new Set(
    (preferredLanguages || []).map((code) => getIndustryForLanguage(code)).filter(Boolean)
  )

  if (industry && preferredIndustrySet.has(industry)) {
    detected.add(industry)
  }

  if (genresLower.includes('animation')) {
    detected.add('Animation')
  }

  const hasComedy = genresLower.some((g) => g.includes('comedy')) || textBlob.includes('comedy')
  if (hasComedy) {
    let matchedComedyVariant = false
    for (const variant of COMEDY_VARIANTS) {
      if (
        containsAny(textBlob, variant.keywords) ||
        (variant.name === 'Romantic Comedy' && genresLower.includes('romance')) ||
        (variant.name === 'Action Comedy' && genresLower.includes('action'))
      ) {
        detected.add(variant.name)
        matchedComedyVariant = true
      }
    }
    if (!matchedComedyVariant) {
      detected.add('Comedy')
    }
  }

  for (const rule of SUBGENRE_RULES) {
    const genreMatch = rule.genres.some((g) => genresLower.some((ig) => ig.includes(g)))
    const keywordMatch = containsAny(textBlob, rule.keywords)
    if (genreMatch || keywordMatch) {
      detected.add(rule.name)
    }
  }

  const hasSciFi =
    genresLower.some((g) => g.includes('sci-fi') || g.includes('science fiction'))
  const hasSpecificSciFi =
    detected.has('Cyberpunk & Dystopian') ||
    detected.has('Space & First Contact') ||
    detected.has('Time & Mind-Bender')
  if (hasSciFi && !hasSpecificSciFi) {
    detected.add('Sci-Fi')
  }

  if (genresLower.includes('thriller') && !detected.has('Psychological Thriller') && !detected.has('Crime & Heist')) {
    detected.add('Thriller')
  }

  if (industry && !detected.has(industry)) {
    detected.add(industry)
  }

  for (const studio of detectStudioCategories(item, genresLower, textBlob)) {
    detected.add(studio)
  }
  for (const franchise of detectCinemaFranchises(item, normalizeStudioTitle(item.title), textBlob)) {
    detected.add(franchise)
  }

  if (detected.size === 0) {
    if (item.genres?.length > 0) {
      detected.add(item.genres[0])
    } else {
      detected.add('Uncategorized')
    }
  }

  return cacheAndReturn(Array.from(detected))
}

export function buildCategoryGroups(items, preferredLanguages = [], sortOrder = 'added') {
  const map = new Map()
  const preferredOrder = new Map()

  ;(preferredLanguages || []).forEach((code) => {
    const industry = getIndustryForLanguage(normalizeLanguageCode(code))
    if (industry && !preferredOrder.has(industry)) {
      preferredOrder.set(industry, preferredOrder.size)
    }
  })

  items.forEach((item) => {
    const categories = deriveItemCategories(item, preferredLanguages)
    categories.forEach((category) => {
      if (!map.has(category)) map.set(category, [])
      map.get(category).push(item)
    })
  })

  return Array.from(map.entries())
    .map(([name, groupItems]) => ({
      name,
      isIndustry: isIndustryCategory(name),
      isStudio: isAnyStudioCategory(name),
      isFranchise: isFranchiseCategory(name),
      isPreferredIndustry: preferredOrder.has(name),
      items: sortItemsByOrder(groupItems, sortOrder),
    }))
    .sort((a, b) => {
      if (a.isIndustry !== b.isIndustry) return a.isIndustry ? -1 : 1
      if (a.isIndustry && b.isIndustry) {
        if (a.isPreferredIndustry !== b.isPreferredIndustry) {
          return a.isPreferredIndustry ? -1 : 1
        }
        if (a.isPreferredIndustry && b.isPreferredIndustry) {
          return preferredOrder.get(a.name) - preferredOrder.get(b.name)
        }
      }
      if (a.isStudio !== b.isStudio) return a.isStudio ? -1 : 1
      if (a.isStudio && b.isStudio) {
        const idxA = STUDIO_CATEGORIES.indexOf(a.name)
        const idxB = STUDIO_CATEGORIES.indexOf(b.name)
        if (idxA !== -1 && idxB !== -1) return idxA - idxB
      }
      if (a.isFranchise !== b.isFranchise) return a.isFranchise ? -1 : 1
      if (b.items.length !== a.items.length) return b.items.length - a.items.length
      return a.name.localeCompare(b.name)
    })
}
