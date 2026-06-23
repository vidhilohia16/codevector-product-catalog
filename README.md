# Product Catalogue API

Cursor-paginated product browser for ~200,000 products. Fast. Stable under concurrent writes.

## Quick Start

```bash
# 1. Install
npm install

# 2. Configure (copy and edit)
cp .env.example .env

# 3. Seed 200,000 products (~30–60s)
npm run seed

# 4. Start the server
npm start          # or: npm run dev  (auto-restart with nodemon)

# 5. Run tests (needs a local MongoDB)
node src/test.js
```

---

## API Reference

### `GET /api/products`

Returns products newest-first with cursor pagination.

| Param      | Type   | Default | Description                              |
|------------|--------|---------|------------------------------------------|
| `limit`    | number | 20      | Page size (max 100)                      |
| `cursor`   | string | —       | Opaque token from a previous response    |
| `category` | string | —       | Filter to a single category              |

**First page:**
```
GET /api/products?limit=20
```

**Next page:**
```
GET /api/products?limit=20&cursor=NjY3YWY4…
```

**Filtered + paginated:**
```
GET /api/products?category=Electronics&limit=20&cursor=NjY3YWY4…
```

**Response:**
```jsonc
{
  "data": [
    {
      "_id": "667af8c1e3b2a10012345678",
      "name": "Product 42 — Electronics",
      "category": "Electronics",
      "price": 149.99,
      "stock": 87,
      "sku": "SKU-00000042",
      "tags": ["electronics", "tag-2"],
      "active": true,
      "updatedAt": "2024-06-25T10:00:00.000Z"
    }
    // … 19 more
  ],
  "pagination": {
    "limit": 20,
    "hasNextPage": true,
    "nextCursor": "NjY3YWY4YzFlM2IyYTEwMDEyMzQ1Njc4"  // pass to next request
                                                          // null on the last page
  }
}
```

### `GET /api/products/categories`

Returns all distinct category values for building a filter UI.

```json
{ "data": ["Automotive", "Beauty", "Books", …] }
```

### `GET /api/products/:id`
### `POST /api/products`
### `PATCH /api/products/:id`

---

## Architecture: Why Cursor Pagination?

### The problem with OFFSET / SKIP

```
Page 1:  SKIP 0  LIMIT 20   → rows 1–20
Page 2:  SKIP 20 LIMIT 20   → rows 21–40
```

If a new product is inserted between page 1 and page 2:
- The old row 20 shifts to position 21
- The user sees it **again** on page 2
- Row 21 (now row 22) is **skipped entirely**

Additionally, MongoDB must physically scan and discard all skipped documents.
At page 500 that is 10,000 rows thrown away — slow at any scale.

### The solution: ObjectId cursors

MongoDB `_id` is a BSON ObjectId: a 12-byte value whose first 4 bytes are a
Unix timestamp. They are **monotonically increasing** and **globally unique**,
so sorting `_id DESC` gives us **newest first** with no extra field.

```
Page 1:  find({})                           sort({_id:-1})  limit(20)
         → returns rows, last _id = X

Page 2:  find({ _id: { $lt: X } })          sort({_id:-1})  limit(20)
         → starts exactly after X
```

Now if 50 new products are inserted:
- They get **larger** ObjectIds than everything already in the collection
- They land **before** our cursor (newer = larger _id)
- Page 2's query `_id < X` never touches them
- **Zero duplicates. Zero gaps.**

### Performance

The compound index `{ category: 1, _id: -1 }` means every paginated query is
an **O(log n) index seek** regardless of page number:

1. Jump to the `category` bucket (B-tree lookup)
2. Scan `_id` descending within that bucket
3. Stop after `limit` documents

No full-collection scans. No in-memory sorts. Page 5,000 is as fast as page 1.

### Index summary

| Index                     | Used by                                         |
|---------------------------|-------------------------------------------------|
| `{ category:1, _id:-1 }` | Filtered + paginated queries (main workhorse)   |
| `{ category: 1 }`        | `distinct('category')` for filter UI            |
| `{ sku: 1 }` (unique)    | SKU uniqueness enforcement                      |
| `_id` (default)           | Single-document lookups, unfiltered pagination  |

---

## Tradeoffs & Limitations

| Limitation | Impact | Mitigation |
|------------|--------|------------|
| Cannot jump to an arbitrary page number | User can't say "go to page 47" | Acceptable for infinite-scroll / "load more" UIs |
| Cursor is directional (forward only) | No "previous page" from a cursor alone | Store page history client-side if needed |
| Filter changes invalidate the cursor | UI must reset cursor when filter changes | Enforce this in the client |
| Deleted products leave a small gap | 1 "missing" slot per delete mid-page | Acceptable; far better than duplicates |
