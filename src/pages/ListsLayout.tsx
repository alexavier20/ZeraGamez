import { Heart, Layers, List } from 'lucide-react';
import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';

import { useLists } from '@/features/lists/context/ListsProvider';
import { headerRoutes } from '@/shared/components/header/header.config';

const sections = [
  { label: 'Minhas listas', to: headerRoutes.lists, icon: List, end: true },
  { label: 'Tier Lists', to: headerRoutes.tierLists, icon: Layers, end: false },
] as const;

export function ListsLayout() {
  const { listsState, loadLists } = useLists();
  const location = useLocation();
  const favoriteLists =
    listsState.status === 'success'
      ? listsState.lists.filter((list) => list.isFavorite === true)
      : [];
  const selectedFavoriteId = new URLSearchParams(location.search).get('lista');

  useEffect(() => {
    if (listsState.status === 'idle') void loadLists();
  }, [listsState.status, loadLists]);

  return (
    <main className="site-container min-h-[calc(100dvh-3.5rem)] pb-28 pt-5 sm:pb-12 sm:pt-6 lg:pt-7">
      <div className="grid items-start gap-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-8">
        <aside className="border-b border-border pb-4 lg:border-r lg:border-b-0 lg:pr-5 lg:pb-0">
          <nav aria-label="Seções de listas" className="grid grid-cols-2 gap-2 lg:grid-cols-1">
            {sections.map(({ end, icon: Icon, label, to }) => (
              <NavLink
                className={({ isActive }) =>
                  `flex min-h-11 items-center gap-2 border-l-2 px-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright sm:gap-3 sm:px-3 sm:text-sm ${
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
          <section aria-labelledby="favorite-lists-title" className="mt-6">
            <h2
              className="mb-2 flex items-center gap-2 px-2 text-xs font-semibold uppercase tracking-wide text-text-muted"
              id="favorite-lists-title"
            >
              <Heart aria-hidden="true" className="text-brand-bright" size={15} />
              Favoritas
            </h2>
            {listsState.status === 'success' && favoriteLists.length === 0 ? (
              <p className="px-2 py-2 text-xs text-text-muted">Nenhuma lista favorita ainda.</p>
            ) : null}
            <nav aria-label="Listas favoritas" className="grid gap-1">
              {favoriteLists.map((list) => (
                <Link
                  aria-current={selectedFavoriteId === String(list.id) ? 'page' : undefined}
                  className={`flex min-h-10 min-w-0 items-center justify-between gap-2 rounded-lg px-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright sm:px-3 ${selectedFavoriteId === String(list.id) ? 'bg-brand-bright/10 text-brand-bright' : 'text-text-muted hover:bg-surface hover:text-text-primary'}`}
                  key={list.id}
                  to={`${headerRoutes.lists}?lista=${String(list.id)}`}
                >
                  <span className="min-w-0 truncate">{list.name}</span>
                  <span className="shrink-0 text-xs tabular-nums text-text-muted">
                    {String(list.gameCount)}
                  </span>
                </Link>
              ))}
            </nav>
          </section>
        </aside>
        <div className="min-w-0">
          <Outlet />
        </div>
      </div>
    </main>
  );
}
