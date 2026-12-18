import { Outlet } from 'react-router';

import { TierListsSection } from '@/features/tier-lists/components/TierListsSection';
import { PageHeading } from '@/shared/components/page-heading/PageHeading';

export function TierListsPage() {
  return (
    <div>
      <PageHeading
        title="Tier Lists"
        titleAccent
        titleClassName="font-heading text-xl font-semibold text-text-primary sm:text-2xl"
      />
      <div className="mt-8">
        <TierListsSection />
      </div>
      <Outlet />
    </div>
  );
}
