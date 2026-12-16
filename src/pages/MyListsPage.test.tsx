import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { ProtectedRoute } from '@/features/auth/components/ProtectedRoute';
import { AuthProvider } from '@/features/auth/context/AuthProvider';
import { ListsProvider } from '@/features/lists/context/ListsProvider';

import { ListDetailsPage } from './ListDetailsPage';
import { ListsLayout } from './ListsLayout';
import { MyListsPage } from './MyListsPage';

import type { AuthService } from '@/features/auth/api/auth-service';
import type { AuthenticatedUser } from '@/features/auth/model/auth';
import type { ListsRepository } from '@/features/lists/api/lists-repository';
import type { UserListSummary } from '@/features/lists/model/lists';

const authenticatedUser: AuthenticatedUser = {
  avatarUrl: null,
  email: 'alex@example.com',
  id: '11111111-1111-4111-8111-111111111111',
  initials: 'AX',
  name: 'Alex Xavier',
};

const otherAuthenticatedUser: AuthenticatedUser = {
  avatarUrl: null,
  email: 'bia@example.com',
  id: '22222222-2222-4222-8222-222222222222',
  initials: 'BS',
  name: 'Bia Souza',
};

const rpgList: UserListSummary = {
  covers: ['https://images.example/one.jpg', 'https://images.example/two.jpg'],
  description: 'Campanhas longas',
  gameCount: 2,
  id: 7,
  name: 'RPGs',
  systemKey: null,
};

function createAuthService() {
  let listener: (user: AuthenticatedUser | null) => void = () => undefined;
  const service = {
    getCurrentUser: vi.fn().mockResolvedValue(authenticatedUser),
    onAuthStateChange: vi.fn((nextListener: (user: AuthenticatedUser | null) => void) => {
      listener = nextListener;
      return vi.fn();
    }),
    requestEmailCode: vi.fn().mockResolvedValue(undefined),
    verifyEmailCode: vi.fn().mockResolvedValue(undefined),
    signInWithGoogle: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
  } satisfies AuthService;
  return {
    emit(user: AuthenticatedUser | null) {
      listener(user);
    },
    service,
  };
}

function createRepository(listSummaries: ListsRepository['listSummaries']): ListsRepository {
  return {
    addGameToLists: vi.fn().mockResolvedValue([]),
    createList: vi.fn().mockResolvedValue(rpgList),
    deleteList: vi.fn().mockResolvedValue(undefined),
    getListGames: vi.fn().mockResolvedValue([]),
    getWantToPlayIds: vi.fn().mockResolvedValue(new Set<number>()),
    moveGameInList: vi.fn().mockResolvedValue(undefined),
    listSummaries,
    removeGameFromList: vi.fn().mockResolvedValue(true),
    setWantToPlay: vi.fn().mockResolvedValue(false),
    updateList: vi.fn().mockResolvedValue(undefined),
  };
}

function renderMyLists(repository: ListsRepository, path = '/minhas-listas') {
  const auth = createAuthService();
  render(
    <AuthProvider service={auth.service}>
      <ListsProvider repository={repository}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/jogos/:gameId" element={<h1>Detalhes do jogo</h1>} />
            <Route element={<ProtectedRoute />}>
              <Route element={<ListsLayout />} path="/minhas-listas">
                <Route index element={<MyListsPage />} />
                <Route path="favoritos" element={<MyListsPage key="favorites" favoritesOnly />} />
                <Route path=":listId" element={<ListDetailsPage />} />
              </Route>
            </Route>
          </Routes>
        </MemoryRouter>
      </ListsProvider>
    </AuthProvider>,
  );
  return auth;
}

describe('MyListsPage', () => {
  it('opens cards and favorites on a standalone page and returns to the collection', async () => {
    const user = userEvent.setup();
    renderMyLists(createRepository(vi.fn().mockResolvedValue([{ ...rpgList, isFavorite: true }])));
    const card = await screen.findByRole('link', { name: 'Abrir detalhes da lista RPGs' });
    expect(card).toHaveAttribute('href', '/minhas-listas/7');
    await user.click(card);
    expect(await screen.findByRole('heading', { level: 1, name: 'RPGs' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Seções de listas' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Suas listas' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Voltar para minhas listas' }));
    expect(await screen.findByRole('region', { name: 'Suas listas' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Seções de listas' })).toBeInTheDocument();
    expect(screen.getAllByText('RPGs')).toHaveLength(1);
    await user.click(screen.getByRole('link', { name: 'Favoritos' }));
    const favorites = await screen.findByRole('region', { name: 'Listas favoritas' });
    await user.click(within(favorites).getByRole('link', { name: 'Abrir detalhes da lista RPGs' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'RPGs' })).toBeInTheDocument();
  });

  it.each(['Lista', 'Grade'])('opens the game details from %s view', async (view) => {
    const user = userEvent.setup();
    const repository = createRepository(vi.fn().mockResolvedValue([rpgList]));
    const getListGames = vi
      .fn()
      .mockResolvedValue([{ igdbId: 101, name: 'Neon Vale', coverUrl: null, releaseDate: null }]);
    renderMyLists({ ...repository, getListGames }, '/minhas-listas/7');

    await user.click(await screen.findByRole('button', { name: view }));
    const game = await screen.findByRole('link', { name: 'Ver detalhes de Neon Vale' });
    expect(game).toHaveAttribute('href', '/jogos/101');
    await user.click(game);
    expect(await screen.findByRole('heading', { name: 'Detalhes do jogo' })).toBeInTheDocument();
  });

  it('paginates game rows after filtering and returns from an emptied last page', async () => {
    const user = userEvent.setup();
    const games = Array.from({ length: 11 }, (_, index) => ({
      coverUrl: null,
      igdbId: index + 1,
      name: `Jogo ${String(index + 1)}`,
      releaseDate: null,
    }));
    const repository = createRepository(vi.fn().mockResolvedValue([rpgList]));
    renderMyLists(
      { ...repository, getListGames: vi.fn().mockResolvedValue(games) },
      '/minhas-listas/7',
    );

    const section = within(await screen.findByRole('region', { name: 'Jogos da lista' }));
    const next = await section.findByRole('button', { name: 'Próxima página' });
    expect(section.getAllByRole('listitem')).toHaveLength(10);
    await user.click(next);
    expect(section.getAllByRole('listitem')).toHaveLength(1);
    expect(section.getByText('Jogo 11')).toBeInTheDocument();
    expect(next).toBeDisabled();

    const search = section.getByRole('searchbox', { name: 'Buscar nesta lista' });
    await user.type(search, 'Jogo 1');
    expect(section.getAllByRole('listitem')).toHaveLength(3);
    expect(
      section.queryByRole('navigation', { name: 'Paginação dos jogos' }),
    ).not.toBeInTheDocument();
    await user.clear(search);
    expect(section.getAllByRole('listitem')).toHaveLength(10);

    await user.click(section.getByRole('button', { name: 'Próxima página' }));
    await user.click(section.getByRole('button', { name: 'Remover Jogo 11 da lista' }));
    await waitFor(() => {
      expect(section.getAllByRole('listitem')).toHaveLength(10);
    });
    expect(
      section.queryByRole('navigation', { name: 'Paginação dos jogos' }),
    ).not.toBeInTheDocument();
  });

  it('shows only favorite cards and removes the last one via its heart', async () => {
    const user = userEvent.setup();
    const repository = createRepository(
      vi
        .fn()
        .mockResolvedValueOnce([
          { ...rpgList, isFavorite: true },
          { ...rpgList, id: 8, name: 'Corrida' },
        ])
        .mockResolvedValue([rpgList]),
    );
    const setListFavorite = vi.fn().mockResolvedValue(undefined);
    renderMyLists({ ...repository, setListFavorite }, '/minhas-listas/favoritos');
    const remove = await screen.findByRole('button', { name: 'Remover RPGs dos favoritos' });
    expect(screen.queryByText('Corrida')).not.toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(1);
    await user.click(remove);
    expect(setListFavorite).toHaveBeenCalledWith(7, false);
    expect(await screen.findByText(/Nenhuma lista favorita ainda/)).toBeInTheDocument();
  });

  it.each(['/minhas-listas/7', '/minhas-listas?lista=7'])('opens %s directly', async (path) => {
    renderMyLists(createRepository(vi.fn().mockResolvedValue([rpgList])), path);
    expect(await screen.findByRole('heading', { level: 1, name: 'RPGs' })).toBeInTheDocument();
  });

  it('shows list summaries and the creation card', async () => {
    renderMyLists(createRepository(vi.fn().mockResolvedValue([rpgList])));

    expect(await screen.findByRole('heading', { name: 'Minhas listas' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'RPGs' })).toBeInTheDocument();
    const addListLinks = screen.getAllByRole('link', { name: 'Nova lista' });
    expect(addListLinks).toHaveLength(1);
    for (const link of addListLinks) {
      expect(link).toHaveAttribute('href', '/minhas-listas/nova');
    }
  });

  it('shows a named loading skeleton while summaries are pending', async () => {
    renderMyLists(
      createRepository(vi.fn(() => new Promise<readonly UserListSummary[]>(() => undefined))),
    );

    expect(
      await screen.findByRole('status', { name: 'Carregando suas listas' }),
    ).toBeInTheDocument();
  });

  it('shows an empty call to action', async () => {
    renderMyLists(createRepository(vi.fn().mockResolvedValue([])));

    expect(await screen.findByText('Você ainda não criou nenhuma lista.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Nova lista' })).toHaveAttribute(
      'href',
      '/minhas-listas/nova',
    );
  });

  it('retries a failed list load', async () => {
    const user = userEvent.setup();
    const listSummaries = vi
      .fn()
      .mockRejectedValueOnce(new Error('database detail'))
      .mockResolvedValueOnce([rpgList]);
    renderMyLists(createRepository(listSummaries));

    const listsSection = await screen.findByRole('region', { name: 'Suas listas' });
    expect(await within(listsSection).findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar suas listas. Tente novamente.',
    );
    await user.click(
      within(screen.getByRole('region', { name: 'Suas listas' })).getByRole('button', {
        name: 'Tentar novamente',
      }),
    );

    expect(await screen.findByRole('heading', { name: 'RPGs' })).toBeInTheDocument();
    expect(listSummaries).toHaveBeenCalledTimes(2);
  });

  it('loads the next user scope without remounting the page', async () => {
    const nextUserList = { ...rpgList, id: 8, name: 'Favoritos' };
    const listSummaries = vi
      .fn()
      .mockResolvedValueOnce([rpgList])
      .mockResolvedValueOnce([nextUserList]);
    const auth = renderMyLists(createRepository(listSummaries));
    await screen.findByRole('heading', { name: 'RPGs' });

    act(() => {
      auth.emit(otherAuthenticatedUser);
    });

    expect(await screen.findByRole('heading', { name: 'Favoritos' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'RPGs' })).not.toBeInTheDocument();
    expect(listSummaries).toHaveBeenCalledTimes(2);
  });

  it('renders at most three non-null covers for each list', async () => {
    const listWithSparseCovers = {
      ...rpgList,
      covers: [
        'https://images.example/one.jpg',
        null,
        'https://images.example/two.jpg',
        'https://images.example/three.jpg',
        'https://images.example/four.jpg',
      ],
    } as unknown as UserListSummary;
    renderMyLists(createRepository(vi.fn().mockResolvedValue([listWithSparseCovers])));

    await screen.findByRole('heading', { name: 'RPGs' });
    const covers = screen.getAllByRole('img', { name: /Capa de RPGs/ });
    expect(covers).toHaveLength(3);
    expect(covers.map((cover) => cover.getAttribute('src'))).toEqual([
      'https://images.example/one.jpg',
      'https://images.example/two.jpg',
      'https://images.example/three.jpg',
    ]);
    await waitFor(() =>
      expect(screen.queryByText('Carregando suas listas')).not.toBeInTheDocument(),
    );
  });

  it('renders repeated cover URLs without duplicate React keys', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const listWithRepeatedCover = {
      ...rpgList,
      covers: ['https://images.example/repeated.jpg', 'https://images.example/repeated.jpg'],
    };

    try {
      renderMyLists(createRepository(vi.fn().mockResolvedValue([listWithRepeatedCover])));
      await screen.findByRole('heading', { name: 'RPGs' });

      expect(screen.getAllByRole('img', { name: /Capa de RPGs/ })).toHaveLength(2);
      expect(consoleError).not.toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });
});
