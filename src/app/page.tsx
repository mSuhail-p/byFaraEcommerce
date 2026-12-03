import { Collections, CollectionShowcase } from "@/components/collection";
import { Editorial, Footer, Hero } from "@/components/editorial";
import { Header } from "@/components/header";
import { Storefront } from "@/components/storefront";

export default function Home() {
  return (
    <Storefront>
      <a className="skip-link" href="#main">Skip to content</a>
      <div id="home" />
      <Header />
      <main id="main">
        <Hero />
        <Collections />
        <CollectionShowcase />
        <Editorial />
      </main>
      <Footer />
    </Storefront>
  );
}
