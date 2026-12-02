import type { DecodoSchema } from "@decodo/sdk-ts";
import { Command } from "commander";
import { createDataAction } from "../../cli/services/run-data-action.js";
import { attachScrapeOutputOptions } from "../../output/commands/attach-output-options.js";
import { writeJsonOutput } from "../../output/services/write-json-output.js";
import { writeScrapeResponse } from "../../output/services/write-scrape-response.js";
import { TASK_FLOW, TASK_START_WAIT_ONLY_FLAGS } from "../constants.js";
import { assertTaskWaitFlags } from "../services/assert-task-wait-flags.js";
import { buildTaskRequest } from "../services/build-task-request.js";
import { getTaskResults } from "../services/get-task-results.js";
import { settleTask } from "../services/settle-task.js";
import type {
  TaskOptions,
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

export function createTaskCommand(schema: DecodoSchema): Command {
  const command = new Command("task")
    .description("Start a task and print its id; --wait prints the result")
    .enablePositionalOptions()
    .argument("<input>", "URL, query, prompt or product id for the target")
    .option("--target <name>", "Scrape target (default: universal)");

  attachScrapeOutputOptions(command, {
    outputHelp: "Write output to file instead of stdout (with --wait)",
  });

  return attachTaskWaitOptions(
    command,
    "Wait for the task to finish and print its result"
  )
    .action(
      createDataAction<TaskOptions>(async ({ api, input, options }) => {
        assertTaskWaitFlags(options, TASK_START_WAIT_ONLY_FLAGS);

        const task = await api.flows.start(
          TASK_FLOW,
          buildTaskRequest(input, options, schema)
        );
        const taskId = String(
          task[api.flows.describe(TASK_FLOW, "job").idField]
        );
        if (!options.wait) {
          process.stdout.write(`${taskId}\n`);
          return;
        }

        process.stderr.write(`task ${taskId} started\n`);
        await settleTask(api, TASK_FLOW, taskId, options);
        writeScrapeResponse(await getTaskResults(api, TASK_FLOW, taskId), {
          options,
          input,
        });
      }, schema)
    )
    .addCommand(createTaskStatusCommand(schema))
    .addCommand(createTaskResultsCommand(schema));
}
