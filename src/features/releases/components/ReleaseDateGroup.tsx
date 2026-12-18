import { CalendarDays } from 'lucide-react';

import { ReleaseCard } from '@/features/releases/components/ReleaseCard';
import {
  formatReleaseDate,
  getReleaseDayKind,
  type ReleaseGroup,
} from '@/features/releases/model/release-presentation';

import type { PendingReleaseAction } from '@/features/releases/components/ReleaseList';
import type * as React from 'react';

export interface ReleaseDateGroupProps {
  readonly generatedAt: string;
  readonly group: ReleaseGroup;
  readonly headingMode?: 'full' | 'relative';
  readonly onPendingActionConsumed?: () => void;
  readonly pendingAction?: PendingReleaseAction | null;
}

export function ReleaseDateGroup({
  generatedAt,
  group,
  headingMode = 'relative',
  onPendingActionConsumed,
  pendingAction,
}: ReleaseDateGroupProps): React.ReactElement {
  const pendingItemMatchesGroup = pendingAction?.releaseDate === group.releaseDate;
  const dayKind = getReleaseDayKind(group.releaseDate, generatedAt);
  const showTodayBadge = headingMode === 'relative' && dayKind === 'today';
  const showTomorrowLabel = headingMode === 'relative' && dayKind === 'tomorrow';
  const date = formatReleaseDate(group.releaseDate, headingMode === 'full');
  const headingId = `release-date-${group.releaseDate}`;

  return (
    <section aria-labelledby={headingId}>
      <h2
        className="release-date-texture relative flex flex-wrap items-center gap-2 rounded-xl border border-border-brand bg-surface py-6 pr-20 pl-4 font-heading text-lg font-semibold leading-snug text-text-primary sm:py-8 sm:pr-28 sm:pl-5 sm:text-xl"
        id={headingId}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-[calc(-1.5px-var(--release-column-gap))] hidden size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-brand bg-app ring-2 ring-app lg:block"
        />
        {dayKind !== 'today' ? (
          <CalendarDays
            aria-hidden="true"
            className="shrink-0 text-text-muted"
            size={18}
            strokeWidth={1.5}
          />
        ) : null}
        {showTodayBadge ? (
          <span className="rounded-md bg-brand px-2 py-1 text-xs font-semibold text-brand-ink">
            Hoje
          </span>
        ) : null}
        {showTodayBadge ? ' ' : null}
        <span>
          {showTomorrowLabel ? 'Amanhã — ' : null}
          <time dateTime={group.releaseDate}>{date}</time>
        </span>
        <img
          alt=""
          className="pointer-events-none absolute top-1/2 right-3 size-12 -translate-y-1/2 sm:right-5 sm:size-18"
          decoding="async"
          height={256}
          src="/assets/images/release-calendar.png"
          width={256}
        />
      </h2>

      <ul aria-labelledby={headingId} className="release-results-grid mt-7 list-none p-0 sm:mt-8">
        {group.items.map((item) => (
          <li
            className="sm:[content-visibility:auto] sm:[contain-intrinsic-size:340px]"
            key={item.id}
          >
            <ReleaseCard
              generatedAt={generatedAt}
              item={item}
              onPendingActionConsumed={
                pendingItemMatchesGroup && pendingAction.igdbId === item.id
                  ? onPendingActionConsumed
                  : undefined
              }
              pendingAction={
                pendingItemMatchesGroup && pendingAction.igdbId === item.id
                  ? pendingAction.type
                  : undefined
              }
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
