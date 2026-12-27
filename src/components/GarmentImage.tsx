import { useState } from 'react';
import { Shirt } from 'lucide-react';

interface GarmentImageProps {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
}

export function GarmentImage({
  src,
  alt,
  className = '',
  imgClassName = '',
}: GarmentImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#F0F0EE] text-[#8C8C87] select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <Shirt className="w-7 h-7 stroke-[1.25] mb-1.5" />
        <span className="text-[11px] px-3 text-center line-clamp-2">{alt}</span>
      </div>
    );
  }

  return (
    <div className={`overflow-hidden bg-[#F0F0EE] ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover transition-transform duration-300 ease-out ${imgClassName}`}
      />
    </div>
  );
}
