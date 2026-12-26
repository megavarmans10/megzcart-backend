import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';

export function signToken(payload) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not defined in backend/.env');
  return jwt.sign(payload, secret, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });
}

export async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Authentication required. Please sign in.' });
    }

    const token = authHeader.slice(7);
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (decoded.role === 'admin') {
      req.user = {
        id: 'env-admin',
        adminId: decoded.adminId || process.env.ADMIN_ID,
        name: process.env.ADMIN_NAME || 'Megzcart Administrator',
        email: process.env.ADMIN_EMAIL || '',
        role: 'admin',
      };
      return next();
    }

    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({ message: 'Account no longer exists. Please sign in again.' });
    }
    if (user.status === 'Inactive') {
      return res.status(403).json({ message: 'Your account has been deactivated.' });
    }

    req.user = user.toSafeJSON();
    req.userDoc = user;
    return next();
  } catch (err) {
    return res.status(401).json({ message: 'Invalid or expired session. Please sign in again.' });
  }
}

export function requireCustomer(req, res, next) {
  if (!req.user || req.user.role !== 'customer') {
    return res.status(403).json({ message: 'Customer account required to perform this action.' });
  }
  return next();
}

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Administrator access required.' });
  }
  return next();
}

export async function optionalAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) return next();
    const token = authHeader.slice(7);
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded.role === 'admin') {
      req.user = { id: 'env-admin', role: 'admin', name: process.env.ADMIN_NAME || 'Admin' };
      return next();
    }
    const user = await User.findById(decoded.id);
    if (user && user.status === 'Active') {
      req.user = user.toSafeJSON();
      req.userDoc = user;
    }
  } catch {
    // ignore invalid optional token
  }
  next();
}
