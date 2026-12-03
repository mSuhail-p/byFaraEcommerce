"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Menu, Search, X } from "lucide-react";
import { collections } from "@/data/brand";
import { searchProducts } from "@/data/catalogue";
import { BrandMark, Photo } from "@/components/media";
import { Dialog } from "@/components/dialog";
import { useStorefront } from "@/components/storefront";

function SearchDialog({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const { openProduct } = useStorefront();
  const entered = query.trim().length > 0;
  const results = searchProducts(query);

  useEffect(() => {
    const viewport = window.visualViewport;
    const dialog = searchInput.current?.closest("dialog");
    if (!viewport || !dialog) return;
    const resize = () => dialog.style.setProperty("--search-visible-height", `${viewport.height}px`);
    resize();
    viewport.addEventListener("resize", resize);
    return () => viewport.removeEventListener("resize", resize);
  }, []);

  return (
    <Dialog
      titleId="search-title"
      className="search-dialog"
      onClose={onClose}
      initialFocus={searchInput}
      toolbar={<h2 id="search-title">Find a style</h2>}
    >
      <div className="search-field">
        <Search size={20} strokeWidth={1.5} aria-hidden="true" />
        <input
          type="search"
          aria-label="Search the collection"
          ref={searchInput}
          value={query}
          placeholder="Search styles, colours or numbers"
          enterKeyHint="search"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
        />
        {query && <button type="button" className="icon-button search-clear" aria-label="Clear search" onClick={() => {
          setQuery("");
          searchInput.current?.focus();
        }}><X size={17} strokeWidth={1.5} /></button>}
      </div>
      <div className="search-body">
      <p className="search-status" aria-live="polite">
        {entered ? `${results.length} ${results.length === 1 ? "style" : "styles"} found` : "Featured styles"}
      </p>
      {results.length === 0 ? (
        <p className="search-empty">Try another style name, colour, size or style number.</p>
      ) : (
        <ul className="search-results">
          {(entered ? results : results.slice(0, 4)).map((product) => (
            <li key={product.slug}>
              <button type="button" onClick={() => { onClose(); openProduct(product); }}>
                <span className="search-photo"><Photo photo={product.photos[product.coverPhotoIndex ?? 0]} sizes="72px" decorative /></span>
                <span>{product.name}<small>Style No. {product.model}</small></span>
              </button>
            </li>
          ))}
        </ul>
      )}
      </div>
    </Dialog>
  );
}

export function Header() {
  const [panel, setPanel] = useState<"menu" | "search" | null>(null);
  const header = useRef<HTMLElement>(null);
  const { selectCollection, browseAllStyles } = useStorefront();
  const closePanel = () => setPanel(null);

  useEffect(() => {
    const element = header.current;
    if (!element) return;
    const update = () => element.dataset.scrolled = String(window.scrollY > 12);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  return (
    <>
      <header className="site-header" ref={header}>
        <div className="header-inner frame">
          <button className="icon-button mobile-menu-button" type="button" aria-label="Open navigation" aria-haspopup="dialog" onClick={() => setPanel("menu")}>
            <Menu size={23} strokeWidth={1.45} />
          </button>
          <a href="#home" className="header-logo" aria-label="BY FARA home"><BrandMark /></a>
          <nav className="desktop-nav" aria-label="Main navigation">
            <a href="#home">Home</a>
            <details
              className="collections-menu"
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape" && event.currentTarget.open) {
                  event.currentTarget.open = false;
                  event.currentTarget.querySelector("summary")?.focus();
                }
              }}
            >
              <summary>Collections <ChevronDown size={14} strokeWidth={1.6} aria-hidden="true" /></summary>
              <div className="collections-popover">
                {collections.map((collection) => (
                  <a key={collection.id} href="#collection" onClick={(event) => {
                    selectCollection(collection.id);
                    event.currentTarget.closest("details")?.removeAttribute("open");
                  }}>{collection.name}</a>
                ))}
              </div>
            </details>
            <a href="#collection" onClick={browseAllStyles}>All Styles</a>
            <a href="#about">About</a>
          </nav>
          <div className="header-actions">
            <button className="icon-button" type="button" aria-label="Search collection" aria-haspopup="dialog" onClick={() => setPanel("search")}>
              <Search size={21} strokeWidth={1.55} />
            </button>
          </div>
        </div>
      </header>
      {panel === "menu" && (
        <Dialog
          titleId="menu-title"
          className="menu-dialog"
          onClose={closePanel}
          toolbar={<><BrandMark /><h2 id="menu-title" className="sr-only">Main navigation</h2></>}
        >
          <nav aria-label="Mobile navigation">
            <div className="drawer-primary">
              <a href="#home" onClick={closePanel}>Home</a>
              <a href="#collection" onClick={() => { browseAllStyles(); closePanel(); }}>All Styles</a>
              <a href="#about" onClick={closePanel}>About</a>
            </div>
            <div className="drawer-collections">
              <h3 className="eyebrow">Collections</h3>
              <ul>
                {collections.map((collection) => (
                  <li key={collection.id}>
                    <a href="#collection" onClick={() => { selectCollection(collection.id); closePanel(); }}>{collection.name}</a>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
        </Dialog>
      )}
      {panel === "search" && <SearchDialog onClose={closePanel} />}
    </>
  );
}
