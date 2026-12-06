import { Request, Response, CookieOptions } from 'express';
import authService from '../services/auth.service';
import { verifyRefreshToken } from '../utils/jwt';
import { sendSuccess } from '../utils/apiResponse';
import catchAsync from '../utils/catchAsync';
import { UnauthorizedError } from '../utils/AppError';

/**
 * Cookie options tailored for same-origin and cross-site HTTPS hosting
 */
const getRefreshCookieOptions = (req?: Request): CookieOptions => {
  const forwardedProto = req?.headers?.['x-forwarded-proto'];
  const isHttps =
    Boolean(req?.secure) ||
    (typeof forwardedProto === 'string' && forwardedProto.split(',')[0].trim() === 'https');

  let isCrossSite = false;
  const originHeader = req?.headers?.origin;
  const hostHeader = req?.headers?.host;
  if (isHttps && originHeader && hostHeader) {
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      isCrossSite = originHost !== hostHeader.toLowerCase();
    } catch {
      isCrossSite = false;
    }
  }

  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: isCrossSite ? 'none' : 'lax',
    path: '/api/v1/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  };
};

export class AuthController {
  login = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const { email, password } = req.body;
    const result = await authService.login(email, password);

    res.cookie('refreshToken', result.refreshToken, getRefreshCookieOptions(req));

    sendSuccess(
      res,
      {
        user: result.user,
        accessToken: result.accessToken,
      },
      'Login successful',
    );
  });

  logout = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const refreshToken = req.cookies?.refreshToken;
    if (refreshToken) {
      try {
        const payload = verifyRefreshToken(refreshToken);
        await authService.revokeRefreshTokens(payload.userId);
      } catch {
        // Proceed with clearing cookie even if token is already expired or invalid
      }
    }

    res.clearCookie('refreshToken', getRefreshCookieOptions(req));
    sendSuccess(res, null, 'Logged out successfully');
  });

  refresh = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const refreshToken = req.cookies?.refreshToken;
    if (!refreshToken) {
      throw new UnauthorizedError('Refresh token is required');
    }

    const result = await authService.refreshAccessToken(refreshToken);

    if (result.refreshToken) {
      res.cookie('refreshToken', result.refreshToken, getRefreshCookieOptions(req));
    }

    sendSuccess(
      res,
      {
        accessToken: result.accessToken,
        user: result.user,
      },
      'Token refreshed successfully',
    );
  });

  me = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const user = await authService.getCurrentUser(req.user!.userId);
    sendSuccess(res, user, 'Current user profile retrieved');
  });

  changePassword = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const { currentPassword, newPassword } = req.body;
    const result = await authService.changePassword(req.user!.userId, currentPassword, newPassword);
    if (result?.refreshToken) {
      res.cookie('refreshToken', result.refreshToken, getRefreshCookieOptions(req));
    }
    sendSuccess(res, null, 'Password changed successfully');
  });

  changeEmail = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const { currentPassword, newEmail } = req.body;
    const result = await authService.changeEmail(req.user!.userId, currentPassword, newEmail);
    res.cookie('refreshToken', result.refreshToken, getRefreshCookieOptions(req));
    sendSuccess(
      res,
      {
        user: result.user,
        accessToken: result.accessToken,
      },
      'Login email updated successfully',
    );
  });

  forgotPassword = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const { email } = req.body;
    const origin =
      (req.headers.origin as string) ||
      (req.headers.host ? `${req.protocol}://${req.headers.host}` : undefined);
    const result = await authService.forgotPassword(email, origin);
    sendSuccess(res, result, result.message);
  });

  resetPassword = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const { token, password } = req.body;
    await authService.resetPassword(token, password);
    sendSuccess(res, null, 'Password has been reset successfully. You may now log in.');
  });
}

export const authController = new AuthController();
export default authController;
