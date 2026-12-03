"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { type Product } from "@/data/catalogue";
import type { CollectionFilter } from "@/data/brand";
import { ProductDialog } from "@/components/product-dialog";

const StorefrontContext = createContext<{
  filter: CollectionFilter;
  fullCatalogue: boolean;
  selectCollection: (collection: CollectionFilter) => void;
  browseAllStyles: () => void;
  openProduct: (product: Product) => void;
} | null>(null);

export function useStorefront() {
  const context = useContext(StorefrontContext);
  if (!context) throw new Error("Storefront interactions require the storefront provider.");
  return context;
}

export function Storefront({ children }: { children: ReactNode }) {
  const [{ filter, fullCatalogue }, setCollection] = useState<{ filter: CollectionFilter; fullCatalogue: boolean }>({
    filter: "all",
    fullCatalogue: false,
  });
  const [product, openProduct] = useState<Product | null>(null);

  return (
    <StorefrontContext.Provider value={{
      filter,
      fullCatalogue,
      selectCollection: (collection) => setCollection({ filter: collection, fullCatalogue: false }),
      browseAllStyles: () => setCollection({ filter: "all", fullCatalogue: true }),
      openProduct,
    }}>
      {children}
      {product && <ProductDialog key={product.slug} product={product} onClose={() => openProduct(null)} />}
    </StorefrontContext.Provider>
  );
}
