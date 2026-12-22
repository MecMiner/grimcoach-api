import mongoose, { Schema, type Document } from 'mongoose';
import { AUTH_ROLES, type AuthRole } from '../config/constants.js';

export interface IGuardian extends Document {
  guardianId: string;
  name: string;
  email: string;
  passwordHash: string;
  role: AuthRole;
  institution?: string;
  active: boolean;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const guardianSchema = new Schema<IGuardian>(
  {
    guardianId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: AUTH_ROLES, default: 'parent', index: true },
    institution: { type: String, trim: true, default: '' },
    active: { type: Boolean, default: true },
    lastLoginAt: { type: Date },
  },
  {
    collection: 'guardians',
    timestamps: true,
    versionKey: false,
  }
);

export const GuardianModel =
  (mongoose.models.Guardian as mongoose.Model<IGuardian> | undefined) ??
  mongoose.model<IGuardian>('Guardian', guardianSchema);
