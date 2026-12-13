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
      'missing',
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
      'empire',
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
      'family',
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

function containsAny(haystack, terms) {
  return terms.some((term) => haystack.includes(term))
}

function deriveGameCategories(item, genresLower, textBlob) {
  const detected = new Set()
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
  return Array.from(detected)
}

export function deriveItemCategories(item) {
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
    return deriveGameCategories(item, genresLower, textBlob)
  }

  const isAnime =
    item.source === 'anilist' ||
    genresLower.includes('anime') ||
    (item.customTags || []).some((t) => t.toLowerCase() === 'anime')

  if (isAnime) {
    return ['Anime']
  }

  const detected = new Set()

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
  } else {
    for (const variant of COMEDY_VARIANTS) {
      if (containsAny(textBlob, variant.keywords)) {
        detected.add(variant.name)
      }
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

  if (detected.size === 0) {
    if (item.genres?.length > 0) {
      detected.add(item.genres[0])
    } else {
      detected.add('Uncategorized')
    }
  }

  return Array.from(detected)
}

export function buildCategoryGroups(items) {
  const map = new Map()

  items.forEach((item) => {
    const categories = deriveItemCategories(item)
    categories.forEach((category) => {
      if (!map.has(category)) map.set(category, [])
      map.get(category).push(item)
    })
  })

  return Array.from(map.entries())
    .map(([name, groupItems]) => ({
      name,
      items: [...groupItems].sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0)),
    }))
    .sort((a, b) => {
      if (b.items.length !== a.items.length) return b.items.length - a.items.length
      return a.name.localeCompare(b.name)
    })
}
