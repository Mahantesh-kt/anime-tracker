export type AnimeSearchResult = {
  id: number;
  idMal: number | null;
  title: string;
  description: string | null;
  coverImage: string | null;
  bannerImage: string | null;
  format: string | null;
  status: string | null;
  episodes: number | null;
  availableEpisodes: number;
  averageScore: number | null;
  genres: string[];
  nextAiringEpisode: {
    episode: number;
    airingAt: number;
  } | null;
};

export type AiringScheduleItem = {
  id: number;
  episode: number;
  airingAt: number;
  media: AnimeSearchResult;
};

export type AnimeEpisode = {
  number: number;
  title: string;
  aired: string | null;
  score: number | null;
  filler: boolean;
  recap: boolean;
  url: string | null;
};
