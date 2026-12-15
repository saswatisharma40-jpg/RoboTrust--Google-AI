import { z } from 'zod';
import { RoleNames } from '../../types/auth.types.ts';

const passwordPolicy = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character');

export const bootstrapSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120).toLowerCase(),
  department: z.string().trim().min(2).max(80).default('Fleet Command'),
  password: passwordPolicy,
});

export const signupSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120).toLowerCase(),
  department: z.string().trim().min(2).max(80).default('Operations'),
  requestedRole: z.enum([RoleNames.OPERATOR, RoleNames.GUEST]).default(RoleNames.OPERATOR),
  password: passwordPolicy,
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(120).toLowerCase(),
  password: z.string().min(1, 'Password is required').max(128),
  rememberMe: z.boolean().optional().default(false),
});

export const mfaLoginVerifySchema = z.object({
  challengeToken: z.string().min(10).max(2048),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit authenticator code'),
});

export const verifyEmailSchema = z.object({
  email: z.string().trim().email().max(120).toLowerCase(),
  code: z.string().trim().regex(/^\d{6}$/, 'Verification code must be 6 digits'),
});

export const resendVerificationSchema = z.object({
  email: z.string().trim().email().max(120).toLowerCase(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email().max(120).toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(16).max(256),
  newPassword: passwordPolicy,
});

export const mfaVerifySetupSchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit authenticator code'),
});

export const mfaDisableSchema = z.object({
  password: z.string().min(1).max(128),
});

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  department: z.string().trim().min(2).max(80),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: passwordPolicy,
});

export const adminCreateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120).toLowerCase(),
  department: z.string().trim().min(2).max(80),
  role: z.enum([
    RoleNames.SUPER_ADMIN,
    RoleNames.ADMIN,
    RoleNames.MAINTENANCE_ENGINEER,
    RoleNames.OPERATOR,
    RoleNames.MANAGER,
    RoleNames.GUEST,
  ]),
  password: passwordPolicy,
});

export const adminUpdateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(80).optional(),
  department: z.string().trim().min(2).max(80).optional(),
  role: z
    .enum([
      RoleNames.SUPER_ADMIN,
      RoleNames.ADMIN,
      RoleNames.MAINTENANCE_ENGINEER,
      RoleNames.OPERATOR,
      RoleNames.MANAGER,
      RoleNames.GUEST,
    ])
    .optional(),
  isLocked: z.boolean().optional(),
  isEmailVerified: z.boolean().optional(),
});
