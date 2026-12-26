import { Router } from 'express';
import { Review } from '../models/Review.js';
import { Product } from '../models/Product.js';
import { Order } from '../models/Order.js';
import { requireAuth, requireCustomer } from '../middleware/auth.js';

const router = Router();

// GET /api/v1/reviews/:productId
router.get('/:productId', async (req, res, next) => {
  try {
    const reviews = await Review.find({ productId: req.params.productId }).sort({ createdAt: -1 });
    res.json({ reviews: reviews.map((r) => r.toClientJSON()) });
  } catch (err) {
    if (err.name === 'CastError') return res.json({ reviews: [] });
    next(err);
  }
});

// POST /api/v1/reviews (Logged-in customer required)
router.post('/', requireAuth, requireCustomer, async (req, res, next) => {
  try {
    const { productId, rating, title, comment } = req.body;
    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ message: 'Product not found.' });

    const bought = await Order.exists({
      userId: req.user.id,
      'items.productId': product._id,
    });

    const review = await Review.create({
      productId: product._id,
      userId: req.user.id,
      userName: req.user.name,
      rating: Math.max(1, Math.min(5, Number(rating) || 5)),
      title: String(title || '').trim(),
      comment: String(comment || '').trim(),
      isVerifiedPurchase: Boolean(bought),
    });

    const oldCount = Number(product.reviewCount || 0);
    const newCount = oldCount + 1;
    product.rating = Number((((Number(product.rating || 0) * oldCount) + review.rating) / newCount).toFixed(1));
    product.reviewCount = newCount;
    await product.save();

    res.status(201).json({
      review: review.toClientJSON(),
      productRating: product.rating,
      productReviewCount: product.reviewCount,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
