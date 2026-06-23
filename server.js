require('dotenv').config();
const mongoose = require('mongoose');
const app      = require('./app');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/product_catalogue';
const PORT        = process.env.PORT || 3000;

mongoose
  .connect(MONGODB_URI)
  .then(() => {
    console.log(`✓ MongoDB connected → ${MONGODB_URI}`);
    app.listen(PORT, () => console.log(`✓ API listening  → http://localhost:${PORT}`));
  })
  .catch(err => {
    console.error('✗ MongoDB connection failed:', err.message);
    process.exit(1);
  });
