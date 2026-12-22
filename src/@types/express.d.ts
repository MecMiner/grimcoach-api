import { AuthRole } from '../config/constants';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: AuthRole;
  jti: string;
}

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      user?: AuthenticatedUser;
    }
  }
}

export {};
