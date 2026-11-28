import { productPhotos } from './product-photos';

export type PhotoKind = 'item' | 'service' | 'favor';

// Specific product names precede broader subjects such as "lab" and "drawing".
// These are reference subjects, not proof of a listing's model, size, or condition.
export function referencePhoto(name: string, kind: PhotoKind = 'item') {
  const title = name.normalize('NFKC').toLowerCase();
  const id = /goggles|safety glasses/.test(title) ? 'goggles'
    : /lab\s*coat/.test(title) ? 'lab-coat'
    : /calculator|fx[-\s]?991/.test(title) ? 'calculator'
    : /breadboard/.test(title) ? 'breadboard'
    : /jumper|wires?/.test(title) ? 'jumper-wires'
    : /french\s*curv|curve\s*set/.test(title) ? 'french-curves'
    : /graph\s*paper/.test(title) ? 'graph-paper'
    : /drawing\s*sheet|journal\s*sheet|blank\s*paper/.test(title) ? 'paper-sheets'
    : /record\s*book|notebook|journal|textbook/.test(title) ? 'notebook'
    : /bicycl|bike|cycle\s*tune/.test(title) ? 'bicycle'
    : /drafter|drafting|drawing/.test(title) ? 'drawing-kit'
    : /lab\s*setup|laboratory/.test(title) ? 'laboratory'
    : undefined;
  return productPhotos.find((photo) => photo.id === id);
}
