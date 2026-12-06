import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import mongoose from 'mongoose';
import User from '../../../src/models/User';
import authService from '../../../src/services/auth.service';
import { UnauthorizedError, NotFoundError, BadRequestError, ConflictError } from '../../../src/utils/AppError';
import * as jwtUtils from '../../../src/utils/jwt';
import emailService from '../../../src/services/email.service';

describe('AuthService', () => {
  const dummyUserId = new mongoose.Types.ObjectId();
  const mockUserInstance: any = {
    _id: dummyUserId,
    email: 'admin@portfolio.dev',
    fullName: 'Admin Developer',
    role: 'admin',
    isActive: true,
    lastLogin: undefined,
    password: 'hashedpassword123',
    comparePassword: jest.fn(),
    save: jest.fn(),
    toObject: () => ({
      _id: dummyUserId,
      email: 'admin@portfolio.dev',
      fullName: 'Admin Developer',
      role: 'admin',
      isActive: true,
      password: 'hashedpassword123',
    }),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockUserInstance.email = 'admin@portfolio.dev';
    mockUserInstance.comparePassword.mockResolvedValue(true);
    mockUserInstance.save.mockResolvedValue(mockUserInstance);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('login', () => {
    it('should authenticate user and return sanitized user with tokens', async () => {
      jest.spyOn(User, 'findOne').mockResolvedValue(mockUserInstance as any);

      const result = await authService.login('ADMIN@PORTFOLIO.DEV', 'password123');

      expect(User.findOne).toHaveBeenCalledWith({ email: 'admin@portfolio.dev' });
      expect(mockUserInstance.comparePassword).toHaveBeenCalledWith('password123');
      expect(mockUserInstance.save).toHaveBeenCalled();
      expect(result.accessToken).toBeDefined();
      expect(result.refreshToken).toBeDefined();
      expect(result.user).toBeDefined();
      expect(result.user).not.toHaveProperty('password');
      expect(result.user.email).toBe('admin@portfolio.dev');
    });

    it('should throw UnauthorizedError if user is not found', async () => {
      jest.spyOn(User, 'findOne').mockResolvedValue(null);

      await expect(authService.login('unknown@portfolio.dev', 'secret')).rejects.toThrow(
        UnauthorizedError,
      );
    });

    it('should throw UnauthorizedError if user is inactive', async () => {
      const inactiveUser = { ...mockUserInstance, isActive: false };
      jest.spyOn(User, 'findOne').mockResolvedValue(inactiveUser as any);

      await expect(authService.login('admin@portfolio.dev', 'password123')).rejects.toThrow(
        UnauthorizedError,
      );
    });

    it('should throw UnauthorizedError if password comparison fails', async () => {
      mockUserInstance.comparePassword.mockResolvedValue(false);
      jest.spyOn(User, 'findOne').mockResolvedValue(mockUserInstance as any);

      await expect(authService.login('admin@portfolio.dev', 'wrongpassword')).rejects.toThrow(
        UnauthorizedError,
      );
    });
  });

  describe('refreshAccessToken', () => {
    it('should return a new access token for a valid refresh token', async () => {
      const refreshToken = jwtUtils.generateRefreshToken(dummyUserId.toString());
      jest.spyOn(User, 'findById').mockResolvedValue(mockUserInstance as any);

      const result = await authService.refreshAccessToken(refreshToken);

      expect(User.findById).toHaveBeenCalledWith(dummyUserId.toString());
      expect(result.accessToken).toBeDefined();

      const decoded = jwtUtils.verifyAccessToken(result.accessToken);
      expect(decoded.userId).toBe(dummyUserId.toString());
    });

    it('should throw UnauthorizedError if refresh token is missing', async () => {
      await expect(authService.refreshAccessToken('')).rejects.toThrow(UnauthorizedError);
    });

    it('should throw UnauthorizedError if refresh token is invalid', async () => {
      await expect(authService.refreshAccessToken('invalid.token.signature')).rejects.toThrow(
        UnauthorizedError,
      );
    });

    it('should throw UnauthorizedError if user is not found or inactive', async () => {
      const refreshToken = jwtUtils.generateRefreshToken(dummyUserId.toString());
      jest.spyOn(User, 'findById').mockResolvedValue(null);

      await expect(authService.refreshAccessToken(refreshToken)).rejects.toThrow(
        UnauthorizedError,
      );
    });

    it('should throw UnauthorizedError if tokenVersion has been revoked', async () => {
      const staleRefreshToken = jwtUtils.generateRefreshToken(dummyUserId.toString(), 0);
      jest.spyOn(User, 'findById').mockResolvedValue({
        ...mockUserInstance,
        tokenVersion: 1,
      } as any);

      await expect(authService.refreshAccessToken(staleRefreshToken)).rejects.toThrow(
        UnauthorizedError,
      );
    });
  });

  describe('getCurrentUser', () => {
    it('should return user profile without password', async () => {
      const selectMock = {
        select: jest.fn().mockImplementation(() => Promise.resolve(mockUserInstance)),
      };
      jest.spyOn(User, 'findById').mockReturnValue(selectMock as any);

      const result = await authService.getCurrentUser(dummyUserId.toString());

      expect(User.findById).toHaveBeenCalledWith(dummyUserId.toString());
      expect(selectMock.select).toHaveBeenCalledWith('-password');
      expect(result).not.toHaveProperty('password');
      expect(result.email).toBe('admin@portfolio.dev');
    });

    it('should throw NotFoundError if user does not exist', async () => {
      const selectMock = {
        select: jest.fn().mockImplementation(() => Promise.resolve(null)),
      };
      jest.spyOn(User, 'findById').mockReturnValue(selectMock as any);

      await expect(authService.getCurrentUser(dummyUserId.toString())).rejects.toThrow(
        NotFoundError,
      );
    });
  });

  describe('changePassword', () => {
    it('should update user password when current password matches', async () => {
      jest.spyOn(User, 'findById').mockResolvedValue(mockUserInstance as any);

      await authService.changePassword(
        dummyUserId.toString(),
        'oldPassword123',
        'newSecurePassword456',
      );

      expect(mockUserInstance.comparePassword).toHaveBeenCalledWith('oldPassword123');
      expect(mockUserInstance.password).toBe('newSecurePassword456');
      expect(mockUserInstance.save).toHaveBeenCalled();
    });

    it('should throw NotFoundError if user is not found', async () => {
      jest.spyOn(User, 'findById').mockResolvedValue(null);

      await expect(
        authService.changePassword(dummyUserId.toString(), 'old', 'new'),
      ).rejects.toThrow(NotFoundError);
    });

    it('should throw UnauthorizedError if current password does not match', async () => {
      mockUserInstance.comparePassword.mockResolvedValue(false);
      jest.spyOn(User, 'findById').mockResolvedValue(mockUserInstance as any);

      await expect(
        authService.changePassword(dummyUserId.toString(), 'wrongPassword', 'newPassword'),
      ).rejects.toThrow(UnauthorizedError);
    });
  });

  describe('changeEmail', () => {
    it('should update login email and return fresh tokens when current password matches', async () => {
      jest.spyOn(User, 'findById').mockResolvedValue(mockUserInstance as any);
      jest.spyOn(User, 'findOne').mockResolvedValue(null);

      const result = await authService.changeEmail(
        dummyUserId.toString(),
        'currentPass123',
        'newadmin@portfolio.dev',
      );

      expect(mockUserInstance.comparePassword).toHaveBeenCalledWith('currentPass123');
      expect(mockUserInstance.email).toBe('newadmin@portfolio.dev');
      expect(mockUserInstance.save).toHaveBeenCalled();
      expect(result.accessToken).toBeDefined();
      expect(result.refreshToken).toBeDefined();
    });

    it('should throw UnauthorizedError if current password does not match', async () => {
      mockUserInstance.comparePassword.mockResolvedValue(false);
      jest.spyOn(User, 'findById').mockResolvedValue(mockUserInstance as any);

      await expect(
        authService.changeEmail(dummyUserId.toString(), 'wrongPass', 'newadmin@portfolio.dev'),
      ).rejects.toThrow(UnauthorizedError);
    });

    it('should throw BadRequestError if new email matches current email', async () => {
      jest.spyOn(User, 'findById').mockResolvedValue(mockUserInstance as any);

      await expect(
        authService.changeEmail(dummyUserId.toString(), 'currentPass123', 'admin@portfolio.dev'),
      ).rejects.toThrow(BadRequestError);
    });

    it('should throw ConflictError if email is already used by another account', async () => {
      jest.spyOn(User, 'findById').mockResolvedValue(mockUserInstance as any);
      jest.spyOn(User, 'findOne').mockResolvedValue({ _id: new mongoose.Types.ObjectId() } as any);

      await expect(
        authService.changeEmail(dummyUserId.toString(), 'currentPass123', 'taken@portfolio.dev'),
      ).rejects.toThrow(ConflictError);
    });
  });

  describe('forgotPassword', () => {
    it('should generate reset token, update user, and send reset email when user exists', async () => {
      jest.spyOn(User, 'findOne').mockResolvedValue(mockUserInstance as any);
      const emailSpy = jest
        .spyOn(emailService, 'sendPasswordResetEmail')
        .mockResolvedValue({ success: true, messageId: 'msg-123' });

      const result = await authService.forgotPassword('ADMIN@PORTFOLIO.DEV', 'http://localhost:4200');

      expect(User.findOne).toHaveBeenCalledWith({ email: 'admin@portfolio.dev', isActive: true });
      expect(mockUserInstance.save).toHaveBeenCalled();
      expect(mockUserInstance.resetPasswordToken).toBeDefined();
      expect(mockUserInstance.resetPasswordExpires).toBeDefined();
      expect(emailSpy).toHaveBeenCalledWith(
        'admin@portfolio.dev',
        expect.stringContaining('/admin/reset-password?token='),
        'Admin Developer',
      );
      expect(result.message).toContain('password reset instructions have been sent');
    });

    it('should return generic success message without sending email if user does not exist', async () => {
      jest.spyOn(User, 'findOne').mockResolvedValue(null);
      const emailSpy = jest.spyOn(emailService, 'sendPasswordResetEmail');

      const result = await authService.forgotPassword('nonexistent@portfolio.dev');

      expect(emailSpy).not.toHaveBeenCalled();
      expect(result.message).toContain('password reset instructions have been sent');
    });

    it('should ignore untrusted host/origin header to prevent password reset poisoning', async () => {
      jest.spyOn(User, 'findOne').mockResolvedValue(mockUserInstance as any);
      const emailSpy = jest
        .spyOn(emailService, 'sendPasswordResetEmail')
        .mockResolvedValue({ success: true, messageId: 'msg-123' });

      await authService.forgotPassword('admin@portfolio.dev', 'https://attacker.com');

      expect(emailSpy).toHaveBeenCalledWith(
        'admin@portfolio.dev',
        expect.not.stringContaining('attacker.com'),
        'Admin Developer',
      );
    });
  });

  describe('resetPassword', () => {
    it('should update password and clear reset token when token is valid and active', async () => {
      jest.spyOn(User, 'findOne').mockResolvedValue(mockUserInstance as any);

      await authService.resetPassword('valid-raw-token', 'BrandNewPassword@123');

      expect(User.findOne).toHaveBeenCalledWith({
        resetPasswordToken: expect.any(String),
        resetPasswordExpires: { $gt: expect.any(Date) },
      });
      expect(mockUserInstance.password).toBe('BrandNewPassword@123');
      expect(mockUserInstance.resetPasswordToken).toBeUndefined();
      expect(mockUserInstance.resetPasswordExpires).toBeUndefined();
      expect(mockUserInstance.save).toHaveBeenCalled();
    });

    it('should throw BadRequestError if token is missing', async () => {
      await expect(authService.resetPassword('', 'NewPass@123')).rejects.toThrow(BadRequestError);
    });

    it('should throw BadRequestError if new password is too short', async () => {
      await expect(authService.resetPassword('valid-token', 'short')).rejects.toThrow(
        BadRequestError,
      );
    });

    it('should throw BadRequestError if token is invalid or expired', async () => {
      jest.spyOn(User, 'findOne').mockResolvedValue(null);

      await expect(
        authService.resetPassword('expired-token', 'BrandNewPassword@123'),
      ).rejects.toThrow(BadRequestError);
    });
  });
});


