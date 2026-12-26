import { Router } from 'express';
import { Category } from '../models/Category.js';
import { Product } from '../models/Product.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { uploadImage } from '../middleware/upload.js';
import { uploadImageBuffer, deleteCloudinaryImage } from '../config/cloudinary.js';

const router = Router();

const slugify = (s = '') =>
  String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// GET /api/v1/categories
router.get('/', async (req, res, next) => {
  try {
    const categories = await Category.find().sort({ name: 1 });
    res.json({ categories: categories.map((c) => c.toClientJSON()) });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/categories (Admin only)
router.post('/', requireAuth, requireAdmin, uploadImage.single('imageFile'), async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    if (!name) return res.status(400).json({ message: 'Category name is required.' });
    const slug = slugify(name);
    const exists = await Category.findOne({ slug });
    if (exists) return res.status(409).json({ message: 'Category already exists.' });

    let image = String(req.body.image || '').trim();
    let imagePublicId = '';
    if (req.file) {
      const uploaded = await uploadImageBuffer(req.file.buffer, 'megzcart/categories');
      image = uploaded.url;
      imagePublicId = uploaded.publicId;
    }

    const cat = await Category.create({
      slug,
      name,
      description: String(req.body.description || 'Curated essentials in this category.').trim(),
      image,
      imagePublicId,
      accent: req.body.accent || '#0F1E36',
    });

    res.status(201).json({ category: cat.toClientJSON() });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/categories/:slug (Admin only)
router.put('/:slug', requireAuth, requireAdmin, uploadImage.single('imageFile'), async (req, res, next) => {
  try {
    const cat = await Category.findOne({ slug: req.params.slug });
    if (!cat) return res.status(404).json({ message: 'Category not found.' });

    if (req.body.name?.trim()) cat.name = req.body.name.trim();
    if (req.body.description !== undefined) cat.description = String(req.body.description).trim();
    if (req.file) {
      const uploaded = await uploadImageBuffer(req.file.buffer, 'megzcart/categories');
      if (cat.imagePublicId) await deleteCloudinaryImage(cat.imagePublicId);
      cat.image = uploaded.url;
      cat.imagePublicId = uploaded.publicId;
    } else if (req.body.image?.trim()) {
      cat.image = req.body.image.trim();
    }

    await cat.save();
    res.json({ category: cat.toClientJSON() });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/v1/categories/:slug (Admin only — supports safe reassignment)
router.delete('/:slug', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const cat = await Category.findOne({ slug: req.params.slug });
    if (!cat) return res.status(404).json({ message: 'Category not found.' });

    const assignedCount = await Product.countDocuments({ category: cat.slug });
    const reassignTo = String(req.query.reassignTo || req.body?.reassignTo || '').toLowerCase().trim();

    if (assignedCount > 0 && !reassignTo) {
      return res.status(400).json({
        message: `Cannot delete category with ${assignedCount} assigned product(s). Pass reassignTo.`,
        assignedCount,
      });
    }

    if (assignedCount > 0 && reassignTo) {
      await Product.updateMany({ category: cat.slug }, { $set: { category: reassignTo } });
    }

    if (cat.imagePublicId) await deleteCloudinaryImage(cat.imagePublicId);
    await cat.deleteOne();
    res.json({ message: 'Category deleted.' });
  } catch (err) {
    next(err);
  }
});

export default router;
