import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';

import authRoutes from './auth.routes';
import adminRoutes from './admin';
import publicRoutes from './public.routes';
import { isShuttingDown } from '../utils/healthState';

const router = Router();

const MONGO_STATES: Record<number, string> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

function getDatabaseStatus(): string {
  return MONGO_STATES[mongoose.connection.readyState] || 'unknown';
}

/**
 * @swagger
 * /health:
 *   get:
 *     summary: System liveness check
 *     description: Returns basic process health status, uptime, database state, and server timestamp.
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: Server process is running
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: ok
 *                 database:
 *                   type: string
 *                   example: connected
 *                 uptime:
 *                   type: number
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 */
router.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'ok',
    database: getDatabaseStatus(),
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

/**
 * @swagger
 * /health/ready:
 *   get:
 *     summary: System readiness check
 *     description: Verifies that MongoDB is connected and the server is not shutting down. Returns 503 otherwise.
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: Service is ready to handle traffic
 *       503:
 *         description: Service is unavailable (database disconnected or shutting down)
 */
router.get('/health/ready', (_req: Request, res: Response) => {
  const database = getDatabaseStatus();
  const shuttingDown = isShuttingDown();

  if (shuttingDown || mongoose.connection.readyState !== 1) {
    res.status(503).json({
      status: 'unavailable',
      reason: shuttingDown ? 'shutting_down' : 'database_disconnected',
      database,
      timestamp: new Date().toISOString(),
    });
    return;
  }

  res.status(200).json({
    status: 'ready',
    database,
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Authentication & Authorization routes (Phase 3)
router.use('/auth', authRoutes);

// Core Admin API routes (Phase 4)
router.use('/admin', adminRoutes);

// Public API routes (Phase 5)
router.use('/', publicRoutes);

export default router;
