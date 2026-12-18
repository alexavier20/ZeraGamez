import { ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useAuth } from '@/features/auth/context/AuthProvider';
import {
  clearPendingAuthIntent,
  peekPendingAuthIntent,
} from '@/features/auth/model/pending-auth-intent';
import { isListsOperationCancelled, useLists } from '@/features/lists/context/ListsProvider';
import { ReleaseCalendarControl } from '@/features/releases/components/ReleaseCalendarControl';
import { ReleaseDateEmpty } from '@/features/releases/components/ReleaseDateEmpty';
import { ReleaseFilters } from '@/features/releases/components/ReleaseFilters';
import { ReleaseList, type PendingReleaseAction } from '@/features/releases/components/ReleaseList';
import { ReleaseLoadMore } from '@/features/releases/components/ReleaseLoadMore';
import {
  ReleasesEmpty,
  ReleasesError,
  ReleasesLoading,
} from '@/features/releases/components/ReleasesStates';
import { useReleases, type ReleasesState } from '@/features/releases/hooks/use-releases';
import { calendarMonthStart, todayInSaoPaulo } from '@/features/releases/model/release-calendar';
import {
  defaultReleaseFilterSelection,
  selectedReleaseGenres,
  selectedReleasePlatforms,
  toReleaseFilterIds,
  type ReleaseFilterSelection,
  type ReleaseGenreSelectionKey,
  type ReleasePlatformSelectionKey,
} from '@/features/releases/model/release-filter-options';
import { formatReleaseDate } from '@/features/releases/model/release-presentation';
import { PageHeading } from '@/shared/components/page-heading/PageHeading';

const resultsId = 'release-results';
const filtersId = 'release-filters';

function releaseSubtitle(selectedDate: string | null, state: ReleasesState): string | undefined {
  if (selectedDate === null) return undefined;
  const date = formatReleaseDate(selectedDate, false);
  if (state.status === 'success') {
    const count = state.response.data.length;
    return `${String(count)} ${count === 1 ? 'lançamento encontrado' : 'lançamentos encontrados'} em ${date}`;
  }
  if (state.status === 'empty') return `Nenhum lançamento encontrado em ${date}`;
  return undefined;
}

export function ReleasesPage() {
  const { state: authState } = useAuth();
  const { loadWantToPlayIds, scopeVersion } = useLists();
  const currentDate = todayInSaoPaulo();
  const [filters, setFilters] = useState<ReleaseFilterSelection>(defaultReleaseFilterSelection);
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [visibleMonth, setVisibleMonth] = useState(() => calendarMonthStart(currentDate));
  const [knownReleaseDates, setKnownReleaseDates] = useState<ReadonlySet<string>>(() => new Set());
  const [pendingAction, setPendingAction] = useState<PendingReleaseAction | null>(null);
  const [actionAnnouncement, setActionAnnouncement] = useState<string | null>(null);
  const membershipSignatureRef = useRef<string | null>(null);
  const { loadMore, pagination, retry, retryMore, state } = useReleases({
    ...toReleaseFilterIds(filters),
    ...(selectedDate === null ? {} : { date: selectedDate }),
  });

  useEffect(() => {
    if (selectedDate === null && state.status === 'success') {
      const releaseDates = new Set(state.response.data.map((item) => item.releaseDate));
      let active = true;
      queueMicrotask(() => {
        if (active) setKnownReleaseDates(releaseDates);
      });
      return () => {
        active = false;
      };
    }
  }, [selectedDate, state]);

  useEffect(() => {
    if (authState.status !== 'authenticated') {
      membershipSignatureRef.current = null;
      return;
    }
    if (state.status !== 'success') return;

    const ids = [...new Set(state.response.data.map((item) => item.id))];
    if (ids.length === 0) return;
    const signature = `${String(scopeVersion)}:${authState.user.id}:${ids.join(',')}`;
    if (membershipSignatureRef.current === signature) return;
    membershipSignatureRef.current = signature;

    void loadWantToPlayIds(ids).catch((error: unknown) => {
      if (membershipSignatureRef.current === signature) {
        membershipSignatureRef.current = null;
      }
      if (isListsOperationCancelled(error)) return;
    });
  }, [authState, loadWantToPlayIds, scopeVersion, state]);

  useEffect(() => {
    if (authState.status !== 'authenticated') return;
    if (state.status !== 'success' && state.status !== 'empty') return;

    const intent = peekPendingAuthIntent(sessionStorage);
    if (intent?.type !== 'open-add-to-lists' && intent?.type !== 'toggle-want-to-play') {
      return;
    }

    const matchingItem = state.response.data
      .filter((item) => item.id === intent.igdbId)
      .sort(
        (left, right) =>
          left.releaseDate.localeCompare(right.releaseDate) ||
          left.name.localeCompare(right.name, 'pt-BR'),
      )
      .at(0);
    if (matchingItem) {
      queueMicrotask(() => {
        setActionAnnouncement(null);
        setPendingAction({
          igdbId: intent.igdbId,
          releaseDate: matchingItem.releaseDate,
          type: intent.type,
        });
      });
      return;
    }

    if (pagination.status === 'idle') {
      loadMore();
      return;
    }
    if (pagination.status !== 'complete') return;

    clearPendingAuthIntent(sessionStorage);
    queueMicrotask(() => {
      setPendingAction(null);
      setActionAnnouncement('O jogo não está mais nesta lista. Tente novamente.');
    });
  }, [authState.status, loadMore, pagination.status, state]);

  const handlePendingActionConsumed = useCallback(() => {
    const storedIntent = peekPendingAuthIntent(sessionStorage);
    if (
      pendingAction !== null &&
      storedIntent?.type === pendingAction.type &&
      storedIntent.igdbId === pendingAction.igdbId
    ) {
      clearPendingAuthIntent(sessionStorage);
    }
    setPendingAction(null);
  }, [pendingAction]);

  const handlePlatformChange = (platform: ReleasePlatformSelectionKey) => {
    setFilters((current) => {
      const selected = selectedReleasePlatforms(current);
      return {
        platforms: selected.includes(platform)
          ? selected.filter((value) => value !== platform)
          : [...selected, platform],
        genres: selectedReleaseGenres(current),
      };
    });
  };

  const handleGenreChange = (genre: ReleaseGenreSelectionKey) => {
    setFilters((current) => {
      const selected = selectedReleaseGenres(current);
      return {
        platforms: selectedReleasePlatforms(current),
        genres: selected.includes(genre)
          ? selected.filter((value) => value !== genre)
          : [...selected, genre],
      };
    });
  };

  const handleClearFilters = () => {
    setFilters(defaultReleaseFilterSelection);
    setSelectedDate(null);
    setVisibleMonth(calendarMonthStart(currentDate));
    setCalendarOpen(false);
  };

  const handleSelectDate = (date: string) => {
    setSelectedDate(date);
    setVisibleMonth(calendarMonthStart(date));
    setCalendarOpen(false);
  };

  const handleClearDate = () => {
    setSelectedDate(null);
    setVisibleMonth(calendarMonthStart(currentDate));
    setCalendarOpen(false);
  };

  const handleCalendarOpenChange = (open: boolean) => {
    if (open) setVisibleMonth(calendarMonthStart(selectedDate ?? currentDate));
    setCalendarOpen(open);
  };

  const sidebarToggleLabel = sidebarExpanded ? 'Recolher filtros' : 'Expandir filtros';

  return (
    <main
      aria-label="Lançamentos"
      className="site-container min-h-[calc(100dvh-3.5rem)] pb-28 pt-5 sm:pb-12 sm:pt-6 lg:pt-7"
    >
      <div
        className={`grid items-start gap-4 lg:grid-rows-[auto_1fr] lg:gap-x-(--release-column-gap) lg:gap-y-6 lg:[--release-column-gap:2rem] lg:[--release-sidebar-width:200px] motion-safe:lg:transition-[grid-template-columns] motion-safe:lg:duration-300 motion-safe:lg:ease-out ${sidebarExpanded ? 'lg:grid-cols-[var(--release-sidebar-width)_minmax(0,1fr)]' : 'lg:grid-cols-[24px_minmax(0,1fr)]'}`}
      >
        <div className="lg:col-start-2 lg:row-start-1 lg:flex lg:items-end lg:justify-between lg:pt-6">
          <PageHeading
            title="Próximos lançamentos"
            subtitle={releaseSubtitle(selectedDate, state)}
            titleAccent
            titleClassName="font-heading text-xl font-semibold text-text-primary sm:text-2xl"
          />
          <ReleaseCalendarControl
            controlsId={resultsId}
            currentDate={currentDate}
            knownReleaseDates={knownReleaseDates}
            month={visibleMonth}
            onClearDate={handleClearDate}
            onMonthChange={setVisibleMonth}
            onOpenChange={handleCalendarOpenChange}
            onSelectDate={handleSelectDate}
            open={calendarOpen}
            selectedDate={selectedDate}
          />
        </div>
        <aside className="min-w-0 lg:relative lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:self-stretch lg:border-r lg:border-border">
          <button
            aria-controls={filtersId}
            aria-expanded={sidebarExpanded}
            aria-label={sidebarToggleLabel}
            className="hidden size-10 place-items-center rounded-lg border border-border bg-app text-content-primary transition-colors hover:border-border-brand hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand lg:absolute lg:right-0 lg:top-0 lg:z-10 lg:grid lg:translate-x-1/2"
            onClick={() => {
              setSidebarExpanded((expanded) => !expanded);
            }}
            title={sidebarToggleLabel}
            type="button"
          >
            <ChevronRight
              aria-hidden="true"
              className={`motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out ${sidebarExpanded ? 'rotate-180' : ''}`}
              size={18}
            />
          </button>
          <div
            className={`lg:grid lg:overflow-hidden motion-safe:lg:transition-[grid-template-rows,opacity,visibility] motion-safe:lg:duration-300 motion-safe:lg:ease-out ${sidebarExpanded ? 'lg:grid-rows-[1fr]' : 'lg:pointer-events-none lg:invisible lg:grid-rows-[0fr] lg:opacity-0'}`}
            id={filtersId}
          >
            <div className="lg:min-h-0 lg:w-[calc(var(--release-sidebar-width)-1px)] lg:overflow-hidden lg:pr-6">
              <ReleaseFilters
                additionalFilterActive={selectedDate !== null}
                onClear={handleClearFilters}
                onGenreChange={handleGenreChange}
                onPlatformChange={handlePlatformChange}
                value={filters}
              />
            </div>
          </div>
        </aside>
        <div className="min-w-0 lg:col-start-2 lg:row-start-2">
          {actionAnnouncement === null ? null : (
            <p aria-live="polite" className="mb-4 text-sm text-text-muted" role="status">
              {actionAnnouncement}
            </p>
          )}
          <section aria-label="Resultados de lançamentos" id={resultsId}>
            {state.status === 'loading' ? (
              <ReleasesLoading />
            ) : state.status === 'error' ? (
              <ReleasesError onRetry={retry} />
            ) : state.status === 'empty' ? (
              selectedDate === null ? (
                <ReleasesEmpty />
              ) : (
                <ReleaseDateEmpty date={selectedDate} onClearDate={handleClearDate} />
              )
            ) : (
              <>
                <ReleaseList
                  exactDate={selectedDate !== null}
                  onPendingActionConsumed={handlePendingActionConsumed}
                  pendingAction={pendingAction}
                  response={state.response}
                />
                {selectedDate === null ||
                pagination.status === 'loading' ||
                pagination.status === 'error' ? (
                  <ReleaseLoadMore
                    enabled={!calendarOpen}
                    onLoadMore={loadMore}
                    onRetry={retryMore}
                    pagination={pagination}
                  />
                ) : null}
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
