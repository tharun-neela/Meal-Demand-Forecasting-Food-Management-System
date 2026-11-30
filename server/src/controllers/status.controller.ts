import { Request, Response } from 'express';
import mongoose from 'mongoose';

export const getHealthStatus = (req: Request, res: Response) => {
  const dbState = mongoose.connection.readyState;
  const dbStateMap: Record<number, string> = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };

  res.status(200).json({
    status: 'online',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    service: 'LPU Mess Demand Forecasting & Food-Waste Management API',
    database: {
      status: dbStateMap[dbState] || 'unknown',
      name: mongoose.connection.name || 'lpu_mess_db',
      host: mongoose.connection.host || '127.0.0.1',
    },
    version: '1.0.0',
  });
};

export const getProjectInfo = (req: Request, res: Response) => {
  res.status(200).json({
    name: 'LPU Mess — Meal Demand Forecasting & Food-Waste Management System',
    stack: {
      frontend: 'Next.js 16+ (React 19, TypeScript, Turbopack)',
      backend: 'Node.js, Express (TypeScript), Mongoose, JWT',
      database: 'MongoDB (Compass / Atlas)',
    },
    message: 'Backend server is running with active database connectivity!',
  });
};
