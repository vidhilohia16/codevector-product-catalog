const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    name:     { type: String, required: true, trim: true },
    category: { type: String, required: true, index: true },
    price:    { type: Number, required: true, min: 0 },
    stock:    { type: Number, required: true, default: 0 },
    sku:      { type: String, required: true, unique: true },
    tags:     [String],
    active:   { type: Boolean, default: true },
  },
  {
    // _id is a BSON ObjectId — encodes creation time, always unique, monotonically
    // increasing. We exploit this for cursor pagination: no extra createdAt needed.
    timestamps: true,  // adds updatedAt for convenience, but we paginate on _id
  }
);

// ─── Compound index: the one that makes every paginated query fast ────────────
//
// Query pattern:  { category: X, _id: { $lt: cursor } }  ORDER BY _id DESC
//
// MongoDB uses this index to:
//   1. Jump straight to the category bucket  (prefix match on `category`)
//   2. Scan _id in descending order within that bucket  (the -1)
//   3. Stop after `limit` docs — never touches the rest of the collection
//
// Without this index MongoDB would do a full collection scan or a less efficient
// IXSCAN + in-memory sort. With 200 k docs and a hot working set this is the
// difference between <5 ms and >500 ms per page.
productSchema.index({ category: 1, _id: -1 });



module.exports = mongoose.model('Product', productSchema);
