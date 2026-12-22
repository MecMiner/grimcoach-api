import mongoose, { Schema, type Document } from 'mongoose';

export const SHOP_CATEGORIES = ['bodies', 'eyes', 'mouths', 'arms', 'legs', 'details'] as const;
export type ShopCategory = (typeof SHOP_CATEGORIES)[number];

export interface IShopItem extends Document {
  id: string;
  name: string;
  category: ShopCategory;
  partKey: string;
  price: number;
  levelRequired: number;
  description: string;
  imageUrl: string;
  active: boolean;
  sortOrder: number;
  updatedAt: Date;
}

const shopItemSchema = new Schema<IShopItem>(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    category: { type: String, enum: SHOP_CATEGORIES, required: true, index: true },
    partKey: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    levelRequired: { type: Number, required: true, min: 1, default: 1 },
    description: { type: String, default: '' },
    imageUrl: { type: String, default: '' },
    active: { type: Boolean, default: true, index: true },
    sortOrder: { type: Number, default: 0 },
  },
  {
    collection: 'shop_items',
    timestamps: { createdAt: false, updatedAt: true },
    versionKey: false,
  }
);

export const ShopItemModel =
  (mongoose.models.ShopItem as mongoose.Model<IShopItem> | undefined) ??
  mongoose.model<IShopItem>('ShopItem', shopItemSchema);
