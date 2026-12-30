import { z } from 'zod';

const email = z.email('Enter a valid email address').max(200).transform((v) => v.toLowerCase());
const newPassword = z.string().min(10, 'Use at least 10 characters').max(200, 'Use at most 200 characters');
const deviceName = z.string().trim().min(1).max(80);
const code = z.string().min(20).max(100);

export const loginBody = z.object({ email, password: z.string().min(1, 'Enter your password').max(200), deviceName });
export const signupBody = z.object({
  code,
  email,
  name: z.string().trim().min(1, 'Enter your name').max(80),
  password: newPassword,
  deviceName,
});
export const resetBody = z.object({ code, password: newPassword });
export const changePasswordBody = z.object({ current: z.string().min(1, 'Enter your current password').max(200), next: newPassword });
export const deleteAccountBody = z.object({ password: z.string().min(1, 'Enter your password').max(200) });

export interface Me {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'member';
}
/** `token` is sent only to the Android app. The website gets a cookie it can't read. */
export interface SignedIn {
  user: Me;
  token?: string;
}
export interface Device {
  id: string;
  name: string;
  createdAt: number;
  lastSeenAt: number;
  current: boolean;
}
export interface ServerUser extends Me {
  createdAt: number;
  blocked: boolean;
}
export interface CodeLink {
  code: string;
  expiresAt: number;
}
export interface ApiError {
  error: { code: string; message: string };
}
