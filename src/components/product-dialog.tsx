"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight, Maximize2 } from "lucide-react";
import { collectionName, type Product } from "@/data/catalogue";
import { productColours } from "@/data/product-colours";
import { Dialog } from "@/components/dialog";
import { FullProductPhoto, Photo } from "@/components/media";
import { PhotoLightbox } from "@/components/photo-lightbox";

export function ProductDialog({ product, onClose }: { product: Product; onClose: () => void }) {
  const [index, setIndex] = useState(product.coverPhotoIndex ?? 0);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const viewingPreview = previewIndex !== null;
  const body = useRef<HTMLDivElement>(null);
  const expand = useRef<HTMLButtonElement>(null);
  const savedScroll = useRef<number | null>(null);
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);
  const { photos } = product;
  const photo = photos[index];
  const colours = productColours[product.slug];
  const photoStyle = { "--photo-ratio": photo.width / photo.height } as CSSProperties;
  const activeColour = product.colours?.find((name) => colours?.[name]?.photoIndices.includes(index));

  useLayoutEffect(() => {
    if (viewingPreview) {
      body.current?.closest("dialog")?.querySelector<HTMLButtonElement>(".overlay-close")?.focus({ preventScroll: true });
    } else if (savedScroll.current !== null && body.current) {
      body.current.scrollTop = savedScroll.current;
      savedScroll.current = null;
      expand.current?.focus({ preventScroll: true });
    }
  }, [viewingPreview]);

  function shiftPhoto(offset: number) {
    setIndex((current) => (current + photos.length + offset) % photos.length);
  }

  function handleGalleryKeys(event: KeyboardEvent<HTMLElement>) {
    if (photos.length < 2 || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
    event.preventDefault();
    shiftPhoto(event.key === "ArrowLeft" ? -1 : 1);
  }

  function finishSwipe(event: PointerEvent<HTMLDivElement>) {
    const start = swipe.current;
    swipe.current = null;
    if (!start || start.id !== event.pointerId || event.type === "pointercancel") return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.35) shiftPhoto(dx < 0 ? 1 : -1);
  }

  return (
    <Dialog
      titleId={viewingPreview ? "image-preview-title" : "product-title"}
      className={viewingPreview ? "image-preview-dialog" : "product-dialog"}
      closeLabel={viewingPreview ? "Close full image" : "Close dialog"}
      onClose={onClose}
      onBack={viewingPreview ? () => setPreviewIndex(null) : undefined}
      toolbar={viewingPreview
        ? <h2 id="image-preview-title" className="sr-only">Full image · {product.name}</h2>
        : <span className="eyebrow">Quick view</span>}
    >
        <div className="quick-view-body" ref={body} hidden={viewingPreview}>
          <section className="product-gallery" aria-label="Product photographs" onKeyDown={handleGalleryKeys}>
            <div
              className="gallery-photo"
              style={photoStyle}
              onPointerDown={(event) => {
                if (event.pointerType !== "touch" || photos.length < 2) return;
                swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerUp={finishSwipe}
              onPointerCancel={finishSwipe}
            >
              <FullProductPhoto photo={photo} sizes="(max-width: 700px) 90vw, (max-width: 1060px) 50vw, 518px" />
            </div>
            <div className="gallery-strip">
              {photos.length > 1 && (
                <div className="gallery-controls" role="group" aria-label="Choose a product photograph">
                  <button type="button" className="icon-button" aria-label="Previous photo" onClick={() => shiftPhoto(-1)}>
                    <ChevronLeft size={17} strokeWidth={1.45} />
                  </button>
                  <div className="gallery-thumbnails">
                    {photos.map((item, photoIndex) => (
                      <button
                        key={item.src}
                        type="button"
                        className="gallery-thumbnail"
                        aria-label={`Photo ${photoIndex + 1}: ${item.alt}`}
                        aria-pressed={index === photoIndex}
                        onClick={() => setIndex(photoIndex)}
                      >
                        <span><Photo photo={item} sizes="46px" decorative /></span>
                      </button>
                    ))}
                  </div>
                  <button type="button" className="icon-button" aria-label="Next photo" onClick={() => shiftPhoto(1)}>
                    <ChevronRight size={17} strokeWidth={1.45} />
                  </button>
                  <span className="sr-only" role="status">{index + 1} / {photos.length}</span>
                </div>
              )}
              <button type="button" className="image-expand icon-button" aria-label="View full image" ref={expand} onClick={() => {
                savedScroll.current = body.current?.scrollTop ?? 0;
                setPreviewIndex(index);
              }} aria-haspopup="dialog">
                <Maximize2 size={17} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
          </section>
          <div className="dialog-product-info">
            <div className="dialog-product-meta">
              <p className="eyebrow">{collectionName(product.collection)}</p>
              <p className="dialog-model">Style No. {product.model}</p>
            </div>
            <h2 id="product-title">{product.name}</h2>
            <p className="product-description">{product.description}</p>
            <dl className="product-specs">
              <div>
                <dt>Size <span className="spec-note">Catalogue listing</span></dt>
                <dd className="size-list">{product.sizes.map((size) => <span key={size}>{size}</span>)}</dd>
              </div>
              {product.colours && (
                <div>
                  <dt>Colour {activeColour && <span className="spec-note">{activeColour}</span>}</dt>
                  <dd className="catalogue-swatches">
                    {product.colours.map((name) => {
                      const colour = colours?.[name];
                      return colour ? (
                        <button
                          key={name}
                          type="button"
                          className="colour-swatch"
                          aria-label={name}
                          title={name}
                          aria-pressed={colour.photoIndices.includes(index)}
                          onClick={() => setIndex(colour.photoIndices[0])}
                        >
                          <span style={{ backgroundColor: colour.swatch }} aria-hidden="true" />
                        </button>
                      ) : <span key={name}>{name}</span>;
                    })}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      {previewIndex !== null && (
        <PhotoLightbox
          photo={photos[previewIndex]}
          index={previewIndex}
          count={photos.length}
          onMove={(offset) => setPreviewIndex((previous) => previous === null ? null : (previous + photos.length + offset) % photos.length)}
        />
      )}
    </Dialog>
  );
}
