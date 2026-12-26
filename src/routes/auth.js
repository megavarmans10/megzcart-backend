import { Router } from 'express';
import crypto from 'crypto';
import { User } from '../models/User.js';
import { signToken, requireAuth, requireCustomer } from '../middleware/auth.js';

const router = Router();

function safeCompare(a = '', b = '') {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// POST /api/v1/auth/register (Customer accounts ONLY — admin is single account in .env)
router.post('/register', async (req, res, next) => {
  try {
    const { name, email, phone, password } = req.body;
    if (!name?.trim() || name.trim().length < 2) {
      return res.status(400).json({ message: 'Full name must be at least 2 characters.' });
    }
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedEmail)) {
      return res.status(400).json({ message: 'Please provide a valid email address.' });
    }
    const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      return res.status(400).json({ message: 'Please provide a valid 10-digit Indian phone number.' });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters long.' });
    }

    const exists = await User.findOne({ email: normalizedEmail });
    if (exists) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      phone: cleanPhone,
      password: String(password),
      role: 'customer',
    });

    const token = signToken({ id: user._id.toString(), role: 'customer' });
    res.status(201).json({ token, user: user.toSafeJSON() });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/auth/login (Customer login)
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!normalizedEmail || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const user = await User.findOne({ email: normalizedEmail }).select('+password');
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }
    if (user.status === 'Inactive') {
      return res.status(403).json({ message: 'Your account is currently inactive.' });
    }

    const valid = await user.comparePassword(String(password));
    if (!valid) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const token = signToken({ id: user._id.toString(), role: 'customer' });
    res.json({ token, user: user.toSafeJSON() });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/auth/admin-login (SINGLE ADMIN checked strictly against backend/.env)
router.post('/admin-login', (req, res) => {
  const envAdminId = process.env.ADMIN_ID;
  const envAdminPassword = process.env.ADMIN_PASSWORD;

  if (!envAdminId || !envAdminPassword) {
    return res.status(500).json({
      message: 'Admin credentials are not configured in backend/.env (ADMIN_ID / ADMIN_PASSWORD).',
    });
  }

  const { adminId, password } = req.body;
  if (!adminId || !password) {
    return res.status(400).json({ message: 'Admin ID and password are required.' });
  }

  const idOk = safeCompare(String(adminId).trim(), envAdminId);
  const passOk = safeCompare(String(password), envAdminPassword);
  if (!idOk || !passOk) {
    return res.status(401).json({ message: 'Invalid Admin ID or password.' });
  }

  const token = signToken({ id: 'env-admin', adminId: envAdminId, role: 'admin' });
  res.json({
    token,
    user: {
      id: 'env-admin',
      adminId: envAdminId,
      name: process.env.ADMIN_NAME || 'Megzcart Administrator',
      email: process.env.ADMIN_EMAIL || '',
      role: 'admin',
      addresses: [],
      wishlist: [],
    },
  });
});

// GET /api/v1/auth/me
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// PATCH /api/v1/auth/profile
router.patch('/profile', requireAuth, requireCustomer, async (req, res, next) => {
  try {
    const user = req.userDoc;
    if (req.body.name?.trim()) user.name = req.body.name.trim();
    if (req.body.phone) {
      const cleanPhone = String(req.body.phone).replace(/\D/g, '').slice(-10);
      if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
        return res.status(400).json({ message: 'Enter a valid 10-digit Indian phone number.' });
      }
      user.phone = cleanPhone;
    }
    await user.save();
    res.json({ user: user.toSafeJSON() });
  } catch (err) {
    next(err);
  }
});

// Addresses CRUD
router.post('/addresses', requireAuth, requireCustomer, async (req, res, next) => {
  try {
    const user = req.userDoc;
    const addr = req.body;
    const shouldBeDefault = Boolean(addr.isDefault) || user.addresses.length === 0;
    if (shouldBeDefault) {
      user.addresses.forEach((a) => { a.isDefault = false; });
    }
    user.addresses.push({ ...addr, country: addr.country || 'India', isDefault: shouldBeDefault });
    await user.save();
    const saved = user.toSafeJSON();
    res.status(201).json({
      user: saved,
      address: saved.addresses[saved.addresses.length - 1],
    });
  } catch (err) {
    next(err);
  }
});

router.put('/addresses/:addressId', requireAuth, requireCustomer, async (req, res, next) => {
  try {
    const user = req.userDoc;
    const target = user.addresses.id(req.params.addressId);
    if (!target) return res.status(404).json({ message: 'Address not found.' });

    if (req.body.isDefault) {
      user.addresses.forEach((a) => { a.isDefault = false; });
    }
    Object.assign(target, req.body);
    await user.save();
    res.json({ user: user.toSafeJSON() });
  } catch (err) {
    next(err);
  }
});

router.delete('/addresses/:addressId', requireAuth, requireCustomer, async (req, res, next) => {
  try {
    const user = req.userDoc;
    user.addresses = user.addresses.filter((a) => a._id.toString() !== req.params.addressId);
    if (user.addresses.length > 0 && !user.addresses.some((a) => a.isDefault)) {
      user.addresses[0].isDefault = true;
    }
    await user.save();
    res.json({ user: user.toSafeJSON() });
  } catch (err) {
    next(err);
  }
});

router.patch('/addresses/:addressId/default', requireAuth, requireCustomer, async (req, res, next) => {
  try {
    const user = req.userDoc;
    let found = false;
    user.addresses.forEach((a) => {
      const match = a._id.toString() === req.params.addressId;
      if (match) found = true;
      a.isDefault = match;
    });
    if (!found) return res.status(404).json({ message: 'Address not found.' });
    await user.save();
    res.json({ user: user.toSafeJSON() });
  } catch (err) {
    next(err);
  }
});

// Wishlist sync
router.post('/wishlist/:productId', requireAuth, requireCustomer, async (req, res, next) => {
  try {
    const user = req.userDoc;
    const pid = req.params.productId;
    const exists = user.wishlist.some((id) => id.toString() === pid);
    if (exists) {
      user.wishlist = user.wishlist.filter((id) => id.toString() !== pid);
    } else {
      user.wishlist.unshift(pid);
    }
    await user.save();
    res.json({ wishlist: user.wishlist.map((id) => id.toString()), added: !exists });
  } catch (err) {
    next(err);
  }
});

router.delete('/wishlist', requireAuth, requireCustomer, async (req, res, next) => {
  try {
    const user = req.userDoc;
    user.wishlist = [];
    await user.save();
    res.json({ wishlist: [] });
  } catch (err) {
    next(err);
  }
});

export default router;
