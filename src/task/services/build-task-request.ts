import { type DecodoSchema, Target, ValidationError } from "@decodo/sdk-ts";
import { applyRequestDefaults } from "../../output/services/apply-request-defaults.js";
import { getTargetCommandConfig } from "../../scrape/services/command-builder.js";
import { resolveTarget } from "../../scrape/services/resolve-target.js";
import type { TaskOptions } from "../types/task-command.js";

export function buildTaskRequest(
  input: string,
  options: TaskOptions,
  schema: DecodoSchema
): Record<string, unknown> {
  const target = resolveTarget(options.target, schema, Target.Universal);
  const { primaryField } = getTargetCommandConfig(target, schema);
  if (!primaryField) {
    throw new ValidationError(`Target ${target} takes no input.`);
  }

  const body: Record<string, unknown> = { target, [primaryField]: input };
  applyRequestDefaults(body, target, schema);

  return body;
}
