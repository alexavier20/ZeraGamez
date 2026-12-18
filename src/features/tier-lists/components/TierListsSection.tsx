import { useCallback, useState } from 'react';

import { useAuth } from '@/features/auth/context/AuthProvider';
import { DeleteListModal } from '@/features/lists/components/DeleteListModal';
import { useTierLists } from '@/features/tier-lists/hooks/use-tier-lists';
import { CreateCardLink } from '@/shared/components/CreateCardLink';
import { headerRoutes } from '@/shared/components/header/header.config';
import { ListCardsLoading } from '@/shared/components/LoadingSkeletons';

import { TierListCard } from './TierListCard';

import type { TierListSummary } from '@/features/tier-lists/model/tier-lists';

export function TierListsSection() {
  const { state: authState } = useAuth();
  const userId = authState.status === 'authenticated' ? authState.user.id : null;
  return <TierListsCollection key={userId} />;
}

function TierListsCollection() {
  const { state, deleteList, setFavorite, retry } = useTierLists();
  const lists = state.status === 'success' ? state.lists : [];
  const [deleteTarget, setDeleteTarget] = useState<TierListSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [favoriteError, setFavoriteError] = useState<string | null>(null);

  const closeDeleteModal = useCallback(() => {
    setDeleteTarget(null);
    setDeleteError(null);
  }, []);

  const confirmDelete = async () => {
    if (deleteTarget === null || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteList(deleteTarget.id);
      closeDeleteModal();
    } catch {
      setDeleteError('Não foi possível excluir a Tier List. Tente novamente.');
    } finally {
      setDeleting(false);
    }
  };

  const toggleFavorite = async (id: number, favorite: boolean) => {
    setFavoriteError(null);
    try {
      await setFavorite(id, favorite);
    } catch {
      setFavoriteError('Não foi possível atualizar os favoritos. Tente novamente.');
    }
  };

  return (
    <section aria-label="Suas Tier Lists" className="space-y-5">
      {favoriteError === null ? null : (
        <p className="text-sm text-red-700" role="alert">
          {favoriteError}
        </p>
      )}
      {state.status === 'loading' ? (
        <ListCardsLoading tiers />
      ) : state.status !== 'success' ? (
        <div className="rounded-2xl border border-red-400/30 bg-red-500/10 p-5 text-center">
          <p className="text-sm text-red-700" role="alert">
            Não foi possível carregar suas Tier Lists.
          </p>
          <button
            className="mt-3 rounded-xl border border-red-200/30 px-4 py-2 text-sm font-semibold text-red-700"
            onClick={retry}
            type="button"
          >
            Tentar novamente
          </button>
        </div>
      ) : lists.length === 0 ? (
        <p className="text-sm text-text-muted">Você ainda não criou nenhuma Tier List.</p>
      ) : null}
      <div className="grid gap-x-3 gap-y-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {lists.map((list) => (
          <TierListCard
            key={list.id}
            list={list}
            onDelete={() => {
              setDeleteError(null);
              setDeleteTarget(list);
            }}
            onToggleFavorite={(favorite) => toggleFavorite(list.id, favorite)}
          />
        ))}
        <CreateCardLink label="Nova Tier List" to={headerRoutes.createTierList} />
      </div>
      {deleteTarget === null ? null : (
        <DeleteListModal
          errorMessage={deleteError}
          isDeleting={deleting}
          list={deleteTarget}
          onClose={closeDeleteModal}
          onConfirm={() => void confirmDelete()}
          tierList
        />
      )}
    </section>
  );
}
