import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['order', 'stock', 'system'], default: 'order' },
    title: { type: String, required: true },
    message: { type: String, required: true },
    orderNumber: { type: String, default: '' },
    read: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

notificationSchema.methods.toClientJSON = function toClientJSON() {
  return {
    id: this._id.toString(),
    type: this.type,
    title: this.title,
    message: this.message,
    orderNumber: this.orderNumber,
    read: this.read,
    createdAt: this.createdAt,
  };
};

export const Notification = mongoose.model('Notification', notificationSchema);
