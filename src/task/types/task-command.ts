import type { JsonOutputOptions } from "../../output/types/json-output-options.js";
import type { OutputOptions } from "../../output/types/output-options.js";

export interface TaskWaitOptions {
  pollInterval?: number;
  timeout?: number;
  wait?: boolean;
}

export type TaskStatusOptions = JsonOutputOptions;

export interface TaskResultsOptions extends OutputOptions, TaskWaitOptions {}

export interface TaskOptions extends TaskResultsOptions {
  target?: string;
}
