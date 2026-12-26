import { Router } from 'express';
import { Coupon } from '../models/Coupon.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

// GET /api/v1/coupons (public returns active non-expired promos for storefront Offers page)
router.get('/', async (req, res, next) => {
  try {
    const coupons = await Coupon.find().sort({ createdAt: -1 });
    res.json({ coupons: coupons.map((c) => c.toClientJSON()) });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/coupons/validate
router.post('/validate', async (req, res, next) => {
  try {
    const code = String(req.body.code || '').trim().toUpperCase();
    const subtotal = Number(req.body.subtotal || 0);
    if (!code) return res.status(400).json({ valid: false, message: 'Enter a coupon code.' });

    const coupon = await Coupon.findOne({ code });
    if (!coupon) return res.status(404).json({ valid: false, message: `Coupon "${code}" is invalid.` });
    if (!coupon.active) return res.status(400).json({ valid: false, message: `Coupon "${code}" is inactive.` });
    if (new Date(`${coupon.expiryDate}T23:59:59`) < new Date()) {
      return res.status(400).json({ valid: false, message: `Coupon "${code}" expired on ${coupon.expiryDate}.` });
    }
    if (subtotal < coupon.minOrderAmount) {
      return res.status(400).json({
        valid: false,
        message: `Minimum order of ₹${coupon.minOrderAmount.toLocaleString('en-IN')} required for ${code}.`,
      });
    }

    let discount = 0;
    let shippingWaived = false;
    if (coupon.type === 'percent') {
      const raw = (subtotal * coupon.value) / 100;
      discount = Math.min(Math.round(coupon.maxDiscount ? Math.min(raw, coupon.maxDiscount) : raw), subtotal);
    } else if (coupon.type === 'fixed') {
      discount = Math.min(Math.round(coupon.value), subtotal);
    } else if (coupon.type === 'shipping') {
      shippingWaived = true;
    }

    res.json({
      valid: true,
      coupon: coupon.toClientJSON(),
      discount,
      shippingWaived,
      message: shippingWaived
        ? `Applied ${code}: Delivery charges waived!`
        : `Applied ${code}: Saved ₹${discount.toLocaleString('en-IN')}!`,
    });
  } catch (err) {
    next(err);
  }
});

// Admin CRUD
router.post('/', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const code = String(req.body.code || '').trim().toUpperCase();
    if (!code) return res.status(400).json({ message: 'Coupon code is required.' });
    const exists = await Coupon.findOne({ code });
    if (exists) return res.status(409).json({ message: 'Coupon code already exists.' });
    const coupon = await Coupon.create({ ...req.body, code });
    res.status(201).json({ coupon: coupon.toClientJSON() });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const updates = { ...req.body };
    if (updates.code) updates.code = String(updates.code).trim().toUpperCase();
    const coupon = await Coupon.findByIdAndUpdate(req.params.id, updates, { new: true });
    if (!coupon) return res.status(404).json({ message: 'Coupon not found.' });
    res.json({ coupon: coupon.toClientJSON() });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const coupon = await Coupon.findByIdAndDelete(req.params.id);
    if (!coupon) return res.status(404).json({ message: 'Coupon not found.' });
    res.json({ message: 'Coupon deleted.' });
  } catch (err) {
    next(err);
  }
});

export default router;
