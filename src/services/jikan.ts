import { AnimeEpisode } from "../types/anime";
import { strings } from "../resources/strings";

const JIKAN_BASE_URL = "https://api.jikan.moe/v4";
const JIKAN_PAGE_DELAY_MS = 350;

type JikanEpisode = {
  mal_id: number;
  url?: string | null;
  title?: string | null;
  aired?: string | null;
  score?: number | null;
  filler?: boolean;
  recap?: boolean;
};

type JikanEpisodeResponse = {
  pagination?: {
    has_next_page?: boolean;
    last_visible_page?: number;
  };
  data?: JikanEpisode[];
};

export async function getAnimeEpisodes(malId: number): Promise<AnimeEpisode[]> {
  const episodes: AnimeEpisode[] = [];
  let page = 1;
  let hasNextPage = true;

  while (hasNextPage) {
    const response = await fetch(`${JIKAN_BASE_URL}/anime/${malId}/episodes?page=${page}`);

    if (!response.ok) {
      throw new Error(strings.apiErrors.jikanEpisodesFailed);
    }

    const payload = (await response.json()) as JikanEpisodeResponse;

    episodes.push(...(payload.data ?? []).map(toAnimeEpisode));

    hasNextPage = Boolean(payload.pagination?.has_next_page);
    page += 1;

    if (hasNextPage) {
      await wait(JIKAN_PAGE_DELAY_MS);
    }
  }

  return episodes.sort((current, next) => current.number - next.number);
}

function toAnimeEpisode(episode: JikanEpisode): AnimeEpisode {
  return {
    number: episode.mal_id,
    title: episode.title?.trim() || `Episode ${episode.mal_id}`,
    aired: episode.aired ?? null,
    score: episode.score ?? null,
    filler: Boolean(episode.filler),
    recap: Boolean(episode.recap),
    url: episode.url ?? null
  };
}

function wait(milliseconds: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}
