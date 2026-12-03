import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { brand } from "@/data/brand";
import { productBySlug } from "@/data/catalogue";
import "./globals.css";

export const viewport: Viewport = {
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

const title = `${brand.name} | Women’s Sleepwear & Loungewear`;
const hero = productBySlug(brand.hero).photos[0];

export const metadata: Metadata = {
  title,
  description: brand.description,
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3000"),
  openGraph: {
    type: "website",
    title,
    description: brand.description,
    siteName: brand.name,
    images: [{ url: hero.src, width: hero.width, height: hero.height, alt: hero.alt }],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
