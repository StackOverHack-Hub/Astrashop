import { PageHeader } from './PageHeader';
import { productPhotos } from './product-photos';

export default function ImageCredits() {
  return <>
    <PageHeader eyebrow="Astrashop · Photography" title="Image credits"
      description="Reference photos help you browse. They do not show the condition or exact contents of an offer. Confirm these details with the shop or seller." />
    <p className="hint credits-note">Photos are stored with the application. Responsive copies are resized by Wikimedia Commons; display frames may crop them. Each photo keeps its original license. Shop uploads belong to their respective owners.</p>
    <div className="credits-grid">
      {productPhotos.map((photo) => <article className="panel photo-credit" key={photo.id}>
        <img src={photo.variants[0].src} alt={photo.alt} loading="lazy" decoding="async" width={photo.variants[0].width} height={photo.variants[0].height} />
        <div><h2>{photo.alt}</h2><p>Photo by {photo.author}.</p>
          <p><a href={photo.source} target="_blank" rel="noreferrer">Original photograph</a> · {photo.licenseUrl
            ? <a href={photo.licenseUrl} target="_blank" rel="noreferrer">{photo.license}</a> : photo.license}</p>
        </div>
      </article>)}
    </div>
  </>;
}
