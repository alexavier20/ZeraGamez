import { Heart, Layers, List } from 'lucide-react';
import { useEffect } from 'react';
import { NavLink, Outlet, useParams } from 'react-router';

import { useLists } from '@/features/lists/context/ListsProvider';
import { headerRoutes } from '@/shared/components/header/header.config';

const sections = [
  { label: 'Minhas listas', to: headerRoutes.lists, icon: List, end: true },
  { label: 'Tier Lists', to: headerRoutes.tierLists, icon: Layers, end: false },
  { label: 'Favoritos', to: headerRoutes.favoriteLists, icon: Heart, end: true },
] as const;

export function ListsLayout() {
  const { listId, tierListId } = useParams();
  const { listsState, loadLists } = useLists();

  useEffect(() => {
    if (listsState.status === 'idle') void loadLists();
  }, [listsState.status, loadLists]);

  return (
    <main className="site-container min-h-[calc(100dvh-3.5rem)] pb-28 pt-5 sm:pb-12 sm:pt-6 lg:pt-7">
      {listId !== undefined || tierListId !== undefined ? (
        <Outlet />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-8">
          <aside className="border-b border-border pb-4 lg:border-r lg:border-b-0 lg:pr-5 lg:pb-0">
            <nav
              aria-label="Seções de listas"
              className="grid grid-cols-3 gap-1 lg:grid-cols-1 lg:gap-2"
            >
              {sections.map(({ end, icon: Icon, label, to }) => (
                <NavLink
                  className={({ isActive }) =>
                    `flex min-h-11 flex-col items-center justify-center gap-1 border-l-2 px-0.5 py-1 sm:flex-row lg:justify-start text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright sm:gap-3 sm:px-3 sm:text-sm ${
                      isActive
                        ? 'border-brand bg-brand-bright/10 text-brand-bright'
                        : 'border-transparent text-text-muted hover:border-border hover:bg-surface hover:text-text-primary'
                    }`
                  }
                  end={end}
                  key={to}
                  to={to}
                >
                  <Icon aria-hidden="true" size={18} strokeWidth={1.8} />
                  {label}
                </NavLink>
              ))}
            </nav>
          </aside>
          <div className="min-w-0">
            <Outlet />
          </div>
        </div>
      )}
    </main>
  );
}
