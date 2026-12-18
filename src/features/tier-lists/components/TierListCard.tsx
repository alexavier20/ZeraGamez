import { Link } from 'react-router';

import { ListCardActions } from '@/features/lists/components/ListCardActions';
import {
  tierColors,
  tierLabels,
  type TierListSummary,
} from '@/features/tier-lists/model/tier-lists';
import { EmptyListLogo } from '@/shared/components/EmptyListLogo';
import { headerRoutes } from '@/shared/components/header/header.config';

interface TierListCardProps {
  readonly list: TierListSummary;
  readonly onDelete: () => void;
  readonly onToggleFavorite: (favorite: boolean) => Promise<void>;
}

export function TierListCard({ list, onDelete, onToggleFavorite }: TierListCardProps) {
  const detailPath = `${headerRoutes.tierLists}/${String(list.id)}`;

  return (
    <article className="relative overflow-hidden rounded-xl border border-border bg-surface transition-colors duration-150 hover:border-brand-bright/70">
      <Link
        aria-label={`Abrir detalhes da Tier List ${list.name}`}
        className="flex h-full flex-col focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-brand-bright"
        to={detailPath}
      >
        {list.gameCount === 0 ? (
          <div className="flex aspect-[2/1] w-full shrink-0 items-center justify-center bg-bg-secondary px-6">
            <EmptyListLogo />
          </div>
        ) : (
          <div
            aria-hidden="true"
            className="grid aspect-[2/1] w-full shrink-0 grid-cols-5 overflow-hidden bg-bg-secondary"
          >
            {tierLabels.map((tier) => (
              <span
                className="grid place-items-center font-heading text-sm font-semibold text-brand-ink"
                key={tier}
                style={{ backgroundColor: tierColors[tier] }}
              >
                {tier}
              </span>
            ))}
          </div>
        )}
        <div className="surface-dot-texture flex w-full flex-1 items-center justify-between gap-3 border-t border-border px-3 py-2.5">
          <h2
            className="flex min-h-8 min-w-0 flex-1 items-center font-heading text-sm leading-5 font-semibold text-content-primary"
            title={list.name}
          >
            <span className="line-clamp-2 break-words">{list.name}</span>
          </h2>
          <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-text-muted">
            {String(list.gameCount)} {list.gameCount === 1 ? 'jogo' : 'jogos'}
          </span>
        </div>
      </Link>
      <ListCardActions
        editTo={`${detailPath}?editar=1`}
        favorite={list.isFavorite}
        name={list.name}
        onDelete={onDelete}
        onToggleFavorite={onToggleFavorite}
      />
    </article>
  );
}
