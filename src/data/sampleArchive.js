const now = Date.now()
const day = 86400000

const RAW_SAMPLES = [
  {
    id: 'sample-movie-br2049',
    source: 'sample',
    externalId: 335984,
    mediaType: 'movie',
    title: 'Blade Runner 2049',
    releaseYear: '2017',
    certification: 'R',
    runtimeDisplay: '2h 44m',
    genres: ['Sci-Fi', 'Drama', 'Mystery'],
    overview:
      "Thirty years after the events of the first film, a new blade runner, LAPD Officer K, unearths a long-buried secret that has the potential to plunge what's left of society into chaos.",
    tmdbRating: 7.6,
    ratingTier: 'perfect',
    cast: ['Ryan Gosling', 'Harrison Ford', 'Ana de Armas', 'Sylvia Hoeks'],
    posterUrl:
      'https://m.media-amazon.com/images/M/MV5BNzA1Njg4NzYxOV5BMl5BanBnXkFtZTgwODk5NjU3MzI@._V1_.jpg',
    backdropCardUrl:
      'https://m.media-amazon.com/images/M/MV5BNzA1Njg4NzYxOV5BMl5BanBnXkFtZTgwODk5NjU3MzI@._V1_.jpg',
    backdropHeroUrl:
      'https://m.media-amazon.com/images/M/MV5BNzA1Njg4NzYxOV5BMl5BanBnXkFtZTgwODk5NjU3MzI@._V1_.jpg',
    memoryNote:
      '"All the best memories are hers." Roger Deakins’ orange Las Vegas haze and the rain-soaked Joi billboard remain peak cinema.',
    customTags: ['Neo-Noir', 'IMAX', 'Cinematography'],
    dateWatched: '2026-11-28',
    addedAt: now - 1 * day,
    isPinnedHero: true,
    isFavorite: true,
  },
  {
    id: 'sample-tv-severance',
    source: 'sample',
    externalId: 95396,
    mediaType: 'tv',
    title: 'Severance',
    releaseYear: '2022',
    certification: 'TV-MA',
    runtimeDisplay: '2 Seasons',
    genres: ['Mystery', 'Sci-Fi', 'Thriller'],
    overview:
      'Mark leads a team of office workers whose memories have been surgically divided between their work and personal lives.',
    tmdbRating: 8.4,
    ratingTier: 'perfect',
    cast: ['Adam Scott', 'Britt Lower', 'Zach Cherry', 'John Turturro'],
    posterUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/548/1371406.jpg',
    backdropCardUrl:
      'https://static.tvmaze.com/uploads/images/original_untouched/548/1371407.jpg',
    backdropHeroUrl:
      'https://static.tvmaze.com/uploads/images/original_untouched/548/1371407.jpg',
    memoryNote: 'The Season 1 finale ("She\'s alive!") is pure tension without a wasted frame.',
    customTags: ['Mind-Bending', 'Prestige TV'],
    dateWatched: '2026-11-24',
    addedAt: now - 2 * day,
    isPinnedHero: false,
    isFavorite: true,
  },
  {
    id: 'sample-movie-parasite',
    source: 'sample',
    externalId: 496243,
    mediaType: 'movie',
    title: 'Parasite',
    releaseYear: '2019',
    certification: 'R',
    runtimeDisplay: '2h 12m',
    genres: ['Thriller', 'Drama', 'Comedy'],
    overview:
      "All unemployed, Ki-taek's family takes peculiar interest in the wealthy and glamorous Parks for their livelihood until they get entangled in an unexpected incident.",
    tmdbRating: 8.5,
    ratingTier: 'perfect',
    cast: ['Song Kang-ho', 'Lee Sun-kyun', 'Cho Yeo-jeong', 'Choi Woo-shik'],
    posterUrl:
      'https://m.media-amazon.com/images/M/MV5BYjk1Y2U4MjQtY2ZiNS00OWQyLWI3MmYtZWUwNmRjYWRiNWNhXkEyXkFqcGc@._V1_.jpg',
    backdropCardUrl:
      'https://m.media-amazon.com/images/M/MV5BYjk1Y2U4MjQtY2ZiNS00OWQyLWI3MmYtZWUwNmRjYWRiNWNhXkEyXkFqcGc@._V1_.jpg',
    backdropHeroUrl:
      'https://m.media-amazon.com/images/M/MV5BYjk1Y2U4MjQtY2ZiNS00OWQyLWI3MmYtZWUwNmRjYWRiNWNhXkEyXkFqcGc@._V1_.jpg',
    memoryNote: 'The basement door reveal mid-film flips the entire genre overnight.',
    customTags: ['Rewatchable', 'Social Satire'],
    dateWatched: '2026-11-18',
    addedAt: now - 3 * day,
    isPinnedHero: false,
    isFavorite: true,
  },
  {
    id: 'sample-movie-dune2',
    source: 'sample',
    externalId: 693134,
    mediaType: 'movie',
    title: 'Dune: Part Two',
    releaseYear: '2024',
    certification: 'PG-13',
    runtimeDisplay: '2h 46m',
    genres: ['Sci-Fi', 'Adventure', 'Drama'],
    overview:
      'Follow the mythic journey of Paul Atreides as he unites with Chani and the Fremen while on a warpath of revenge against the conspirators who destroyed his family.',
    tmdbRating: 8.2,
    ratingTier: 'go_for_it',
    cast: ['Timothée Chalamet', 'Zendaya', 'Rebecca Ferguson', 'Javier Bardem'],
    posterUrl:
      'https://m.media-amazon.com/images/M/MV5BNTc0YmQxMjEtODI5MC00NjFiLTlkMWUtOGQ5NjFmYWUyZGJhXkEyXkFqcGc@._V1_.jpg',
    backdropCardUrl:
      'https://m.media-amazon.com/images/M/MV5BNTc0YmQxMjEtODI5MC00NjFiLTlkMWUtOGQ5NjFmYWUyZGJhXkEyXkFqcGc@._V1_.jpg',
    backdropHeroUrl:
      'https://m.media-amazon.com/images/M/MV5BNTc0YmQxMjEtODI5MC00NjFiLTlkMWUtOGQ5NjFmYWUyZGJhXkEyXkFqcGc@._V1_.jpg',
    memoryNote: 'The infrared Giedi Prime arena sequence shook the theater seats.',
    customTags: ['Epic Scale', 'Sound Design'],
    dateWatched: '2026-11-10',
    addedAt: now - 4 * day,
    isPinnedHero: false,
    isFavorite: true,
  },
  {
    id: 'sample-tv-andor',
    source: 'sample',
    externalId: 83867,
    mediaType: 'tv',
    title: 'Andor',
    releaseYear: '2022',
    certification: 'TV-14',
    runtimeDisplay: '2 Seasons',
    genres: ['Sci-Fi', 'Action', 'Drama'],
    overview:
      'In an era filled with danger, deception and intrigue, Cassian Andor discovers the difference he can make in the struggle against the Galactic Empire.',
    tmdbRating: 8.3,
    ratingTier: 'go_for_it',
    cast: ['Diego Luna', 'Stellan Skarsgård', 'Genevieve O’Reilly', 'Andy Serkis'],
    posterUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/410/1025595.jpg',
    backdropCardUrl:
      'https://static.tvmaze.com/uploads/images/original_untouched/412/1030743.jpg',
    backdropHeroUrl:
      'https://static.tvmaze.com/uploads/images/original_untouched/412/1030743.jpg',
    memoryNote: 'Narkina 5 prison break — "One way out!"',
    customTags: ['Slow Burn', 'Monologues'],
    dateWatched: '2026-11-04',
    addedAt: now - 5 * day,
    isPinnedHero: false,
    isFavorite: false,
  },
  {
    id: 'sample-movie-arrival',
    source: 'sample',
    externalId: 329865,
    mediaType: 'movie',
    title: 'Arrival',
    releaseYear: '2016',
    certification: 'PG-13',
    runtimeDisplay: '1h 56m',
    genres: ['Sci-Fi', 'Drama', 'Mystery'],
    overview:
      'Taking place after alien crafts land around the globe, an expert linguist is recruited by the military to determine whether they come in peace or are a threat.',
    tmdbRating: 7.6,
    ratingTier: 'go_for_it',
    cast: ['Amy Adams', 'Jeremy Renner', 'Forest Whitaker'],
    posterUrl:
      'https://m.media-amazon.com/images/M/MV5BMTExMzU0ODcxNDheQTJeQWpwZ15BbWU4MDE1OTI4MzAy._V1_.jpg',
    backdropCardUrl:
      'https://m.media-amazon.com/images/M/MV5BMTExMzU0ODcxNDheQTJeQWpwZ15BbWU4MDE1OTI4MzAy._V1_.jpg',
    backdropHeroUrl:
      'https://m.media-amazon.com/images/M/MV5BMTExMzU0ODcxNDheQTJeQWpwZ15BbWU4MDE1OTI4MzAy._V1_.jpg',
    memoryNote: 'Max Richter’s "On the Nature of Daylight" hits harder on every rewatch.',
    customTags: ['Emotional', 'First Contact'],
    dateWatched: '2026-10-27',
    addedAt: now - 6 * day,
    isPinnedHero: false,
    isFavorite: false,
  },
  {
    id: 'sample-movie-rednotice',
    source: 'sample',
    externalId: 512195,
    mediaType: 'movie',
    title: 'Red Notice',
    releaseYear: '2021',
    certification: 'PG-13',
    runtimeDisplay: '1h 58m',
    genres: ['Action', 'Comedy', 'Crime'],
    overview:
      'An Interpol-issued Red Notice is a global alert to hunt and capture the world’s most wanted art thief.',
    tmdbRating: 6.8,
    ratingTier: 'timepass',
    cast: ['Dwayne Johnson', 'Ryan Reynolds', 'Gal Gadot'],
    posterUrl:
      'https://m.media-amazon.com/images/M/MV5BOGNjNGQ3MmItYTM5NS00NjBiLWI0ZTItZDE5ZjQyNjg3ODBjXkEyXkFqcGc@._V1_.jpg',
    backdropCardUrl:
      'https://m.media-amazon.com/images/M/MV5BOGNjNGQ3MmItYTM5NS00NjBiLWI0ZTItZDE5ZjQyNjg3ODBjXkEyXkFqcGc@._V1_.jpg',
    backdropHeroUrl:
      'https://m.media-amazon.com/images/M/MV5BOGNjNGQ3MmItYTM5NS00NjBiLWI0ZTItZDE5ZjQyNjg3ODBjXkEyXkFqcGc@._V1_.jpg',
    memoryNote: 'Easy weekend popcorn watch with zero brainpower needed.',
    customTags: ['Popcorn', 'Heist'],
    dateWatched: '2026-10-18',
    addedAt: now - 7 * day,
    isPinnedHero: false,
    isFavorite: false,
  },
  {
    id: 'sample-movie-madameweb',
    source: 'sample',
    externalId: 634492,
    mediaType: 'movie',
    title: 'Madame Web',
    releaseYear: '2024',
    certification: 'PG-13',
    runtimeDisplay: '1h 56m',
    genres: ['Action', 'Sci-Fi'],
    overview:
      'Forced to confront revelations about her past, paramedic Cassandra Webb forges a relationship with three young women destined for powerful futures.',
    tmdbRating: 5.4,
    ratingTier: 'skip',
    cast: ['Dakota Johnson', 'Sydney Sweeney', 'Isabela Merced'],
    posterUrl:
      'https://m.media-amazon.com/images/M/MV5BODViOTZiOTQtOTc4ZC00ZjUxLWEzMjItY2ExMmNlNDliNjE4XkEyXkFqcGc@._V1_.jpg',
    backdropCardUrl:
      'https://m.media-amazon.com/images/M/MV5BODViOTZiOTQtOTc4ZC00ZjUxLWEzMjItY2ExMmNlNDliNjE4XkEyXkFqcGc@._V1_.jpg',
    backdropHeroUrl:
      'https://m.media-amazon.com/images/M/MV5BODViOTZiOTQtOTc4ZC00ZjUxLWEzMjItY2ExMmNlNDliNjE4XkEyXkFqcGc@._V1_.jpg',
    memoryNote: 'Saved in the vault strictly as a reminder not to rewatch.',
    customTags: ['Hard Pass'],
    dateWatched: '2026-10-05',
    addedAt: now - 8 * day,
    isPinnedHero: false,
    isFavorite: false,
  },
]

export function createSampleArchive() {
  return RAW_SAMPLES.map((item) => ({ ...item }))
}

const RAW_SAMPLE_GAMES = [
  {
    id: 'sample-game-eldenring',
    source: 'sample',
    externalId: 1245620,
    mediaType: 'game',
    title: 'Elden Ring',
    releaseYear: '2022',
    certification: 'M',
    runtimeDisplay: '115h',
    platforms: ['PC', 'PS5', 'Xbox Series X|S'],
    genres: ['Action RPG', 'Soulslike', 'Open World'],
    overview:
      'Rise, Tarnished, and be guided by grace to brandish the power of the Elden Ring and become an Elden Lord in the Lands Between.',
    ratingTier: 'perfect',
    cast: ['FromSoftware'],
    posterUrl:
      'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1245620/library_600x900_2x.jpg',
    backdropCardUrl:
      'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1245620/header.jpg',
    backdropHeroUrl:
      'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1245620/library_hero.jpg',
    memoryNote: 'First elevator descent into Siofra River felt unreal.',
    customTags: ['Soulslike', 'Masterpiece'],
    dateWatched: '2026-11-20',
    addedAt: now - 1 * day,
    isPinnedHero: true,
    isFavorite: true,
  },
  {
    id: 'sample-game-cyberpunk',
    source: 'sample',
    externalId: 1091500,
    mediaType: 'game',
    title: 'Cyberpunk 2077',
    releaseYear: '2020',
    certification: 'M',
    runtimeDisplay: '78h',
    platforms: ['PC', 'PS5', 'Xbox Series X|S'],
    genres: ['RPG', 'Sci-Fi', 'Open World'],
    overview:
      'An open-world, action-adventure RPG set in the megalopolis of Night City, where you play as a cyberpunk mercenary wrapped up in a do-or-die fight for survival.',
    ratingTier: 'perfect',
    cast: ['CD PROJEKT RED'],
    posterUrl:
      'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1091500/library_600x900_2x.jpg',
    backdropCardUrl:
      'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1091500/header.jpg',
    backdropHeroUrl:
      'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1091500/library_hero.jpg',
    memoryNote: 'Phantom Liberty + Dogtown atmospheric storytelling is top tier.',
    customTags: ['Cyberpunk', 'First-Person'],
    dateWatched: '2026-11-12',
    addedAt: now - 2 * day,
    isPinnedHero: false,
    isFavorite: true,
  },
  {
    id: 'sample-game-rdr2',
    source: 'sample',
    externalId: 1174180,
    mediaType: 'game',
    title: 'Red Dead Redemption 2',
    releaseYear: '2018',
    certification: 'M',
    runtimeDisplay: '92h',
    platforms: ['PC', 'PS4', 'Xbox One'],
    genres: ['Action', 'Adventure', 'Open World'],
    overview:
      'Arthur Morgan and the Van der Linde gang are outlaws on the run across America’s unforgiving heartland as the era of the Wild West comes to an end.',
    ratingTier: 'perfect',
    cast: ['Rockstar Games'],
    posterUrl:
      'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1174180/library_600x900_2x.jpg',
    backdropCardUrl:
      'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1174180/header.jpg',
    backdropHeroUrl:
      'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1174180/library_hero.jpg',
    memoryNote: 'Arthur’s final ride with "That’s the Way It Is" still hits hard.',
    customTags: ['Story-Driven', 'Western'],
    dateWatched: '2026-11-01',
    addedAt: now - 3 * day,
    isPinnedHero: false,
    isFavorite: true,
  },
  {
    id: 'sample-game-gow',
    source: 'sample',
    externalId: 1593500,
    mediaType: 'game',
    title: 'God of War',
    releaseYear: '2018',
    certification: 'M',
    runtimeDisplay: '38h',
    platforms: ['PC', 'PS5', 'PS4'],
    genres: ['Action', 'Adventure'],
    overview:
      'His vengeance against the Gods of Olympus years behind him, Kratos now lives as a man in the realm of Norse Gods and monsters.',
    ratingTier: 'go_for_it',
    cast: ['Santa Monica Studio'],
    posterUrl:
      'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1593500/library_600x900_2x.jpg',
    backdropCardUrl:
      'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1593500/header.jpg',
    backdropHeroUrl:
      'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1593500/library_hero.jpg',
    memoryNote: 'One-shot camera + Leviathan Axe recall never gets old.',
    customTags: ['Mythology', 'Combat'],
    dateWatched: '2026-10-22',
    addedAt: now - 4 * day,
    isPinnedHero: false,
    isFavorite: true,
  },
  {
    id: 'sample-game-tsushima',
    source: 'sample',
    externalId: 2215430,
    mediaType: 'game',
    title: 'Ghost of Tsushima',
    releaseYear: '2020',
    certification: 'M',
    runtimeDisplay: '45h',
    platforms: ['PS5', 'PC', 'PS4'],
    genres: ['Action', 'Adventure', 'Open World'],
    overview:
      'Forge a new path and wage an unconventional war for the freedom of Tsushima in this open-world samurai action adventure.',
    ratingTier: 'go_for_it',
    cast: ['Sucker Punch Productions'],
    posterUrl:
      'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2215430/library_600x900_2x.jpg',
    backdropCardUrl:
      'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2215430/header.jpg',
    backdropHeroUrl:
      'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2215430/library_hero.jpg',
    memoryNote: 'Guiding wind HUDless exploration set a new standard.',
    customTags: ['Samurai', 'Visuals'],
    dateWatched: '2026-10-14',
    addedAt: now - 5 * day,
    isPinnedHero: false,
    isFavorite: false,
  },
  {
    id: 'sample-game-hollowknight',
    source: 'sample',
    externalId: 367520,
    mediaType: 'game',
    title: 'Hollow Knight',
    releaseYear: '2017',
    certification: 'E10+',
    runtimeDisplay: '34h',
    platforms: ['PC', 'PS4', 'Xbox One', 'Switch'],
    genres: ['Indie', 'Metroidvania', 'Action'],
    overview:
      'Forge your own path in Hollow Knight! An epic action adventure through a vast ruined kingdom of insects and heroes.',
    ratingTier: 'perfect',
    cast: ['Team Cherry'],
    posterUrl:
      'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/367520/library_600x900_2x.jpg',
    backdropCardUrl:
      'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/367520/header.jpg',
    backdropHeroUrl:
      'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/367520/library_hero.jpg',
    memoryNote: 'City of Tears soundtrack + Mantis Lords duel.',
    customTags: ['Metroidvania', 'Indie'],
    dateWatched: '2026-10-03',
    addedAt: now - 6 * day,
    isPinnedHero: false,
    isFavorite: true,
  },
]

export function createSampleGamesArchive() {
  return RAW_SAMPLE_GAMES.map((item) => ({ ...item }))
}
