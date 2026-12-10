import {
  ArrowLeft,
  CalendarDays,
  Check,
  CircleCheck,
  Gamepad2,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';

import { useAuth } from '@/features/auth/context/AuthProvider';
import {
  clearPendingAuthIntent,
  peekPendingAuthIntent,
  savePendingAuthIntent,
} from '@/features/auth/model/pending-auth-intent';
import {
  GameDetailsError,
  GameDetailsLoading,
  GameDetailsNotFound,
} from '@/features/games/components/GameDetailsStates';
import { useGameDetails } from '@/features/games/hooks/use-game-details';
import { isListsOperationCancelled, useLists } from '@/features/lists/context/ListsProvider';
import { DataError } from '@/shared/supabase/data-error';

import type { GameDetails } from '../../shared/contracts/game-details';

const releaseDateFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

function formatGameReleaseDate(date: string | null) {
  return date === null
    ? 'Data não informada'
    : releaseDateFormatter.format(new Date(`${date}T00:00:00.000Z`));
}

function formatScore(value: number | null) {
  return value === null ? 'Sem nota' : value.toFixed(0);
}

function InfoList({
  label,
  values,
}: {
  readonly label: string;
  readonly values: readonly string[];
}) {
  if (values.length === 0) return null;
  return (
    <div className="border-t border-border py-4 first:border-t-0 first:pt-0">
      <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">{label}</dt>
      <dd className="mt-2 flex flex-wrap gap-2">
        {values.map((value) => (
          <span
            className="rounded-md border border-border bg-app/70 px-2.5 py-1 text-sm text-content-primary"
            key={value}
          >
            {value}
          </span>
        ))}
      </dd>
    </div>
  );
}

function GameHero({ game }: { readonly game: GameDetails }) {
  const heroImage = game.artworks[0] ?? game.screenshots[0];
  const { state: authState } = useAuth();
  const {
    getCompletedIds,
    loadWantToPlayIds,
    scopeVersion,
    setCompleted: saveCompleted,
    setWantToPlay,
    wantToPlayIds,
    wantToPlayMemberships,
  } = useLists();
  const navigate = useNavigate();
  const [completed, setCompleted] = useState(false);
  const [completedStatus, setCompletedStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [pendingListKey, setPendingListKey] = useState<'completed' | 'want_to_play' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const resumedIntentRef = useRef<string | null>(null);
  const gameSnapshot = useMemo(
    () => ({
      coverUrl: game.coverUrl,
      igdbId: game.id,
      name: game.name,
      releaseDate: game.firstReleaseDate,
    }),
    [game.coverUrl, game.firstReleaseDate, game.id, game.name],
  );
  const wantsToPlay = wantToPlayIds.has(game.id);
  const wantToPlayStatus = wantToPlayMemberships.get(game.id);

  useEffect(() => {
    if (authState.status !== 'authenticated') return;
    void loadWantToPlayIds([game.id]).catch((error: unknown) => {
      if (!isListsOperationCancelled(error)) {
        setActionError(
          error instanceof DataError ? error.message : 'Não foi possível carregar suas listas.',
        );
      }
    });
  }, [authState.status, game.id, loadWantToPlayIds, scopeVersion]);

  useEffect(() => {
    if (authState.status !== 'authenticated') {
      queueMicrotask(() => {
        setCompleted(false);
        setCompletedStatus('ready');
      });
      return;
    }

    const pendingIntent = peekPendingAuthIntent(sessionStorage);
    if (
      pendingIntent?.type === 'toggle-system-list' &&
      pendingIntent.systemKey === 'completed' &&
      pendingIntent.igdbId === game.id
    ) {
      return;
    }

    let active = true;
    queueMicrotask(() => {
      if (active) setCompletedStatus('loading');
    });
    void getCompletedIds([game.id])
      .then((completedIds) => {
        if (!active) return;
        setCompleted(completedIds.has(game.id));
        setCompletedStatus('ready');
      })
      .catch((error: unknown) => {
        if (!active || isListsOperationCancelled(error)) return;
        setCompletedStatus('error');
        setActionError(
          error instanceof DataError ? error.message : 'Não foi possível carregar suas listas.',
        );
      });

    return () => {
      active = false;
    };
  }, [authState.status, game.id, getCompletedIds, scopeVersion]);

  const runSystemListAction = useCallback(
    (systemKey: 'completed' | 'want_to_play', desired: boolean) => {
      setPendingListKey(systemKey);
      setActionError(null);
      const operation =
        systemKey === 'completed'
          ? saveCompleted(gameSnapshot, desired)
          : setWantToPlay(gameSnapshot, desired);
      void operation
        .then((confirmed) => {
          if (systemKey === 'completed') {
            setCompleted(confirmed);
            setCompletedStatus('ready');
          }
        })
        .catch((error: unknown) => {
          if (isListsOperationCancelled(error)) return;
          setActionError(
            error instanceof DataError ? error.message : 'Não foi possível atualizar sua lista.',
          );
        })
        .finally(() => {
          setPendingListKey(null);
        });
    },
    [gameSnapshot, saveCompleted, setWantToPlay],
  );

  useEffect(() => {
    if (authState.status !== 'authenticated') return;
    const pendingIntent = peekPendingAuthIntent(sessionStorage);
    if (
      pendingIntent?.type !== 'toggle-system-list' ||
      pendingIntent.igdbId !== game.id ||
      pendingIntent.returnTo !== `/jogos/${String(game.id)}`
    ) {
      return;
    }

    const intentKey = `${pendingIntent.systemKey}:${String(pendingIntent.igdbId)}`;
    if (resumedIntentRef.current === intentKey) return;
    resumedIntentRef.current = intentKey;
    clearPendingAuthIntent(sessionStorage);
    runSystemListAction(pendingIntent.systemKey, true);
  }, [authState.status, game.id, runSystemListAction]);

  const toggleSystemList = (systemKey: 'completed' | 'want_to_play') => {
    if (pendingListKey !== null) return;
    if (authState.status === 'anonymous') {
      savePendingAuthIntent(sessionStorage, {
        version: 1,
        type: 'toggle-system-list',
        returnTo: `/jogos/${String(game.id)}`,
        igdbId: game.id,
        systemKey,
      });
      void navigate('/entrar');
      return;
    }
    if (authState.status !== 'authenticated') return;

    if (systemKey === 'want_to_play') {
      if (wantToPlayStatus !== 'ready') return;
      runSystemListAction(systemKey, !wantsToPlay);
      return;
    }
    if (completedStatus !== 'ready') return;
    runSystemListAction(systemKey, !completed);
  };

  const actionDisabled =
    pendingListKey !== null || authState.status === 'loading' || authState.status === 'unavailable';
  const wantToPlayDisabled =
    actionDisabled || (authState.status === 'authenticated' && wantToPlayStatus !== 'ready');
  const completedDisabled =
    actionDisabled || (authState.status === 'authenticated' && completedStatus !== 'ready');

  return (
    <section className="relative isolate overflow-hidden rounded-2xl border border-border-brand bg-surface shadow-[0_20px_64px_#00000080]">
      {heroImage ? (
        <img
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover opacity-60"
          src={heroImage}
        />
      ) : null}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-app/90 via-app/70 to-app/25"
      />
      <div className="relative grid gap-6 p-4 sm:grid-cols-[160px_minmax(0,1fr)] sm:gap-6 sm:p-6 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-8 lg:p-8">
        <div className="mx-auto w-40 sm:mx-0 sm:w-full">
          {game.coverUrl ? (
            <img
              alt={`Capa de ${game.name}`}
              className="aspect-[3/4] w-full rounded-xl border border-border object-cover shadow-[0_16px_40px_#00000080]"
              src={game.coverUrl}
            />
          ) : (
            <div className="flex aspect-[3/4] w-full items-center justify-center rounded-xl border border-border bg-bg-secondary text-text-muted">
              <Gamepad2 aria-hidden="true" size={40} />
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-col justify-center">
          <p className="font-heading text-xs font-bold uppercase tracking-[0.22em] text-brand-bright">
            Detalhes do jogo
          </p>
          <h1 className="mt-2 break-words font-heading text-2xl font-bold leading-tight text-text-primary sm:text-3xl lg:text-4xl">
            {game.name}
          </h1>

          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 text-sm text-text-muted">
            <span className="inline-flex items-center gap-2">
              <CalendarDays aria-hidden="true" className="text-icon" size={16} />
              {formatGameReleaseDate(game.firstReleaseDate)}
            </span>
            <span
              className="inline-flex items-center gap-2"
              aria-label={`Nota IGDB: ${formatScore(game.rating)}`}
            >
              <Star aria-hidden="true" className="fill-icon text-icon" size={16} />
              <span className="font-semibold text-text-primary">{formatScore(game.rating)}</span>
              <span>IGDB</span>
              {game.ratingCount === null ? null : (
                <span>({game.ratingCount.toLocaleString('pt-BR')} avaliações)</span>
              )}
            </span>
          </div>

          {game.genres.length === 0 ? null : (
            <ul aria-label="Gêneros" className="mt-5 flex flex-wrap gap-2">
              {game.genres.map((genre) => (
                <li
                  className="rounded-full border border-brand/50 bg-brand/10 px-3 py-1 text-xs font-semibold text-text-primary"
                  key={genre}
                >
                  {genre}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-2.5 sm:gap-3">
            {game.videos[0] ? (
              <a
                className="inline-flex h-11 items-center justify-center rounded-xl border border-border bg-app/70 px-4 text-sm font-semibold text-content-primary transition-colors hover:border-border hover:bg-app focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright"
                href={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(game.videos[0].videoId)}`}
                rel="noreferrer"
                target="_blank"
              >
                Assistir trailer
              </a>
            ) : null}
            <button
              aria-label={
                wantsToPlay ? 'Remover da lista Quero Jogar!' : 'Adicionar à lista Quero Jogar!'
              }
              aria-pressed={wantsToPlay}
              disabled={wantToPlayDisabled}
              className={`inline-flex h-11 items-center justify-center gap-2 cut-corner-button px-4 text-sm font-semibold text-brand-ink transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright disabled:cursor-not-allowed disabled:opacity-60 ${
                wantsToPlay
                  ? 'bg-brand ring-2 ring-inset ring-brand-bright shadow-[0_0_0_2px_#fae80066] hover:bg-brand-hover hover:text-brand-ink '
         : 'bg-brand hover:bg-brand-hover hover:text-brand-ink '
              }`}
              onClick={() => {
                toggleSystemList('want_to_play');
              }}
              type="button"
            >
              {wantsToPlay ? (
                <Check aria-hidden="true" size={19} />
              ) : (
                <CircleCheck aria-hidden="true" size={19} />
              )}
              {wantsToPlay ? 'Na lista' : 'Quero jogar!'}
            </button>
            <button
              aria-label={completed ? 'Remover da lista Já Zerei' : 'Adicionar à lista Já Zerei'}
              aria-pressed={completed}
              disabled={completedDisabled}
              className={`inline-flex h-11 items-center justify-center gap-2 cut-corner-button px-4 text-sm font-semibold text-brand-ink transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright disabled:cursor-not-allowed disabled:opacity-60 ${
                completed
                  ? 'bg-brand ring-2 ring-inset ring-brand-bright shadow-[0_0_0_2px_#fae80066] hover:bg-brand-hover hover:text-brand-ink '
         : 'bg-brand hover:bg-brand-hover hover:text-brand-ink '
              }`}
              onClick={() => {
                toggleSystemList('completed');
              }}
              type="button"
            >
              {completed ? (
                <Check aria-hidden="true" size={19} />
              ) : (
                <Trophy aria-hidden="true" size={19} />
              )}
              {completed ? 'Jogo zerado' : 'Já zerei!'}
            </button>
          </div>
          {actionError === null ? null : (
            <p className="mt-3 text-sm text-red-700" role="alert">
              {actionError}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function GameGallery({ game }: { readonly game: GameDetails }) {
  const images = game.screenshots.length > 0 ? game.screenshots : game.artworks;
  const visibleImages = images.slice(0, 6);
  const [selectedImage, setSelectedImage] = useState<number | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const closeImage = useCallback(() => setSelectedImage(null), []);
  const expandedImage =
    selectedImage === null ? null : (visibleImages[selectedImage] ?? null);
  const expandedImageUrl =
    expandedImage?.replace('/t_screenshot_med/', '/t_1080p/') ?? null;
  const expandedImageIndex = selectedImage ?? 0;

  useEffect(() => {
    if (expandedImageUrl === null) return;

    const previousOverflow = document.body.style.overflow;
    const returnFocusTo =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeImage();
      } else if (event.key === 'Tab') {
        event.preventDefault();
        closeButtonRef.current?.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (returnFocusTo?.isConnected) returnFocusTo.focus();
    };
  }, [closeImage, expandedImageUrl]);

  if (images.length === 0) return null;

  return (
    <section aria-labelledby="game-gallery-heading" className="mt-10">
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <p className="font-heading text-xs font-bold uppercase tracking-[0.18em] text-brand-bright">
            Imagens
          </p>
          <h2
            className="mt-1 font-heading text-2xl font-bold text-text-primary"
            id="game-gallery-heading"
          >
            Galeria
          </h2>
        </div>
        <span className="text-xs text-text-muted">{visibleImages.length} imagens</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {visibleImages.map((image, index) => (
          <button
            aria-label={`Ampliar imagem ${String(index + 1)} de ${game.name}`}
            className="group relative block aspect-video w-full overflow-hidden rounded-xl border border-border bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright"
            key={image}
            onClick={() => setSelectedImage(index)}
            type="button"
          >
            <img
              alt=""
              aria-hidden="true"
              className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              loading="lazy"
              src={image}
            />
          </button>
        ))}
      </div>
      {expandedImageUrl === null ? null : (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <button
            aria-label="Fechar imagem ampliada"
            className="absolute inset-0 size-full bg-black/90 backdrop-blur-sm"
            onClick={closeImage}
            tabIndex={-1}
            type="button"
          />
          <div
            aria-label={`Imagem ampliada de ${game.name}`}
            aria-modal="true"
            className="modal-lower-right-cut relative z-10 flex max-h-[calc(100dvh-2rem)] max-w-[calc(100vw-2rem)] items-center justify-center border-l-4 border-l-brand-bright bg-modal outline-none"
            role="dialog"
            tabIndex={-1}
          >
            <button
              aria-label="Fechar imagem ampliada"
              className="absolute top-2 right-2 z-10 flex size-10 items-center justify-center rounded-xl border border-border bg-black/70 text-white transition hover:bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright"
              onClick={closeImage}
              ref={closeButtonRef}
              type="button"
            >
              <X aria-hidden="true" size={20} />
            </button>
            <img
              alt={`${game.name} — imagem ${String(expandedImageIndex + 1)}`}
              className="max-h-[calc(100dvh-2rem)] max-w-[calc(100vw-2rem)] object-contain shadow-2xl"
              src={expandedImageUrl}
            />
          </div>
        </div>
      )}
    </section>
  );
}

function GameDetailsContent({ game }: { readonly game: GameDetails }) {
  const navigate = useNavigate();

  return (
    <main
      aria-label={`Detalhes de ${game.name}`}
      className="site-container pb-28 pt-5 sm:pb-12 sm:pt-6 lg:pt-7"
    >
      <button
        className="mb-5 inline-flex items-center gap-2 rounded-md text-sm font-semibold text-text-muted transition-colors hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-bright"
        onClick={() => {
          const historyIndex = window.history.state?.idx;
          if (typeof historyIndex === 'number' && historyIndex > 0) {
            void navigate(-1);
          } else {
            void navigate('/lancamentos');
          }
        }}
        type="button"
      >
        <ArrowLeft aria-hidden="true" size={17} />
        Voltar
      </button>

      <GameHero game={game} />

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,0.8fr)] lg:gap-14">
        <div className="min-w-0">
          {game.summary || game.storyline ? (
            <section aria-labelledby="game-about-heading">
              <p className="font-heading text-xs font-bold uppercase tracking-[0.18em] text-brand-bright">
                Sobre o jogo
              </p>
              <h2
                className="mt-1 font-heading text-2xl font-bold text-text-primary"
                id="game-about-heading"
              >
                {game.name}
              </h2>
              {game.summary ? (
                <p className="mt-4 whitespace-pre-line text-base leading-7 text-content-primary">
                  {game.summary}
                </p>
              ) : null}
              {game.storyline ? (
                <div className="mt-6 border-l-2 border-brand pl-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">
                    História
                  </p>
                  <p className="mt-2 whitespace-pre-line text-sm leading-6 text-text-muted">
                    {game.storyline}
                  </p>
                </div>
              ) : null}
            </section>
          ) : (
            <section aria-labelledby="game-about-heading">
              <p className="font-heading text-xs font-bold uppercase tracking-[0.18em] text-brand-bright">
                Sobre o jogo
              </p>
              <h2
                className="mt-1 font-heading text-2xl font-bold text-text-primary"
                id="game-about-heading"
              >
                {game.name}
              </h2>
              <p className="mt-4 text-sm text-text-muted">
                Ainda não há uma descrição cadastrada para este jogo.
              </p>
            </section>
          )}

          <GameGallery game={game} />
        </div>

        <aside aria-labelledby="game-information-heading">
          <div className="border-t-2 border-brand pt-4">
            <p className="font-heading text-xs font-bold uppercase tracking-[0.18em] text-brand-bright">
              Ficha do jogo
            </p>
            <h2
              className="mt-1 font-heading text-2xl font-bold text-text-primary"
              id="game-information-heading"
            >
              Informações
            </h2>
          </div>
          <dl className="mt-5">
            <InfoList label="Plataformas" values={game.platforms} />
            <InfoList label="Desenvolvido por" values={game.developers} />
            <InfoList label="Publicado por" values={game.publishers} />
            <InfoList label="Modos de jogo" values={game.gameModes} />
            <InfoList label="Perspectiva" values={game.playerPerspectives} />
            {game.criticRating === null ? null : (
              <div className="border-t border-border py-4">
                <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">
                  Nota da crítica
                </dt>
                <dd className="mt-2 flex items-baseline gap-2">
                  <span className="font-heading text-2xl font-bold text-text-primary">
                    {formatScore(game.criticRating)}
                  </span>
                  <span className="text-xs text-text-muted">
                    {game.criticRatingCount === null
                      ? 'IGDB'
                      : `IGDB · ${game.criticRatingCount.toLocaleString('pt-BR')} avaliações`}
                  </span>
                </dd>
              </div>
            )}
            {game.ageRatings.length === 0 ? null : (
              <div className="border-t border-border py-4">
                <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">
                  Classificação indicativa
                </dt>
                <dd className="mt-2 flex flex-wrap gap-2">
                  {game.ageRatings.map(({ organization, rating }) => (
                    <span
                      className="rounded-md border border-border bg-surface px-2.5 py-1 text-sm text-content-primary"
                      key={`${organization}-${rating}`}
                    >
                      {organization}: {rating}
                    </span>
                  ))}
                </dd>
              </div>
            )}
          </dl>
        </aside>
      </div>
    </main>
  );
}

export function GameDetailsPage() {
  const { gameId: rawGameId } = useParams();
  const parsedId = rawGameId !== undefined && /^\d+$/.test(rawGameId) ? Number(rawGameId) : NaN;
  const id = Number.isSafeInteger(parsedId) && parsedId > 0 ? parsedId : null;
  const { retry, state } = useGameDetails(id);

  if (state.status === 'loading') return <GameDetailsLoading />;
  if (state.status === 'error') return <GameDetailsError onRetry={retry} />;
  if (state.status === 'not-found') return <GameDetailsNotFound />;
  return <GameDetailsContent game={state.game} />;
}
