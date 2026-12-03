import { collections, type CollectionId } from "@/data/brand";
import catalogue from "@/data/products.json";

export type ProductPhoto = {
  src: string;
  width: number;
  height: number;
  alt: string;
  position?: string;
};

export type Product = {
  slug: string;
  name: string;
  collection: CollectionId;
  description: string;
  model: string;
  sizes: string[];
  colours?: string[];
  coverPhotoIndex?: number;
  photos: ProductPhoto[];
};

const featureOrder = [
  "contrast-trim-pyjama-set",
  "petal-print-nightdress",
  "blue-morning-lounge-set",
  "garnet-pyjama-set",
  "botanical-pyjama-set",
  "gathered-nightdress",
  "sage-lounge-set",
  "moonflower-pyjama-set",
];

const indexed = new Map(
  catalogue.map((product) => [product.slug, { ...product, collection: product.collection as CollectionId }]),
);

export function productBySlug(slug: string): Product {
  const product = indexed.get(slug);
  if (!product) throw new Error(`Unknown catalogue style: ${slug}`);
  return product;
}

export const products: Product[] = [
  ...featureOrder.map(productBySlug),
  ...[...indexed.values()].filter((product) => !featureOrder.includes(product.slug)),
];

export function collectionName(id: CollectionId) {
  return collections.find((collection) => collection.id === id)?.name ?? "";
}

export function searchProducts(query: string) {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return products.filter((product) => {
    const searchable = [
      product.name,
      product.description,
      collectionName(product.collection),
      product.model,
      ...product.sizes,
      ...(product.colours ?? []),
      ...product.photos.map((photo) => photo.alt),
    ].join(" ").toLowerCase();
    return terms.every((term) => searchable.includes(term));
  });
}
