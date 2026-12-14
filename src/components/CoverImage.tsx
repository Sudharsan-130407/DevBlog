import { useState } from 'react';
import { BookOpen } from 'lucide-react';

interface CoverImageProps {
  src: string;
  alt: string;
  title: string;
  category?: string;
  className?: string;
}

export function CoverImage({ src, alt, title, category, className = '' }: CoverImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col justify-between bg-gradient-to-br from-[#F4F4F5] via-[#EBECEF] to-[#E4E4E7] p-6 text-[#09090B] ${className}`}
        role="img"
        aria-label={alt}
      >
        <div className="flex items-center justify-between text-xs text-[#52525B]">
          <span>{category || 'Essay'}</span>
          <BookOpen className="h-4 w-4 text-[#71717A]" aria-hidden="true" />
        </div>
        <p className="font-serif text-lg font-medium leading-snug tracking-tight text-[#18181B] line-clamp-3">
          {title}
        </p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
