const { Router } = require('express');
const Product    = require('./product');
const { paginate } = require('./paginate');

const router = Router();

// ─── GET /api/products ───────────────────────────────────────────────────────
//
// Query params:
//   cursor    string   Opaque pagination token (from a previous response)
//   limit     number   Page size 1–100, default 20
//   category  string   Filter by category (exact match, case-sensitive)
//
// Response:
//   {
//     data: [ { _id, name, category, price, stock, sku, tags, active, updatedAt } ],
//     pagination: {
//       limit,
//       hasNextPage,
//       nextCursor        // null on the last page
//     }
//   }
//
// Usage example — first page:
//   GET /api/products?limit=20
//
// Usage example — next page:
//   GET /api/products?limit=20&cursor=<nextCursor from previous response>
//
// Usage example — filtered:
//   GET /api/products?category=Electronics&limit=20
//
router.get('/', async (req, res, next) => {
  try {
    const { cursor, category } = req.query;
    const limit = req.query.limit;

    const filter = {};
    if (category) filter.category = category;

    const result = await paginate(Product, filter, { cursor, limit });

    res.json({
      data: result.data,
      pagination: {
        limit:       result.data.length,
        hasNextPage: result.hasNextPage,
        nextCursor:  result.nextCursor,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/products/categories ────────────────────────────────────────────
// Returns the distinct category values for building a filter UI.
// Uses the { category: 1 } index — does not scan documents.
router.get('/categories', async (_req, res, next) => {
  try {
    const categories = await Product.distinct('category');
    res.json({ data: categories.sort() });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/products/:id ────────────────────────────────────────────────────
router.get('/:id', async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id).lean();
    if (!product) return res.status(404).json({ error: 'Product not found' });
    res.json({ data: product });
  } catch (err) {
    next(err);
  }
});

// ─── POST /api/products ───────────────────────────────────────────────────────
// Used by the seed script and integration tests; handy for demos.
router.post('/', async (req, res, next) => {
  try {
    const product = await Product.create(req.body);
    res.status(201).json({ data: product });
  } catch (err) {
    next(err);
  }
});

// ─── PATCH /api/products/:id ──────────────────────────────────────────────────
// Update a product — its _id does NOT change, so its page position is stable.
router.patch('/:id', async (req, res, next) => {
  try {
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true, runValidators: true }
    ).lean();
    if (!product) return res.status(404).json({ error: 'Product not found' });
    res.json({ data: product });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
