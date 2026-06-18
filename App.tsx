import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import {
  Image,
  Linking,
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";

import { isDailyRefreshDue } from "./src/jobs/trackerRefreshJob";
import { strings } from "./src/resources/strings";
import {
  getAiringAnime,
  getAnimeByIds,
  getTrendingAnime,
  searchAnime
} from "./src/services/anilist";
import { getAnimeEpisodes } from "./src/services/jikan";
import { AiringScheduleItem, AnimeEpisode, AnimeSearchResult } from "./src/types/anime";

type TabKey = "today" | "airing" | "search" | "tracker" | "library" | "sources";
type AppNotificationPermission = "default" | "denied" | "granted";
type AppNotificationOptions = { body?: string; icon?: string | null; tag?: string };
type AppNotificationConstructor = {
  permission: AppNotificationPermission;
  requestPermission: () => Promise<AppNotificationPermission>;
  new (title: string, options?: AppNotificationOptions): unknown;
};

type TrackingStatus = "Watching" | "Planned" | "Liked";

type Anime = {
  id: number;
  anilistId: number;
  malId: number | null;
  title: string;
  description: string | null;
  format: string;
  apiStatus: string;
  episodes: number | null;
  availableEpisodes: number;
  nextEpisode: string;
  progress: number;
  score: number | null;
  genres: string[];
  coverImage: string | null;
  bannerImage: string | null;
  status: TrackingStatus;
  lastUpdatedAt: string;
};

type Source = {
  id: string;
  label: string;
  detail: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  enabled: boolean;
};

const TRACKED_ANIME_KEY = "animeTracker.trackedAnime";
const LAST_REFRESH_KEY = "animeTracker.lastRefreshAt";
const NOTIFIED_AIRING_KEY = "animeTracker.notifiedAiringIds";

const initialSourceOptions: Source[] = [
  {
    id: "local",
    label: strings.sources.localFiles,
    detail: strings.sources.localFilesDetail,
    icon: "file-video-outline",
    enabled: true
  },
  {
    id: "drive",
    label: strings.sources.googleDrive,
    detail: strings.sources.googleDriveDetail,
    icon: "google-drive",
    enabled: false
  },
  {
    id: "dropbox",
    label: strings.sources.dropbox,
    detail: strings.sources.dropboxDetail,
    icon: "dropbox",
    enabled: false
  },
  {
    id: "server",
    label: strings.sources.personalServer,
    detail: strings.sources.personalServerDetail,
    icon: "server-network",
    enabled: false
  }
];

const providers = [
  { label: strings.providers.crunchyroll, url: "https://www.crunchyroll.com/" },
  { label: strings.providers.netflix, url: "https://www.netflix.com/search?q=anime" },
  { label: strings.providers.primeVideo, url: "https://www.primevideo.com/" }
];

const tabTitles: Record<TabKey, string> = {
  today: strings.tabs.today,
  airing: strings.tabs.airing,
  search: strings.tabs.search,
  tracker: strings.tabs.tracker,
  library: strings.tabs.library,
  sources: strings.tabs.sources
};

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>("today");
  const [localQuery, setLocalQuery] = useState("");
  const [internetQuery, setInternetQuery] = useState("");
  const [animeList, setAnimeList] = useState<Anime[]>([]);
  const [sources, setSources] = useState<Source[]>(initialSourceOptions);
  const [searchResults, setSearchResults] = useState<AnimeSearchResult[]>([]);
  const [todayAiring, setTodayAiring] = useState<AiringScheduleItem[]>([]);
  const [episodesByAnimeId, setEpisodesByAnimeId] = useState<Record<number, AnimeEpisode[]>>({});
  const [selectedAnimeId, setSelectedAnimeId] = useState<number | null>(null);
  const [lastRefreshAt, setLastRefreshAt] = useState<string | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingAiring, setIsLoadingAiring] = useState(false);
  const [loadingEpisodeAnimeId, setLoadingEpisodeAnimeId] = useState<number | null>(null);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [snackbar, setSnackbar] = useState(strings.app.defaultSnackbar);

  const selectedAnime = useMemo(
    () => animeList.find((anime) => anime.id === selectedAnimeId) ?? null,
    [animeList, selectedAnimeId]
  );

  const watchingCount = animeList.filter((anime) => anime.status === "Watching").length;
  const likedCount = animeList.filter((anime) => anime.status === "Liked").length;
  const dueCount = animeList.filter((anime) => anime.availableEpisodes > anime.progress).length;
  const trackedTodayAiring = useMemo(() => {
    const trackedIds = new Set(animeList.map((anime) => anime.anilistId));

    return todayAiring.filter((item) => trackedIds.has(item.media.id));
  }, [animeList, todayAiring]);

  const visibleAnime = useMemo(() => {
    const normalized = localQuery.trim().toLowerCase();

    if (!normalized) {
      return animeList;
    }

    return animeList.filter((anime) =>
      anime.title.toLowerCase().includes(normalized)
    );
  }, [animeList, localQuery]);

  useEffect(() => {
    let cancelled = false;

    async function hydrateApp() {
      try {
        const [storedAnime, storedRefreshAt] = await Promise.all([
          AsyncStorage.getItem(TRACKED_ANIME_KEY),
          AsyncStorage.getItem(LAST_REFRESH_KEY)
        ]);

        const parsedAnime = storedAnime ? (JSON.parse(storedAnime) as Anime[]) : [];
        const normalizedAnime = parsedAnime.map(normalizeStoredAnime);

        if (cancelled) {
          return;
        }

        setAnimeList(normalizedAnime);
        setLastRefreshAt(storedRefreshAt);
        setIsHydrated(true);
        loadTodayAiring();

        if (normalizedAnime.length && isDailyRefreshDue(storedRefreshAt)) {
          refreshTrackedAnime(normalizedAnime, false);
        } else {
          loadTrendingAnime();
        }
      } catch (error) {
        setIsHydrated(true);
        setSnackbar(getErrorMessage(error));
        loadTrendingAnime();
      }
    }

    hydrateApp();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isHydrated) {
      return;
    }

    AsyncStorage.setItem(TRACKED_ANIME_KEY, JSON.stringify(animeList)).catch(() => {
      setSnackbar(strings.messages.couldNotSaveTracker);
    });
  }, [animeList, isHydrated]);

  useEffect(() => {
    const intervalId = setInterval(() => {
      if (animeList.length && isDailyRefreshDue(lastRefreshAt) && !isRefreshing) {
        refreshTrackedAnime(animeList, false);
      }
    }, 60 * 60 * 1000);

    return () => clearInterval(intervalId);
  }, [animeList, isRefreshing, lastRefreshAt]);

  useEffect(() => {
    if (!notificationsEnabled || !trackedTodayAiring.length) {
      return;
    }

    notifyTrackedTodayAiring(trackedTodayAiring);
  }, [notificationsEnabled, trackedTodayAiring]);

  async function loadTrendingAnime() {
    setIsSearching(true);

    try {
      const results = await getTrendingAnime(1, 12);
      setSearchResults(results);
      setSnackbar(strings.messages.loadedTrending);
    } catch (error) {
      setSnackbar(getErrorMessage(error));
    } finally {
      setIsSearching(false);
    }
  }

  async function runInternetSearch() {
    const query = internetQuery.trim();

    setIsSearching(true);

    try {
      const results = query ? await searchAnime(query, 1, 12) : await getTrendingAnime(1, 12);
      setSearchResults(results);
      setSnackbar(
        query ? strings.messages.searchResultsFound(results.length) : strings.messages.loadedTrending
      );
    } catch (error) {
      setSnackbar(getErrorMessage(error));
    } finally {
      setIsSearching(false);
    }
  }

  async function loadTodayAiring() {
    const { start, end } = getLocalDayUnixRange();

    setIsLoadingAiring(true);

    try {
      const results = await getAiringAnime(start, end, 1, 50);
      setTodayAiring(results);
      setSnackbar(strings.messages.loadedAiring(results.length));
    } catch (error) {
      setSnackbar(getErrorMessage(error));
    } finally {
      setIsLoadingAiring(false);
    }
  }

  async function enableTodayNotifications() {
    const WebNotification = getWebNotification();

    if (!WebNotification) {
      setNotificationsEnabled(true);
      setSnackbar(strings.messages.notificationsInAppEnabled);
      return;
    }

    if (WebNotification.permission === "granted") {
      setNotificationsEnabled(true);
      setSnackbar(strings.messages.notificationsEnabled);
      return;
    }

    if (WebNotification.permission === "denied") {
      setSnackbar(strings.messages.notificationsBlocked);
      return;
    }

    const permission = await WebNotification.requestPermission();
    const enabled = permission === "granted";

    setNotificationsEnabled(enabled);
    setSnackbar(
      enabled ? strings.messages.notificationsEnabled : strings.messages.notificationsNotGranted
    );
  }

  async function notifyTrackedTodayAiring(items: AiringScheduleItem[]) {
    const notifiedKeys = await getNotifiedAiringKeys();
    const WebNotification = getWebNotification();
    const nextNotifiedKeys = new Set(notifiedKeys);
    let notificationCount = 0;

    items.forEach((item) => {
      const notificationKey = getAiringNotificationKey(item);

      if (nextNotifiedKeys.has(notificationKey)) {
        return;
      }

      notificationCount += 1;
      nextNotifiedKeys.add(notificationKey);

      if (WebNotification?.permission === "granted") {
        new WebNotification(`${item.media.title} aired today`, {
          body: `Episode ${item.episode} at ${formatClockTime(item.airingAt)}`,
          icon: item.media.coverImage,
          tag: notificationKey
        });
      }
    });

    if (notificationCount) {
      await AsyncStorage.setItem(
        NOTIFIED_AIRING_KEY,
        JSON.stringify(Array.from(nextNotifiedKeys))
      );
      setSnackbar(strings.messages.notificationCount(notificationCount));
    }
  }

  async function refreshTrackedAnime(
    targetAnime = animeList,
    manualRefresh = true
  ) {
    if (!targetAnime.length) {
      setSnackbar(strings.messages.addAnimeBeforeRefresh);
      return;
    }

    setIsRefreshing(true);

    try {
      const currentDetails = await getAnimeByIds(
        targetAnime.map((anime) => anime.anilistId)
      );
      const currentDetailsById = new Map(
        currentDetails.map((anime) => [anime.id, anime])
      );
      const refreshedAnime = targetAnime.map((anime) => {
        const freshDetails = currentDetailsById.get(anime.anilistId);

        return freshDetails ? mergeTrackedAnime(anime, freshDetails) : anime;
      });
      const refreshedAt = new Date().toISOString();

      setAnimeList(refreshedAnime);
      setLastRefreshAt(refreshedAt);
      await AsyncStorage.setItem(LAST_REFRESH_KEY, refreshedAt);
      setSnackbar(
        manualRefresh
          ? strings.messages.trackedAnimeRefreshed
          : strings.messages.dailyRefreshCompleted
      );
    } catch (error) {
      setSnackbar(getErrorMessage(error));
    } finally {
      setIsRefreshing(false);
    }
  }

  function updateAnime(id: number, update: (anime: Anime) => Anime) {
    setAnimeList((currentAnime) =>
      currentAnime.map((anime) => (anime.id === id ? update(anime) : anime))
    );
  }

  function incrementProgress(id: number) {
    let didUpdate = false;

    updateAnime(id, (anime) => {
      if (anime.progress >= anime.availableEpisodes) {
        return anime;
      }

      didUpdate = true;
      return {
        ...anime,
        progress: anime.progress + 1,
        status: anime.status === "Planned" ? "Watching" : anime.status
      };
    });
    setSnackbar(didUpdate ? strings.messages.progressUpdated : strings.messages.caughtUp);
  }

  function decrementProgress(id: number) {
    updateAnime(id, (anime) => ({
      ...anime,
      progress: Math.max(anime.progress - 1, 0)
    }));
    setSnackbar(strings.messages.progressReduced);
  }

  function setWatchedProgress(id: number, nextProgress: number) {
    updateAnime(id, (anime) => ({
      ...anime,
      progress: clampProgress(nextProgress, anime.availableEpisodes),
      status: anime.status === "Planned" && nextProgress > 0 ? "Watching" : anime.status
    }));
    setSnackbar(strings.messages.watchedCountUpdated);
  }

  function toggleLiked(id: number) {
    updateAnime(id, (anime) => ({
      ...anime,
      status: anime.status === "Liked" ? "Watching" : "Liked"
    }));
    setSnackbar(strings.messages.libraryStatusChanged);
  }

  function addToTracker(result: AnimeSearchResult) {
    if (animeList.some((anime) => anime.anilistId === result.id)) {
      setSnackbar(strings.messages.alreadyTracked);
      return;
    }

    setAnimeList((currentAnime) => [toTrackedAnime(result), ...currentAnime]);
    setSnackbar(strings.messages.addedToWatching(result.title));
    setActiveTab("tracker");
  }

  function removeFromTracker(id: number) {
    setAnimeList((currentAnime) => currentAnime.filter((anime) => anime.id !== id));
    setEpisodesByAnimeId((currentEpisodes) => {
      const nextEpisodes = { ...currentEpisodes };
      delete nextEpisodes[id];

      return nextEpisodes;
    });
    setSelectedAnimeId(null);
    setSnackbar(strings.messages.removedFromTracker);
  }

  async function loadEpisodeDetails(anime: Anime) {
    if (episodesByAnimeId[anime.id]?.length) {
      setSnackbar(strings.messages.episodeDetailsAlreadyLoaded);
      return;
    }

    setLoadingEpisodeAnimeId(anime.id);

    try {
      let animeForEpisodes = anime;

      if (!animeForEpisodes.malId) {
        const [freshDetails] = await getAnimeByIds([anime.anilistId]);

        if (freshDetails) {
          animeForEpisodes = mergeTrackedAnime(anime, freshDetails);
          setAnimeList((currentAnime) =>
            currentAnime.map((currentItem) =>
              currentItem.id === anime.id ? animeForEpisodes : currentItem
            )
          );
        }
      }

      if (!animeForEpisodes.malId) {
        setSnackbar(strings.messages.episodeDetailsUnavailable);
        return;
      }

      const episodes = await getAnimeEpisodes(animeForEpisodes.malId);
      setEpisodesByAnimeId((currentEpisodes) => ({
        ...currentEpisodes,
        [anime.id]: episodes
      }));
      setSnackbar(strings.messages.episodeDetailsLoaded(episodes.length));
    } catch (error) {
      setSnackbar(getErrorMessage(error));
    } finally {
      setLoadingEpisodeAnimeId(null);
    }
  }

  function toggleSource(id: string) {
    setSources((currentSources) =>
      currentSources.map((source) =>
        source.id === id ? { ...source, enabled: !source.enabled } : source
      )
    );
    setSnackbar(strings.messages.sourceSettingUpdated);
  }

  function openAnime(anime: Anime) {
    setSelectedAnimeId(anime.id);
    setSnackbar(strings.messages.openedAnime(anime.title));
  }

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor={colors.surface} />
      <View style={styles.appBar}>
        <View>
          <Text style={styles.overline}>{strings.app.overline}</Text>
          <Text style={styles.title}>{tabTitles[activeTab]}</Text>
        </View>
        <Pressable
          style={styles.iconButton}
          android_ripple={ripple}
          onPress={() => refreshTrackedAnime(animeList, true)}
        >
          <Ionicons
            name={isRefreshing ? "sync" : "refresh"}
            size={22}
            color={colors.text}
          />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {activeTab === "today" && (
          <>
            <View style={styles.searchBox}>
              <Ionicons name="search" size={20} color={colors.muted} />
              <TextInput
                value={localQuery}
                onChangeText={setLocalQuery}
                placeholder={strings.placeholders.trackedFilter}
                placeholderTextColor={colors.muted}
                style={styles.searchInput}
              />
            </View>

            <View style={styles.summaryGrid}>
              <MetricCard
                label={strings.metrics.watching}
                value={String(watchingCount)}
                icon="play-circle-outline"
                onPress={() => setActiveTab("tracker")}
              />
              <MetricCard
                label={strings.metrics.liked}
                value={String(likedCount)}
                icon="heart-outline"
                onPress={() => setActiveTab("library")}
              />
              <MetricCard
                label={strings.metrics.newEpisodes}
                value={String(trackedTodayAiring.length || dueCount)}
                icon="calendar-outline"
                onPress={() => setActiveTab("airing")}
              />
            </View>

            <View style={styles.jobPanel}>
              <View>
                <Text style={styles.jobTitle}>{strings.jobs.dailyUpdateTitle}</Text>
                <Text style={styles.meta}>
                  {lastRefreshAt
                    ? strings.messages.lastRefresh(formatDateTime(lastRefreshAt))
                    : strings.jobs.appOpenRefresh}
                </Text>
              </View>
              <Pressable
                style={styles.smallPrimaryButton}
                android_ripple={ripple}
                onPress={() => refreshTrackedAnime(animeList, true)}
              >
                <Ionicons name="refresh" size={16} color={colors.onAccent} />
                <Text style={styles.smallPrimaryText}>
                  {isRefreshing ? strings.actions.refreshing : strings.actions.refresh}
                </Text>
              </Pressable>
            </View>

            <View style={styles.jobPanel}>
              <View style={styles.jobInfo}>
                <Text style={styles.jobTitle}>{strings.jobs.todayAlertsTitle}</Text>
                <Text style={styles.meta}>
                  {trackedTodayAiring.length
                    ? strings.messages.trackedToday(trackedTodayAiring.length)
                    : strings.jobs.noTrackedAiringToday}
                </Text>
              </View>
              <Pressable
                style={styles.smallPrimaryButton}
                android_ripple={ripple}
                onPress={enableTodayNotifications}
              >
                <Ionicons
                  name={notificationsEnabled ? "notifications" : "notifications-outline"}
                  size={16}
                  color={colors.onAccent}
                />
                <Text style={styles.smallPrimaryText}>
                  {notificationsEnabled ? strings.actions.on : strings.actions.enable}
                </Text>
              </Pressable>
            </View>

            <SectionHeader
              title={strings.sections.trackedAiringToday}
              action={strings.actions.open}
              onPress={() => setActiveTab("airing")}
            />
            {trackedTodayAiring.length ? (
              trackedTodayAiring.slice(0, 3).map((item) => (
                <AiringScheduleCard
                  key={item.id}
                  item={item}
                  isTracked
                  onPress={() => setActiveTab("airing")}
                />
              ))
            ) : (
              <Text style={styles.meta}>
                {strings.messages.noTrackedAlertsHint}
              </Text>
            )}

            <SectionHeader
              title={strings.sections.continueWatching}
              action={strings.actions.add}
              onPress={() => setActiveTab("search")}
            />
            {visibleAnime.length ? (
              visibleAnime.map((anime) => (
                <AnimeRow
                  key={anime.id}
                  anime={anime}
                  onPress={() => openAnime(anime)}
                />
              ))
            ) : (
              <EmptyState
                title={strings.emptyStates.noTrackedAnimeTitle}
                message={strings.emptyStates.noTrackedAnimeMessage}
                action={strings.actions.searchAnime}
                onPress={() => setActiveTab("search")}
              />
            )}
          </>
        )}

        {activeTab === "airing" && (
          <>
            <View style={styles.jobPanel}>
              <View style={styles.jobInfo}>
                <Text style={styles.jobTitle}>{strings.jobs.todayAiredTitle}</Text>
                <Text style={styles.meta}>
                  {isLoadingAiring
                    ? strings.jobs.loadingSchedule
                    : strings.messages.scheduledToday(todayAiring.length)}
                </Text>
              </View>
              <Pressable
                style={styles.smallPrimaryButton}
                android_ripple={ripple}
                onPress={loadTodayAiring}
              >
                <Ionicons name="refresh" size={16} color={colors.onAccent} />
                <Text style={styles.smallPrimaryText}>{strings.actions.refresh}</Text>
              </Pressable>
            </View>

            <SectionHeader
              title={strings.sections.yourTrackedAirings}
              action={
                notificationsEnabled ? strings.actions.alertsOn : strings.actions.enableAlerts
              }
              onPress={enableTodayNotifications}
            />
            {trackedTodayAiring.length ? (
              trackedTodayAiring.map((item) => (
                <AiringScheduleCard
                  key={item.id}
                  item={item}
                  isTracked
                  onPress={() => {
                    const trackedAnime = animeList.find(
                      (anime) => anime.anilistId === item.media.id
                    );

                    if (trackedAnime) {
                      openAnime(trackedAnime);
                    }
                  }}
                />
              ))
            ) : (
              <EmptyState
                title={strings.emptyStates.noTrackedAiringTitle}
                message={strings.emptyStates.noTrackedAiringMessage}
                action={strings.actions.searchAnime}
                onPress={() => setActiveTab("search")}
              />
            )}

            <SectionHeader
              title={strings.sections.allAiringToday}
              action={strings.actions.refresh}
              onPress={loadTodayAiring}
            />
            {todayAiring.length ? (
              todayAiring.map((item) => (
                <AiringScheduleCard
                  key={item.id}
                  item={item}
                  isTracked={animeList.some((anime) => anime.anilistId === item.media.id)}
                  onPress={() => addToTracker(item.media)}
                />
              ))
            ) : (
              <EmptyState
                title={strings.emptyStates.noScheduleTitle}
                message={strings.emptyStates.noScheduleMessage}
                action={strings.actions.loadSchedule}
                onPress={loadTodayAiring}
              />
            )}
          </>
        )}

        {activeTab === "search" && (
          <>
            <View style={styles.searchBox}>
              <Ionicons name="search" size={20} color={colors.muted} />
              <TextInput
                value={internetQuery}
                onChangeText={setInternetQuery}
                placeholder={strings.placeholders.internetSearch}
                placeholderTextColor={colors.muted}
                style={styles.searchInput}
                onSubmitEditing={runInternetSearch}
              />
            </View>

            <View style={styles.searchActions}>
              <Pressable
                style={styles.primaryAction}
                android_ripple={ripple}
                onPress={runInternetSearch}
              >
                <Ionicons name="cloud-download-outline" size={18} color={colors.onAccent} />
                <Text style={styles.primaryActionText}>
                  {isSearching ? strings.actions.searching : strings.actions.searchInternet}
                </Text>
              </Pressable>
              <Pressable
                style={styles.actionButton}
                android_ripple={ripple}
                onPress={loadTrendingAnime}
              >
                <Ionicons name="flame-outline" size={18} color={colors.text} />
              </Pressable>
            </View>

            <SectionHeader
              title={strings.sections.internetResults}
              action={strings.actions.trending}
              onPress={loadTrendingAnime}
            />
            {searchResults.length ? (
              searchResults.map((result) => (
                <SearchResultCard
                  key={result.id}
                  result={result}
                  isTracked={animeList.some((anime) => anime.anilistId === result.id)}
                  onAdd={() => addToTracker(result)}
                />
              ))
            ) : (
              <EmptyState
                title={strings.emptyStates.noResultsTitle}
                message={strings.emptyStates.noResultsMessage}
                action={strings.actions.loadTrending}
                onPress={loadTrendingAnime}
              />
            )}
          </>
        )}

        {activeTab === "tracker" && (
          <>
            <SectionHeader
              title={strings.sections.episodeTracker}
              action={strings.actions.refreshAll}
              onPress={() => refreshTrackedAnime(animeList, true)}
            />
            {animeList.length ? (
              animeList.map((anime) => (
                <ProgressCard
                  key={anime.id}
                  anime={anime}
                  onOpen={() => openAnime(anime)}
                  onIncrement={() => incrementProgress(anime.id)}
                  onDecrement={() => decrementProgress(anime.id)}
                />
              ))
            ) : (
              <EmptyState
                title={strings.emptyStates.nothingToTrackTitle}
                message={strings.emptyStates.nothingToTrackMessage}
                action={strings.actions.searchAnime}
                onPress={() => setActiveTab("search")}
              />
            )}
          </>
        )}

        {activeTab === "library" && (
          <>
            <SectionHeader
              title={strings.sections.playlists}
              action={strings.actions.new}
              onPress={() => setSnackbar(strings.messages.playlistCreationNext)}
            />
            <PlaylistCard
              title={strings.library.watchingQueue}
              count={strings.messages.watchingSeries(watchingCount)}
              icon="movie-open-play"
              onPress={() => setActiveTab("tracker")}
            />
            <PlaylistCard
              title={strings.library.likedAnime}
              count={strings.messages.likedSaved(likedCount)}
              icon="heart-multiple"
              onPress={() => setSnackbar(strings.messages.likedPlaylistSelected)}
            />
            <PlaylistCard
              title={strings.library.subbedDownloads}
              count={strings.library.localSourceReady}
              icon="subtitles-outline"
              onPress={() => setActiveTab("sources")}
            />

            <SectionHeader
              title={strings.sections.legalLaunchers}
              action={strings.actions.manage}
              onPress={() => setSnackbar(strings.messages.providerManagementNext)}
            />
            <View style={styles.providerRow}>
              {providers.map((provider) => (
                <Pressable
                  key={provider.label}
                  style={styles.providerButton}
                  android_ripple={ripple}
                  onPress={() => {
                    setSnackbar(strings.messages.openingProvider(provider.label));
                    Linking.openURL(provider.url);
                  }}
                >
                  <MaterialCommunityIcons
                    name="open-in-new"
                    size={18}
                    color={colors.accent}
                  />
                  <Text style={styles.providerText}>{provider.label}</Text>
                </Pressable>
              ))}
            </View>
          </>
        )}

        {activeTab === "sources" && (
          <>
            <SectionHeader
              title={strings.sections.videoSources}
              action={strings.actions.add}
              onPress={() => setSnackbar(strings.messages.sourceSetupNext)}
            />
            {sources.map((source) => (
              <SourceRow
                key={source.id}
                source={source}
                onPress={() => toggleSource(source.id)}
              />
            ))}

            <View style={styles.notePanel}>
              <MaterialCommunityIcons
                name="shield-check-outline"
                size={24}
                color={colors.accent}
              />
              <Text style={styles.noteText}>
                {strings.sources.legalPlaybackNote}
              </Text>
            </View>
          </>
        )}
      </ScrollView>

      {selectedAnime ? (
        <AnimeDetailsModal
          anime={selectedAnime}
          onClose={() => setSelectedAnimeId(null)}
          onIncrement={() => incrementProgress(selectedAnime.id)}
          onDecrement={() => decrementProgress(selectedAnime.id)}
          onSetProgress={(nextProgress) => setWatchedProgress(selectedAnime.id, nextProgress)}
          onToggleLiked={() => toggleLiked(selectedAnime.id)}
          onRemove={() => removeFromTracker(selectedAnime.id)}
          episodes={episodesByAnimeId[selectedAnime.id] ?? []}
          isLoadingEpisodes={loadingEpisodeAnimeId === selectedAnime.id}
          onLoadEpisodes={() => loadEpisodeDetails(selectedAnime)}
          onMarkEpisodeWatched={(episodeNumber) =>
            setWatchedProgress(selectedAnime.id, episodeNumber)
          }
        />
      ) : null}

      <View style={styles.snackbar}>
        <Text style={styles.snackbarText}>{snackbar}</Text>
      </View>

      <View style={styles.bottomNav}>
        <NavItem
          active={activeTab === "today"}
          icon="home-outline"
          label={strings.tabs.today}
          onPress={() => setActiveTab("today")}
        />
        <NavItem
          active={activeTab === "airing"}
          icon="notifications-outline"
          label={strings.tabs.airing}
          onPress={() => setActiveTab("airing")}
        />
        <NavItem
          active={activeTab === "search"}
          icon="search-outline"
          label={strings.tabs.search}
          onPress={() => setActiveTab("search")}
        />
        <NavItem
          active={activeTab === "tracker"}
          icon="playlist-check"
          label={strings.tabs.tracker}
          onPress={() => setActiveTab("tracker")}
          material
        />
        <NavItem
          active={activeTab === "library"}
          icon="bookmark-outline"
          label={strings.tabs.library}
          onPress={() => setActiveTab("library")}
        />
        <NavItem
          active={activeTab === "sources"}
          icon="folder-multiple-outline"
          label={strings.tabs.sources}
          onPress={() => setActiveTab("sources")}
          material
        />
      </View>
    </SafeAreaView>
  );
}

function SectionHeader({
  title,
  action,
  onPress
}: {
  title: string;
  action: string;
  onPress: () => void;
}) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Pressable android_ripple={ripple} onPress={onPress}>
        <Text style={styles.sectionAction}>{action}</Text>
      </Pressable>
    </View>
  );
}

function MetricCard({
  label,
  value,
  icon,
  onPress
}: {
  label: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  return (
    <Pressable style={styles.metricCard} android_ripple={ripple} onPress={onPress}>
      <Ionicons name={icon} size={20} color={colors.accent} />
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </Pressable>
  );
}

function AnimeRow({ anime, onPress }: { anime: Anime; onPress: () => void }) {
  const percent = getProgressPercent(anime);

  return (
    <Pressable style={styles.animeRow} android_ripple={ripple} onPress={onPress}>
      <CoverImage uri={anime.coverImage} style={styles.cover} />
      <View style={styles.animeInfo}>
        <View style={styles.rowTop}>
          <Text style={styles.animeTitle} numberOfLines={1}>
            {anime.title}
          </Text>
          <ScoreBadge score={anime.score} />
        </View>
        <Text style={styles.meta}>
          {anime.format} / {anime.status}
        </Text>
        <Text style={styles.nextEpisode} numberOfLines={1}>
          {anime.nextEpisode}
        </Text>
        <Text style={styles.episodeLine}>
          {strings.messages.progressLine(
            anime.progress,
            anime.availableEpisodes,
            anime.episodes
          )}
        </Text>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${percent}%` }]} />
        </View>
      </View>
    </Pressable>
  );
}

function SearchResultCard({
  result,
  isTracked,
  onAdd
}: {
  result: AnimeSearchResult;
  isTracked: boolean;
  onAdd: () => void;
}) {
  return (
    <View style={styles.animeRow}>
      <CoverImage uri={result.coverImage} style={styles.cover} />
      <View style={styles.animeInfo}>
        <View style={styles.rowTop}>
          <Text style={styles.animeTitle} numberOfLines={1}>
            {result.title}
          </Text>
          <ScoreBadge score={result.averageScore} />
        </View>
        <Text style={styles.meta}>
          {(result.format ?? strings.defaults.animeFormat).replace(/_/g, " ")} /{" "}
          {(result.status ?? strings.defaults.unknownStatus).replace(/_/g, " ")}
        </Text>
        <Text style={styles.episodeLine}>
          {strings.messages.airedLine(result.availableEpisodes, result.episodes)}
        </Text>
        <Text style={styles.nextEpisode} numberOfLines={1}>
          {getNextEpisodeLabel(result)}
        </Text>
        <Pressable
          style={[styles.resultButton, isTracked && styles.resultButtonDisabled]}
          android_ripple={ripple}
          onPress={onAdd}
          disabled={isTracked}
        >
          <Ionicons
            name={isTracked ? "checkmark" : "add"}
            size={16}
            color={isTracked ? colors.muted : colors.onAccent}
          />
          <Text style={[styles.resultButtonText, isTracked && styles.disabledButtonText]}>
            {isTracked ? strings.actions.added : strings.actions.addToWatching}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function AiringScheduleCard({
  item,
  isTracked,
  onPress
}: {
  item: AiringScheduleItem;
  isTracked: boolean;
  onPress: () => void;
}) {
  const hasAired = item.airingAt * 1000 <= Date.now();

  return (
    <Pressable style={styles.airingCard} android_ripple={ripple} onPress={onPress}>
      <CoverImage uri={item.media.coverImage} style={styles.airingCover} />
      <View style={styles.animeInfo}>
        <View style={styles.rowTop}>
          <Text style={styles.animeTitle} numberOfLines={1}>
            {item.media.title}
          </Text>
          <Text style={[styles.airingBadge, isTracked && styles.airingBadgeTracked]}>
            {isTracked ? strings.schedule.tracked : strings.schedule.add}
          </Text>
        </View>
        <Text style={styles.episodeLine}>
          {strings.messages.airingEpisodeLine(
            item.episode,
            hasAired ? strings.schedule.aired : strings.schedule.airs,
            formatClockTime(item.airingAt)
          )}
        </Text>
        <Text style={styles.meta}>
          {(item.media.format ?? strings.defaults.animeFormat).replace(/_/g, " ")}
          {item.media.status ? ` / ${item.media.status.replace(/_/g, " ")}` : ""}
        </Text>
        <Text style={styles.nextEpisode} numberOfLines={1}>
          {hasAired
            ? strings.schedule.availableToMarkWatched
            : strings.schedule.notificationReady}
        </Text>
      </View>
    </Pressable>
  );
}

function ProgressCard({
  anime,
  onOpen,
  onIncrement,
  onDecrement
}: {
  anime: Anime;
  onOpen: () => void;
  onIncrement: () => void;
  onDecrement: () => void;
}) {
  return (
    <View style={styles.progressCard}>
      <Pressable android_ripple={ripple} onPress={onOpen}>
        <View style={styles.rowTop}>
          <Text style={styles.progressTitle}>{anime.title}</Text>
          <Text style={styles.progressBadge}>
            {anime.progress}/{anime.availableEpisodes}
          </Text>
        </View>
        <Text style={styles.meta}>
          {strings.messages.currentAiredMeta(anime.episodes)}
        </Text>
      </Pressable>
      <View style={styles.genreRow}>
        {anime.genres.slice(0, 4).map((genre) => (
          <Text key={genre} style={styles.genrePill}>
            {genre}
          </Text>
        ))}
      </View>
      <View style={styles.cardActions}>
        <Pressable style={styles.actionButton} android_ripple={ripple} onPress={onDecrement}>
          <Ionicons name="remove" size={18} color={colors.text} />
        </Pressable>
        <Pressable style={styles.primaryAction} android_ripple={ripple} onPress={onIncrement}>
          <Ionicons name="add" size={18} color={colors.onAccent} />
          <Text style={styles.primaryActionText}>{strings.actions.episodeWatched}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function PlaylistCard({
  title,
  count,
  icon,
  onPress
}: {
  title: string;
  count: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  onPress: () => void;
}) {
  return (
    <Pressable style={styles.playlistCard} android_ripple={ripple} onPress={onPress}>
      <MaterialCommunityIcons name={icon} size={24} color={colors.accent} />
      <View style={styles.animeInfo}>
        <Text style={styles.progressTitle}>{title}</Text>
        <Text style={styles.meta}>{count}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </Pressable>
  );
}

function SourceRow({ source, onPress }: { source: Source; onPress: () => void }) {
  return (
    <Pressable style={styles.sourceRow} android_ripple={ripple} onPress={onPress}>
      <MaterialCommunityIcons name={source.icon} size={25} color={colors.text} />
      <View style={styles.animeInfo}>
        <Text style={styles.progressTitle}>{source.label}</Text>
        <Text style={styles.meta}>{source.detail}</Text>
      </View>
      <View style={[styles.switchTrack, source.enabled && styles.switchOn]}>
        <View style={[styles.switchThumb, source.enabled && styles.switchThumbOn]} />
      </View>
    </Pressable>
  );
}

function AnimeDetailsModal({
  anime,
  onClose,
  onIncrement,
  onDecrement,
  onSetProgress,
  onToggleLiked,
  onRemove,
  episodes,
  isLoadingEpisodes,
  onLoadEpisodes,
  onMarkEpisodeWatched
}: {
  anime: Anime;
  onClose: () => void;
  onIncrement: () => void;
  onDecrement: () => void;
  onSetProgress: (nextProgress: number) => void;
  onToggleLiked: () => void;
  onRemove: () => void;
  episodes: AnimeEpisode[];
  isLoadingEpisodes: boolean;
  onLoadEpisodes: () => void;
  onMarkEpisodeWatched: (episodeNumber: number) => void;
}) {
  const [progressInput, setProgressInput] = useState(String(anime.progress));
  const [showEpisodes, setShowEpisodes] = useState(false);

  useEffect(() => {
    setProgressInput(String(anime.progress));
  }, [anime.progress]);

  function applyProgressInput() {
    const parsedProgress = Number.parseInt(progressInput, 10);

    if (Number.isNaN(parsedProgress)) {
      setProgressInput(String(anime.progress));
      return;
    }

    onSetProgress(parsedProgress);
  }

  return (
    <Modal animationType="fade" transparent visible onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalPanel}>
          <ScrollView contentContainerStyle={styles.modalScrollContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle} numberOfLines={2}>
                {anime.title}
              </Text>
              <Pressable style={styles.iconButton} android_ripple={ripple} onPress={onClose}>
                <Ionicons name="close" size={22} color={colors.text} />
              </Pressable>
            </View>
            <View style={styles.modalBody}>
              <CoverImage uri={anime.coverImage} style={styles.modalCover} />
              <View style={styles.modalInfo}>
                <Text style={styles.meta}>
                  {anime.format} / {anime.apiStatus}
                </Text>
                <Text style={styles.progressTitle}>
                  {strings.messages.watchedAired(anime.progress, anime.availableEpisodes)}
                </Text>
                <Text style={styles.nextEpisode}>{anime.nextEpisode}</Text>
                <Text style={styles.meta}>
                  {strings.details.updated(formatDateTime(anime.lastUpdatedAt))}
                </Text>
              </View>
            </View>
            {anime.description ? (
              <Text style={styles.descriptionText} numberOfLines={4}>
                {anime.description}
              </Text>
            ) : null}
            <View style={styles.genreRow}>
              {anime.genres.map((genre) => (
                <Text key={genre} style={styles.genrePill}>
                  {genre}
                </Text>
              ))}
            </View>
            <View style={styles.editProgressPanel}>
              <View style={styles.progressInputWrap}>
                <Text style={styles.meta}>{strings.details.setWatchedEpisode}</Text>
                <TextInput
                  value={progressInput}
                  onChangeText={setProgressInput}
                  keyboardType="number-pad"
                  placeholder={strings.placeholders.progressInput}
                  placeholderTextColor={colors.muted}
                  style={styles.progressInput}
                  onSubmitEditing={applyProgressInput}
                />
              </View>
              <Pressable style={styles.smallPrimaryButton} android_ripple={ripple} onPress={applyProgressInput}>
                <Ionicons name="checkmark" size={16} color={colors.onAccent} />
                <Text style={styles.smallPrimaryText}>{strings.actions.set}</Text>
              </Pressable>
            </View>
            <View style={styles.cardActions}>
              <Pressable style={styles.actionButton} android_ripple={ripple} onPress={onDecrement}>
                <Ionicons name="remove" size={18} color={colors.text} />
              </Pressable>
              <Pressable style={styles.primaryAction} android_ripple={ripple} onPress={onIncrement}>
                <Ionicons name="add" size={18} color={colors.onAccent} />
                <Text style={styles.primaryActionText}>{strings.actions.watched}</Text>
              </Pressable>
              <Pressable style={styles.actionButton} android_ripple={ripple} onPress={onToggleLiked}>
                <Ionicons
                  name={anime.status === "Liked" ? "heart" : "heart-outline"}
                  size={18}
                  color={anime.status === "Liked" ? colors.accent : colors.text}
                />
              </Pressable>
              <Pressable style={styles.actionButton} android_ripple={ripple} onPress={onRemove}>
                <Ionicons name="trash-outline" size={18} color={colors.warning} />
              </Pressable>
            </View>
            <Pressable
              style={styles.episodeToggleButton}
              android_ripple={ripple}
              onPress={() => {
                setShowEpisodes((currentValue) => !currentValue);
                if (!episodes.length) {
                  onLoadEpisodes();
                }
              }}
            >
              <MaterialCommunityIcons name="format-list-numbered" size={18} color={colors.onAccent} />
              <Text style={styles.primaryActionText}>
                {showEpisodes
                  ? strings.actions.hideEpisodes
                  : strings.actions.showEpisodeDetails}
              </Text>
            </Pressable>
            {showEpisodes ? (
              <View style={styles.episodeList}>
                {isLoadingEpisodes ? (
                  <Text style={styles.meta}>{strings.details.loadingEpisodes}</Text>
                ) : episodes.length ? (
                  episodes.map((episode) => (
                    <EpisodeRow
                      key={episode.number}
                      episode={episode}
                      isWatched={episode.number <= anime.progress}
                      onPress={() => onMarkEpisodeWatched(episode.number)}
                    />
                  ))
                ) : (
                  <View style={styles.episodeEmptyPanel}>
                    <Text style={styles.meta}>
                      {strings.details.episodeEmpty}
                    </Text>
                    <Pressable
                      style={styles.smallPrimaryButton}
                      android_ripple={ripple}
                      onPress={onLoadEpisodes}
                    >
                      <Ionicons name="refresh" size={16} color={colors.onAccent} />
                      <Text style={styles.smallPrimaryText}>{strings.actions.retryEpisodes}</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function EpisodeRow({
  episode,
  isWatched,
  onPress
}: {
  episode: AnimeEpisode;
  isWatched: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[styles.episodeRow, isWatched && styles.episodeRowWatched]}
      android_ripple={ripple}
      onPress={onPress}
    >
      <View style={styles.episodeNumber}>
        <Text style={styles.episodeNumberText}>{episode.number}</Text>
      </View>
      <View style={styles.episodeInfo}>
        <Text style={styles.episodeTitle} numberOfLines={2}>
          {episode.title}
        </Text>
        <Text style={styles.meta}>
          {strings.messages.episodeMeta(
            episode.aired ? formatDateTime(episode.aired) : strings.details.noAirDate,
            episode.filler,
            episode.recap,
            episode.score
          )}
        </Text>
      </View>
      <Ionicons
        name={isWatched ? "checkmark-circle" : "ellipse-outline"}
        size={22}
        color={isWatched ? colors.accent : colors.muted}
      />
    </Pressable>
  );
}

function EmptyState({
  title,
  message,
  action,
  onPress
}: {
  title: string;
  message: string;
  action: string;
  onPress: () => void;
}) {
  return (
    <View style={styles.emptyState}>
      <Ionicons name="albums-outline" size={28} color={colors.accent} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyMessage}>{message}</Text>
      <Pressable style={styles.smallPrimaryButton} android_ripple={ripple} onPress={onPress}>
        <Ionicons name="add" size={16} color={colors.onAccent} />
        <Text style={styles.smallPrimaryText}>{action}</Text>
      </Pressable>
    </View>
  );
}

function CoverImage({
  uri,
  style
}: {
  uri: string | null;
  style: object;
}) {
  if (!uri) {
    return (
      <View style={[style, styles.coverFallback]}>
        <Ionicons name="image-outline" size={22} color={colors.muted} />
      </View>
    );
  }

  return <Image source={{ uri }} style={style} />;
}

function ScoreBadge({ score }: { score: number | null }) {
  return <Text style={styles.score}>{score ?? "-"}</Text>;
}

function NavItem({
  active,
  icon,
  label,
  onPress,
  material
}: {
  active: boolean;
  icon: keyof typeof Ionicons.glyphMap | keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  onPress: () => void;
  material?: boolean;
}) {
  const color = active ? colors.accent : colors.muted;

  return (
    <Pressable style={styles.navItem} onPress={onPress} android_ripple={ripple}>
      {material ? (
        <MaterialCommunityIcons
          name={icon as keyof typeof MaterialCommunityIcons.glyphMap}
          size={22}
          color={color}
        />
      ) : (
        <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={22} color={color} />
      )}
      <Text style={[styles.navLabel, active && styles.navLabelActive]}>{label}</Text>
    </Pressable>
  );
}

function toTrackedAnime(result: AnimeSearchResult): Anime {
  return {
    id: result.id,
    anilistId: result.id,
    malId: result.idMal,
    title: result.title,
    description: cleanDescription(result.description),
    format: (result.format ?? strings.defaults.animeFormat).replace(/_/g, " "),
    apiStatus: (result.status ?? strings.defaults.unknownStatus).replace(/_/g, " "),
    episodes: result.episodes,
    availableEpisodes: result.availableEpisodes,
    nextEpisode: getNextEpisodeLabel(result),
    progress: 0,
    score: result.averageScore,
    genres: result.genres,
    coverImage: result.coverImage,
    bannerImage: result.bannerImage,
    status: "Watching",
    lastUpdatedAt: new Date().toISOString()
  };
}

function mergeTrackedAnime(currentAnime: Anime, freshDetails: AnimeSearchResult): Anime {
  const availableEpisodes = freshDetails.availableEpisodes;

  return {
    ...currentAnime,
    malId: freshDetails.idMal,
    title: freshDetails.title,
    description: cleanDescription(freshDetails.description),
    format: (freshDetails.format ?? currentAnime.format).replace(/_/g, " "),
    apiStatus: (freshDetails.status ?? currentAnime.apiStatus).replace(/_/g, " "),
    episodes: freshDetails.episodes,
    availableEpisodes,
    nextEpisode: getNextEpisodeLabel(freshDetails),
    score: freshDetails.averageScore,
    genres: freshDetails.genres,
    coverImage: freshDetails.coverImage,
    bannerImage: freshDetails.bannerImage,
    progress: clampProgress(currentAnime.progress, availableEpisodes),
    lastUpdatedAt: new Date().toISOString()
  };
}

function normalizeStoredAnime(anime: Anime): Anime {
  return {
    ...anime,
    malId: anime.malId ?? null,
    description: anime.description ?? null,
    apiStatus: anime.apiStatus ?? strings.defaults.unknownStatus,
    availableEpisodes: anime.availableEpisodes ?? anime.episodes ?? 0,
    progress: clampProgress(anime.progress ?? 0, anime.availableEpisodes ?? anime.episodes ?? 0),
    lastUpdatedAt: anime.lastUpdatedAt ?? new Date().toISOString()
  };
}

function clampProgress(progress: number, availableEpisodes: number) {
  const safeProgress = Number.isFinite(progress) ? Math.floor(progress) : 0;
  const safeAvailableEpisodes = Math.max(availableEpisodes, 0);

  return Math.min(Math.max(safeProgress, 0), safeAvailableEpisodes);
}

function getProgressPercent(anime: Anime) {
  const denominator = Math.max(anime.availableEpisodes, anime.progress, 1);

  return Math.min((anime.progress / denominator) * 100, 100);
}

function getNextEpisodeLabel(result: AnimeSearchResult) {
  if (result.nextAiringEpisode) {
    return strings.messages.nextEpisodeAirs(
      result.nextAiringEpisode.episode,
      formatUnixDate(result.nextAiringEpisode.airingAt)
    );
  }

  if (result.status === "FINISHED") {
    return strings.messages.seasonComplete;
  }

  return strings.messages.noAiringDateListed;
}

function getLocalDayUnixRange(date = new Date()) {
  const startDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const endDate = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);

  return {
    start: Math.floor(startDate.getTime() / 1000),
    end: Math.floor(endDate.getTime() / 1000)
  };
}

function getAiringNotificationKey(item: AiringScheduleItem) {
  return `${new Date(item.airingAt * 1000).toDateString()}:${item.id}`;
}

async function getNotifiedAiringKeys() {
  const storedKeys = await AsyncStorage.getItem(NOTIFIED_AIRING_KEY);

  if (!storedKeys) {
    return [];
  }

  try {
    return JSON.parse(storedKeys) as string[];
  } catch {
    return [];
  }
}

function getWebNotification() {
  const candidate = (globalThis as typeof globalThis & {
    Notification?: AppNotificationConstructor;
  }).Notification;

  return candidate ?? null;
}

function cleanDescription(description: string | null) {
  return description?.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim() ?? null;
}

function formatUnixDate(unixSeconds: number) {
  return new Date(unixSeconds * 1000).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric"
  });
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

function formatClockTime(unixSeconds: number) {
  return new Date(unixSeconds * 1000).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit"
  });
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : strings.defaults.fallbackError;
}

const colors = {
  background: "#101312",
  surface: "#171c1a",
  surfaceHigh: "#202724",
  border: "#2d3733",
  text: "#eef7f2",
  muted: "#9eaaa4",
  accent: "#7fd3a7",
  onAccent: "#082015",
  warning: "#f2c46d"
};

const ripple = { color: "rgba(127, 211, 167, 0.18)", borderless: false };

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background
  },
  appBar: {
    minHeight: 72,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  overline: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase"
  },
  title: {
    color: colors.text,
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: 0
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceHigh
  },
  content: {
    padding: 16,
    paddingBottom: 130,
    gap: 14
  },
  searchBox: {
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    gap: 10
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 16
  },
  searchActions: {
    flexDirection: "row",
    gap: 10
  },
  summaryGrid: {
    flexDirection: "row",
    gap: 10
  },
  metricCard: {
    flex: 1,
    minHeight: 94,
    padding: 12,
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: "space-between"
  },
  metricValue: {
    color: colors.text,
    fontSize: 24,
    fontWeight: "800"
  },
  metricLabel: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "600"
  },
  jobPanel: {
    minHeight: 70,
    padding: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12
  },
  jobTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "800"
  },
  jobInfo: {
    flex: 1,
    gap: 4
  },
  sectionHeader: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "800"
  },
  sectionAction: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: "700"
  },
  animeRow: {
    minHeight: 128,
    padding: 10,
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    gap: 12
  },
  cover: {
    width: 76,
    height: 108,
    borderRadius: 6,
    backgroundColor: colors.surfaceHigh
  },
  coverFallback: {
    alignItems: "center",
    justifyContent: "center"
  },
  animeInfo: {
    flex: 1,
    justifyContent: "center",
    gap: 5
  },
  rowTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10
  },
  animeTitle: {
    flex: 1,
    color: colors.text,
    fontSize: 16,
    fontWeight: "800"
  },
  score: {
    minWidth: 36,
    paddingVertical: 3,
    borderRadius: 6,
    overflow: "hidden",
    color: colors.onAccent,
    backgroundColor: colors.accent,
    fontSize: 12,
    fontWeight: "900",
    textAlign: "center"
  },
  meta: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: "500"
  },
  nextEpisode: {
    color: colors.warning,
    fontSize: 13,
    fontWeight: "700"
  },
  episodeLine: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "700"
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.surfaceHigh,
    overflow: "hidden"
  },
  progressFill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.accent
  },
  resultButton: {
    alignSelf: "flex-start",
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: colors.accent,
    flexDirection: "row",
    alignItems: "center",
    gap: 6
  },
  resultButtonDisabled: {
    backgroundColor: colors.surfaceHigh
  },
  resultButtonText: {
    color: colors.onAccent,
    fontSize: 13,
    fontWeight: "900"
  },
  airingCard: {
    minHeight: 96,
    padding: 10,
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    gap: 12
  },
  airingCover: {
    width: 58,
    height: 76,
    borderRadius: 6,
    backgroundColor: colors.surfaceHigh
  },
  airingBadge: {
    minWidth: 54,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    overflow: "hidden",
    color: colors.muted,
    backgroundColor: colors.surfaceHigh,
    fontSize: 11,
    fontWeight: "900",
    textAlign: "center"
  },
  airingBadgeTracked: {
    color: colors.onAccent,
    backgroundColor: colors.accent
  },
  disabledButtonText: {
    color: colors.muted
  },
  progressCard: {
    padding: 14,
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 12
  },
  progressTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "800"
  },
  progressBadge: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: "800"
  },
  genreRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  genrePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    overflow: "hidden",
    color: colors.text,
    backgroundColor: colors.surfaceHigh,
    fontSize: 12,
    fontWeight: "700"
  },
  cardActions: {
    flexDirection: "row",
    gap: 10
  },
  actionButton: {
    width: 44,
    height: 42,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceHigh
  },
  primaryAction: {
    flex: 1,
    minHeight: 42,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    backgroundColor: colors.accent
  },
  primaryActionText: {
    color: colors.onAccent,
    fontSize: 14,
    fontWeight: "900"
  },
  smallPrimaryButton: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 6,
    backgroundColor: colors.accent
  },
  smallPrimaryText: {
    color: colors.onAccent,
    fontSize: 13,
    fontWeight: "900"
  },
  playlistCard: {
    minHeight: 72,
    padding: 14,
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    gap: 14
  },
  providerRow: {
    gap: 10
  },
  providerButton: {
    minHeight: 48,
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    gap: 10
  },
  providerText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "800"
  },
  sourceRow: {
    minHeight: 76,
    padding: 14,
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    gap: 14
  },
  switchTrack: {
    width: 44,
    height: 26,
    borderRadius: 13,
    padding: 3,
    backgroundColor: colors.surfaceHigh,
    justifyContent: "center"
  },
  switchOn: {
    backgroundColor: colors.accent
  },
  switchThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.muted
  },
  switchThumbOn: {
    alignSelf: "flex-end",
    backgroundColor: colors.onAccent
  },
  notePanel: {
    marginTop: 8,
    padding: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceHigh,
    flexDirection: "row",
    gap: 12
  },
  noteText: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600"
  },
  emptyState: {
    minHeight: 190,
    padding: 18,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    gap: 10
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "900",
    textAlign: "center"
  },
  emptyMessage: {
    maxWidth: 320,
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
    textAlign: "center"
  },
  snackbar: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 86,
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceHigh,
    justifyContent: "center"
  },
  snackbarText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "700"
  },
  modalBackdrop: {
    flex: 1,
    padding: 16,
    backgroundColor: "rgba(0, 0, 0, 0.72)",
    justifyContent: "center"
  },
  modalPanel: {
    padding: 16,
    maxHeight: 760,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  modalScrollContent: {
    gap: 16
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12
  },
  modalTitle: {
    flex: 1,
    color: colors.text,
    fontSize: 22,
    fontWeight: "900"
  },
  modalBody: {
    flexDirection: "row",
    gap: 14
  },
  modalCover: {
    width: 96,
    height: 136,
    borderRadius: 6,
    backgroundColor: colors.surfaceHigh
  },
  modalInfo: {
    flex: 1,
    gap: 8,
    justifyContent: "center"
  },
  descriptionText: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "500"
  },
  editProgressPanel: {
    minHeight: 64,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceHigh,
    flexDirection: "row",
    alignItems: "center",
    gap: 12
  },
  progressInputWrap: {
    flex: 1,
    gap: 6
  },
  progressInput: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    backgroundColor: colors.surface,
    fontSize: 16,
    fontWeight: "800"
  },
  episodeToggleButton: {
    minHeight: 44,
    borderRadius: 8,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8
  },
  episodeList: {
    gap: 8
  },
  episodeEmptyPanel: {
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceHigh,
    gap: 10,
    alignItems: "flex-start"
  },
  episodeRow: {
    minHeight: 66,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceHigh,
    flexDirection: "row",
    alignItems: "center",
    gap: 10
  },
  episodeRowWatched: {
    borderColor: colors.accent
  },
  episodeNumber: {
    width: 42,
    height: 42,
    borderRadius: 8,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center"
  },
  episodeNumberText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "900"
  },
  episodeInfo: {
    flex: 1,
    gap: 4
  },
  episodeTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "800"
  },
  bottomNav: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    minHeight: 76,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around"
  },
  navItem: {
    width: 68,
    height: 58,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    gap: 4
  },
  navLabel: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: "700"
  },
  navLabelActive: {
    color: colors.accent
  }
});
