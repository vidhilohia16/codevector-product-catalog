/**
 * Seed script: inserts 200,000 products into MongoDB.
 *
 * Run:  npm run seed
 *
 * Uses insertMany with ordered:false and batches of 1,000 so it's fast
 * (~30–60 seconds depending on hardware) and doesn't exhaust memory.
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Product  = require('./product');

const CATEGORIES = [
  'Electronics', 'Clothing', 'Books', 'Home & Garden',
  'Sports', 'Toys', 'Beauty', 'Automotive', 'Food', 'Office',
];

const TOTAL   = 200_000;
const BATCH   = 1_000;

function randomProduct(i) {
  const category = CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)];
  return {
    name:     `Product ${i} — ${category}`,
    category,
    price:    parseFloat((Math.random() * 999 + 1).toFixed(2)),
    stock:    Math.floor(Math.random() * 500),
    sku:      `SKU-${String(i).padStart(8, '0')}`,
    tags:     [category.toLowerCase(), `tag-${i % 20}`],
    active:   Math.random() > 0.05,
  };
}

async function seed() {
  await mongoose.connect(
    process.env.MONGODB_URI || 'mongodb://localhost:27017/product_catalogue'
  );
  console.log('Connected to MongoDB');

  // Wipe existing data so the script is idempotent
  await Product.deleteMany({});
  console.log('Cleared existing products');

  let inserted = 0;
  const start  = Date.now();

  for (let batch = 0; batch < TOTAL / BATCH; batch++) {
    const docs = Array.from({ length: BATCH }, (_, j) =>
      randomProduct(batch * BATCH + j + 1)
    );
    await Product.insertMany(docs, { ordered: false });
    inserted += docs.length;

    if (inserted % 10_000 === 0) {
      const elapsed = ((Date.now() - start) / 1000).toFixed(1);
      console.log(`  ${inserted.toLocaleString()} / ${TOTAL.toLocaleString()} inserted (${elapsed}s)`);
    }
  }

  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`\n✓ Seeded ${inserted.toLocaleString()} products in ${elapsed}s`);
  await mongoose.disconnect();
}

seed().catch(err => { console.error(err); process.exit(1); });
