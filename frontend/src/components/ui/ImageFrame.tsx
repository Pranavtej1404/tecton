import { useState, type ReactNode } from 'react';
import { ImageOff } from 'lucide-react';

export interface ImageFrameProps {
  src: string;
  alt: string;
  frameTone?: 'moss-grey' | 'muted-beige' | 'warm-beige';
  imageClassName?: string;
  overlay?: ReactNode;
  className?: string;
}

const FRAME_BG = {
  'moss-grey': 'bg-moss-grey',
  'muted-beige': 'bg-muted-beige',
  'warm-beige': 'bg-warm-beige',
};

/**
 * Editorial photograph container with boundary-sand perimeter framing
 * and a graceful fallback if placeholder/external media fails to load.
 */
export function ImageFrame({
  src,
  alt,
  frameTone = 'moss-grey',
  imageClassName = 'h-64 md:h-96',
  overlay,
  className = '',
}: ImageFrameProps) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative border border-boundary-sand p-2 md:p-3 ${FRAME_BG[frameTone]} rounded-md ${className}`.trim()}
    >
      {failed ? (
        <div
          role="img"
          aria-label={alt}
          className={`w-full rounded-sm bg-deep-pitch text-on-deep-pitch flex flex-col items-center justify-center gap-2 p-6 text-center ${imageClassName}`.trim()}
        >
          <ImageOff className="w-7 h-7 text-boundary-sand" aria-hidden="true" />
          <span className="font-label text-label-sm uppercase tracking-wider text-boundary-sand">
            Tecton Turf Venue Visual
          </span>
          <span className="font-body text-body-sm text-on-deep-pitch/85 max-w-xs">{alt}</span>
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(true)}
          className={`w-full object-cover rounded-sm ${imageClassName}`.trim()}
        />
      )}
      {overlay}
    </div>
  );
}
