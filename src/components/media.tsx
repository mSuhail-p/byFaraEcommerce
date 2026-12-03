import Image from "next/image";
import { brand } from "@/data/brand";
import type { ProductPhoto } from "@/data/catalogue";

export function BrandMark() {
  return <Image src={brand.logo} alt={brand.name} width={126} height={69} className="brand-mark" />;
}

export function Photo({
  photo,
  sizes,
  preload = false,
  decorative = false,
  position,
}: {
  photo: ProductPhoto;
  sizes: string;
  preload?: boolean;
  decorative?: boolean;
  position?: string;
}) {
  return (
    <Image
      src={photo.src}
      alt={decorative ? "" : photo.alt}
      fill
      sizes={sizes}
      preload={preload}
      style={{ objectPosition: position ?? photo.position }}
    />
  );
}

export function FullProductPhoto({ photo, sizes }: { photo: ProductPhoto; sizes: string }) {
  return (
    <Image
      src={photo.src}
      alt={photo.alt}
      width={photo.width}
      height={photo.height}
      sizes={sizes}
      loading="eager"
      draggable={false}
      className="full-product-photo"
    />
  );
}
