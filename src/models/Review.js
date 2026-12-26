import mongoose from 'mongoose';

const reviewSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    userName: { type: String, required: true, trim: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    title: { type: String, required: true, trim: true },
    comment: { type: String, required: true, trim: true },
    isVerifiedPurchase: { type: Boolean, default: false },
  },
  { timestamps: true }
);

reviewSchema.methods.toClientJSON = function toClientJSON() {
  return {
    id: this._id.toString(),
    productId: this.productId?.toString(),
    userName: this.userName,
    rating: this.rating,
    title: this.title,
    comment: this.comment,
    date: this.createdAt,
    isDemoVerified: this.isVerifiedPurchase,
  };
};

export const Review = mongoose.model('Review', reviewSchema);
