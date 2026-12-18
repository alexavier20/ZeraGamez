import { Heart, Settings } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';

interface ListCardActionsProps {
  readonly name: string;
  readonly favorite: boolean;
  readonly editTo?: string;
  readonly onDelete: () => void;
  readonly onToggleFavorite: (favorite: boolean) => Promise<void>;
}

export function ListCardActions({
  name,
  favorite,
  editTo,
  onDelete,
  onToggleFavorite,
}: ListCardActionsProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [updatingFavorite, setUpdatingFavorite] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);
  const settingsButtonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!settingsOpen) return;

    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !settingsRef.current?.contains(event.target)) {
        setSettingsOpen(false);
      }
    };
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSettingsOpen(false);
        settingsButtonRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [settingsOpen]);

  const toggleFavorite = async () => {
    if (updatingFavorite) return;
    setUpdatingFavorite(true);
    try {
      await onToggleFavorite(!favorite);
    } finally {
      setUpdatingFavorite(false);
    }
  };

  return (
    <div className="absolute top-2 right-2 z-10 flex items-start">
      <button
        aria-label={favorite ? `Remover ${name} dos favoritos` : `Adicionar ${name} aos favoritos`}
        aria-pressed={favorite}
        className={`flex h-11 w-7 items-center justify-center rounded-lg transition-transform duration-150 hover:scale-110 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright ${favorite ? 'text-secondary' : 'text-white'}`}
        disabled={updatingFavorite}
        onClick={() => void toggleFavorite()}
        type="button"
      >
        <Heart aria-hidden="true" className="list-card-action-icon" size={20} strokeWidth={2.4} />
      </button>
      {editTo === undefined ? null : (
        <div className="relative" ref={settingsRef}>
          <button
            aria-controls={settingsOpen ? menuId : undefined}
            aria-expanded={settingsOpen}
            aria-label={`Configurações da lista ${name}`}
            className="flex h-11 w-7 items-center justify-center rounded-lg text-white transition-transform duration-150 hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-bright"
            onClick={() => {
              setSettingsOpen((open) => !open);
            }}
            ref={settingsButtonRef}
            type="button"
          >
            <Settings
              aria-hidden="true"
              className="list-card-action-icon"
              size={20}
              strokeWidth={2.4}
            />
          </button>
          {settingsOpen ? (
            <div
              aria-label={`Opções da lista ${name}`}
              className="absolute top-12 right-0 min-w-40 overflow-hidden rounded-xl border border-border bg-surface p-2 shadow-lg shadow-black/50"
              id={menuId}
              role="group"
            >
              <Link
                className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm font-medium text-content-primary transition-colors duration-150 hover:bg-brand-bright/30 hover:text-brand-ink focus-visible:outline-2 focus-visible:outline-brand-bright"
                to={editTo}
              >
                Editar
              </Link>
              <button
                className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm font-medium text-red-700 transition-colors duration-150 hover:bg-red-800/15 focus-visible:outline-2 focus-visible:outline-red-300"
                onClick={() => {
                  settingsButtonRef.current?.focus();
                  setSettingsOpen(false);
                  onDelete();
                }}
                type="button"
              >
                Excluir
              </button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
