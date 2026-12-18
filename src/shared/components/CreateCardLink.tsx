import { Plus } from 'lucide-react';
import { Link } from 'react-router';

interface CreateCardLinkProps {
  readonly label: string;
  readonly to: string;
}

export function CreateCardLink({ label, to }: CreateCardLinkProps) {
  return (
    <Link
      className="group flex min-h-[164px] w-full flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-border bg-transparent px-4 py-5 text-center text-sm font-medium text-text-primary transition-colors duration-150 hover:border-brand hover:bg-brand/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text-primary"
      to={to}
    >
      <span
        aria-hidden="true"
        className="grid size-15 place-items-center rounded-full bg-surface text-content-primary transition-colors duration-150 group-hover:bg-surface-hover group-hover:text-brand"
      >
        <Plus size={30} strokeWidth={1.8} />
      </span>
      <span>{label}</span>
    </Link>
  );
}
