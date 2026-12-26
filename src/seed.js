/**
 * One-time MongoDB Seeder.
 * Moves the initial catalog (12 categories, 71 products, coupons, reviews) into MongoDB
 * so the frontend has ZERO static product/catalog data files.
 *
 * Usage: npm run seed
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import { Category } from './models/Category.js';
import { Product } from './models/Product.js';
import { Coupon } from './models/Coupon.js';
import { Review } from './models/Review.js';
import { INITIAL_CATEGORIES } from './seedData/categories.js';
import { INITIAL_PRODUCTS } from './seedData/products.js';
import { INITIAL_COUPONS } from './seedData/coupons.js';
import { INITIAL_REVIEWS } from './seedData/reviews.js';

async function seed() {
  await connectDB();

  console.log('[Seed] Clearing existing catalog collections...');
  await Promise.all([
    Category.deleteMany({}),
    Product.deleteMany({}),
    Coupon.deleteMany({}),
    Review.deleteMany({}),
  ]);

  console.log(`[Seed] Inserting ${INITIAL_CATEGORIES.length} categories...`);
  await Category.insertMany(
    INITIAL_CATEGORIES.map((c) => ({
      slug: c.slug,
      name: c.name,
      description: c.description,
      image: c.image,
      accent: c.accent,
    }))
  );

  console.log(`[Seed] Inserting ${INITIAL_PRODUCTS.length} products...`);
  const legacyToObjectId = {};
  for (const p of INITIAL_PRODUCTS) {
    const doc = await Product.create({
      name: p.name,
      brand: p.brand,
      category: p.category,
      subcategory: p.subcategory,
      description: p.description,
      price: p.price,
      originalPrice: p.originalPrice,
      discount: p.discount,
      rating: p.rating,
      reviewCount: p.reviewCount,
      stock: p.stock,
      images: p.images,
      colors: p.colors,
      sizes: p.sizes,
      specs: p.specs || {},
      featured: p.featured,
      bestSeller: p.bestSeller,
      newArrival: p.newArrival,
      tags: p.tags,
    });
    legacyToObjectId[p.id] = doc._id;
  }

  console.log(`[Seed] Inserting ${INITIAL_COUPONS.length} coupons...`);
  await Coupon.insertMany(
    INITIAL_COUPONS.map((c) => ({
      code: c.code,
      type: c.type,
      value: c.value,
      maxDiscount: c.maxDiscount,
      minOrderAmount: c.minOrderAmount,
      description: c.description,
      expiryDate: c.expiryDate,
      active: c.active,
      usageCount: c.usageCount,
    }))
  );

  console.log(`[Seed] Inserting ${INITIAL_REVIEWS.length} reviews...`);
  for (const r of INITIAL_REVIEWS) {
    const pid = legacyToObjectId[r.productId];
    if (!pid) continue;
    await Review.create({
      productId: pid,
      userName: r.userName,
      rating: r.rating,
      title: r.title,
      comment: r.comment,
      isVerifiedPurchase: Boolean(r.isDemoVerified),
    });
  }

  console.log('[Seed] Done! MongoDB catalog is ready.');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('[Seed] Error:', err);
  process.exit(1);
});
