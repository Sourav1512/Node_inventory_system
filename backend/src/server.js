import 'dotenv/config';
import { createApp } from './app.js';
import { pool } from './config/database.js';

const port = Number(process.env.PORT || 8000);
const app = createApp();

pool.query('SELECT 1').then(() => {
  app.listen(port, () => console.log(`StockFlow API listening on http://localhost:${port}`));
}).catch((error) => {
  console.error('Database connection failed:', error.message);
  process.exit(1);
});

