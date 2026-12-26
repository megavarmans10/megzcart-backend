import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    image: { type: String, default: '' },
    imagePublicId: { type: String, default: '' },
    accent: { type: String, default: '#0F1E36' },
  },
  { timestamps: true }
);

categorySchema.methods.toClientJSON = function toClientJSON() {
  return {
    id: this.slug,
    _id: this._id.toString(),
    slug: this.slug,
    name: this.name,
    description: this.description,
    image: this.image,
    accent: this.accent,
  };
};

export const Category = mongoose.model('Category', categorySchema);
