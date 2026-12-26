import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { connectDB } from './config/db.js';
import { initCloudinary } from './config/cloudinary.js';
import { verifySmtpConnection } from './services/emailService.js';

import authRoutes from './routes/auth.js';
import productRoutes from './routes/products.js';
import categoryRoutes from './routes/categories.js';
import orderRoutes from './routes/orders.js';
import couponRoutes from './routes/coupons.js';
import reviewRoutes from './routes/reviews.js';
import adminRoutes from './routes/admin.js';

const app = express();

// Required on Render / reverse proxies so express-rate-limit reads real client IPs
app.set('trust proxy', 1);

// Security & CORS
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

const normalizeOrigin = (url = '') => String(url).trim().replace(/\/+$/, '');

const allowedOrigins = String(process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',')
  .map(normalizeOrigin)
  .filter(Boolean);

app.use(
  cors({
    origin(origin, cb) {
      if (!origin || allowedOrigins.includes('*')) {
        return cb(null, true);
      }
      if (allowedOrigins.includes(normalizeOrigin(origin))) {
        return cb(null, true);
      }
      const err = new Error(`CORS blocked for origin: ${origin}`);
      err.status = 403;
      return cb(err);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// Rate limit auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many authentication attempts. Please try again later.' },
});

// Root & Health check (used by Render health checks and browser verification)
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    service: 'megzcart-backend',
    health: '/api/health',
    api: '/api/v1',
  });
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'megzcart-backend', timestamp: new Date().toISOString() });
});

// API Routes
app.use('/api/v1/auth', authLimiter, authRoutes);
app.use('/api/v1/products', productRoutes);
app.use('/api/v1/categories', categoryRoutes);
app.use('/api/v1/orders', orderRoutes);
app.use('/api/v1/coupons', couponRoutes);
app.use('/api/v1/reviews', reviewRoutes);
app.use('/api/v1/admin', adminRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ message: `Route not found: ${req.originalUrl}` });
});

// Central error handler
app.use((err, req, res, _next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({
      message: err.code === 'LIMIT_FILE_SIZE' ? 'Image size must be 5 MB or less.' : err.message,
    });
  }
  console.error('[API Error]', err);
  const status = err.status || (err.message?.includes('Only image files') ? 400 : 500);
  res.status(status).json({
    message: err.message || 'Internal server error',
  });
});

const PORT = Number(process.env.PORT || 5000);
const HOST = '0.0.0.0';

async function start() {
  initCloudinary();
  verifySmtpConnection().catch(() => {});
  await connectDB();
  app.listen(PORT, HOST, () => {
    console.log(`[Megzcart Backend] Running at http://localhost:${PORT} (bound to ${HOST})`);
  });
}

start().catch((err) => {
  console.error('[Megzcart Backend] Startup failed:', err.message);
  process.exit(1);
});
