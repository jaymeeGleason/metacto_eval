import type { Request, RequestHandler } from 'express';
import { AUTH_MESSAGES, ERROR_CODES, HTTP_STATUS, USER_ID_HEADER } from '../constants.js';
import type { Db } from '../db/pool.js';
import { AppError } from '../errors.js';
import { findUserById } from '../repositories/userRepo.js';
import type { AuthUser } from '../types.js';

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

// Fake login. No header means an anonymous visitor, which is allowed. A header that is malformed or
// names a user that does not exist is rejected. Anyone can claim any user, so this is not security.
export const identify =
  (db: Db): RequestHandler =>
  async (req, _res, next) => {
    const raw = req.header(USER_ID_HEADER);
    if (raw === undefined) {
      next();
      return;
    }

    const id = Number(raw);
    const user = Number.isInteger(id) && id > 0 ? await findUserById(db, id) : null;
    if (!user) {
      throw new AppError(HTTP_STATUS.UNAUTHORIZED, ERROR_CODES.UNAUTHORIZED, AUTH_MESSAGES.UNKNOWN_USER);
    }
    req.user = user;
    next();
  };

const assertLoggedIn = (req: Request): AuthUser => {
  if (!req.user) {
    throw new AppError(HTTP_STATUS.UNAUTHORIZED, ERROR_CODES.UNAUTHORIZED, AUTH_MESSAGES.NOT_LOGGED_IN);
  }
  return req.user;
};

// Guard for actions that need a real (logged-in) user of any role, such as "Me too".
export const requireUser: RequestHandler = (req, _res, next) => {
  assertLoggedIn(req);
  next();
};

// Guard for PM-only writes (priority, notes, archive, tickets, refresh). Enforced here on the server,
// not just by hiding buttons in the UI.
export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (assertLoggedIn(req).role !== 'admin') {
    throw new AppError(HTTP_STATUS.FORBIDDEN, ERROR_CODES.FORBIDDEN, AUTH_MESSAGES.NOT_ADMIN);
  }
  next();
};
