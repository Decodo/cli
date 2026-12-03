import { CliUsageError } from "../../platform/errors/cli-usage-error.js";
import { TASK_WAIT_ONLY_FLAGS } from "../constants.js";
import type { TaskWaitOptions } from "../types/task-command.js";

export function assertTaskWaitFlags(
  options: TaskWaitOptions & { output?: string },
  waitOnlyFlags: Readonly<Record<string, string>> = TASK_WAIT_ONLY_FLAGS
): void {
  if (options.wait) {
    return;
  }

  for (const [key, flag] of Object.entries(waitOnlyFlags)) {
    if (options[key as keyof typeof options] !== undefined) {
      throw new CliUsageError(`${flag} requires --wait.`);
    }
  }
}
