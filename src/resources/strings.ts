export const strings = {
  app: {
    overline: "AniList tracker",
    defaultSnackbar: "Search AniList and add anime to track"
  },
  tabs: {
    today: "Today",
    airing: "Airing",
    search: "Search",
    tracker: "Tracker",
    library: "Library",
    sources: "Sources"
  },
  placeholders: {
    trackedFilter: "Filter your tracked anime",
    internetSearch: "Search anime or series on AniList",
    progressInput: "0"
  },
  metrics: {
    watching: "Watching",
    liked: "Liked",
    newEpisodes: "New Episodes"
  },
  sections: {
    continueWatching: "Continue watching",
    trackedAiringToday: "Tracked airing today",
    internetResults: "Internet results",
    episodeTracker: "Episode tracker",
    playlists: "Playlists",
    legalLaunchers: "Legal launchers",
    videoSources: "Video sources",
    yourTrackedAirings: "Your tracked airings",
    allAiringToday: "All anime airing today"
  },
  actions: {
    add: "Add",
    added: "Added",
    addToWatching: "Add to watching",
    set: "Set",
    on: "On",
    enable: "Enable",
    open: "Open",
    refresh: "Refresh",
    refreshing: "Refreshing",
    refreshAll: "Refresh all",
    searchInternet: "Search internet",
    searching: "Searching",
    trending: "Trending",
    new: "New",
    manage: "Manage",
    watched: "Watched",
    episodeWatched: "Episode watched",
    showEpisodeDetails: "Show episode details",
    hideEpisodes: "Hide episodes",
    retryEpisodes: "Retry episodes",
    loadSchedule: "Load schedule",
    searchAnime: "Search anime",
    loadTrending: "Load trending",
    enableAlerts: "Enable alerts",
    alertsOn: "Alerts on"
  },
  jobs: {
    dailyUpdateTitle: "Daily update job",
    appOpenRefresh: "Runs once per day when the app opens",
    todayAlertsTitle: "Today episode alerts",
    noTrackedAiringToday: "No tracked anime airing today",
    loadingSchedule: "Loading AniList schedule...",
    todayAiredTitle: "Today's aired anime"
  },
  library: {
    watchingQueue: "Watching queue",
    likedAnime: "Liked anime",
    subbedDownloads: "Subbed downloads",
    localSourceReady: "Local source ready"
  },
  sources: {
    localFiles: "Local files",
    localFilesDetail: "Phone storage, subtitles, resume progress",
    googleDrive: "Google Drive",
    googleDriveDetail: "User-owned cloud videos",
    dropbox: "Dropbox",
    dropboxDetail: "Connect later through official API",
    personalServer: "Personal server",
    personalServerDetail: "Private URL library and subtitles",
    legalPlaybackNote: "Playback is for files you own or services you connect legally."
  },
  providers: {
    crunchyroll: "Crunchyroll",
    netflix: "Netflix",
    primeVideo: "Prime Video"
  },
  emptyStates: {
    noTrackedAnimeTitle: "No tracked anime yet",
    noTrackedAnimeMessage:
      "Search AniList, add a series, and progress tracking starts here.",
    noResultsTitle: "No results loaded",
    noResultsMessage: "Search a title, or load trending anime from AniList.",
    nothingToTrackTitle: "Nothing to track",
    nothingToTrackMessage: "Add anime from Search to start tracking watched episodes.",
    noTrackedAiringTitle: "No tracked anime airing today",
    noTrackedAiringMessage:
      "This page still shows all AniList airings below. Add one to your tracker to get alerts.",
    noScheduleTitle: "No schedule loaded",
    noScheduleMessage: "Fetch today's legal metadata from AniList."
  },
  details: {
    setWatchedEpisode: "Set watched episode",
    loadingEpisodes: "Loading episode details...",
    episodeEmpty:
      "Episode titles were not returned yet. This can happen when the saved anime needs a MAL/Jikan id or Jikan has no rows for it.",
    noAirDate: "No air date",
    filler: "Filler",
    recap: "Recap",
    score: "Score",
    updated: (value: string) => `Updated ${value}`
  },
  defaults: {
    animeFormat: "ANIME",
    unknownStatus: "UNKNOWN",
    untitledAnime: "Untitled anime",
    fallbackError: "Something went wrong"
  },
  schedule: {
    episode: "Episode",
    aired: "Aired",
    airs: "Airs",
    add: "Add",
    tracked: "Tracked",
    availableToMarkWatched: "Available to mark watched",
    notificationReady: "Notification ready"
  },
  messages: {
    loadedTrending: "Loaded trending anime from AniList",
    searchResultsFound: (count: number) => `Found ${count} AniList result(s)`,
    loadedAiring: (count: number) => `Loaded ${count} anime airing today`,
    scheduledToday: (count: number) => `${count} scheduled episode(s) today`,
    trackedToday: (count: number) => `${count} tracked episode(s) today`,
    lastRefresh: (value: string) => `Last refresh: ${value}`,
    watchingSeries: (count: number) => `${count} series`,
    likedSaved: (count: number) => `${count} saved`,
    openingProvider: (provider: string) => `Opening ${provider}`,
    alreadyTracked: "Already in your tracker",
    addedToWatching: (title: string) => `${title} added to Watching`,
    removedFromTracker: "Removed from tracker",
    refreshBeforeEpisodes: "Refresh this anime first to get episode details",
    episodeDetailsUnavailable: "Episode details are not available for this anime yet",
    episodeDetailsLoaded: (count: number) => `Loaded ${count} episode detail(s)`,
    episodeDetailsAlreadyLoaded: "Episode details already loaded",
    trackedAnimeRefreshed: "Tracked anime refreshed from AniList",
    dailyRefreshCompleted: "Daily tracker refresh completed",
    addAnimeBeforeRefresh: "Add anime from Search before refreshing",
    couldNotSaveTracker: "Could not save tracker locally",
    progressUpdated: "Episode progress updated",
    progressReduced: "Episode progress reduced",
    watchedCountUpdated: "Watched episode count updated",
    caughtUp: "You are caught up",
    libraryStatusChanged: "Library status changed",
    sourceSettingUpdated: "Video source setting updated",
    openedAnime: (title: string) => `${title} opened`,
    playlistCreationNext: "Playlist creation comes next",
    providerManagementNext: "Provider management comes next",
    likedPlaylistSelected: "Liked anime playlist selected",
    sourceSetupNext: "Source setup screen comes next",
    notificationsInAppEnabled: "In-app airing notifications enabled",
    notificationsEnabled: "Airing notifications enabled",
    notificationsBlocked: "Browser notifications are blocked for this site",
    notificationsNotGranted: "Notification permission not granted",
    notificationCount: (count: number) =>
      `${count} tracked episode notification(s) today`,
    noTrackedAlertsHint:
      "Add releasing anime to your tracker and today's episode alerts will show here.",
    watchedAired: (watched: number, aired: number) => `Watched ${watched} / Aired ${aired}`,
    progressLine: (watched: number, aired: number, total: number | null) =>
      `Watched ${watched} / Aired ${aired}${total ? ` / Total ${total}` : ""}`,
    airedLine: (aired: number, total: number | null) =>
      `Aired ${aired}${total ? ` / Total ${total}` : ""}`,
    currentAiredMeta: (total: number | null) =>
      `Current aired episodes from AniList${total ? ` / planned total ${total}` : ""}`,
    nextEpisodeAirs: (episode: number, date: string) => `Episode ${episode} airs ${date}`,
    airingEpisodeLine: (episode: number, statusLabel: string, time: string) =>
      `Episode ${episode} / ${statusLabel} ${time}`,
    episodeMeta: (
      aired: string,
      filler: boolean,
      recap: boolean,
      score: number | null
    ) =>
      `${aired}${filler ? " / Filler" : ""}${recap ? " / Recap" : ""}${
        score ? ` / Score ${score}` : ""
      }`,
    seasonComplete: "Season complete",
    noAiringDateListed: "No airing date listed"
  },
  apiErrors: {
    anilistRequestFailed: "AniList request failed",
    anilistAiringRequestFailed: "AniList airing request failed",
    jikanEpisodesFailed: "Could not load episode list from Jikan"
  }
};
