/**
 * Integration tests — run against a live MongoDB instance.
 * No test framework needed: just Node's built-in assert.
 *
 * Run:  node src/test.js
 *
 * What is tested:
 *  1. Basic pagination returns the right page size and a cursor
 *  2. Pages do not overlap
 *  3. Category filter works
 *  4. The "stable cursor" guarantee: inserting 50 products while
 *     mid-browse does not cause duplicates or missed records
 *  5. Last page has hasNextPage=false and no cursor
 *  6. Invalid cursor returns 400
 */
require('dotenv').config();
const assert   = require('node:assert/strict');
const mongoose = require('mongoose');
const Product  = require('./product');
const { paginate } = require('./paginate');

const URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/product_catalogue_test';

// ─── helpers ─────────────────────────────────────────────────────────────────
let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${err.message}`);
    failed++;
  }
}

function makeProducts(n, category = 'Electronics') {
  return Array.from({ length: n }, (_, i) => ({
    name:     `Test Product ${i}`,
    category,
    price:    9.99,
    stock:    10,
    sku:      `TEST-${Date.now()}-${Math.random().toString(36).slice(2)}-${i}`,
  }));
}

// ─── tests ───────────────────────────────────────────────────────────────────
async function run() {
  await mongoose.connect(URI);
  await Product.deleteMany({});

  // Seed 100 products across two categories
  await Product.insertMany(makeProducts(60, 'Electronics'));
  await Product.insertMany(makeProducts(40, 'Clothing'));

  console.log('\nRunning tests…\n');

  // 1. Basic pagination
  await test('returns requested page size', async () => {
    const r = await paginate(Product, {}, { limit: 10 });
    assert.equal(r.data.length, 10);
    assert.equal(r.hasNextPage, true);
    assert.ok(r.nextCursor);
  });

  // 2. No overlaps across pages
  await test('pages do not overlap', async () => {
    const page1 = await paginate(Product, {}, { limit: 20 });
    const page2 = await paginate(Product, {}, { limit: 20, cursor: page1.nextCursor });
    const ids1  = new Set(page1.data.map(d => d._id.toString()));
    const ids2  = page2.data.map(d => d._id.toString());
    ids2.forEach(id => assert.ok(!ids1.has(id), `Duplicate id: ${id}`));
  });

  // 3. Pages are in descending _id order (newest first)
  await test('results are newest-first within a page', async () => {
    const { data } = await paginate(Product, {}, { limit: 10 });
    for (let i = 1; i < data.length; i++) {
      assert.ok(
        data[i - 1]._id > data[i]._id,
        'Expected descending _id order'
      );
    }
  });

  // 4. Category filter
  await test('category filter returns only matching docs', async () => {
    const { data } = await paginate(Product, { category: 'Clothing' }, { limit: 50 });
    data.forEach(d =>
      assert.equal(d.category, 'Clothing', `Expected Clothing, got ${d.category}`)
    );
  });

  // 5. THE CRITICAL TEST — stable cursor under concurrent inserts
  //
  //    Scenario: user fetches page 1. Then 50 new products are inserted
  //    (simulating real-time catalogue updates). User fetches page 2.
  //    They must see no duplicates and no gaps relative to the original 100.
  await test('inserting products mid-browse causes no duplicates', async () => {
    // Fresh slate with exactly 60 products so we can count precisely
    await Product.deleteMany({});
    await Product.insertMany(makeProducts(60, 'Electronics'));

    // User starts browsing — page 1 of 20
    const page1 = await paginate(Product, {}, { limit: 20 });
    assert.equal(page1.data.length, 20);

    // 50 new products are added while the user reads page 1
    await Product.insertMany(makeProducts(50, 'Electronics'));

    // User fetches page 2
    const page2 = await paginate(Product, {}, { limit: 20, cursor: page1.nextCursor });

    // Collect all ids seen so far
    const seenIds = new Set([
      ...page1.data.map(d => d._id.toString()),
      ...page2.data.map(d => d._id.toString()),
    ]);

    // No duplicates: union of ids == sum of lengths
    assert.equal(
      seenIds.size,
      page1.data.length + page2.data.length,
      'Found duplicate products across pages!'
    );

    // The new 50 products must NOT appear in page 2 (they are "newer" than
    // page 1's cursor so they live before it, not after it).
    // Page 2 should only contain products from the original 60.
    const originalIds = new Set(
      (await Product.find({}).sort({ _id: 1 }).limit(60).lean())
        .map(d => d._id.toString())
    );
    page2.data.forEach(d =>
      assert.ok(originalIds.has(d._id.toString()), 'A new product leaked into page 2!')
    );
  });

  // 6. Last page
  await test('last page has hasNextPage=false and no cursor', async () => {
    await Product.deleteMany({});
    await Product.insertMany(makeProducts(5, 'Books'));
    const r = await paginate(Product, {}, { limit: 10 });
    assert.equal(r.data.length, 5);
    assert.equal(r.hasNextPage, false);
    assert.equal(r.nextCursor, null);
  });

  // 7. Invalid cursor → throws with status 400
  await test('invalid cursor returns a 400 error', async () => {
    await assert.rejects(
      () => paginate(Product, {}, { cursor: 'not-valid-base64!!' }),
      err => err.status === 400
    );
  });

  // ─── summary ───────────────────────────────────────────────────────────────
  console.log(`\n${passed + failed} tests: ${passed} passed, ${failed} failed\n`);
  await Product.deleteMany({});
  await mongoose.disconnect();
  process.exit(failed > 0 ? 1 : 0);
}

run().catch(err => { console.error(err); process.exit(1); });
