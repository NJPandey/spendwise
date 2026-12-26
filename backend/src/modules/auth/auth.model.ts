import { z } from 'zod';

export interface UserDTO {
    id: string;
    email: string;
    name: string;
    role: 'user' | 'admin';
    createdAt: string;
    lastLoginAt: string | null;
}

export interface SessionDTO {
    id: string;
    userAgent: string;
    createdAt: string;
    expiresAt: string;
    isCurrent: boolean;
}

export const signupSchema = z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
    email: z.string().trim().toLowerCase().email('Please enter a valid email address').max(120),
    password: z
        .string()
        .min(8, 'Password must be at least 8 characters')
        .max(128, 'Password is too long'),
});

export const signinSchema = z.object({
    email: z.string().trim().toLowerCase().email('Please enter a valid email address').max(120),
    password: z.string().min(1, 'Password is required').max(128),
});

export const updateProfileSchema = z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
});

export const changePasswordSchema = z.object({
    currentPassword: z.string().min(1, 'Current password is required').max(128),
    newPassword: z
        .string()
        .min(8, 'New password must be at least 8 characters')
        .max(128, 'New password is too long'),
});

export const deleteAccountSchema = z.object({
    password: z.string().min(1, 'Password confirmation is required').max(128),
});

export const sessionIdParamSchema = z.object({
    id: z.string().trim().min(1).max(80),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type SigninInput = z.infer<typeof signinSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;
