/** An error whose message is meant for the person using the app. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = () => new AppError(404, 'not_found', "That doesn't exist, or it was removed.");
export const signedOut = () => new AppError(401, 'signed_out', 'Sign in to continue.');
