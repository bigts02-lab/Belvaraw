import React from 'react';

interface ScrollCrossfadeImageStackProps {
  images: string[];
  activeIndex: number;
  alt: string;
  imgClassName?: string;
}

/**
 * Renders a layered image stack that smoothly crossfades between frames
 * as activeIndex updates from scroll traversal or periodic in-view cycling.
 */
export function ScrollCrossfadeImageStack({
  images,
  activeIndex,
  alt,
  imgClassName = '',
}: ScrollCrossfadeImageStackProps) {
  const safeIndex = images.length > 0 ? activeIndex % images.length : 0;

  return (
    <div
      className="absolute inset-0 w-full h-full overflow-hidden"
      data-active-frame={safeIndex}
      data-active-src={images[safeIndex] ?? ''}
    >
      {images.map((src, idx) => {
        const isActive = idx === safeIndex;
        return (
          <img
            key={`${src}-${idx}`}
            src={src}
            alt={isActive ? alt : ''}
            aria-hidden={!isActive}
            referrerPolicy="no-referrer"
            className={`absolute inset-0 w-full h-full object-cover object-center transition-all duration-1000 ease-in-out ${
              isActive ? 'opacity-100 scale-100 z-[1]' : 'opacity-0 scale-[1.015] z-0'
            } ${imgClassName}`}
          />
        );
      })}
    </div>
  );
}
