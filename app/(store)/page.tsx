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
import { getContent } from "@/database/content";

export default async function HomePage() {
  const [collections, categories, newArrivals, bestSellers, featured, hero, brandStory, editorial, social] = await Promise.all([
    listCollections(),
    listCategories(),
    listProducts({ flag: "new", sort: "newest", pageSize: 8 }),
    listProducts({ flag: "best", sort: "best-selling", pageSize: 4 }),
    listProducts({ flag: "featured", sort: "recommended", pageSize: 4 }),
    getContent("hero"),
    getContent("brand_story"),
    getContent("editorial"),
    getContent("social"),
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
      {social.images.length ? <SocialGallery images={social.images} handle={social.instagramHandle} url={social.instagramUrl} /> : null}
      <NewsletterSection />
    </>
  );
}
