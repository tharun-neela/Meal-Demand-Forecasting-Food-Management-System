import express, { Application, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import apiRoutes from './routes/api.routes';
import { connectDB } from './config/db';

dotenv.config();

const app: Application = express();
const PORT = process.env.PORT || 5000;
const RAW_CLIENT_URLS = process.env.CLIENT_URL || 'http://localhost:3000';
const ALLOWED_ORIGINS = RAW_CLIENT_URLS.split(',')
  .map((u) => u.trim().replace(/\/$/, ''))
  .filter(Boolean);

// Connect to MongoDB
connectDB();

// Security Headers via Helmet
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

// CORS configuration (supports exact origins + comma-separated origins + Vercel previews)
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const cleanOrigin = origin.trim().replace(/\/$/, '');
      if (
        ALLOWED_ORIGINS.includes(cleanOrigin) ||
        cleanOrigin.endsWith('.vercel.app')
      ) {
        return callback(null, true);
      }
      return callback(null, ALLOWED_ORIGINS[0] || true);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Request logger middleware
app.use((req: Request, res: Response, next: NextFunction) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// Root route
app.get('/', (req: Request, res: Response) => {
  res.json({
    message: 'LPU Mess Demand Forecasting & Food-Waste Management Backend API',
    status: 'online',
    endpoints: {
      health: '/api/health',
      projectInfo: '/api/project-info',
      login: 'POST /api/auth/login',
      me: 'GET /api/auth/me',
    },
  });
});

// Mount API routes
app.use('/api', apiRoutes);

// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Global error handler
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error('Unhandled Server Error:', err);
  res.status(500).json({ error: 'Internal Server Error', message: err.message });
});

// Start server
app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
  console.log(`Accepting requests from clients: ${ALLOWED_ORIGINS.join(', ')}`);
});

export default app;
