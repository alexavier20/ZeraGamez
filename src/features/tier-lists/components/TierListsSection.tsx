import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';

import { useAuth } from '@/features/auth/context/AuthProvider';
import { createSupabaseTierListsRepository } from '@/features/tier-lists/api/tier-lists-repository';
import { EmptyListLogo } from '@/shared/components/EmptyListLogo';
import { ListCardsLoading } from '@/shared/components/LoadingSkeletons';
import { headerRoutes } from '@/shared/components/header/header.config';
import { getSupabaseClient } from '@/shared/supabase/client';

import type { TierListSummary } from '@/features/tier-lists/model/tier-lists';

type TierListsState =
  | { readonly status: 'loading' }
  | { readonly status: 'error' }
  | { readonly status: 'success'; readonly lists: readonly TierListSummary[] };

const sampleTiers = [
  { label: 'S', color: 'bg-brand text-brand-ink' },
  { label: 'A', color: 'bg-secondary text-brand-ink' },
  { label: 'B', color: 'bg-bg-secondary text-text-primary' },
  { label: 'C', color: 'bg-border text-text-primary' },
  { label: 'D', color: 'bg-app text-text-primary' },
] as const;

export function TierListsSection() {
  const { state: authState } = useAuth();
  const client = useMemo(() => getSupabaseClient(), []);
  const repository = useMemo(
    () => (client === null ? null : createSupabaseTierListsRepository(client)),
    [client],
  );
  const [state, setState] = useState<TierListsState>({ status: 'loading' });
  const [retryKey, setRetryKey] = useState(0);
  const userId = authState.status === 'authenticated' ? authState.user.id : null;

  useEffect(() => {
    if (repository === null || userId === null) return;

    let active = true;
    queueMicrotask(() => {
      if (active) setState({ status: 'loading' });
    });
    void repository
      .listSummaries(userId)
      .then((lists) => {
        if (active) setState({ status: 'success', lists });
      })
      .catch(() => {
        if (active) setState({ status: 'error' });
      });

    return () => {
      active = false;
    };
  }, [repository, retryKey, userId]);

  return (
    <section aria-label="Suas Tier Lists">
      {authState.status === 'loading' || (repository !== null && state.status === 'loading') ? (
        <ListCardsLoading tiers />
      ) : state.status !== 'success' || repository === null ? (
        <div className="rounded-2xl border border-red-400/30 bg-red-500/10 p-5 text-center">
          <p className="text-sm text-red-700" role="alert">
            Não foi possível carregar suas Tier Lists.
          </p>
          <button
            className="mt-3 rounded-xl border border-red-200/30 px-4 py-2 text-sm font-semibold text-red-700"
            onClick={() => {
              setRetryKey((value) => value + 1);
            }}
            type="button"
          >
            Tentar novamente
          </button>
        </div>
      ) : state.lists.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-surface p-8 text-center">
          <p className="text-text-muted">Você ainda não criou nenhuma Tier List.</p>
          <Link
            className="mt-5 inline-flex cut-corner-button bg-brand px-4 py-2.5 text-sm font-semibold text-brand-ink transition-colors duration-150 hover:bg-brand-hover hover:text-brand-ink"
            to={headerRoutes.createTierList}
          >
            Criar Tier List
          </Link>
        </div>
      ) : (
        <div className="grid gap-x-3 gap-y-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {state.lists.map((list) => (
            <Link
              className="group relative flex flex-col overflow-hidden rounded-xl border border-border bg-surface transition-colors duration-150 hover:border-brand-bright/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright"
              key={list.id}
              to={`${headerRoutes.tierLists}/${String(list.id)}`}
            >
              {list.gameCount === 0 ? (
                <div className="flex aspect-[2/1] w-full shrink-0 items-center justify-center bg-bg-secondary px-6">
                  <EmptyListLogo />
                </div>
              ) : (
                <div
                  aria-hidden="true"
                  className="grid aspect-[2/1] w-full shrink-0 grid-cols-5 overflow-hidden bg-bg-secondary brightness-[0.85]"
                >
                  {sampleTiers.map((tier) => (
                    <span
                      className={`${tier.color} grid place-items-center font-heading text-sm font-semibold`}
                      key={tier.label}
                    >
                      {tier.label}
                    </span>
                  ))}
                </div>
              )}
              <div className="surface-dot-texture flex w-full flex-1 items-center justify-between gap-3 border-t border-border px-3 py-2.5">
                <h3
                  className="flex min-h-8 min-w-0 flex-1 items-center font-heading text-sm leading-5 font-semibold text-content-primary"
                  title={list.name}
                >
                  <span className="line-clamp-2 break-words">{list.name}</span>
                </h3>
                <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-text-muted">
                  {String(list.gameCount)} {list.gameCount === 1 ? 'jogo' : 'jogos'}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
