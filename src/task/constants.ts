export const TASK_FLOW = "task";

export const DEFAULT_TASK_TIMEOUT_SECONDS = 600;

export const TASK_WAIT_ONLY_FLAGS = {
  pollInterval: "--poll-interval",
  timeout: "--timeout",
} as const;

export const TASK_START_WAIT_ONLY_FLAGS = {
  ...TASK_WAIT_ONLY_FLAGS,
  output: "--output",
} as const;
