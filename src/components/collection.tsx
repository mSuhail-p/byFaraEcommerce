"use client";

import { useEffect, useRef, useState } from "react";
import { collections, type CollectionFilter } from "@/data/brand";
import { collectionName, productBySlug, products, type Product } from "@/data/catalogue";
import cardFraming from "@/data/card-framing.json";
import { Photo } from "@/components/media";
import { useStorefront } from "@/components/storefront";

const firstPageSize = 8;
const filters = [{ id: "all", name: "All Styles" }, ...collections] as const;

const frames: Record<string, {
  photoIndex: number;
  contain?: boolean;
  position?: string;
  background?: string;
  crop?: { width: number; height: number };
} | undefined> = cardFraming;

function CardPhoto({
  product,
  sizes,
  decorative = false,
}: {
  product: Product;
  sizes: string;
  decorative?: boolean;
}) {
  const frame = frames[product.slug];
  const original = product.photos[frame?.photoIndex ?? product.coverPhotoIndex ?? 0];
  const crop = frame?.crop;
  const photo = crop ? {
    ...original,
    src: `/images/thumbnails/${product.slug}.webp`,
    width: crop.width,
    height: crop.height,
  } : original;

  return (
    <span
      className="card-photo"
      data-fit={!frame || frame.contain ? "contain" : "cover"}
      style={{ backgroundColor: frame?.background }}
    >
      <Photo photo={photo} sizes={sizes} position={frame?.position} decorative={decorative} />
    </span>
  );
}

function ProductCard({ product }: { product: Product }) {
  const { openProduct } = useStorefront();

  return (
    <li>
      <button type="button" className="style-card" aria-label={`Quick view: ${product.name}`} aria-haspopup="dialog" onClick={() => openProduct(product)}>
        <CardPhoto product={product} sizes="(max-width: 700px) 46vw, (max-width: 1000px) 31vw, 350px" />
        <span className="style-card-info">
          <span className="style-name">{product.name}</span>
          <span className="style-collection">{collectionName(product.collection)}</span>
          <span className="style-open" aria-hidden="true">Quick view</span>
        </span>
      </button>
    </li>
  );
}

export function Collections() {
  const { selectCollection } = useStorefront();
  return (
    <section className="categories frame" id="collections" aria-labelledby="categories-title">
      <div className="section-heading">
        <h2 id="categories-title">Explore by Collection</h2>
      </div>
      <ul className="category-grid">
        {collections.map((collection) => (
          <li key={collection.id}>
            <a className="category-card" href="#collection" onClick={() => selectCollection(collection.id)}>
              <CardPhoto product={productBySlug(collection.cover)} sizes="(max-width: 700px) 46vw, (max-width: 1600px) 23vw, 340px" decorative />
              <span className="category-label">{collection.name}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ProductGrid({ filter, showFullCatalogue }: { filter: CollectionFilter; showFullCatalogue: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const grid = useRef<HTMLUListElement>(null);
  const matching = products.filter((product) => filter === "all" || product.collection === filter);
  const visible = expanded || showFullCatalogue ? matching : matching.slice(0, firstPageSize);

  useEffect(() => {
    if (expanded) grid.current?.querySelectorAll("button")[firstPageSize]?.focus();
  }, [expanded]);

  return (
    <>
      <p className="result-count" role="status">
        {visible.length < matching.length ? `Showing ${visible.length} of ${matching.length} styles` : `${matching.length} ${matching.length === 1 ? "style" : "styles"}`}
      </p>
      <ul className="product-grid" id="product-grid" ref={grid} data-count={visible.length} data-odd={visible.length % 2 === 1}>
        {visible.map((product) => <ProductCard key={product.slug} product={product} />)}
      </ul>
      {visible.length < matching.length && (
        <button
          type="button"
          className="button button-outline show-more"
          aria-controls="product-grid"
          onClick={() => setExpanded(true)}
        >View all {matching.length} styles</button>
      )}
    </>
  );
}

export function CollectionShowcase() {
  const { filter, fullCatalogue, selectCollection, browseAllStyles } = useStorefront();

  return (
    <section className="showcase" id="collection" aria-labelledby="collection-title">
      <div className="frame">
        <div className="section-heading">
          <p className="eyebrow">The BY FARA Collection</p>
          <h2 id="collection-title">Sleepwear &amp; Loungewear</h2>
        </div>
        <div className="filter-bar" role="group" aria-label="Filter by collection">
          {filters.map((item) => (
            <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => item.id === "all" ? browseAllStyles() : selectCollection(item.id)}>
              {item.name}
            </button>
          ))}
        </div>
        <ProductGrid key={`${filter}-${fullCatalogue}`} filter={filter} showFullCatalogue={fullCatalogue} />
      </div>
    </section>
  );
}

export function ExploreCollection({ className, children }: { className?: string; children: string }) {
  const { selectCollection } = useStorefront();
  return <a className={className} href="#collection" onClick={() => selectCollection("all")}>{children}</a>;
}

export function EditorialProduct({ product }: { product: Product }) {
  const { openProduct } = useStorefront();
  return (
    <button
      type="button"
      className="editorial-product-button"
      aria-label={`Quick view: ${product.name}`}
      aria-haspopup="dialog"
      onClick={() => openProduct(product)}
    >
      {product.name}
      <span aria-hidden="true">Quick view</span>
    </button>
  );
}

export function FooterCollections() {
  const { selectCollection } = useStorefront();
  return (
    <ul>
      {collections.map((collection) => (
        <li key={collection.id}><a href="#collection" onClick={() => selectCollection(collection.id)}>{collection.name}</a></li>
      ))}
    </ul>
  );
}
