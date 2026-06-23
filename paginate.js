const { Types } = require('mongoose');

/**
 * Cursor-based pagination using MongoDB ObjectId.
 *
 * WHY THIS WORKS WHEN DATA IS CHANGING
 * ─────────────────────────────────────
 * ObjectIds are 12-byte values whose first 4 bytes are a Unix timestamp.
 * They are monotonically increasing and globally unique, so the natural
 * sort order _id DESC == newest-first.
 *
 * When a client requests page 1 we return the N newest documents plus the
 * _id of the last document as `nextCursor`.  For page 2 the client sends
 * that cursor and we run:
 *
 *   { ...filter, _id: { $lt: cursor } }   ORDER BY _id DESC   LIMIT N
 *
 * This is a STABLE POINTER into the dataset:
 *  • New products inserted while the user browses get LARGER ObjectIds and
 *    land BEFORE the cursor — they will not appear in later pages.
 *  • Deleted products that were after the cursor simply disappear, no gap.
 *  • Updated products keep their original _id — their position never changes.
 *
 * There is NO skip/offset involved, so the query cost is always O(log n)
 * regardless of which page you are on.
 *
 * @param {mongoose.Model} Model
 * @param {object} filter     - MongoDB filter object (e.g. { category: 'Electronics' })
 * @param {object} options
 * @param {string} [options.cursor]  - Opaque cursor returned by a previous call
 * @param {number} [options.limit]   - Page size (default 20, max 100)
 * @returns {Promise<{ data, nextCursor, hasNextPage, total }>}
 */
async function paginate(Model, filter = {}, options = {}) {
  const limit = Math.min(Math.max(parseInt(options.limit) || 20, 1), 100);

  // Build the cursor predicate.
  // We encode the cursor as a base64 string so the API surface is opaque —
  // clients must not construct or manipulate cursors themselves.
  const query = { ...filter };

  if (options.cursor) {
    let cursorId;
    try {
      const decoded = Buffer.from(options.cursor, 'base64').toString('utf8');
      cursorId = new Types.ObjectId(decoded);
    } catch {
      throw Object.assign(new Error('Invalid cursor'), { status: 400 });
    }
    // "Give me everything older than the last item I saw"
    query._id = { $lt: cursorId };
  }

  // Fetch limit+1 docs so we can tell whether a next page exists without a
  // second COUNT query.
  const docs = await Model
    .find(query)
    .sort({ _id: -1 })
    .limit(limit + 1)
    .lean();   // plain JS objects, ~2× faster than full Mongoose documents

  const hasNextPage = docs.length > limit;
  if (hasNextPage) docs.pop();  // remove the sentinel

  // Encode the cursor from the last document's _id.
  const nextCursor = hasNextPage
    ? Buffer.from(docs[docs.length - 1]._id.toString()).toString('base64')
    : null;

  return {
    data: docs,
    nextCursor,       // pass back to the next request as ?cursor=...
    hasNextPage,
  };
}

module.exports = { paginate };
