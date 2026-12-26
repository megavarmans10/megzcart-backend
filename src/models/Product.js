import mongoose from 'mongoose';

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    brand: { type: String, required: true, trim: true },
    category: { type: String, required: true, lowercase: true, trim: true, index: true },
    subcategory: { type: String, default: 'General', trim: true },
    description: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    originalPrice: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0, max: 99 },
    rating: { type: Number, default: 4.5, min: 0, max: 5 },
    reviewCount: { type: Number, default: 0, min: 0 },
    stock: { type: Number, required: true, min: 0, default: 0 },
    images: { type: [String], default: [] },
    imagePublicIds: { type: [String], default: [] },
    colors: { type: [String], default: [] },
    sizes: { type: [String], default: [] },
    specs: { type: Map, of: String, default: {} },
    featured: { type: Boolean, default: false },
    bestSeller: { type: Boolean, default: false },
    newArrival: { type: Boolean, default: false },
    tags: { type: [String], default: [] },
  },
  { timestamps: true }
);

productSchema.pre('save', function calcDiscount(next) {
  if (this.originalPrice > this.price && this.originalPrice > 0) {
    this.discount = Math.round(((this.originalPrice - this.price) / this.originalPrice) * 100);
  } else {
    this.discount = 0;
  }
  next();
});

productSchema.methods.toClientJSON = function toClientJSON() {
  return {
    id: this._id.toString(),
    name: this.name,
    brand: this.brand,
    category: this.category,
    subcategory: this.subcategory,
    description: this.description,
    price: this.price,
    originalPrice: this.originalPrice,
    discount: this.discount,
    rating: this.rating,
    reviewCount: this.reviewCount,
    stock: this.stock,
    images: this.images,
    colors: this.colors,
    sizes: this.sizes,
    specs: this.specs instanceof Map ? Object.fromEntries(this.specs) : this.specs || {},
    featured: this.featured,
    bestSeller: this.bestSeller,
    newArrival: this.newArrival,
    tags: this.tags,
    createdAt: this.createdAt,
  };
};

export const Product = mongoose.model('Product', productSchema);
