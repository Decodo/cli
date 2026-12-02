import { BundledSchema, ValidationError } from "@decodo/sdk-ts";
import { describe, expect, it } from "vitest";
import { buildTaskRequest } from "../../../src/task/services/build-task-request.js";

const schema = BundledSchema.shared;

describe("buildTaskRequest", () => {
  it("sends the input as a url to the universal target by default", () => {
    expect(buildTaskRequest("https://example.com", {}, schema)).toMatchObject({
      target: "universal",
      url: "https://example.com",
    });
  });

  it("sends the input as the field the target takes", () => {
    expect(
      buildTaskRequest("laptop", { target: "google-search" }, schema)
    ).toMatchObject({ target: "google_search", query: "laptop" });
    expect(
      buildTaskRequest("hello", { target: "chatgpt" }, schema)
    ).toMatchObject({ target: "chatgpt", prompt: "hello" });
  });

  it("rejects an unknown target", () => {
    expect(() =>
      buildTaskRequest("laptop", { target: "nope" }, schema)
    ).toThrow(ValidationError);
  });
});
