import type { DecodoSchema } from "@decodo/sdk-ts";
import { Command } from "commander";
import { createDataAction } from "../../cli/services/run-data-action.js";
import { attachScrapeOutputOptions } from "../../output/commands/attach-output-options.js";
import { writeJsonOutput } from "../../output/services/write-json-output.js";
import { writeScrapeResponse } from "../../output/services/write-scrape-response.js";
import {
  buildScrapeBody,
  configureTargetCommand,
  getTargetCommandConfig,
} from "../../scrape/services/command-builder.js";
import { snakeToKebab } from "../../scrape/services/naming.js";
import { TASK_FLOW, TASK_START_WAIT_ONLY_FLAGS } from "../constants.js";
import { assertTaskWaitFlags } from "../services/assert-task-wait-flags.js";
import { getTaskResults } from "../services/get-task-results.js";
import { settleTask } from "../services/settle-task.js";
import type {
  TaskResultsOptions,
  TaskStatusOptions,
} from "../types/task-command.js";
import { attachTaskWaitOptions } from "./attach-task-wait-options.js";

function createTaskStatusCommand(schema: DecodoSchema): Command {
  return new Command("status")
    .description("Show the status of a task as JSON")
    .argument("<id>", "Task id")
    .option("--pretty", "Pretty-print JSON on stdout")
    .action(
      createDataAction<TaskStatusOptions>(async ({ api, input, options }) => {
        writeJsonOutput(await api.flows.status(TASK_FLOW, input), options);
      }, schema)
    );
}

function createTaskResultsCommand(schema: DecodoSchema): Command {
  const command = new Command("results")
    .description("Print the result of a task")
    .argument("<id>", "Task id");

  attachScrapeOutputOptions(command);

  return attachTaskWaitOptions(
    command,
    "Wait for the task to finish before printing its result"
  ).action(
    createDataAction<TaskResultsOptions>(async ({ api, input, options }) => {
      assertTaskWaitFlags(options);
      if (options.wait) {
        await settleTask(api, TASK_FLOW, input, options);
      }

      writeScrapeResponse(await getTaskResults(api, TASK_FLOW, input), {
        options,
      });
    }, schema)
  );
}

function createTaskStartCommand(target: string, schema: DecodoSchema): Command {
  const command = new Command(snakeToKebab(target)).description(
    `Start a ${target} task and print its id; --wait prints the result`
  );
  const config = configureTargetCommand(command, target, schema);

  return attachTaskWaitOptions(
    command,
    "Wait for the task to finish and print its result"
  ).action(
    createDataAction<Record<string, unknown>>(
      async ({ api, input, options }) => {
        const taskOptions = options as TaskResultsOptions;
        assertTaskWaitFlags(taskOptions, TASK_START_WAIT_ONLY_FLAGS);

        const body = buildScrapeBody(target, input, options, config, schema);
        const task = await api.flows.start(TASK_FLOW, body);
        const taskId = String(
          task[api.flows.describe(TASK_FLOW, "job").idField]
        );
        if (!taskOptions.wait) {
          process.stdout.write(`${taskId}\n`);
          return;
        }

        process.stderr.write(`task ${taskId} started\n`);
        await settleTask(api, TASK_FLOW, taskId, taskOptions);
        writeScrapeResponse(await getTaskResults(api, TASK_FLOW, taskId), {
          options: taskOptions,
          input,
          binary: body.headless === "png" ? { kind: "png" } : undefined,
        });
      },
      schema
    )
  );
}

export function createTaskCommand(schema: DecodoSchema): Command {
  const command = new Command("task")
    .description("Start an async task for a target, or follow up on one")
    .addCommand(createTaskStatusCommand(schema))
    .addCommand(createTaskResultsCommand(schema));

  for (const target of schema.listTargets()) {
    if (getTargetCommandConfig(target, schema).primaryField) {
      command.addCommand(createTaskStartCommand(target, schema));
    }
  }

  return command;
}
