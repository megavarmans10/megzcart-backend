import { Router } from 'express';
import { Order } from '../models/Order.js';
import { Product } from '../models/Product.js';
import { Coupon } from '../models/Coupon.js';
import { Notification } from '../models/Notification.js';
import { requireAuth, requireAdmin, requireCustomer } from '../middleware/auth.js';
import {
  sendOrderConfirmationEmail,
  sendAdminNewOrderEmail,
  sendOrderStatusEmail,
  sendAdminDeliveredEmail,
  ORDER_STAGES,
} from '../services/emailService.js';

const router = Router();

const DELIVERY_FEE_MAP = {
  'Standard Delivery': { fee: 99, freeAbove: 999 },
  'Express Air Delivery': { fee: 199, freeAbove: 4999 },
  'Megzcart Instant (Metro)': { fee: 299, freeAbove: 999999 },
};

const TAX_RATE = 0.05;

function makeOrderNumber() {
  const ts = Date.now().toString(36).slice(-5).toUpperCase();
  const rnd = Math.floor(100 + Math.random() * 900);
  return `MC-${ts}${rnd}`;
}

// POST /api/v1/orders (Customer account REQUIRED — verifies prices & stock server-side)
router.post('/', requireAuth, requireCustomer, async (req, res, next) => {
  try {
    const { items = [], shippingAddress, paymentMethod, deliveryMethod, couponCode } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Your cart is empty.' });
    }
    if (!shippingAddress?.fullName || !shippingAddress?.pincode || !shippingAddress?.city) {
      return res.status(400).json({ message: 'A valid delivery address is required.' });
    }

    const hydratedItems = [];
    let subtotal = 0;
    let mrpTotal = 0;

    for (const entry of items) {
      const product = await Product.findById(entry.productId);
      if (!product) {
        return res.status(404).json({ message: 'One of the products is no longer available.' });
      }
      const qty = Math.max(1, Math.floor(Number(entry.quantity) || 1));
      if (product.stock < qty) {
        return res.status(400).json({
          message: `Insufficient stock for "${product.name}". Only ${product.stock} left.`,
        });
      }
      subtotal += product.price * qty;
      mrpTotal += (product.originalPrice || product.price) * qty;
      hydratedItems.push({
        productId: product._id,
        name: product.name,
        brand: product.brand,
        image: product.images?.[0] || '',
        price: product.price,
        originalPrice: product.originalPrice,
        quantity: qty,
        selectedColor: entry.selectedColor || '',
        selectedSize: entry.selectedSize || '',
      });
    }

    const productDiscount = Math.max(0, mrpTotal - subtotal);
    const dCfg = DELIVERY_FEE_MAP[deliveryMethod] || DELIVERY_FEE_MAP['Standard Delivery'];
    const rawDelivery = subtotal >= dCfg.freeAbove ? 0 : dCfg.fee;

    let couponDiscount = 0;
    let shippingWaived = false;
    let appliedCode = '';

    if (couponCode) {
      const coupon = await Coupon.findOne({ code: String(couponCode).trim().toUpperCase(), active: true });
      if (coupon) {
        const expired = new Date(`${coupon.expiryDate}T23:59:59`) < new Date();
        if (!expired && subtotal >= coupon.minOrderAmount) {
          appliedCode = coupon.code;
          if (coupon.type === 'percent') {
            const raw = (subtotal * coupon.value) / 100;
            couponDiscount = Math.min(Math.round(coupon.maxDiscount ? Math.min(raw, coupon.maxDiscount) : raw), subtotal);
          } else if (coupon.type === 'fixed') {
            couponDiscount = Math.min(Math.round(coupon.value), subtotal);
          } else if (coupon.type === 'shipping') {
            shippingWaived = true;
          }
          coupon.usageCount += 1;
          await coupon.save();
        }
      }
    }

    const deliveryCharge = shippingWaived ? 0 : rawDelivery;
    const taxable = Math.max(0, subtotal - couponDiscount);
    const tax = Math.round(taxable * TAX_RATE);
    const totalAmount = Math.max(0, taxable + deliveryCharge + tax);

    const safePaymentMethod = ['Cash on Delivery', 'Demo UPI', 'Demo Card'].includes(paymentMethod)
      ? paymentMethod
      : 'Cash on Delivery';

    const orderNumber = makeOrderNumber();
    const order = await Order.create({
      orderNumber,
      userId: req.user.id,
      customerName: req.body.customerName?.trim() || req.user.name,
      customerEmail: req.body.customerEmail?.trim() || req.user.email,
      customerPhone: req.body.customerPhone || req.user.phone,
      status: 'Order Placed',
      paymentMethod: safePaymentMethod,
      paymentStatus:
        safePaymentMethod === 'Cash on Delivery' ? 'Pending on Delivery' : 'Simulated Success',
      deliveryMethod: deliveryMethod || 'Standard Delivery',
      couponCode: appliedCode,
      subtotal,
      productDiscount,
      couponDiscount,
      deliveryCharge,
      tax,
      totalAmount,
      shippingAddress,
      items: hydratedItems,
      timeline: [
        {
          status: 'Order Placed',
          timestamp: new Date(),
          note: `Order received via ${safePaymentMethod}.`,
        },
        {
          status: 'Confirmed',
          timestamp: new Date(),
          note: 'Order logged and admin notified automatically.',
        },
      ],
    });

    // Decrement product inventory in MongoDB
    for (const item of hydratedItems) {
      await Product.findByIdAndUpdate(item.productId, { $inc: { stock: -item.quantity } });
    }

    // Create Admin Notification record in MongoDB
    await Notification.create({
      type: 'order',
      title: `New Order ${order.orderNumber}`,
      message: `${order.customerName} placed an order worth ₹${totalAmount.toLocaleString('en-IN')} (${hydratedItems.length} item${hydratedItems.length === 1 ? '' : 's'}).`,
      orderNumber: order.orderNumber,
    });

    // Await automatic emails cleanly so cloud hosts (Render) never drop pending SMTP sockets
    const [customerMailResult, adminMailResult] = await Promise.allSettled([
      sendOrderConfirmationEmail(order),
      sendAdminNewOrderEmail(order),
    ]);

    const customerMail =
      customerMailResult.status === 'fulfilled'
        ? customerMailResult.value
        : { sent: false, to: order.customerEmail, reason: customerMailResult.reason?.message || 'Error' };
    const adminMail =
      adminMailResult.status === 'fulfilled'
        ? adminMailResult.value
        : { sent: false, to: process.env.ADMIN_EMAIL || '', reason: adminMailResult.reason?.message || 'Error' };

    order.emailLogs.push(
      {
        type: 'order_confirmation',
        to: customerMail.to || order.customerEmail,
        status: order.status,
        sent: Boolean(customerMail.sent),
        reason: customerMail.reason || '',
        messageId: customerMail.messageId || '',
        sentAt: new Date(),
      },
      {
        type: 'admin_new_order',
        to: adminMail.to || process.env.ADMIN_EMAIL || '',
        status: order.status,
        sent: Boolean(adminMail.sent),
        reason: adminMail.reason || '',
        messageId: adminMail.messageId || '',
        sentAt: new Date(),
      }
    );
    await order.save();

    res.status(201).json({
      order: order.toClientJSON(),
      emailNotifications: {
        customerConfirmationSent: Boolean(customerMail.sent),
        adminAlertSent: Boolean(adminMail.sent),
        customerReason: customerMail.sent ? '' : customerMail.reason || '',
        adminReason: adminMail.sent ? '' : adminMail.reason || '',
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/orders/my (Customer's own orders)
router.get('/my', requireAuth, requireCustomer, async (req, res, next) => {
  try {
    const orders = await Order.find({ userId: req.user.id }).sort({ createdAt: -1 });
    res.json({ orders: orders.map((o) => o.toClientJSON()) });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/orders (Admin: all orders)
router.get('/', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const orders = await Order.find().sort({ createdAt: -1 });
    res.json({ orders: orders.map((o) => o.toClientJSON()) });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/orders/:orderNumber
router.get('/:orderNumber', requireAuth, async (req, res, next) => {
  try {
    const order = await Order.findOne({ orderNumber: req.params.orderNumber });
    if (!order) return res.status(404).json({ message: 'Order not found.' });
    if (req.user.role !== 'admin' && order.userId.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized to view this order.' });
    }
    res.json({ order: order.toClientJSON() });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/orders/:orderNumber/status (Admin only -> sends automatic status/delivery email to user!)
router.patch('/:orderNumber/status', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { status, note = '' } = req.body;
    if (!ORDER_STAGES.includes(status)) {
      return res.status(400).json({ message: 'Invalid order status.' });
    }

    const order = await Order.findOne({ orderNumber: req.params.orderNumber });
    if (!order) return res.status(404).json({ message: 'Order not found.' });

    const cleanNote = String(note || '').trim();
    order.status = status;
    if (status === 'Delivered' && order.paymentMethod === 'Cash on Delivery') {
      order.paymentStatus = 'Paid on Delivery';
    }
    if (!order.timeline.some((t) => t.status === status)) {
      order.timeline.push({
        status,
        timestamp: new Date(),
        note: cleanNote || `Order updated to "${status}" by store owner (admin).`,
      });
    }

    // Create Admin Notification log on delivery completion
    if (status === 'Delivered') {
      await Notification.create({
        type: 'order',
        title: `Delivered: ${order.orderNumber}`,
        message: `Order for ${order.customerName} was marked Delivered and customer was emailed.`,
        orderNumber: order.orderNumber,
      });
    }

    // Await automatic delivery/status update emails reliably
    const emailTasks = [sendOrderStatusEmail(order, status, cleanNote)];
    if (status === 'Delivered') {
      emailTasks.push(sendAdminDeliveredEmail(order));
    }
    const [custResult, adminDelivResult] = await Promise.allSettled(emailTasks);

    const custMail =
      custResult.status === 'fulfilled'
        ? custResult.value
        : { sent: false, to: order.customerEmail, reason: custResult.reason?.message || 'Error' };

    order.emailLogs.push({
      type: 'status_update',
      to: custMail.to || order.customerEmail,
      status,
      sent: Boolean(custMail.sent),
      reason: custMail.reason || '',
      messageId: custMail.messageId || '',
      sentAt: new Date(),
    });

    let adminDeliveredSent = false;
    if (adminDelivResult) {
      const admMail =
        adminDelivResult.status === 'fulfilled'
          ? adminDelivResult.value
          : { sent: false, to: process.env.ADMIN_EMAIL || '', reason: adminDelivResult.reason?.message || 'Error' };
      adminDeliveredSent = Boolean(admMail.sent);
      order.emailLogs.push({
        type: 'admin_delivered',
        to: admMail.to || process.env.ADMIN_EMAIL || '',
        status,
        sent: adminDeliveredSent,
        reason: admMail.reason || '',
        messageId: admMail.messageId || '',
        sentAt: new Date(),
      });
    }

    await order.save();

    res.json({
      order: order.toClientJSON(),
      emailNotifications: {
        customerUpdateSent: Boolean(custMail.sent),
        customerReason: custMail.sent ? '' : custMail.reason || '',
        ...(status === 'Delivered' ? { adminDeliveredSent } : {}),
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
