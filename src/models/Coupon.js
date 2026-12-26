import mongoose from 'mongoose';

const couponSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    type: { type: String, enum: ['percent', 'fixed', 'shipping'], default: 'percent' },
    value: { type: Number, default: 0, min: 0 },
    maxDiscount: { type: Number, default: 0, min: 0 },
    minOrderAmount: { type: Number, default: 0, min: 0 },
    description: { type: String, default: '' },
    expiryDate: { type: String, required: true },
    active: { type: Boolean, default: true },
    usageCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

couponSchema.methods.toClientJSON = function toClientJSON() {
  return {
    id: this._id.toString(),
    code: this.code,
    type: this.type,
    value: this.value,
    maxDiscount: this.maxDiscount,
    minOrderAmount: this.minOrderAmount,
    description: this.description,
    expiryDate: this.expiryDate,
    active: this.active,
    usageCount: this.usageCount,
  };
};

export const Coupon = mongoose.model('Coupon', couponSchema);
