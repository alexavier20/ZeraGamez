export const releasePlatformOptions = [
  { key: 'all', label: 'Todas as plataformas', ids: [] },
  { key: 'pc', label: 'PC', ids: [6] },
  { key: 'ps5', label: 'PlayStation 5', ids: [167] },
  { key: 'xbox-series', label: 'Xbox Series X|S', ids: [169] },
  { key: 'switch', label: 'Nintendo Switch', ids: [130] },
] as const;

export const releaseGenreOptions = [
  { key: 'all', label: 'Todos os gêneros', ids: [] },
  { key: 'action', label: 'Ação', ids: [4, 25] },
  { key: 'adventure', label: 'Aventura', ids: [31] },
  { key: 'rpg', label: 'RPG', ids: [12] },
  { key: 'strategy', label: 'Estratégia', ids: [15] },
  { key: 'shooter', label: 'Tiro', ids: [5] },
  { key: 'indie', label: 'Indie', ids: [32] },
] as const;

export type ReleasePlatformFilterKey = (typeof releasePlatformOptions)[number]['key'];
export type ReleaseGenreFilterKey = (typeof releaseGenreOptions)[number]['key'];
export type ReleasePlatformSelectionKey = Exclude<ReleasePlatformFilterKey, 'all'>;
export type ReleaseGenreSelectionKey = Exclude<ReleaseGenreFilterKey, 'all'>;

export interface MultipleReleaseFilterSelection {
  readonly platforms: readonly ReleasePlatformSelectionKey[];
  readonly genres: readonly ReleaseGenreSelectionKey[];
}

interface SingleReleaseFilterSelection {
  readonly platform: ReleasePlatformFilterKey;
  readonly genre: ReleaseGenreFilterKey;
}

export type ReleaseFilterSelection = MultipleReleaseFilterSelection | SingleReleaseFilterSelection;

export interface ReleaseFilterIds {
  readonly platformIds: number[];
  readonly genreIds: number[];
}

export const defaultReleaseFilterSelection = {
  platforms: [],
  genres: [],
} as const satisfies MultipleReleaseFilterSelection;

export function selectedReleasePlatforms(
  selection: ReleaseFilterSelection,
): readonly ReleasePlatformSelectionKey[] {
  if ('platforms' in selection) return selection.platforms;
  return selection.platform === 'all' ? [] : [selection.platform];
}

export function selectedReleaseGenres(
  selection: ReleaseFilterSelection,
): readonly ReleaseGenreSelectionKey[] {
  if ('genres' in selection) return selection.genres;
  return selection.genre === 'all' ? [] : [selection.genre];
}

export function toReleaseFilterIds(selection: ReleaseFilterSelection): ReleaseFilterIds {
  const platformIds = selectedReleasePlatforms(selection).flatMap(
    (key) => releasePlatformOptions.find((option) => option.key === key)?.ids ?? [],
  );
  const genreIds = selectedReleaseGenres(selection).flatMap(
    (key) => releaseGenreOptions.find((option) => option.key === key)?.ids ?? [],
  );

  return { platformIds, genreIds };
}
