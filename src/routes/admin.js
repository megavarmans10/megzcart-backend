import { Router } from 'express';
import { User } from '../models/User.js';
import { Order } from '../models/Order.js';
import { Product } from '../models/Product.js';
import { Category } from '../models/Category.js';
import { Coupon } from '../models/Coupon.js';
import { Notification } from '../models/Notification.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { sendTestEmail, verifySmtpConnection } from '../services/emailService.js';

const router = Router();
router.use(requireAuth, requireAdmin);

// GET /api/v1/admin/stats
router.get('/stats', async (req, res, next) => {
  try {
    const [orders, products, categories, customerCount, coupons] = await Promise.all([
      Order.find().sort({ createdAt: -1 }),
      Product.find(),
      Category.find(),
      User.countDocuments({ role: 'customer' }),
      Coupon.countDocuments({ active: true }),
    ]);

    const totalRevenue = orders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);
    const pendingOrders = orders.filter((o) => o.status !== 'Delivered').length;
    const lowStockProducts = products.filter((p) => p.stock <= 12).map((p) => p.toClientJSON());
    const topProducts = [...products]
      .sort((a, b) => Number(b.reviewCount || 0) - Number(a.reviewCount || 0))
      .slice(0, 6)
      .map((p) => p.toClientJSON());

    const categoryDistribution = categories.map((cat) => ({
      name: cat.name.length > 14 ? `${cat.name.slice(0, 12)}…` : cat.name,
      count: products.filter((p) => p.category === cat.slug).length,
    }));

    // Build 6-month revenue series from actual MongoDB orders
    const now = new Date();
    const chartData = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const label = d.toLocaleString('en-IN', { month: 'short' });
      const monthOrders = orders.filter((o) => {
        const od = new Date(o.createdAt);
        return od.getFullYear() === d.getFullYear() && od.getMonth() === d.getMonth();
      });
      chartData.push({
        month: label,
        revenue: monthOrders.reduce((s, o) => s + Number(o.totalAmount || 0), 0),
        orders: monthOrders.length,
      });
    }

    const unreadNotifications = await Notification.countDocuments({ read: false });

    res.json({
      stats: {
        totalRevenue,
        totalOrders: orders.length,
        pendingOrders,
        totalProducts: products.length,
        totalCategories: categories.length,
        totalCustomers: customerCount,
        activeCoupons: coupons,
        lowStockProducts,
        topProducts,
        categoryDistribution,
        chartData,
        unreadNotifications,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/admin/customers
router.get('/customers', async (req, res, next) => {
  try {
    const [users, orders] = await Promise.all([
      User.find({ role: 'customer' }).sort({ createdAt: -1 }),
      Order.find().select('userId customerEmail'),
    ]);
    const list = users.map((u) => {
      const safe = u.toSafeJSON();
      safe.orderCount = orders.filter(
        (o) =>
          o.userId?.toString() === safe.id ||
          o.customerEmail?.toLowerCase() === safe.email?.toLowerCase()
      ).length;
      return safe;
    });
    res.json({ customers: list });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/admin/customers/:id/status
router.patch('/customers/:id/status', async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'Customer not found.' });
    user.status = user.status === 'Active' ? 'Inactive' : 'Active';
    await user.save();
    res.json({ customer: user.toSafeJSON() });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/admin/notifications
router.get('/notifications', async (req, res, next) => {
  try {
    const notifications = await Notification.find().sort({ createdAt: -1 }).limit(50);
    const unreadCount = await Notification.countDocuments({ read: false });
    res.json({
      notifications: notifications.map((n) => n.toClientJSON()),
      unreadCount,
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/admin/notifications/:id/read
router.patch('/notifications/:id/read', async (req, res, next) => {
  try {
    await Notification.findByIdAndUpdate(req.params.id, { read: true });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/admin/notifications/read-all
router.patch('/notifications/read-all', async (req, res, next) => {
  try {
    await Notification.updateMany({ read: false }, { $set: { read: true } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/admin/email-status (Check SMTP connection health)
router.get('/email-status', async (req, res) => {
  const status = await verifySmtpConnection();
  res.json(status);
});

// POST /api/v1/admin/test-email (Send a test email to ADMIN_EMAIL or provided address)
router.post('/test-email', async (req, res) => {
  const result = await sendTestEmail(req.body?.to);
  if (!result.sent) {
    return res.status(400).json({ ok: false, ...result });
  }
  res.json({ ok: true, ...result });
});

export default router;
