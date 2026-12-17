import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import apiRoutes from './routes/api.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();
  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(cors({
    origin(origin, callback) {
      const allowed = [
        process.env.CORS_ORIGIN,
        'http://localhost:5173',
        'http://127.0.0.1:5173'
      ].filter(Boolean);
      callback(null, !origin || allowed.includes(origin));
    }
  }));
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use('/uploads', express.static(path.resolve(__dirname, '../../frontend/public/uploads')));
  app.use('/api', apiRoutes);
  app.use((err, req, res, next) => {
    if (err?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: 'File too large.' });
    console.error(err);
    res.status(err.status || 500).json({ message: err.message || 'Server error.' });
  });
  return app;
}
