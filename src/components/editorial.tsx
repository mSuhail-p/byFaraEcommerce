import { brand } from "@/data/brand";
import { productBySlug } from "@/data/catalogue";
import { EditorialProduct, ExploreCollection, FooterCollections } from "@/components/collection";
import { BrandMark, Photo } from "@/components/media";

export function Hero() {
  const product = productBySlug(brand.hero);
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-inner frame">
        <div className="hero-copy">
          <p className="eyebrow hero-eyebrow">Women’s sleepwear &amp; loungewear</p>
          <h1 id="hero-title">Beautifully<br /><em>Comfortable.</em></h1>
          <p className="hero-description">Discover the softer side of everyday living.</p>
          <ExploreCollection className="button button-filled">Explore Collection</ExploreCollection>
        </div>
        <div className="hero-visual">
          <div className="hero-main-photo">
            <Photo photo={product.photos[0]} sizes="(max-width: 700px) 60vw, 35vw" preload />
          </div>
          <div className="hero-detail-photo">
            <Photo photo={product.photos[1]} sizes="(max-width: 700px) 29vw, 18vw" />
          </div>
        </div>
      </div>
    </section>
  );
}

export function Editorial() {
  const product = productBySlug(brand.editorial);
  return (
    <section className="editorial" id="about" aria-labelledby="editorial-title">
      <div className="editorial-inner frame">
        <div className="editorial-photo">
          <Photo photo={product.photos[0]} position="50% 42%" sizes="(max-width: 700px) 90vw, 46vw" />
          <EditorialProduct product={product} />
        </div>
        <div className="editorial-copy">
          <p className="eyebrow">About BY FARA</p>
          <h2 id="editorial-title">For the hours<br /> that are <em>yours.</em></h2>
          <p>There’s a pleasure in changing into something comfortable. BY FARA brings together printed pyjamas, easy nightdresses and relaxed loungewear for quiet evenings and slow mornings at home.</p>
          <ExploreCollection className="editorial-link">Explore the collection</ExploreCollection>
        </div>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="frame">
        <div className="footer-main">
          <div className="footer-brand">
            <a href="#home" aria-label="BY FARA home"><BrandMark /></a>
            <p>Women’s sleepwear &amp; loungewear</p>
          </div>
          <nav aria-label="Footer collections">
            <p className="eyebrow">Collections</p>
            <FooterCollections />
          </nav>
          <nav aria-label="Footer navigation">
            <p className="eyebrow">BY FARA</p>
            <ul><li><a href="#home">Home</a></li><li><a href="#about">About</a></li></ul>
          </nav>
        </div>
        <div className="footer-bottom">© {new Date().getUTCFullYear()} {brand.legalName}</div>
      </div>
    </footer>
  );
}
