import { Router } from 'express';
import { Product } from '../models/Product.js';
import { Review } from '../models/Review.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { uploadImage } from '../middleware/upload.js';
import { uploadImageBuffer, deleteCloudinaryImage } from '../config/cloudinary.js';

const router = Router();

// GET /api/v1/products
router.get('/', async (req, res, next) => {
  try {
    const {
      category,
      search,
      brands,
      maxPrice,
      minRating,
      minDiscount,
      inStockOnly,
      sort,
    } = req.query;

    const filter = {};
    if (category && category !== 'all') {
      filter.category = String(category).toLowerCase();
    }
    if (brands) {
      const list = String(brands).split(',').map((b) => b.trim()).filter(Boolean);
      if (list.length > 0) filter.brand = { $in: list };
    }
    if (maxPrice && Number.isFinite(Number(maxPrice))) {
      filter.price = { $lte: Number(maxPrice) };
    }
    if (minRating && Number(minRating) > 0) {
      filter.rating = { $gte: Number(minRating) };
    }
    if (minDiscount && Number(minDiscount) > 0) {
      filter.discount = { $gte: Number(minDiscount) };
    }
    if (String(inStockOnly) === 'true') {
      filter.stock = { $gt: 0 };
    }
    if (search && String(search).trim()) {
      const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { name: regex },
        { brand: regex },
        { category: regex },
        { subcategory: regex },
        { description: regex },
        { tags: regex },
      ];
    }

    let sortObj = { featured: -1, rating: -1, createdAt: -1 };
    switch (sort) {
      case 'price-asc':
        sortObj = { price: 1 };
        break;
      case 'price-desc':
        sortObj = { price: -1 };
        break;
      case 'newest':
        sortObj = { newArrival: -1, createdAt: -1 };
        break;
      case 'rating':
        sortObj = { rating: -1, reviewCount: -1 };
        break;
      case 'bestselling':
        sortObj = { bestSeller: -1, reviewCount: -1 };
        break;
      default:
        break;
    }

    const products = await Product.find(filter).sort(sortObj);
    res.json({ products: products.map((p) => p.toClientJSON()) });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/products/:id
router.get('/:id', async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: 'Product not found.' });
    res.json({ product: product.toClientJSON() });
  } catch (err) {
    if (err.name === 'CastError') return res.status(404).json({ message: 'Product not found.' });
    next(err);
  }
});

// POST /api/v1/products (Admin only — supports Cloudinary multipart file upload OR image URL)
router.post('/', requireAuth, requireAdmin, uploadImage.single('imageFile'), async (req, res, next) => {
  try {
    const body = req.body;
    const images = [];
    const imagePublicIds = [];

    if (req.file) {
      const uploaded = await uploadImageBuffer(req.file.buffer, 'megzcart/products');
      images.push(uploaded.url);
      imagePublicIds.push(uploaded.publicId);
    } else if (body.imageUrl?.trim()) {
      images.push(body.imageUrl.trim());
    } else if (Array.isArray(body.images) && body.images.length > 0) {
      images.push(...body.images);
    }

    const product = await Product.create({
      name: String(body.name || '').trim(),
      brand: String(body.brand || '').trim(),
      category: String(body.category || '').toLowerCase().trim(),
      subcategory: String(body.subcategory || 'General').trim(),
      description: String(body.description || '').trim(),
      price: Number(body.price),
      originalPrice: Number(body.originalPrice || body.price),
      stock: Number(body.stock ?? 0),
      images,
      imagePublicIds,
      colors: typeof body.colors === 'string'
        ? body.colors.split(',').map((s) => s.trim()).filter(Boolean)
        : Array.isArray(body.colors) ? body.colors : [],
      sizes: typeof body.sizes === 'string'
        ? body.sizes.split(',').map((s) => s.trim()).filter(Boolean)
        : Array.isArray(body.sizes) ? body.sizes : [],
      featured: String(body.featured) === 'true',
      bestSeller: String(body.bestSeller) === 'true',
      newArrival: String(body.newArrival) === 'true',
      tags: typeof body.tags === 'string'
        ? body.tags.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
        : Array.isArray(body.tags) ? body.tags : [],
    });

    res.status(201).json({ product: product.toClientJSON() });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/products/:id (Admin only)
router.put('/:id', requireAuth, requireAdmin, uploadImage.single('imageFile'), async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: 'Product not found.' });

    const body = req.body;
    if (body.name !== undefined) product.name = String(body.name).trim();
    if (body.brand !== undefined) product.brand = String(body.brand).trim();
    if (body.category !== undefined) product.category = String(body.category).toLowerCase().trim();
    if (body.subcategory !== undefined) product.subcategory = String(body.subcategory).trim();
    if (body.description !== undefined) product.description = String(body.description).trim();
    if (body.price !== undefined) product.price = Number(body.price);
    if (body.originalPrice !== undefined) product.originalPrice = Number(body.originalPrice);
    if (body.stock !== undefined) product.stock = Number(body.stock);
    if (body.featured !== undefined) product.featured = String(body.featured) === 'true';
    if (body.bestSeller !== undefined) product.bestSeller = String(body.bestSeller) === 'true';
    if (body.newArrival !== undefined) product.newArrival = String(body.newArrival) === 'true';

    if (req.file) {
      const uploaded = await uploadImageBuffer(req.file.buffer, 'megzcart/products');
      product.images = [uploaded.url, ...product.images.slice(1)];
      product.imagePublicIds = [uploaded.publicId, ...product.imagePublicIds.slice(1)];
    } else if (body.imageUrl?.trim()) {
      product.images = [body.imageUrl.trim(), ...product.images.slice(1)];
    }

    await product.save();
    res.json({ product: product.toClientJSON() });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/v1/products/:id (Admin only)
router.delete('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) return res.status(404).json({ message: 'Product not found.' });

    // Cleanup Cloudinary assets if present
    for (const pid of product.imagePublicIds || []) {
      await deleteCloudinaryImage(pid);
    }
    await Review.deleteMany({ productId: product._id });
    res.json({ message: 'Product deleted.' });
  } catch (err) {
    next(err);
  }
});

export default router;
