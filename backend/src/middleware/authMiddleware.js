import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { verifyAccessToken } from '../utils/jwt.js';

/**
 * Authenticates incoming requests using Bearer JWT access tokens.
 * Enforces active user status and tokenVersion matching (for server-side logout).
 */
export const authenticate = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentication required. Please log in.', 401);
  }

  const token = authHeader.split(' ')[1];
  if (!token) {
    throw new AppError('Authentication token is missing.', 401);
  }

  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new AppError('Your session has expired. Please log in again.', 401);
    }
    throw new AppError('Invalid authentication token.', 401);
  }

  const user = await User.findById(decoded.sub).select('+tokenVersion');
  if (!user) {
    throw new AppError('User account no longer exists.', 401);
  }

  if (user.status !== 'active') {
    throw new AppError('Your account has been deactivated. Contact your administrator.', 403);
  }

  if ((user.tokenVersion ?? 0) !== (decoded.tokenVersion ?? 0)) {
    throw new AppError('Session has been invalidated. Please log in again.', 401);
  }

  req.user = user;
  next();
});
