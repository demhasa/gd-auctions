export type ActionState = {
  ok?: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
  /** Bumps on every submission so clients can react to repeated successes. */
  at?: number;
} | null;
