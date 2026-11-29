import { useState } from 'react';
import { ItemIllustration } from './BrandArt';
import { referencePhoto, type PhotoKind } from './product-photo-match';

/** Actual shop uploads lead; reference photographs never imply an item's condition. */
export function ProductImage({ name, photoUrl, kind = 'item', className = '', large = false, decorative = false }: {
  name: string; photoUrl?: string; kind?: PhotoKind; className?: string; large?: boolean; decorative?: boolean;
}) {
  const [failed, setFailed] = useState<string[]>([]);
  const reference = referencePhoto(name, kind);
  const upload = photoUrl && !failed.includes(photoUrl) ? photoUrl : undefined;
  const activeReference = !upload && reference && !failed.includes(`reference:${reference.id}`) ? reference : undefined;
  const source = upload || activeReference?.variants[1].src;
  return (
    <div className={`product-image ${className} ${upload ? 'is-uploaded' : activeReference ? `is-reference fit-${activeReference.fit}` : 'is-unavailable'}`}
      aria-hidden={decorative || undefined}>
      {source ? <img src={source}
        srcSet={activeReference?.variants.map(({ src, width }) => `${src} ${width}w`).join(', ')}
        sizes={activeReference ? large ? '(min-width: 736px) 50vw, 100vw' : '(min-width: 736px) 33vw, 100vw' : undefined}
        width={activeReference?.variants[1].width}
        height={activeReference?.variants[1].height}
        alt={decorative ? '' : upload ? name : `Reference photo: ${activeReference?.alt}. The actual item may differ.`}
        loading={large ? 'eager' : 'lazy'} decoding="async"
        onError={() => setFailed((old) => [...old, upload || `reference:${activeReference?.id}`])} />
        : <ItemIllustration name={name} type={kind === 'item' ? undefined : kind} />}
      {!upload && <span className="photo-caption">{activeReference ? 'Reference photo' : failed.length ? 'Photo unavailable' : 'Photo not added'}</span>}
    </div>
  );
}
