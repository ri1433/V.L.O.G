import type { FullResult, Reporter, TestCase, TestResult } from "@playwright/test/reporter";

/** Never render provider errors, request URLs, response bodies, or attachments. */
export default class SafeIntegrationReporter implements Reporter {
  onTestEnd(test: TestCase, result: TestResult) {
    process.stdout.write(`${result.status}: ${test.title}\n`);
    if (result.status !== "passed") {
      const stage = test.annotations.findLast((entry) => entry.type === "integration-stage");
      if (stage) process.stdout.write(`  Last check: ${stage.description}\n`);
      const detail = test.annotations.findLast((entry) => entry.type === "integration-failure");
      if (detail) process.stdout.write(`  Failed assertion: ${detail.description}\n`);
    }
  }

  onError() {
    process.stderr.write("Local integration runner failed. Check local backend and application readiness; sensitive diagnostics are suppressed.\n");
  }

  onEnd(result: FullResult) {
    process.stdout.write(`Local account integration: ${result.status}. Authentication artifacts are not retained.\n`);
  }
}
