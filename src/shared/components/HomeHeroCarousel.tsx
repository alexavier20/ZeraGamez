import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';

import { headerRoutes } from '@/shared/components/header/header.config';
import { OrbitingCarousel } from '@/shared/components/OrbitingCarousel';
import { TypewriterText } from '@/shared/components/TypewriterText';

const heroTitle = 'Seu próximo jogo começa aqui';
const heroTitleSequence = [heroTitle] as const;

const featuredGames = [
  {
    id: 'grand-theft-auto-vi',
    image: '/assets/images/home-hero-gta-vi.jpg',
    alt: 'Grand Theft Auto VI',
  },
  {
    id: 'the-witcher-3',
    image: '/assets/images/home-hero-the-witcher-3-geralt-ciri.png',
    alt: 'The Witcher 3: Wild Hunt',
  },
  {
    id: 'the-legend-of-zelda',
    image: '/assets/images/home-hero-zelda.png',
    alt: 'The Legend of Zelda',
  },
  {
    id: 'overwatch',
    image: '/assets/images/home-hero-overwatch.png',
    alt: 'Overwatch',
  },
] as const;

export function HomeHeroCarousel() {
  return (
    <section aria-label="Destaques do Zera GameZ" className="w-full overflow-hidden">
      <div className="site-container grid grid-cols-1 items-center gap-y-2 py-8 sm:grid-cols-2 sm:gap-x-4 sm:py-10 lg:min-h-[400px] lg:gap-x-8 lg:py-6">
        <div className="flex min-w-0 flex-col justify-center">
          <h1 className="min-h-[2.5em] max-w-[15ch] font-heading text-xl font-semibold leading-tight text-white sm:text-2xl lg:text-4xl xl:text-5xl">
            <TypewriterText loop={false} texts={heroTitleSequence} />
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-white/80 sm:text-lg">
            Acompanhe os lançamentos, confira as notas da crítica e organize os jogos que estão no
            seu radar.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link
              className="home-hero-cta inline-flex min-h-11 items-center justify-center gap-2 rounded-sm border border-brand-bright bg-brand-bright px-5 py-3 text-sm font-semibold text-brand-ink no-underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-bright"
              to={headerRoutes.releases}
            >
              Explorar lançamentos
              <ArrowRight aria-hidden="true" size={18} strokeWidth={1.75} />
            </Link>
            <Link
              className="home-hero-cta inline-flex min-h-11 items-center justify-center gap-2 rounded-sm border border-brand-bright bg-transparent px-5 py-3 text-sm font-semibold text-white no-underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-bright"
              to={headerRoutes.lists}
            >
              Organizar minhas listas
            </Link>
          </div>
        </div>

        <div className="min-w-0">
          <OrbitingCarousel
            height="clamp(18rem, 34vw, 24rem)"
            items={featuredGames}
            label="Jogos em destaque"
            motion={{ float: 18, spin: 0, settle: 50 }}
          />
        </div>
      </div>
    </section>
  );
}
