import { ChevronLeft, ChevronRight, Pin, Search, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, Outlet, useSearchParams } from 'react-router';

import { DeleteListModal } from '@/features/lists/components/DeleteListModal';
import { ListCardActions } from '@/features/lists/components/ListCardActions';
import { isListsOperationCancelled, useLists } from '@/features/lists/context/ListsProvider';
import { normalizeListSearch, type UserListSummary } from '@/features/lists/model/lists';
import { TierListCard } from '@/features/tier-lists/components/TierListCard';
import { useTierLists } from '@/features/tier-lists/hooks/use-tier-lists';
import { CreateCardLink } from '@/shared/components/CreateCardLink';
import { EmptyListLogo } from '@/shared/components/EmptyListLogo';
import { headerRoutes } from '@/shared/components/header/header.config';
import { ListCardsLoading } from '@/shared/components/LoadingSkeletons';

import type { TierListSummary } from '@/features/tier-lists/model/tier-lists';

const LISTS_PER_PAGE = 10;

type CollectionItem =
  | { readonly kind: 'list'; readonly list: UserListSummary }
  | { readonly kind: 'tier'; readonly list: TierListSummary };

interface ListSummaryProps {
  readonly list: UserListSummary;
  readonly onDelete: (list: UserListSummary) => void;
  readonly onToggleFavorite: (listId: number, desired: boolean) => Promise<void>;
}

function ListSummary({ list, onDelete, onToggleFavorite }: ListSummaryProps) {
  const listPath = headerRoutes.lists + '/' + String(list.id);
  const covers = list.covers
    .filter((cover): cover is string => typeof cover === 'string' && cover.length > 0)
    .slice(0, 3);
  const coverColumnClass =
    covers.length === 1 ? 'grid-cols-1' : covers.length === 2 ? 'grid-cols-2' : 'grid-cols-3';
  return (
    <article className="group relative overflow-hidden rounded-xl border border-border bg-surface transition-colors duration-150 hover:border-brand-bright/70">
      <Link
        aria-label={`Abrir detalhes da lista ${list.name}`}
        className="flex h-full w-full flex-col overflow-hidden text-left focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-brand-bright"
        to={listPath}
      >
        {list.gameCount === 0 ? (
          <div className="flex aspect-[2/1] w-full shrink-0 items-center justify-center bg-bg-secondary px-6">
            <EmptyListLogo />
          </div>
        ) : covers.length > 0 ? (
          <div
            className={`grid aspect-[2/1] w-full shrink-0 overflow-hidden bg-bg-secondary ${coverColumnClass}`}
          >
            {covers.map((cover, index) => (
              <img
                alt={`Capa de ${list.name} ${String(index + 1)}`}
                className="h-full w-full object-cover brightness-[0.85]"
                key={`${String(list.id)}:${String(index)}:${cover}`}
                src={cover}
              />
            ))}
          </div>
        ) : (
          <div aria-hidden="true" className="aspect-[2/1] w-full shrink-0 bg-bg-secondary" />
        )}
        <div className="list-card-footer-texture flex w-full flex-1 items-center justify-between gap-3 border-t border-border px-3 py-2.5">
          <h2 className="flex min-h-8 min-w-0 flex-1 items-center gap-2 font-heading text-sm leading-5 font-semibold text-content-primary">
            {list.systemKey === null ? null : (
              <Pin
                aria-hidden="true"
                className="shrink-0 text-brand-bright"
                size={16}
                strokeWidth={1.5}
              />
            )}
            <span className="line-clamp-2 break-words" title={list.name}>
              {list.name}
            </span>
          </h2>
          <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-text-muted">
            {String(list.gameCount)} {list.gameCount === 1 ? 'jogo' : 'jogos'}
          </span>
        </div>
      </Link>
      <ListCardActions
        editTo={list.systemKey === null ? listPath : undefined}
        favorite={list.isFavorite === true}
        name={list.name}
        onDelete={() => {
          onDelete(list);
        }}
        onToggleFavorite={(desired) => onToggleFavorite(list.id, desired)}
      />
    </article>
  );
}

export function MyListsPage({ favoritesOnly = false }: { readonly favoritesOnly?: boolean }) {
  const [searchQuery, setSearchQuery] = useState('');
  const normalizedSearchQuery = normalizeListSearch(searchQuery.trim());
  const isSearching = normalizedSearchQuery.length > 0;
  const lists = useLists();
  const { deleteList, listsState, loadLists, scopeVersion, setListFavorite } = lists;
  const tierLists = useTierLists({ enabled: favoritesOnly, favoritesOnly: true });
  const [searchParams] = useSearchParams();
  const legacyId = searchParams.get('lista');
  const [deleteTarget, setDeleteTarget] = useState<{
    readonly item: CollectionItem;
    readonly scopeVersion: number;
  } | null>(null);
  const [isDeletingList, setIsDeletingList] = useState(false);
  const [deleteErrorMessage, setDeleteErrorMessage] = useState<string | null>(null);
  const [favoriteErrorMessage, setFavoriteErrorMessage] = useState<string | null>(null);
  const [listsPage, setListsPage] = useState(0);
  const activeDeleteItem = deleteTarget?.scopeVersion === scopeVersion ? deleteTarget.item : null;
  const systemLists =
    listsState.status === 'success'
      ? listsState.lists.filter((list) => list.systemKey !== null)
      : [];
  const userLists =
    listsState.status === 'success'
      ? listsState.lists.filter((list) => list.systemKey === null)
      : [];
  const allLists = [...systemLists, ...userLists];
  const collection: CollectionItem[] = allLists
    .filter((list) => !favoritesOnly || list.isFavorite === true)
    .map((list) => ({ kind: 'list', list }));
  if (favoritesOnly && tierLists.state.status === 'success') {
    collection.push(
      ...tierLists.state.lists
        .filter((list) => list.isFavorite)
        .map((list) => ({ kind: 'tier' as const, list })),
    );
  }
  const loading =
    listsState.status === 'idle' ||
    listsState.status === 'loading' ||
    tierLists.state.status === 'loading';
  const tierLoadError = favoritesOnly && tierLists.state.status === 'error';
  const hasLoadError = listsState.status === 'error' || tierLoadError;
  const showCreateCard = !favoritesOnly && !isSearching;
  const displayedLists = isSearching
    ? collection.filter(({ list }) =>
        normalizeListSearch(list.name).includes(normalizedSearchQuery),
      )
    : collection;
  const pageCount = Math.ceil(displayedLists.length / LISTS_PER_PAGE);
  const currentPage = Math.min(listsPage, Math.max(0, pageCount - 1));
  const visibleLists = displayedLists.slice(
    currentPage * LISTS_PER_PAGE,
    (currentPage + 1) * LISTS_PER_PAGE,
  );

  useEffect(() => {
    setListsPage((page) => Math.min(page, Math.max(0, pageCount - 1)));
  }, [pageCount]);

  useEffect(() => {
    setListsPage(0);
  }, [searchQuery]);

  const closeDeleteModal = useCallback(() => {
    setDeleteTarget(null);
    setDeleteErrorMessage(null);
  }, []);
  const confirmDeleteList = async () => {
    if (activeDeleteItem === null || isDeletingList) return;

    setIsDeletingList(true);
    setDeleteErrorMessage(null);
    try {
      if (activeDeleteItem.kind === 'tier') {
        await tierLists.deleteList(activeDeleteItem.list.id);
      } else {
        await deleteList(activeDeleteItem.list.id);
      }
      setDeleteTarget(null);
    } catch (error) {
      if (!isListsOperationCancelled(error)) {
        setDeleteErrorMessage(
          error instanceof Error
            ? error.message
            : 'Não foi possível excluir esta lista. Tente novamente.',
        );
      }
    } finally {
      setIsDeletingList(false);
    }
  };

  useEffect(() => {
    if (listsState.status === 'idle') void loadLists();
  }, [listsState.status, loadLists]);

  const toggleListFavorite = useCallback(
    async (listId: number, desired: boolean) => {
      setFavoriteErrorMessage(null);
      try {
        await setListFavorite(listId, desired);
      } catch (error) {
        if (!isListsOperationCancelled(error)) {
          setFavoriteErrorMessage(
            error instanceof Error
              ? error.message
              : 'Não foi possível atualizar os favoritos. Tente novamente.',
          );
        }
      }
    },
    [setListFavorite],
  );
  const toggleTierFavorite = async (listId: number, favorite: boolean) => {
    setFavoriteErrorMessage(null);
    try {
      await tierLists.setFavorite(listId, favorite);
    } catch {
      setFavoriteErrorMessage('Não foi possível atualizar os favoritos. Tente novamente.');
    }
  };
  if (legacyId && /^\d+$/.test(legacyId))
    return <Navigate replace to={headerRoutes.lists + '/' + legacyId} />;
  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="flex items-center gap-2 font-heading text-xl font-semibold text-text-primary sm:text-2xl">
          <span
            aria-hidden="true"
            className="h-6 w-1.5 shrink-0 -translate-y-0.5 rounded-full bg-brand"
          />
          {isSearching ? 'Resultados da busca' : favoritesOnly ? 'Favoritos' : 'Minhas listas'}
        </h1>
        <div aria-label="Buscar listas" className="relative w-full sm:w-72" role="search">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-text-muted"
            size={18}
            strokeWidth={1.8}
          />
          <input
            aria-label="Buscar listas pelo nome"
            autoComplete="off"
            className="h-11 w-full rounded-lg border border-border bg-surface pr-10 pl-10 text-sm text-content-primary placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright [&::-webkit-search-cancel-button]:hidden"
            maxLength={80}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Buscar listas..."
            type="search"
            value={searchQuery}
          />
          {searchQuery.length > 0 ? (
            <button
              aria-label="Limpar busca de listas"
              className="absolute top-1/2 right-1 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-text-muted hover:text-text-primary focus-visible:outline-2 focus-visible:outline-brand-bright"
              onClick={() => setSearchQuery('')}
              type="button"
            >
              <X aria-hidden="true" size={18} strokeWidth={1.8} />
            </button>
          ) : null}
        </div>
      </div>

      <section aria-label={favoritesOnly ? 'Listas favoritas' : 'Suas listas'} className="mt-8">
        {favoriteErrorMessage === null ? null : (
          <p
            className="mb-4 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-700"
            role="alert"
          >
            {favoriteErrorMessage}
          </p>
        )}
        {listsState.status === 'error' ? (
          <div className="mb-5 rounded-2xl border border-red-400/30 bg-red-500/10 p-6 text-center">
            <p className="text-sm text-red-700" role="alert">
              {listsState.message}
            </p>
            <button
              className="mt-4 rounded-xl border border-red-200/30 px-4 py-2 text-sm font-medium text-red-700"
              onClick={() => void loadLists()}
              type="button"
            >
              Tentar novamente
            </button>
          </div>
        ) : null}
        {tierLoadError ? (
          <div className="mb-5 rounded-2xl border border-red-400/30 bg-red-500/10 p-6 text-center">
            <p className="text-sm text-red-700" role="alert">
              Não foi possível carregar as Tier Lists favoritas.
            </p>
            <button
              className="mt-4 rounded-xl border border-red-200/30 px-4 py-2 text-sm font-medium text-red-700"
              onClick={tierLists.retry}
              type="button"
            >
              Tentar novamente
            </button>
          </div>
        ) : null}
        {loading ? (
          <ListCardsLoading />
        ) : !favoritesOnly && hasLoadError ? null : (
          <div>
            {isSearching ? (
              <p className="mb-5 text-sm text-text-muted" role="status">
                {displayedLists.length === 0 && !hasLoadError
                  ? 'Nenhuma lista encontrada.'
                  : `${String(displayedLists.length)} ${displayedLists.length === 1 ? 'lista encontrada' : 'listas encontradas'}.`}
              </p>
            ) : displayedLists.length === 0 && !hasLoadError ? (
              <p className="mb-5 text-sm text-text-muted">
                {favoritesOnly
                  ? 'Nenhuma lista favorita ainda. Use o coração em Minhas listas ou Tier Lists para adicionar uma.'
                  : 'Você ainda não criou nenhuma lista.'}
              </p>
            ) : null}
            {visibleLists.length > 0 || showCreateCard ? (
              <div className="grid gap-x-3 gap-y-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {visibleLists.map((item) => {
                  const onDelete = () => {
                    setDeleteErrorMessage(null);
                    setDeleteTarget({ item, scopeVersion });
                  };
                  return item.kind === 'tier' ? (
                    <TierListCard
                      key={`tier-${String(item.list.id)}`}
                      list={item.list}
                      onDelete={onDelete}
                      onToggleFavorite={(favorite) => toggleTierFavorite(item.list.id, favorite)}
                    />
                  ) : (
                    <ListSummary
                      key={`list-${String(item.list.id)}`}
                      list={item.list}
                      onDelete={onDelete}
                      onToggleFavorite={toggleListFavorite}
                    />
                  );
                })}
                {!showCreateCard ? null : (
                  <CreateCardLink label="Nova lista" to={headerRoutes.createList} />
                )}
              </div>
            ) : null}
            {pageCount > 1 ? (
              <nav
                aria-label="Paginação das listas"
                className="mt-5 flex flex-wrap items-center justify-center gap-3"
              >
                <button
                  aria-label="Página anterior"
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold text-content-primary transition-colors enabled:hover:border-border enabled:hover:bg-brand-bright/30 enabled:hover:text-brand-ink disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright"
                  disabled={currentPage === 0}
                  onClick={() => {
                    setListsPage((page) => Math.max(0, page - 1));
                  }}
                  type="button"
                >
                  <ChevronLeft aria-hidden="true" size={18} strokeWidth={1.5} />
                  Anterior
                </button>
                <span
                  aria-live="polite"
                  className="text-xs tabular-nums text-text-muted sm:text-sm"
                >
                  Página {String(currentPage + 1)} de {String(pageCount)}
                </span>
                <button
                  aria-label="Próxima página"
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold text-content-primary transition-colors enabled:hover:border-border enabled:hover:bg-brand-bright/30 enabled:hover:text-brand-ink disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright"
                  disabled={currentPage >= pageCount - 1}
                  onClick={() => {
                    setListsPage((page) => Math.min(pageCount - 1, page + 1));
                  }}
                  type="button"
                >
                  Próxima
                  <ChevronRight aria-hidden="true" size={18} strokeWidth={1.5} />
                </button>
              </nav>
            ) : null}
          </div>
        )}
      </section>
      {activeDeleteItem === null ? null : (
        <DeleteListModal
          errorMessage={deleteErrorMessage}
          isDeleting={isDeletingList}
          list={activeDeleteItem.list}
          tierList={activeDeleteItem.kind === 'tier'}
          onClose={closeDeleteModal}
          onConfirm={() => {
            void confirmDeleteList();
          }}
        />
      )}
      <Outlet />
    </>
  );
}
