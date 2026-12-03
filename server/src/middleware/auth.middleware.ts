import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { UserRole } from '../data/mockUsers';
import { isStaffTokenValidSync } from '../services/staffStore';
import { isStudentTokenValidSync } from '../services/studentStore';

const JWT_SECRET = process.env.JWT_SECRET || 'lpu_mess_super_secret_jwt_key_2026_secure';

export interface AuthenticatedUser {
  userId: string;
  name: string;
  role: UserRole;
  diningHallId?: string;
  diningHallName?: string;
  permissions?: string[];
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
}

export const authenticateJWT = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Access Denied: Missing or malformed Authorization header.',
    });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AuthenticatedUser;
    if (
      !isStaffTokenValidSync(decoded.userId, decoded.role) ||
      !isStudentTokenValidSync(decoded.userId, decoded.role)
    ) {
      return res.status(401).json({
        success: false,
        message: 'Session invalidated: account credentials were removed or ID was changed.',
      });
    }
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({
      success: false,
      message: 'Access Denied: Invalid or expired JWT token.',
    });
  }
};

export const requireRole = (...allowedRoles: UserRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Unauthenticated.' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: Role "${req.user.role}" does not have permission to access this resource. Required roles: ${allowedRoles.join(', ')}`,
      });
    }

    next();
  };
};
