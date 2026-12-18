import {
  ArrowLeft,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  Grid2X2,
  Image,
  List as ListIcon,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type SyntheticEvent,
} from 'react';
import { Link, useParams } from 'react-router';
import { ZodError } from 'zod';

import { AddGamesToListModal } from '@/features/lists/components/AddGamesToListModal';
import { isListsOperationCancelled, useLists } from '@/features/lists/context/ListsProvider';
import { normalizeCreateListInput } from '@/features/lists/model/lists';
import { headerRoutes } from '@/shared/components/header/header.config';
import { ListGamesLoading, Skeleton } from '@/shared/components/LoadingSkeletons';
import { DataError } from '@/shared/supabase/data-error';

import type { CreateListInput, ListGame, UserListSummary } from '@/features/lists/model/lists';

const listActionClassName =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright';
const addGamesClassName = `${listActionClassName} border-transparent bg-brand text-brand-ink hover:bg-brand-hover`;
const gamesPageButtonClassName =
  'inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border px-2.5 text-sm font-semibold text-content-primary transition-colors enabled:hover:bg-surface-hover enabled:hover:text-brand-bright disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright';
const GAMES_PER_PAGE = { grid: 20, list: 10 } as const;

export function ListDetailsPage() {
  const { listId } = useParams();
  const { listsState, scopeVersion, loadLists } = useLists();
  const list =
    listsState.status === 'success'
      ? listsState.lists.find((item) => String(item.id) === listId)
      : undefined;
  return (
    <>
      <Link
        to={headerRoutes.lists}
        className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-text-muted hover:text-brand-bright focus-visible:outline-brand-bright"
      >
        <ArrowLeft aria-hidden="true" size={18} />
        Voltar para minhas listas
      </Link>
      {listsState.status === 'error' ? (
        <div role="alert">
          Não foi possível carregar a lista.{' '}
          <button
            className="text-brand-bright"
            onClick={() => void loadLists({ force: true })}
            type="button"
          >
            Tentar novamente
          </button>
        </div>
      ) : listsState.status !== 'success' ? (
        <p role="status">Carregando lista...</p>
      ) : list ? (
        <ListDetails key={String(scopeVersion) + '-' + String(list.id)} list={list} />
      ) : (
        <h1 className="font-heading text-2xl">Lista não encontrada</h1>
      )}
    </>
  );
}

type GamesState =
  | { readonly status: 'loading' }
  | { readonly status: 'success'; readonly games: readonly ListGame[] }
  | { readonly status: 'error' };

type CoverSelectionState =
  | { readonly listId: number; readonly status: 'loading' }
  | { readonly ids: readonly number[]; readonly listId: number; readonly status: 'success' }
  | { readonly listId: number; readonly status: 'error' };

const gameLoadErrorMessage = 'Não foi possível carregar os jogos desta lista. Tente novamente.';

function formatReleaseDate(value: string | null): string {
  if (value === null) return 'Data indisponível';
  return new Intl.DateTimeFormat('pt-BR', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
    year: 'numeric',
  }).format(new Date(`${value}T00:00:00.000Z`));
}

function ListDetails({ list }: { readonly list: UserListSummary }) {
  const {
    addGamesToList,
    getListCoverGameIds: onLoadCoverGameIds,
    loadListGames: onLoadGames,
    moveGameInList: onMoveGame,
    removeGameFromList: onRemoveGame,
    setListCoverGameIds: onSetCoverGameIds,
    updateList: onUpdate,
  } = useLists();
  const [adding, setAdding] = useState(false);
  const closeAddGames = useCallback(() => {
    setAdding(false);
  }, []);
  const titleId = useId();
  const descriptionId = useId();
  const nameInputRef = useRef<HTMLInputElement>(null);
  const swapFeedbackTimeoutRef = useRef<number | null>(null);
  const busyRef = useRef(false);
  const [gamesState, setGamesState] = useState<GamesState>({ status: 'loading' });
  const [coverSelectionState, setCoverSelectionState] = useState<CoverSelectionState>({
    listId: list.id,
    status: 'loading',
  });
  const [coverSelectionSaving, setCoverSelectionSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [gamesPage, setGamesPage] = useState(0);
  const gamesHeadingRef = useRef<HTMLHeadingElement>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(list.name);
  const [description, setDescription] = useState(list.description ?? '');
  const [saving, setSaving] = useState(false);
  const [busyGameId, setBusyGameId] = useState<number | null>(null);
  const [isReordering, setIsReordering] = useState(false);
  const [draggedGameId, setDraggedGameId] = useState<number | null>(null);
  const [gamesView, setGamesView] = useState<'grid' | 'list'>('grid');
  const [dropTarget, setDropTarget] = useState<number | null>(null);
  const [swappedGameIds, setSwappedGameIds] = useState<ReadonlySet<number>>(
    () => new Set<number>(),
  );
  const [reorderAnnouncement, setReorderAnnouncement] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const currentCoverSelection =
    coverSelectionState.listId === list.id
      ? coverSelectionState
      : ({ listId: list.id, status: 'loading' } as const);
  const selectedCoverIds =
    currentCoverSelection.status === 'success' ? currentCoverSelection.ids : [];
  const coverSelectionLoading = currentCoverSelection.status === 'loading';
  const coverSelectionError = currentCoverSelection.status === 'error';

  const loadCoverSelection = useCallback(async () => {
    try {
      const ids = await onLoadCoverGameIds(list.id);
      setCoverSelectionState({ ids, listId: list.id, status: 'success' });
    } catch (error) {
      if (!isListsOperationCancelled(error)) {
        setCoverSelectionState({ listId: list.id, status: 'error' });
      }
    }
  }, [list.id, onLoadCoverGameIds]);

  const loadGames = async () => {
    setGamesState({ status: 'loading' });
    setErrorMessage(null);
    try {
      const games = await onLoadGames(list.id);
      setGamesState({ status: 'success', games });
    } catch (error) {
      if (isListsOperationCancelled(error)) return;
      setGamesState({ status: 'error' });
    }
  };

  useEffect(() => {
    let isActive = true;
    void onLoadGames(list.id)
      .then((games) => {
        if (isActive) setGamesState({ status: 'success', games });
      })
      .catch((error: unknown) => {
        if (isActive && !isListsOperationCancelled(error)) setGamesState({ status: 'error' });
      });

    return () => {
      isActive = false;
    };
  }, [list.id, onLoadGames]);

  useEffect(() => {
    let isActive = true;
    void onLoadCoverGameIds(list.id)
      .then((ids) => {
        if (isActive) setCoverSelectionState({ ids, listId: list.id, status: 'success' });
      })
      .catch((error: unknown) => {
        if (isActive && !isListsOperationCancelled(error)) {
          setCoverSelectionState({ listId: list.id, status: 'error' });
        }
      });

    return () => {
      isActive = false;
    };
  }, [list.id, onLoadCoverGameIds]);

  useEffect(() => {
    if (editing) nameInputRef.current?.focus();
  }, [editing]);

  useEffect(
    () => () => {
      if (swapFeedbackTimeoutRef.current !== null) {
        window.clearTimeout(swapFeedbackTimeoutRef.current);
      }
    },
    [],
  );

  const saveList = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busyRef.current) return;

    let normalized: CreateListInput;
    try {
      normalized = normalizeCreateListInput({ name, description });
    } catch (error) {
      setErrorMessage(
        error instanceof ZodError
          ? (error.issues[0]?.message ?? 'Confira os dados.')
          : 'Confira os dados.',
      );
      return;
    }

    busyRef.current = true;
    setSaving(true);
    setErrorMessage(null);
    try {
      await onUpdate(list.id, normalized);
      setName(normalized.name);
      setDescription(normalized.description);
      setEditing(false);
    } catch (error) {
      if (!isListsOperationCancelled(error)) {
        setErrorMessage(
          error instanceof DataError &&
            (error.code === 'list_name_conflict' || error.code === 'list_name_reserved')
            ? error.message
            : 'Não foi possível salvar as alterações. Tente novamente.',
        );
      }
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  };

  const removeGame = async (game: ListGame) => {
    if (busyRef.current) return;

    busyRef.current = true;
    setBusyGameId(game.igdbId);
    setErrorMessage(null);
    try {
      await onRemoveGame(list.id, game.igdbId);
      if (displayedGames.length === 1 && currentPage > 0) {
        setGamesPage((page) => Math.min(page, currentPage - 1));
      }
      setGamesState((current) =>
        current.status === 'success'
          ? {
              status: 'success',
              games: current.games.filter((item) => item.igdbId !== game.igdbId),
            }
          : current,
      );
      setCoverSelectionState((current) =>
        current.listId === list.id && current.status === 'success'
          ? {
              ...current,
              ids: current.ids.filter((igdbId) => igdbId !== game.igdbId),
            }
          : current,
      );
    } catch (error) {
      if (!isListsOperationCancelled(error)) {
        setErrorMessage(`Não foi possível remover “${game.name}”. Tente novamente.`);
      }
    } finally {
      busyRef.current = false;
      setBusyGameId(null);
    }
  };

  const toggleCoverGame = async (game: ListGame) => {
    if (busyRef.current || coverSelectionLoading || coverSelectionError || game.coverUrl === null) {
      return;
    }

    const isSelected = selectedCoverIds.includes(game.igdbId);
    if (!isSelected && selectedCoverIds.length >= 3) return;
    const nextIds = isSelected
      ? selectedCoverIds.filter((igdbId) => igdbId !== game.igdbId)
      : [...selectedCoverIds, game.igdbId];

    busyRef.current = true;
    setCoverSelectionSaving(true);
    setErrorMessage(null);
    try {
      await onSetCoverGameIds(list.id, nextIds);
      setCoverSelectionState({ ids: nextIds, listId: list.id, status: 'success' });
    } catch (error) {
      if (!isListsOperationCancelled(error)) {
        setErrorMessage('Não foi possível atualizar as capas da lista. Tente novamente.');
      }
    } finally {
      busyRef.current = false;
      setCoverSelectionSaving(false);
    }
  };

  const covers = list.covers
    .filter((cover): cover is string => typeof cover === 'string' && cover.length > 0)
    .slice(0, 3);
  const listDescription = list.description?.trim();
  const games = gamesState.status === 'success' ? gamesState.games : [];
  const normalizedQuery = query.trim().toLocaleLowerCase('pt-BR');
  const visibleGames = games.filter((game) =>
    game.name.toLocaleLowerCase('pt-BR').includes(normalizedQuery),
  );
  const gamesPerPage = GAMES_PER_PAGE[gamesView];
  const pageCount = Math.ceil(visibleGames.length / gamesPerPage);
  const currentPage = Math.min(gamesPage, Math.max(0, pageCount - 1));
  const firstGameOnPage = currentPage * gamesPerPage;
  const displayedGames = visibleGames.slice(firstGameOnPage, firstGameOnPage + gamesPerPage);

  const changeGamesView = (view: typeof gamesView) => {
    if (gamesView === view) return;
    setGamesView(view);
    setGamesPage(0);
  };

  const changeGamesPage = (page: number) => {
    setGamesPage(page);
    gamesHeadingRef.current?.focus();
  };

  const canReorder =
    normalizedQuery.length === 0 &&
    games.length > 1 &&
    !saving &&
    busyGameId === null &&
    !isReordering;

  const reorderGame = async (igdbId: number, position: number) => {
    if (busyRef.current || !canReorder) return;

    const currentGames = gamesState.status === 'success' ? gamesState.games : [];
    const currentPosition = currentGames.findIndex((game) => game.igdbId === igdbId);
    if (
      currentPosition < 0 ||
      position < 0 ||
      position >= currentGames.length ||
      currentPosition === position
    ) {
      return;
    }

    const nextGames = [...currentGames];
    const movedGame = currentGames[currentPosition];
    const targetGame = currentGames[position];
    nextGames[currentPosition] = targetGame;
    nextGames[position] = movedGame;
    const destinationPage = Math.floor(position / gamesPerPage);
    const crossesPage = destinationPage !== currentPage;

    if (crossesPage) gamesHeadingRef.current?.focus();

    busyRef.current = true;
    setIsReordering(true);
    setErrorMessage(null);
    setGamesState({ status: 'success', games: nextGames });
    try {
      await onMoveGame(list.id, igdbId, position);
      if (crossesPage && document.activeElement === gamesHeadingRef.current) {
        setGamesPage(destinationPage);
      }
      setReorderAnnouncement(`${movedGame.name} trocou de posição com ${targetGame.name}.`);
      setSwappedGameIds(new Set([movedGame.igdbId, targetGame.igdbId]));
      if (swapFeedbackTimeoutRef.current !== null) {
        window.clearTimeout(swapFeedbackTimeoutRef.current);
      }
      swapFeedbackTimeoutRef.current = window.setTimeout(() => {
        setSwappedGameIds(new Set<number>());
        swapFeedbackTimeoutRef.current = null;
      }, 650);
    } catch (error) {
      if (!isListsOperationCancelled(error)) {
        setGamesState({ status: 'success', games: currentGames });
        setSwappedGameIds(new Set<number>());
        setErrorMessage('Não foi possível reordenar os jogos. Tente novamente.');
      }
    } finally {
      busyRef.current = false;
      setIsReordering(false);
    }
  };

  const swapGames = (draggedId: number, targetId: number) => {
    if (draggedId === targetId || !canReorder) return;

    const targetPosition = games.findIndex((game) => game.igdbId === targetId);
    if (targetPosition < 0) return;
    void reorderGame(draggedId, targetPosition);
  };

  const handleGameDragOver = (event: DragEvent<HTMLAnchorElement>, gameId: number) => {
    if (!canReorder || draggedGameId === null || draggedGameId === gameId) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setDropTarget((current) => (current === gameId ? current : gameId));
  };

  const handleGamesContainerDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!canReorder || draggedGameId === null) return;

    event.preventDefault();
    const edgeSize = Math.min(88, Math.max(48, window.innerHeight * 0.18));
    const distanceFromTop = event.clientY;
    const distanceFromBottom = window.innerHeight - event.clientY;
    const maxScrollStep = 14;

    if (distanceFromTop >= 0 && distanceFromTop < edgeSize) {
      const intensity = 1 - distanceFromTop / edgeSize;
      document.documentElement.scrollTop -= Math.ceil(maxScrollStep * intensity);
    } else if (distanceFromBottom >= 0 && distanceFromBottom < edgeSize) {
      const intensity = 1 - distanceFromBottom / edgeSize;
      document.documentElement.scrollTop += Math.ceil(maxScrollStep * intensity);
    }
  };

  const handleGameDrop = (event: DragEvent<HTMLAnchorElement>, gameId: number) => {
    event.preventDefault();
    const droppedId = Number(event.dataTransfer.getData('text/plain'));
    const sourceId = draggedGameId ?? droppedId;
    if (Number.isSafeInteger(sourceId)) swapGames(sourceId, gameId);
    setDraggedGameId(null);
    setDropTarget(null);
  };

  const handleReorderKeyDown = (event: KeyboardEvent<HTMLAnchorElement>, gameId: number) => {
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    const currentPosition = games.findIndex((game) => game.igdbId === gameId);
    void reorderGame(gameId, currentPosition + (event.key === 'ArrowUp' ? -1 : 1));
  };

  return (
    <article
      aria-busy={saving || busyGameId !== null || isReordering || undefined}
      aria-describedby={listDescription ? descriptionId : undefined}
      aria-labelledby={titleId}
    >
      <header className="list-details-banner relative rounded-2xl border border-border bg-modal px-5 py-5 sm:px-7 sm:py-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center">
          {covers.length > 0 ? (
            <div className="grid h-36 w-full shrink-0 grid-cols-3 overflow-hidden border border-border bg-bg-secondary sm:w-52">
              {covers.map((cover, index) => (
                <img
                  alt={`Capa de ${list.name} ${String(index + 1)}`}
                  className="h-full w-full object-cover"
                  key={`${String(list.id)}:${String(index)}:${cover}`}
                  src={cover}
                />
              ))}
            </div>
          ) : (
            <div className="flex h-28 w-full shrink-0 items-center justify-center border border-border bg-bg-secondary text-content-primary sm:h-36 sm:w-52">
              <Gamepad2 aria-hidden="true" size={32} strokeWidth={1.5} />
            </div>
          )}
          <div className="min-w-0 flex-1 space-y-2">
            <span className="inline-flex rounded-md bg-brand-bright/10 px-2 py-1 text-xs font-medium text-text-muted">
              {list.systemKey === null ? 'Privada' : 'Lista do sistema'}
            </span>
            <h1
              className="break-words font-heading text-2xl font-semibold text-content-primary sm:text-3xl"
              id={titleId}
            >
              {list.name}
            </h1>
            {listDescription ? (
              <p className="break-words text-sm leading-6 text-text-muted" id={descriptionId}>
                {listDescription}
              </p>
            ) : null}
            <p className="text-xs font-semibold text-content-primary">
              {gamesState.status === 'success'
                ? `${String(games.length)} ${games.length === 1 ? 'jogo' : 'jogos'}`
                : `${String(list.gameCount)} ${list.gameCount === 1 ? 'jogo' : 'jogos'}`}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2 sm:self-start">
            {list.systemKey === null ? (
              <button
                className={`${listActionClassName} border-border bg-bg-secondary text-content-primary hover:bg-brand-bright/30 hover:text-brand-ink`}
                disabled={saving || busyGameId !== null || isReordering}
                onClick={() => {
                  setEditing((current) => !current);
                  setErrorMessage(null);
                }}
                type="button"
              >
                <Pencil aria-hidden="true" size={18} strokeWidth={1.5} />
                {editing ? 'Cancelar edição' : 'Editar'}
              </button>
            ) : null}
            <button
              className={addGamesClassName}
              disabled={saving || busyGameId !== null || isReordering}
              onClick={() => {
                setAdding(true);
              }}
              type="button"
            >
              <Plus aria-hidden="true" size={18} strokeWidth={1.5} />
              Adicionar jogos
            </button>
          </div>
        </div>
      </header>

      {editing ? (
        <form
          className="space-y-4 border-b border-border px-5 py-5 sm:px-7"
          onSubmit={(event) => {
            void saveList(event);
          }}
        >
          <div>
            <label
              className="mb-2 block text-sm font-semibold text-content-primary"
              htmlFor="edit-list-name"
            >
              Nome da lista
            </label>
            <input
              className="min-h-11 w-full rounded-xl border border-border bg-bg-secondary px-4 text-content-primary outline-none transition-colors duration-150 placeholder:text-text-muted focus:border-brand focus:ring-2 focus:ring-brand-bright/30"
              id="edit-list-name"
              maxLength={80}
              onChange={(event) => {
                setName(event.target.value);
              }}
              ref={nameInputRef}
              value={name}
            />
          </div>
          <div>
            <label
              className="mb-2 block text-sm font-semibold text-content-primary"
              htmlFor="edit-list-description"
            >
              Descrição
            </label>
            <textarea
              className="min-h-24 w-full resize-y rounded-xl border border-border bg-bg-secondary px-4 py-3 text-content-primary outline-none transition-colors duration-150 placeholder:text-text-muted focus:border-brand focus:ring-2 focus:ring-brand-bright/30"
              id="edit-list-description"
              maxLength={500}
              onChange={(event) => {
                setDescription(event.target.value);
              }}
              value={description}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              className="min-h-11 rounded-xl border border-border px-4 text-sm font-semibold text-content-primary disabled:opacity-60"
              disabled={saving}
              onClick={() => {
                setName(list.name);
                setDescription(list.description ?? '');
                setEditing(false);
                setErrorMessage(null);
              }}
              type="button"
            >
              Cancelar
            </button>
            <button
              className="inline-flex min-h-11 items-center gap-2 cut-corner-button bg-brand px-4 text-sm font-semibold text-brand-ink transition-colors duration-150 hover:bg-brand-hover hover:text-brand-ink disabled:cursor-not-allowed disabled:opacity-60"
              disabled={saving}
              type="submit"
            >
              {saving ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="animate-spin"
                  size={18}
                  strokeWidth={1.5}
                />
              ) : null}
              {saving ? 'Salvando…' : 'Salvar alterações'}
            </button>
          </div>
        </form>
      ) : null}

      <section
        aria-label="Jogos da lista"
        className="flex min-w-0 flex-col pt-8 pb-5 sm:pt-10"
        id={`${descriptionId}-games`}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              className="scroll-mt-20 font-heading text-lg font-semibold text-content-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright"
              ref={gamesHeadingRef}
              tabIndex={-1}
            >
              Jogos
            </h2>
            {coverSelectionLoading ? (
              <div
                className="mt-1 flex gap-2"
                role="status"
                aria-label="Carregando capas escolhidas"
              >
                {[0, 1, 2].map((index) => (
                  <Skeleton className="h-10 w-8" key={index} />
                ))}
              </div>
            ) : null}
            {coverSelectionError ? (
              <button
                className="mt-1 text-xs font-semibold text-red-700 underline underline-offset-2"
                onClick={() => {
                  setCoverSelectionState({ listId: list.id, status: 'loading' });
                  void loadCoverSelection();
                }}
                type="button"
              >
                Não foi possível carregar as capas. Tentar novamente
              </button>
            ) : null}
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap sm:justify-end">
            <label className="flex min-h-11 min-w-[min(100%,18rem)] flex-1 items-center gap-2 rounded-xl border border-border bg-bg-secondary px-3 text-text-muted focus-within:border-brand/70 sm:flex-none">
              <Search aria-hidden="true" size={18} strokeWidth={1.5} />
              <span className="sr-only">Buscar nesta lista</span>
              <input
                className="min-w-0 flex-1 bg-transparent text-sm text-content-primary outline-none placeholder:text-text-muted"
                onChange={(event) => {
                  setQuery(event.target.value);
                  setGamesPage(0);
                }}
                placeholder="Buscar nesta lista"
                type="search"
                value={query}
              />
            </label>
            <div
              aria-label="Modo de exibição dos jogos"
              className="inline-flex h-11 shrink-0 items-stretch gap-1 rounded-xl bg-bg-secondary p-1"
              role="group"
            >
              <button
                aria-controls={`${descriptionId}-games`}
                aria-pressed={gamesView === 'grid'}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright ${gamesView === 'grid' ? 'bg-brand-bright/20 text-content-primary ring-1 ring-inset ring-border' : 'text-text-muted hover:text-content-primary'}`}
                onClick={() => {
                  changeGamesView('grid');
                }}
                type="button"
              >
                <Grid2X2 aria-hidden="true" size={18} strokeWidth={1.5} />
                Grade
              </button>
              <button
                aria-controls={`${descriptionId}-games`}
                aria-pressed={gamesView === 'list'}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright ${gamesView === 'list' ? 'bg-brand-bright/20 text-content-primary ring-1 ring-inset ring-border' : 'text-text-muted hover:text-content-primary'}`}
                onClick={() => {
                  changeGamesView('list');
                }}
                type="button"
              >
                <ListIcon aria-hidden="true" size={18} strokeWidth={1.5} />
                Lista
              </button>
            </div>
          </div>
        </div>

        {gamesState.status === 'loading' ? (
          <ListGamesLoading grid={gamesView === 'grid'} />
        ) : gamesState.status === 'error' ? (
          <div className="rounded-xl border border-red-400/30 bg-red-500/10 p-5 text-center">
            <p className="text-sm text-red-700" role="alert">
              {gameLoadErrorMessage}
            </p>
            <button
              className="mt-3 rounded-lg border border-red-200/30 px-4 py-2 text-sm font-semibold text-red-700"
              onClick={() => {
                void loadGames();
              }}
              type="button"
            >
              Tentar novamente
            </button>
          </div>
        ) : games.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border px-5 py-8 text-center">
            <Gamepad2 aria-hidden="true" className="mx-auto text-text-muted" size={28} />
            <p className="mt-3 text-sm text-text-muted">Esta lista ainda não tem jogos.</p>
            <button
              className={`mt-4 ${addGamesClassName}`}
              onClick={() => {
                setAdding(true);
              }}
              type="button"
            >
              <Plus aria-hidden="true" size={18} strokeWidth={1.5} /> Adicionar jogos
            </button>
          </div>
        ) : visibleGames.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-text-muted">
            Nenhum jogo corresponde à busca.
          </p>
        ) : (
          <div
            className="min-h-0 overflow-auto rounded-xl border border-border"
            onDragOver={handleGamesContainerDragOver}
          >
            {gamesView === 'list' ? (
              <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-center gap-3 border-b border-border/70 bg-surface px-3 py-3 text-sm font-semibold text-content-primary sm:px-5">
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
                  <span>Jogo</span>
                  <span className="hidden sm:block">Lançamento</span>
                </div>
                <span className="text-center">Ações</span>
              </div>
            ) : null}
            <ul
              className={
                gamesView === 'grid'
                  ? 'grid grid-cols-2 gap-4 p-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6'
                  : ''
              }
            >
              {displayedGames.map((game) => {
                const position = games.findIndex((item) => item.igdbId === game.igdbId);
                const isDropTarget = dropTarget === game.igdbId;
                const isCoverSelected = selectedCoverIds.includes(game.igdbId);
                const selectedCoverPosition = selectedCoverIds.indexOf(game.igdbId) + 1;
                const cannotAddCover = !isCoverSelected && selectedCoverIds.length >= 3;
                const coverButton =
                  game.coverUrl === null ? null : (
                    <button
                      aria-label={
                        isCoverSelected
                          ? `Remover ${game.name} da capa ${String(selectedCoverPosition)} da lista`
                          : `Usar ${game.name} na capa da lista`
                      }
                      aria-pressed={isCoverSelected}
                      className={
                        gamesView === 'grid'
                          ? `absolute top-2 left-2 z-10 flex size-8 items-center justify-center rounded-md [&_svg]:size-4 shadow-lg backdrop-blur-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-brand-bright ${isCoverSelected ? 'bg-brand text-brand-ink hover:bg-brand-hover' : 'bg-black/65 text-white hover:bg-brand-hover hover:text-brand-ink'}`
                          : `relative flex h-11 w-10 items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-brand-bright ${isCoverSelected ? 'bg-brand/15 text-brand-bright' : 'text-text-muted enabled:hover:bg-brand/10 enabled:hover:text-brand-bright'}`
                      }
                      disabled={
                        coverSelectionLoading ||
                        coverSelectionError ||
                        coverSelectionSaving ||
                        saving ||
                        busyGameId !== null ||
                        isReordering ||
                        cannotAddCover
                      }
                      onClick={() => {
                        void toggleCoverGame(game);
                      }}
                      title={
                        cannotAddCover
                          ? 'Você já escolheu três capas. Remova uma para escolher outra.'
                          : isCoverSelected
                            ? `Remover capa ${String(selectedCoverPosition)} da lista`
                            : 'Usar como capa da lista'
                      }
                      type="button"
                    >
                      <Image aria-hidden="true" size={18} strokeWidth={1.5} />
                      {isCoverSelected ? (
                        <span
                          aria-hidden="true"
                          className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-brand text-[10px] font-semibold text-brand-ink ring-1 ring-surface"
                        >
                          {String(selectedCoverPosition)}
                        </span>
                      ) : null}
                    </button>
                  );
                const removeButton = (
                  <button
                    aria-label={`Remover ${game.name} da lista`}
                    className={
                      gamesView === 'grid'
                        ? 'absolute top-2 right-2 z-10 flex size-8 items-center justify-center rounded-md [&_svg]:size-4 bg-black/65 text-white shadow-lg backdrop-blur-sm transition-colors hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-brand-bright'
                        : 'flex h-11 w-10 items-center justify-center rounded-lg text-text-muted transition-colors duration-150 enabled:hover:bg-red-500/10 enabled:hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-brand-bright'
                    }
                    disabled={busyGameId !== null || saving || isReordering}
                    onClick={() => {
                      void removeGame(game);
                    }}
                    type="button"
                  >
                    {busyGameId === game.igdbId ? (
                      <LoaderCircle
                        aria-hidden="true"
                        className="animate-spin"
                        size={18}
                        strokeWidth={1.5}
                      />
                    ) : (
                      <X aria-hidden="true" size={18} strokeWidth={1.5} />
                    )}
                  </button>
                );
                const itemClassName =
                  gamesView === 'grid'
                    ? `relative flex w-full min-w-0 flex-col overflow-hidden rounded-xl transition-transform duration-200 ease-out hover:-translate-y-1 hover:scale-[1.02] ${canReorder ? 'cursor-grab active:cursor-grabbing' : ''} ${draggedGameId === game.igdbId ? 'scale-[0.98] opacity-40' : ''} ${isDropTarget ? 'scale-[1.03] ring-2 ring-brand-bright' : ''} ${swappedGameIds.has(game.igdbId) ? 'scale-[1.02] ring-2 ring-brand-bright/70' : ''}`
                    : `grid grid-cols-[minmax(0,1fr)_5.5rem] items-center gap-3 border-b border-border/50 px-3 py-2.5 transition-colors last:border-b-0 focus-within:bg-surface-hover hover:bg-surface-hover sm:px-5 ${canReorder ? 'cursor-grab active:cursor-grabbing' : ''} ${draggedGameId === game.igdbId ? 'opacity-50' : ''} ${isDropTarget ? 'bg-brand/10 ring-1 ring-inset ring-brand-bright' : swappedGameIds.has(game.igdbId) ? 'bg-brand/15 ring-1 ring-inset ring-brand-bright/70' : 'even:bg-bg-secondary'}`;

                return (
                  <li className={itemClassName} key={game.igdbId}>
                    <Link
                      aria-description={
                        canReorder
                          ? `Posição ${String(position + 1)} de ${String(games.length)}. Use Alt e as setas para trocar com um jogo adjacente.`
                          : undefined
                      }
                      aria-keyshortcuts={canReorder ? 'Alt+ArrowUp Alt+ArrowDown' : undefined}
                      aria-label={`Ver detalhes de ${game.name}`}
                      className={
                        gamesView === 'grid'
                          ? 'group flex min-w-0 flex-1 flex-col outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright'
                          : 'group grid min-w-0 grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1 rounded-sm outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright sm:grid-cols-[2.5rem_minmax(0,1fr)_10rem]'
                      }
                      draggable={canReorder}
                      onDragEnd={() => {
                        setDraggedGameId(null);
                        setDropTarget(null);
                      }}
                      onDragOver={(event) => {
                        handleGameDragOver(event, game.igdbId);
                      }}
                      onDragStart={(event) => {
                        event.dataTransfer.clearData();
                        event.dataTransfer.effectAllowed = 'move';
                        event.dataTransfer.setData('text/plain', String(game.igdbId));
                        setDraggedGameId(game.igdbId);
                        setErrorMessage(null);
                      }}
                      onDrop={(event) => {
                        handleGameDrop(event, game.igdbId);
                      }}
                      onKeyDown={(event) => {
                        handleReorderKeyDown(event, game.igdbId);
                      }}
                      to={`/jogos/${String(game.igdbId)}`}
                    >
                      {gamesView === 'grid' ? (
                        <>
                          <div
                            className="aspect-video w-full overflow-hidden rounded-xl"
                            title={game.name}
                          >
                            {game.coverUrl === null ? (
                              <span className="flex size-full items-center justify-center text-text-muted">
                                <Gamepad2 aria-hidden="true" size={32} />
                              </span>
                            ) : (
                              <img
                                alt={`Capa de ${game.name}`}
                                className="size-full object-cover"
                                draggable={false}
                                loading="lazy"
                                src={game.coverUrl}
                              />
                            )}
                          </div>
                          <span
                            className="mt-2 line-clamp-2 break-words text-left text-sm font-semibold leading-5 text-content-primary group-hover:text-brand-bright"
                            title={game.name}
                          >
                            {game.name}
                          </span>
                        </>
                      ) : (
                        <>
                          <div className="row-span-2 aspect-[3/4] w-full self-center overflow-hidden rounded-md bg-surface ring-1 ring-inset ring-border/60 sm:row-span-1">
                            {game.coverUrl === null ? (
                              <span className="flex size-full items-center justify-center text-text-muted">
                                <Gamepad2 aria-hidden="true" size={18} strokeWidth={1.5} />
                              </span>
                            ) : (
                              <img
                                alt={`Capa de ${game.name}`}
                                className="size-full object-cover"
                                draggable={false}
                                loading="lazy"
                                src={game.coverUrl}
                              />
                            )}
                          </div>
                          <span className="min-w-0 self-end text-sm font-semibold leading-snug break-words text-content-primary group-hover:text-brand-bright sm:self-center sm:text-base">
                            {game.name}
                          </span>
                          <span className="col-start-2 flex items-start gap-1.5 self-start text-xs leading-snug text-text-muted tabular-nums sm:col-start-3 sm:items-center sm:self-center sm:text-sm">
                            <CalendarDays
                              aria-hidden="true"
                              className="shrink-0"
                              size={16}
                              strokeWidth={1.5}
                            />
                            {formatReleaseDate(game.releaseDate)}
                          </span>
                        </>
                      )}
                    </Link>
                    {gamesView === 'grid' ? (
                      <>
                        {coverButton}
                        {removeButton}
                      </>
                    ) : (
                      <div className="flex items-center justify-end gap-1">
                        {coverButton}
                        {removeButton}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {pageCount > 1 ? (
              <nav
                aria-label="Paginação dos jogos"
                className="flex items-center justify-center gap-2 border-t border-border/70 bg-bg-secondary p-2.5 sm:gap-4"
              >
                <button
                  aria-label="Página anterior"
                  className={gamesPageButtonClassName}
                  disabled={currentPage === 0}
                  onClick={() => {
                    changeGamesPage(currentPage - 1);
                  }}
                  type="button"
                >
                  <ChevronLeft aria-hidden="true" size={16} />
                  Anterior
                </button>
                <span
                  aria-live="polite"
                  className="text-center text-sm text-text-muted tabular-nums"
                >
                  Página {String(currentPage + 1)} de {String(pageCount)}
                </span>
                <button
                  aria-label="Próxima página"
                  className={gamesPageButtonClassName}
                  disabled={currentPage === pageCount - 1}
                  onClick={() => {
                    changeGamesPage(currentPage + 1);
                  }}
                  type="button"
                >
                  Próxima
                  <ChevronRight aria-hidden="true" size={16} />
                </button>
              </nav>
            ) : null}
          </div>
        )}

        {errorMessage === null ? null : (
          <p className="mt-3 text-sm text-red-700" role="alert">
            {errorMessage}
          </p>
        )}
        <p aria-live="polite" className="sr-only" role="status">
          {reorderAnnouncement}
        </p>
      </section>
      {adding && (
        <AddGamesToListModal
          list={list}
          onClose={closeAddGames}
          onSave={async (games) => {
            await addGamesToList(games, list.id);
            void loadGames();
            void loadCoverSelection();
          }}
        />
      )}
    </article>
  );
}
