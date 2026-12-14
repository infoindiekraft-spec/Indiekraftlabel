import { Hero } from "@/components/home/hero";
import {
  BrandStory,
  EditorialCampaign,
  FeaturedCollection,
  NewsletterSection,
  ProductGrid,
  ProductRail,
  ShopByCategory,
  SocialGallery,
} from "@/components/home/sections";
import { listCategories, listCollections, listProducts } from "@/database/catalogue";
import {
  brandStory,
  editorial,
  hero,
  siteConfig,
  socialGallery,
} from "@/features/content/site-content";

export default async function HomePage() {
  const [collections, categories, newArrivals, bestSellers, featured] = await Promise.all([
    listCollections(),
    listCategories(),
    listProducts({ flag: "new", sort: "newest", pageSize: 8 }),
    listProducts({ flag: "best", sort: "best-selling", pageSize: 4 }),
    listProducts({ flag: "featured", sort: "recommended", pageSize: 4 }),
  ]);
  const featuredCollection = collections[0];

  return (
    <>
      <Hero content={hero} />
      <div id="home-content" />
      {featuredCollection && <FeaturedCollection collection={featuredCollection} />}
      <ProductRail
        eyebrow="Just landed"
        title="New arrivals"
        href="/collections/all?flag=new"
        products={newArrivals.items}
      />
      <ProductGrid
        eyebrow="Most wanted"
        title="Best sellers"
        href="/collections/all?sort=best-selling"
        products={bestSellers.items}
      />
      <BrandStory content={brandStory} />
      <EditorialCampaign content={editorial} />
      <ShopByCategory categories={categories} />
      <ProductGrid
        eyebrow="Selected pieces"
        title="Featured"
        href="/collections/all"
        products={featured.items}
      />
      <SocialGallery images={socialGallery} handle={siteConfig.instagramHandle} url={siteConfig.instagramUrl} />
      <NewsletterSection />
    </>
  );
}
