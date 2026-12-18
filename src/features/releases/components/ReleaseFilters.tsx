import { ChevronDown, SlidersHorizontal, X } from 'lucide-react';

import {
  releaseGenreOptions,
  releasePlatformOptions,
  selectedReleaseGenres,
  selectedReleasePlatforms,
  type ReleaseFilterSelection,
  type ReleaseGenreSelectionKey,
  type ReleasePlatformSelectionKey,
} from '@/features/releases/model/release-filter-options';

interface FilterOption<TKey extends string> {
  readonly key: TKey;
  readonly label: string;
}

interface FilterCheckboxGroupProps<TKey extends string> {
  readonly label: string;
  readonly onToggle: (value: TKey) => void;
  readonly options: readonly FilterOption<TKey>[];
  readonly selected: readonly TKey[];
}

const platformOptions = releasePlatformOptions.slice(
  1,
) as readonly FilterOption<ReleasePlatformSelectionKey>[];
const genreOptions = releaseGenreOptions.slice(
  1,
) as readonly FilterOption<ReleaseGenreSelectionKey>[];

function FilterCheckboxGroup<TKey extends string>({
  label,
  onToggle,
  options,
  selected,
}: FilterCheckboxGroupProps<TKey>) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 font-heading text-sm font-semibold text-content-primary">
        {label}
      </legend>
      <div className="space-y-1">
        {options.map((option) => {
          const checked = selected.includes(option.key);
          return (
            <label
              className={`flex min-h-11 cursor-pointer items-center gap-3 px-2 text-sm transition-colors ${
                checked
                  ? 'bg-brand-bright/10 text-content-primary'
                  : 'text-text-muted hover:bg-surface hover:text-text-primary'
              }`}
              key={option.key}
            >
              <input
                checked={checked}
                className="size-4 shrink-0 accent-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright"
                onChange={() => onToggle(option.key)}
                type="checkbox"
              />
              <span>{option.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export interface ReleaseFiltersProps {
  readonly additionalFilterActive?: boolean;
  readonly value: ReleaseFilterSelection;
  readonly onPlatformChange: (value: ReleasePlatformSelectionKey) => void;
  readonly onGenreChange: (value: ReleaseGenreSelectionKey) => void;
  readonly onClear: () => void;
}

export function ReleaseFilters({
  additionalFilterActive = false,
  value,
  onPlatformChange,
  onGenreChange,
  onClear,
}: ReleaseFiltersProps) {
  const platforms = selectedReleasePlatforms(value);
  const genres = selectedReleaseGenres(value);
  const activeFilterCount = platforms.length + genres.length + (additionalFilterActive ? 1 : 0);
  const hasActiveFilters = activeFilterCount > 0;

  const groups = (
    <>
      <FilterCheckboxGroup
        label="Plataformas"
        onToggle={onPlatformChange}
        options={platformOptions}
        selected={platforms}
      />
      <FilterCheckboxGroup
        label="Gêneros"
        onToggle={onGenreChange}
        options={genreOptions}
        selected={genres}
      />
    </>
  );

  const clearButton = (
    <button
      aria-label="Limpar filtros"
      className="mt-5 flex min-h-11 w-full items-center gap-2 border-t border-border pt-4 text-left text-sm font-medium text-text-muted transition-colors enabled:hover:text-content-primary disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright"
      disabled={!hasActiveFilters}
      onClick={onClear}
      type="button"
    >
      <X aria-hidden="true" size={16} strokeWidth={1.7} />
      Limpar filtros
      {hasActiveFilters ? (
        <span className="ml-auto text-xs">{String(activeFilterCount)}</span>
      ) : null}
    </button>
  );

  return (
    <section aria-label="Filtros de lançamentos">
      <div className="lg:hidden" data-testid="release-filters-mobile">
        <details className="group border-b border-border" open>
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 text-sm font-semibold text-content-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright">
            <SlidersHorizontal aria-hidden="true" size={17} strokeWidth={1.7} />
            Filtros
            {hasActiveFilters ? (
              <span className="text-xs font-medium text-brand-bright">
                {String(activeFilterCount)} {activeFilterCount === 1 ? 'ativo' : 'ativos'}
              </span>
            ) : null}
            <ChevronDown
              aria-hidden="true"
              className="ml-auto transition-transform group-open:rotate-180"
              size={17}
              strokeWidth={1.7}
            />
          </summary>
          <div className="grid gap-5 pb-4 pt-3 sm:grid-cols-2">
            {groups}
            <div className="sm:col-span-2">{clearButton}</div>
          </div>
        </details>
      </div>

      <div className="hidden lg:block" data-testid="release-filters-sidebar">
        <div className="space-y-6">{groups}</div>
        {clearButton}
      </div>
    </section>
  );
}
