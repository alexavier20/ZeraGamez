import { Plus } from 'lucide-react';
import { Link, Outlet } from 'react-router';

import { TierListsSection } from '@/features/tier-lists/components/TierListsSection';
import { headerRoutes } from '@/shared/components/header/header.config';

export function TierListsPage() {
  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <h1 className="flex items-center gap-2 font-heading text-xl font-semibold text-text-primary sm:text-2xl">
          <span
            aria-hidden="true"
            className="h-6 w-1.5 shrink-0 -translate-y-0.5 rounded-full bg-brand"
          />
          Tier Lists
        </h1>
        <Link
          className="group inline-flex min-h-11 shrink-0 items-center gap-2 cut-corner-button cut-corner-button-outline px-4 py-2.5 text-sm font-semibold text-text-primary transition-colors duration-150 hover:text-brand-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright"
          to={headerRoutes.createTierList}
        >
          <Plus
            aria-hidden="true"
            className="text-brand group-hover:text-brand-ink"
            size={18}
            strokeWidth={1.5}
          />
          <span>Nova Tier List</span>
        </Link>
      </div>
      <div className="mt-8">
        <TierListsSection />
      </div>
      <Outlet />
    </div>
  );
}
