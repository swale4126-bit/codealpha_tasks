import { useState } from 'react';
import { ShoppingBag } from 'lucide-react';

export default function SafeImage({
  src,
  alt,
  className = 'h-full w-full object-cover',
  fallbackClassName = 'flex h-full w-full items-center justify-center bg-stone-100 text-stone-400',
  iconSizeClass = 'h-8 w-8',
  loading = 'lazy',
}) {
  const [failedSrc, setFailedSrc] = useState(null);
  const hasError = !src || failedSrc === src;

  if (hasError) {
    return (
      <div className={fallbackClassName} role="img" aria-label={alt || 'Product image placeholder'}>
        <ShoppingBag className={iconSizeClass} aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt || ''}
      loading={loading}
      onError={() => setFailedSrc(src)}
      className={className}
    />
  );
}
