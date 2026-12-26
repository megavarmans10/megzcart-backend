import mongoose from 'mongoose';

const orderItemSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    name: { type: String, required: true },
    brand: { type: String, default: '' },
    image: { type: String, default: '' },
    price: { type: Number, required: true },
    originalPrice: { type: Number, default: 0 },
    quantity: { type: Number, required: true, min: 1 },
    selectedColor: { type: String, default: '' },
    selectedSize: { type: String, default: '' },
  },
  { _id: false }
);

const timelineSchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    timestamp: { type: Date, default: Date.now },
    note: { type: String, default: '' },
  },
  { _id: false }
);

const emailLogSchema = new mongoose.Schema(
  {
    type: { type: String, required: true }, // 'order_confirmation' | 'admin_new_order' | 'status_update' | 'admin_delivered'
    to: { type: String, default: '' },
    status: { type: String, default: '' },
    sent: { type: Boolean, default: false },
    reason: { type: String, default: '' },
    messageId: { type: String, default: '' },
    sentAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    customerName: { type: String, required: true },
    customerEmail: { type: String, required: true },
    customerPhone: { type: String, required: true },
    status: {
      type: String,
      enum: [
        'Order Placed',
        'Confirmed',
        'Processing',
        'Packed',
        'Shipped',
        'Out for Delivery',
        'Delivered',
      ],
      default: 'Order Placed',
    },
    paymentMethod: {
      type: String,
      enum: ['Cash on Delivery', 'Demo UPI', 'Demo Card'],
      default: 'Cash on Delivery',
    },
    paymentStatus: { type: String, default: 'Pending on Delivery' },
    deliveryMethod: { type: String, default: 'Standard Delivery' },
    couponCode: { type: String, default: '' },
    subtotal: { type: Number, required: true },
    productDiscount: { type: Number, default: 0 },
    couponDiscount: { type: Number, default: 0 },
    deliveryCharge: { type: Number, default: 0 },
    tax: { type: Number, default: 0 },
    totalAmount: { type: Number, required: true },
    shippingAddress: {
      fullName: String,
      phone: String,
      houseNo: String,
      street: String,
      area: String,
      city: String,
      state: String,
      pincode: String,
      country: { type: String, default: 'India' },
      type: { type: String, default: 'Home' },
    },
    items: { type: [orderItemSchema], default: [] },
    timeline: { type: [timelineSchema], default: [] },
    emailLogs: { type: [emailLogSchema], default: [] },
  },
  { timestamps: true }
);

orderSchema.methods.toClientJSON = function toClientJSON() {
  return {
    id: this.orderNumber,
    _id: this._id.toString(),
    userId: this.userId?.toString(),
    customerName: this.customerName,
    customerEmail: this.customerEmail,
    customerPhone: this.customerPhone,
    status: this.status,
    paymentMethod: this.paymentMethod,
    paymentStatus: this.paymentStatus,
    deliveryMethod: this.deliveryMethod,
    couponCode: this.couponCode,
    subtotal: this.subtotal,
    productDiscount: this.productDiscount,
    couponDiscount: this.couponDiscount,
    deliveryCharge: this.deliveryCharge,
    tax: this.tax,
    totalAmount: this.totalAmount,
    shippingAddress: this.shippingAddress,
    items: (this.items || []).map((i) => ({
      productId: i.productId?.toString(),
      name: i.name,
      brand: i.brand,
      image: i.image,
      price: i.price,
      originalPrice: i.originalPrice,
      quantity: i.quantity,
      selectedColor: i.selectedColor,
      selectedSize: i.selectedSize,
    })),
    timeline: this.timeline,
    emailLogs: this.emailLogs || [],
    createdAt: this.createdAt,
  };
};

export const Order = mongoose.model('Order', orderSchema);
