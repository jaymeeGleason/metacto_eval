// An error that should reach the client with a specific status and code.
// Anything else thrown is treated as a bug and reported as a generic 500.
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
