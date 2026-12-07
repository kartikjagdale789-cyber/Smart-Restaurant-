import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

/**
 * Signs a JWT access token containing user identity, role, restaurant scope, and tokenVersion.
 */
export function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      restaurantId: user.restaurantId ? user.restaurantId.toString() : null,
      tokenVersion: user.tokenVersion ?? 0,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.jwtSecret);
}
