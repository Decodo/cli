import { BundledSchema } from "@decodo/sdk-ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_TYPE } from "../../../src/auth/constants.js";
import { resolveAuthToken } from "../../../src/auth/services/resolve-token.js";
import { writeBinaryOutput } from "../../../src/platform/services/write-binary.js";
import { createDecodoClient } from "../../../src/scrape/services/client.js";
import { createTaskCommand } from "../../../src/task/commands/task.js";
import { runDataCommand } from "../../cli/helpers/run-data-command.js";

vi.mock("../../../src/auth/services/resolve-token.js", () => ({
  resolveAuthToken: vi.fn(),
}));

vi.mock("../../../src/scrape/services/client.js", () => ({
  createDecodoClient: vi.fn(),
}));

vi.mock("../../../src/platform/services/write-binary.js", () => ({
  writeBinaryOutput: vi.fn(),
}));

const RESULTS = { results: [{ content: { ok: true } }] };

const PNG_BASE64 = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]).toString("base64");

function runTask(args: string[]) {
  return runDataCommand(createTaskCommand(BundledSchema.shared), [
    "task",
    ...args,
  ]);
}

describe("createTaskCommand", () => {
  let exitCode: number | undefined;
  let stdout: string[];
  let stderr: string[];
  const flows = {
    start: vi.fn(),
    status: vi.fn(),
    wait: vi.fn(),
    hasFailed: vi.fn(),
    describe: vi.fn(),
    results: vi.fn(),
  };

  beforeEach(() => {
    exitCode = undefined;
    stdout = [];
    stderr = [];
    for (const fn of Object.values(flows)) {
      fn.mockReset();
    }
    flows.start.mockResolvedValue({ id: "123", status: "pending" });
    flows.status.mockResolvedValue({ id: "123", status: "done" });
    flows.wait.mockResolvedValue({ id: "123", status: "done" });
    flows.hasFailed.mockReturnValue(false);
    flows.describe.mockReturnValue({ idField: "id", statusField: "status" });
    flows.results.mockResolvedValue(RESULTS);
    Object.defineProperty(process.stdout, "isTTY", {
      value: false,
      configurable: true,
    });
    vi.mocked(resolveAuthToken).mockResolvedValue({
      credential: { type: AUTH_TYPE.API_KEY, value: "key" },
      source: "flag",
    });
    vi.mocked(createDecodoClient).mockReturnValue({
      webScrapingApi: { flows },
    } as never);
    vi.spyOn(process, "exit").mockImplementation((code) => {
      exitCode = code as number;
      throw new Error(`process.exit:${code}`);
    });
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      stdout.push(String(chunk));
      return true;
    });
    vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
      stderr.push(String(chunk));
      return true;
    });
    vi.spyOn(console, "error").mockImplementation((message) => {
      stderr.push(String(message));
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("starts a task for a target and prints its id", async () => {
    await runTask(["universal", "https://example.com"]);

    expect(flows.start).toHaveBeenCalledWith(
      "task",
      expect.objectContaining({
        target: "universal",
        url: "https://example.com",
      })
    );
    expect(flows.wait).not.toHaveBeenCalled();
    expect(stdout.join("")).toBe("123\n");
  });

  it("passes the target's own flags to the task", async () => {
    await runTask(["google-search", "laptop", "--geo", "United States"]);

    expect(flows.start).toHaveBeenCalledWith(
      "task",
      expect.objectContaining({
        target: "google_search",
        query: "laptop",
        geo: "United States",
      })
    );
  });

  it("offers every target with an input as a subcommand", () => {
    const names = createTaskCommand(BundledSchema.shared).commands.map(
      (command) => command.name()
    );

    expect(names).toEqual(
      expect.arrayContaining(["status", "results", "universal", "chatgpt"])
    );
  });

  it("waits for the task and prints its result with --wait", async () => {
    await runTask([
      "universal",
      "https://example.com",
      "--wait",
      "--timeout",
      "30",
    ]);

    expect(stderr.join("")).toContain("task 123 started");
    expect(flows.wait).toHaveBeenCalledWith("task", "123", {
      pollInterval: undefined,
      timeout: 30_000,
    });
    expect(flows.results).toHaveBeenCalledWith("task", "123");
    expect(stdout.join("")).toBe('{"ok":true}\n');
  });

  it("writes a PNG file when the task asked for headless png", async () => {
    flows.results.mockResolvedValue({ results: [{ content: PNG_BASE64 }] });

    await runTask([
      "universal",
      "https://example.com",
      "--headless",
      "png",
      "--wait",
      "-o",
      "shot.png",
    ]);

    const [buffer, target] = vi.mocked(writeBinaryOutput).mock.calls[0] ?? [];
    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(target).toMatchObject({ output: "shot.png" });
    expect(stdout.join("")).toBe("");
  });

  it("exits 2 when --output is set without --wait", async () => {
    await expect(
      runTask(["universal", "https://example.com", "-o", "out.json"])
    ).rejects.toThrow("process.exit:2");

    expect(exitCode).toBe(2);
    expect(flows.start).not.toHaveBeenCalled();
  });

  it("rejects a target that does not exist", async () => {
    await expect(runTask(["nope", "https://example.com"])).rejects.toThrow(
      "unknown command"
    );

    expect(flows.start).not.toHaveBeenCalled();
  });

  it("creates the client with the schema the command was built from", async () => {
    await runTask(["status", "123"]);

    expect(createDecodoClient).toHaveBeenCalledWith(
      { type: AUTH_TYPE.API_KEY, value: "key" },
      BundledSchema.shared
    );
  });

  it("prints the task status as JSON", async () => {
    await runTask(["status", "123"]);

    expect(flows.status).toHaveBeenCalledWith("task", "123");
    expect(stdout.join("")).toBe('{"id":"123","status":"done"}\n');
  });

  it("prints the task result without checking the status", async () => {
    await runTask(["results", "123"]);

    expect(flows.wait).not.toHaveBeenCalled();
    expect(flows.results).toHaveBeenCalledWith("task", "123");
    expect(stdout.join("")).toBe('{"ok":true}\n');
  });

  it("waits for the task before printing its result with results --wait", async () => {
    await runTask(["results", "123", "--wait", "--poll-interval", "1"]);

    expect(flows.wait).toHaveBeenCalledWith("task", "123", {
      pollInterval: 1000,
      timeout: 600_000,
    });
    expect(stdout.join("")).toBe('{"ok":true}\n');
  });

  it("exits 1 with a hint when the task has no results yet", async () => {
    flows.results.mockResolvedValue(undefined);

    await expect(runTask(["results", "123"])).rejects.toThrow("process.exit:1");

    expect(exitCode).toBe(1);
    expect(stderr.join("\n")).toContain("task 123 has no results yet.");
  });

  it("exits 7 when the waited task is faulted", async () => {
    flows.wait.mockResolvedValue({ id: "123", status: "faulted" });
    flows.hasFailed.mockReturnValue(true);

    await expect(runTask(["results", "123", "--wait"])).rejects.toThrow(
      "process.exit:7"
    );

    expect(exitCode).toBe(7);
    expect(flows.results).not.toHaveBeenCalled();
  });

  it("exits 3 with a basic token", async () => {
    vi.mocked(resolveAuthToken).mockResolvedValue({
      credential: { type: AUTH_TYPE.TOKEN, value: "dTpw" },
      source: "flag",
    });

    await expect(runTask(["universal", "https://example.com"])).rejects.toThrow(
      "process.exit:3"
    );

    expect(exitCode).toBe(3);
    expect(flows.start).not.toHaveBeenCalled();
  });

  it("exits 2 when --timeout is set without --wait", async () => {
    await expect(
      runTask(["results", "123", "--timeout", "30"])
    ).rejects.toThrow("process.exit:2");

    expect(exitCode).toBe(2);
  });
});
