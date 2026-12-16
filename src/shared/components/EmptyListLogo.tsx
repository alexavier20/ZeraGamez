import { useId } from 'react';

export function EmptyListLogo() {
  const filterId = `empty-list-logo-${useId().replace(/:/g, '')}`;

  return (
    <svg aria-hidden="true" className="max-h-20 w-full max-w-60" viewBox="0 0 520 116">
      <defs>
        <filter colorInterpolationFilters="sRGB" id={filterId}>
          <feColorMatrix
            type="matrix"
            values="1.092 -0.092 0 0 0  1.014 -0.014 0 0 0  -0.053 0.053 1 0 0  0 0 0 1 0"
          />
        </filter>
      </defs>
      <image
        filter={`url(#${filterId})`}
        height="116"
        href="/assets/images/home-banner-logo.png"
        width="520"
      />
    </svg>
  );
}
