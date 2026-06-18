import { AiringScheduleItem, AnimeSearchResult } from "../types/anime";
import { strings } from "../resources/strings";

const ANILIST_GRAPHQL_URL = "https://graphql.anilist.co";

type AniListMedia = {
  id: number;
  idMal?: number | null;
  title?: {
    userPreferred?: string;
    english?: string;
    romaji?: string;
  };
  description?: string | null;
  coverImage?: {
    large?: string | null;
  };
  bannerImage?: string | null;
  format?: string | null;
  status?: string | null;
  episodes?: number | null;
  averageScore?: number | null;
  genres?: string[];
  nextAiringEpisode?: {
    episode: number;
    airingAt: number;
  } | null;
};

type AniListSearchResponse = {
  data?: {
    Page?: {
      media?: AniListMedia[];
    };
  };
  errors?: Array<{ message: string }>;
};

type AniListAiringSchedule = {
  id: number;
  episode: number;
  airingAt: number;
  media: AniListMedia;
};

type AniListAiringResponse = {
  data?: {
    Page?: {
      airingSchedules?: AniListAiringSchedule[];
    };
  };
  errors?: Array<{ message: string }>;
};

const MEDIA_FIELDS = `
  id
  idMal
  title {
    userPreferred
    english
    romaji
  }
  description(asHtml: false)
  coverImage {
    large
  }
  bannerImage
  format
  status
  episodes
  averageScore
  genres
  nextAiringEpisode {
    episode
    airingAt
  }
`;

const SEARCH_ANIME_QUERY = `
  query SearchAnime($search: String!, $page: Int, $perPage: Int) {
    Page(page: $page, perPage: $perPage) {
      media(search: $search, type: ANIME, sort: POPULARITY_DESC) {
        ${MEDIA_FIELDS}
      }
    }
  }
`;

const TRENDING_ANIME_QUERY = `
  query TrendingAnime($page: Int, $perPage: Int) {
    Page(page: $page, perPage: $perPage) {
      media(type: ANIME, sort: TRENDING_DESC) {
        ${MEDIA_FIELDS}
      }
    }
  }
`;

const ANIME_BY_IDS_QUERY = `
  query AnimeByIds($ids: [Int], $page: Int, $perPage: Int) {
    Page(page: $page, perPage: $perPage) {
      media(id_in: $ids, type: ANIME, sort: ID) {
        ${MEDIA_FIELDS}
      }
    }
  }
`;

const AIRING_SCHEDULE_QUERY = `
  query AiringSchedule($start: Int, $end: Int, $page: Int, $perPage: Int) {
    Page(page: $page, perPage: $perPage) {
      airingSchedules(
        airingAt_greater: $start,
        airingAt_lesser: $end,
        sort: TIME
      ) {
        id
        episode
        airingAt
        media {
          ${MEDIA_FIELDS}
        }
      }
    }
  }
`;

export async function searchAnime(
  search: string,
  page = 1,
  perPage = 12
): Promise<AnimeSearchResult[]> {
  const trimmedSearch = search.trim();

  if (!trimmedSearch) {
    return [];
  }

  const response = await fetch(ANILIST_GRAPHQL_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify({
      query: SEARCH_ANIME_QUERY,
      variables: {
        search: trimmedSearch,
        page,
        perPage
      }
    })
  });

  const payload = (await response.json()) as AniListSearchResponse;

  if (!response.ok || payload.errors?.length) {
    const message = payload.errors?.[0]?.message ?? strings.apiErrors.anilistRequestFailed;
    throw new Error(message);
  }

  return (payload.data?.Page?.media ?? []).map(toAnimeSearchResult);
}

export async function getTrendingAnime(
  page = 1,
  perPage = 12
): Promise<AnimeSearchResult[]> {
  return runAnimePageQuery(TRENDING_ANIME_QUERY, {
    page,
    perPage
  });
}

export async function getAnimeByIds(ids: number[]): Promise<AnimeSearchResult[]> {
  if (!ids.length) {
    return [];
  }

  return runAnimePageQuery(ANIME_BY_IDS_QUERY, {
    ids,
    page: 1,
    perPage: ids.length
  });
}

export async function getAiringAnime(
  start: number,
  end: number,
  page = 1,
  perPage = 30
): Promise<AiringScheduleItem[]> {
  const response = await fetch(ANILIST_GRAPHQL_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify({
      query: AIRING_SCHEDULE_QUERY,
      variables: {
        start,
        end,
        page,
        perPage
      }
    })
  });

  const payload = (await response.json()) as AniListAiringResponse;

  if (!response.ok || payload.errors?.length) {
    const message =
      payload.errors?.[0]?.message ?? strings.apiErrors.anilistAiringRequestFailed;
    throw new Error(message);
  }

  return (payload.data?.Page?.airingSchedules ?? []).map((schedule) => ({
    id: schedule.id,
    episode: schedule.episode,
    airingAt: schedule.airingAt,
    media: toAnimeSearchResult(schedule.media)
  }));
}

async function runAnimePageQuery(
  query: string,
  variables: Record<string, unknown>
): Promise<AnimeSearchResult[]> {
  const response = await fetch(ANILIST_GRAPHQL_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify({
      query,
      variables
    })
  });

  const payload = (await response.json()) as AniListSearchResponse;

  if (!response.ok || payload.errors?.length) {
    const message = payload.errors?.[0]?.message ?? strings.apiErrors.anilistRequestFailed;
    throw new Error(message);
  }

  return (payload.data?.Page?.media ?? []).map(toAnimeSearchResult);
}

function toAnimeSearchResult(media: AniListMedia): AnimeSearchResult {
  const availableEpisodes =
    media.nextAiringEpisode?.episode != null
      ? Math.max(media.nextAiringEpisode.episode - 1, 0)
      : media.episodes ?? 0;

  return {
    id: media.id,
    idMal: media.idMal ?? null,
    title:
      media.title?.userPreferred ??
      media.title?.english ??
      media.title?.romaji ??
      strings.defaults.untitledAnime,
    description: media.description ?? null,
    coverImage: media.coverImage?.large ?? null,
    bannerImage: media.bannerImage ?? null,
    format: media.format ?? null,
    status: media.status ?? null,
    episodes: media.episodes ?? null,
    availableEpisodes,
    averageScore: media.averageScore ?? null,
    genres: media.genres ?? [],
    nextAiringEpisode: media.nextAiringEpisode ?? null
  };
}
