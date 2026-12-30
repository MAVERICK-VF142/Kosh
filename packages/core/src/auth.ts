import { z } from 'zod';
import { weakPassword } from './passwords';

const email = z.email('Enter a valid email address').max(200).transform((v) => v.toLowerCase());
const newPassword = z.string().min(10, 'Use at least 10 characters').max(200, 'Use at most 200 characters');
const strong = (v: { password: string; email?: string }, ctx: z.RefinementCtx) => {
  const message = weakPassword(v.password, v.email);
  if (message) ctx.addIssue({ code: 'custom', path: ['password'], message });
};
const deviceName = z.string().trim().min(1).max(80);
const code = z.string().regex(/^[\w-]{20,100}$/, 'That link is incomplete. Copy the whole link and open it again.');

/** From an authenticator app, typed with or without a space. */
const sixDigits = z.string().transform((v) => v.replace(/\s/g, '')).pipe(z.string().regex(/^\d{6}$/, 'Enter the 6 digits from your authenticator app'));
export const loginBody = z.object({ email, password: z.string().min(1, 'Enter your password').max(200), deviceName, code: sixDigits.optional() });
const person = { email, name: z.string().trim().min(1, 'Enter your name').max(80), password: newPassword };
export const newUser = z.object(person).superRefine(strong);
export const signupBody = z.object({ ...person, code, deviceName }).superRefine(strong);
export const resetBody = z.object({ code, password: newPassword }).superRefine(strong);
export const recoverBody = z.object({ email, recoveryCode: z.string().min(1, 'Enter your recovery code').max(100), password: newPassword }).superRefine(strong);
export const changePasswordBody = z.object({ current: z.string().min(1, 'Enter your current password').max(200), password: newPassword }).superRefine(strong);
/** For anything serious enough to ask for the password again. */
export const confirmBody = z.object({ password: z.string().min(1, 'Enter your password').max(200) });

/** Turning on authenticator codes: the first code proves the app has the key. */
export const authenticatorBody = z.object({ password: z.string().min(1, 'Enter your password').max(200), secret: z.string().regex(/^[A-Z2-7]{32}$/), code: sixDigits });

export const familyBody = z.object({ name: z.string().trim().min(1, 'Enter a name').max(40, 'Use a shorter name') });
export const joinFamilyBody = z.object({ code: z.string().trim().min(1, 'Enter the code').max(100) });
export interface FamilyMember {
  id: string;
  name: string;
  /** Invites and removes people. */
  owner: boolean;
  joinedAt: number;
}
export interface Family {
  id: string;
  name: string;
  members: FamilyMember[];
}

export interface Me {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'member';
  /** Set until this device has shown that an admin changed the password. */
  adminResetAt: number | null;
  /** Signing in also asks for a code from an authenticator app. */
  authenticator: boolean;
  /** The family whose book this person shares. */
  family: { id: string; name: string } | null;
}
/** `token` is sent only to the Android app. The website gets a cookie it can't read. */
export interface SignedIn {
  user: Me;
  token?: string;
}
/** Shown once, when an account is made or the code is replaced. */
export interface RecoveryCode {
  recoveryCode: string;
}
export interface Device {
  id: string;
  name: string;
  createdAt: number;
  lastSeenAt: number;
  current: boolean;
}
export interface ServerUser extends Omit<Me, 'adminResetAt' | 'authenticator' | 'family'> {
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
