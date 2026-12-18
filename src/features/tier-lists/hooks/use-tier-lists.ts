import { useEffect, useMemo, useState } from 'react';

import { useAuth } from '@/features/auth/context/AuthProvider';
import { createSupabaseTierListsRepository } from '@/features/tier-lists/api/tier-lists-repository';
import { getSupabaseClient } from '@/shared/supabase/client';

import type { TierListSummary } from '@/features/tier-lists/model/tier-lists';

type TierListsState =
  | { readonly status: 'unavailable' | 'loading' | 'error' }
  | { readonly status: 'success'; readonly lists: readonly TierListSummary[] };

interface ScopedState {
  readonly scope: string;
  readonly state: TierListsState;
}

export function useTierLists({ enabled = true, favoritesOnly = false } = {}) {
  const { state: authState } = useAuth();
  const client = useMemo(() => (enabled ? getSupabaseClient() : null), [enabled]);
  const repository = useMemo(
    () => (client === null ? null : createSupabaseTierListsRepository(client)),
    [client],
  );
  const userId = authState.status === 'authenticated' ? authState.user.id : null;
  const scope = `${userId ?? ''}:${String(favoritesOnly)}`;
  const [snapshot, setSnapshot] = useState<ScopedState | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const state: TierListsState =
    !enabled || repository === null || (userId === null && authState.status !== 'loading')
      ? { status: 'unavailable' }
      : userId === null || snapshot?.scope !== scope
        ? { status: 'loading' }
        : snapshot.state;

  useEffect(() => {
    if (!enabled || repository === null || userId === null) return;

    let active = true;
    queueMicrotask(() => {
      if (active) setSnapshot({ scope, state: { status: 'loading' } });
    });
    void repository.listSummaries(userId, favoritesOnly).then(
      (lists) => {
        if (active) setSnapshot({ scope, state: { status: 'success', lists } });
      },
      () => {
        if (active) setSnapshot({ scope, state: { status: 'error' } });
      },
    );

    return () => {
      active = false;
    };
  }, [enabled, favoritesOnly, repository, retryKey, scope, userId]);

  const deleteList = async (id: number) => {
    if (repository === null || userId === null) throw new Error('Tier Lists indisponíveis.');
    await repository.deleteList(userId, id);
    setSnapshot((current) =>
      current?.scope === scope && current.state.status === 'success'
        ? {
            scope,
            state: {
              status: 'success',
              lists: current.state.lists.filter((list) => list.id !== id),
            },
          }
        : current,
    );
  };

  const setFavorite = async (id: number, favorite: boolean) => {
    if (repository === null || userId === null) throw new Error('Tier Lists indisponíveis.');
    await repository.setListFavorite(userId, id, favorite);
    setSnapshot((current) =>
      current?.scope === scope && current.state.status === 'success'
        ? {
            scope,
            state: {
              status: 'success',
              lists: current.state.lists.map((list) =>
                list.id === id ? { ...list, isFavorite: favorite } : list,
              ),
            },
          }
        : current,
    );
  };

  return {
    state,
    deleteList,
    setFavorite,
    retry: () => {
      setRetryKey((value) => value + 1);
    },
  };
}
