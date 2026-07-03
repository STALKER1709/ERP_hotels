import { StructuredLogger } from "./structured-logger.service";

describe("StructuredLogger", () => {
  it("writes a single JSON line with timestamp, level, context and message", () => {
    const logger = new StructuredLogger();
    const consoleSpy = jest.spyOn(console, "log").mockImplementation(() => undefined);

    logger.log("Server started", "Bootstrap");

    expect(consoleSpy).toHaveBeenCalledTimes(1);
    const parsed = JSON.parse(consoleSpy.mock.calls[0][0] as string);
    expect(parsed).toMatchObject({ level: "log", context: "Bootstrap", message: "Server started" });
    expect(typeof parsed.timestamp).toBe("string");

    consoleSpy.mockRestore();
  });

  it("includes the stack trace on error logs", () => {
    const logger = new StructuredLogger();
    const consoleSpy = jest.spyOn(console, "log").mockImplementation(() => undefined);

    logger.error("Something failed", "stack-trace-here", "AppModule");

    const parsed = JSON.parse(consoleSpy.mock.calls[0][0] as string);
    expect(parsed).toMatchObject({ level: "error", trace: "stack-trace-here" });

    consoleSpy.mockRestore();
  });
});
