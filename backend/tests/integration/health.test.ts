import request from 'supertest';
import mongoose from 'mongoose';
import { describe, it, expect, afterEach } from '@jest/globals';
import app from '../../src/app';
import { markShuttingDown, resetHealthState } from '../../src/utils/healthState';

describe('API Route Structure, Liveness & Readiness Checks', () => {
  const originalReadyState = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');

  afterEach(() => {
    resetHealthState();
    if (originalReadyState) {
      Object.defineProperty(mongoose.connection, 'readyState', originalReadyState);
    } else {
      Object.defineProperty(mongoose.connection, 'readyState', {
        value: 0,
        configurable: true,
      });
    }
  });

  it('should return 200 with status ok, database state, uptime, and timestamp on /api/v1/health', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('status', 'ok');
    expect(res.body).toHaveProperty('database');
    expect(typeof res.body.uptime).toBe('number');
    expect(res.body).toHaveProperty('timestamp');
    expect(typeof res.body.timestamp).toBe('string');
  });

  it('should return 503 on /api/v1/health/ready when MongoDB is disconnected', async () => {
    Object.defineProperty(mongoose.connection, 'readyState', {
      value: 0,
      configurable: true,
    });

    const res = await request(app).get('/api/v1/health/ready');

    expect(res.status).toBe(503);
    expect(res.body.status).toBe('unavailable');
    expect(res.body.reason).toBe('database_disconnected');
    expect(res.body.database).toBe('disconnected');
  });

  it('should return 200 on /api/v1/health/ready when MongoDB is connected', async () => {
    Object.defineProperty(mongoose.connection, 'readyState', {
      value: 1,
      configurable: true,
    });

    const res = await request(app).get('/api/v1/health/ready');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ready');
    expect(res.body.database).toBe('connected');
  });

  it('should return 503 on /api/v1/health/ready when server is shutting down', async () => {
    Object.defineProperty(mongoose.connection, 'readyState', {
      value: 1,
      configurable: true,
    });
    markShuttingDown();

    const res = await request(app).get('/api/v1/health/ready');

    expect(res.status).toBe(503);
    expect(res.body.status).toBe('unavailable');
    expect(res.body.reason).toBe('shutting_down');
  });

  it('should return 404 for unversioned /health route', async () => {
    const res = await request(app).get('/health');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  it('should return 404 for non-existent /api/v1 routes', async () => {
    const res = await request(app).get('/api/v1/unknown-endpoint');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toContain('Route GET /api/v1/unknown-endpoint not found');
  });
});
