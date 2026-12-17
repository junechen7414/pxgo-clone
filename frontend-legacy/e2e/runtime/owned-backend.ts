import assert from 'node:assert/strict';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { finishCleanup } from './cleanup';

// This file lives in frontend-legacy/e2e/runtime: `../..` is the legacy project; its parent is the repo root.
const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const root = path.dirname(frontend);
const jar = path.join(root, 'backend', 'build', 'libs', 'pxgo-backend-0.0.1-SNAPSHOT.jar');
const stopBackendSource = path.join(frontend, 'integration', 'StopBackend.java');

const JAVAC_TIMEOUT_MS = 30_000;
const READY_TIMEOUT_MS = 120_000;
const STOP_REQUEST_TIMEOUT_MS = 45_000;
const EXIT_TIMEOUT_MS = 30_000;
const POLL_MS = 100;

const delay = (milliseconds: number) => new Promise<void>(resolve => setTimeout(resolve, milliseconds));
const asError = (error: unknown): Error => error instanceof Error ? error : new Error(String(error));

async function isHealthy(baseUrl: string): Promise<boolean> {
  try {
    const response = await fetch(`${baseUrl}/actuator/health`, { signal: AbortSignal.timeout(1_500) });
    return response.ok && (await response.json() as { status?: unknown }).status === 'UP';
  } catch {
    return false; // Not answering yet; the readiness deadline and the child-exit check bound the polling.
  }
}

/**
 * The real Spring Boot backend of exactly one browser test: a JVM started from the prebuilt JAR with the `local-dev`
 * profile, a private H2 database and an OS-assigned loopback port. A server started elsewhere is never reused.
 *
 * The constructor only allocates a private directory (database, JVM home and tmp, compiled `StopBackend` helper, log);
 * nothing runs until `start()`. Always pair `start()` with `close()`, which copes with every partial startup:
 *
 * ```ts
 * const backend = new OwnedBackend();
 * try {
 *   await backend.start();
 *   // run the test against backend.url
 *   backend.assertRunning();
 * } finally {
 *   await backend.close();
 * }
 * ```
 *
 * Shutdown is always the normal one: `StopBackend` asks Spring to stop this instance's PID, nothing is signalled or
 * killed. The directory, database and log are never deleted; `directory` and `logPath` say where they stay. This
 * class does not know Playwright: callers attach `copyLog()` output themselves.
 */
export class OwnedBackend {
  /** Per-test directory with the H2 files, JVM home/tmp, compiled helper and log. Retained after `close()`. */
  readonly directory: string;
  /** Combined stdout/stderr of the JVM, inside `directory`. */
  readonly logPath: string;
  private readonly home: string;
  private readonly temporary: string;
  private readonly jdbcUrl: string;
  private child: ChildProcess | undefined;
  private logDescriptor: number | undefined;
  private baseUrl: string | undefined;
  private launchError: Error | undefined;
  private exit: { code: number | null; signal: NodeJS.Signals | null } | undefined;
  private closed = false;

  /**
   * Allocates `pxgo-e2e-*` under `$CLAUDE_JOB_DIR/tmp` when that variable is set, otherwise under the OS temporary
   * directory (missing parents are created). No process starts here.
   */
  constructor() {
    const jobDirectory = process.env['CLAUDE_JOB_DIR'];
    const parent = jobDirectory ? path.join(jobDirectory, 'tmp') : os.tmpdir();
    fs.mkdirSync(parent, { recursive: true });
    this.directory = fs.mkdtempSync(path.join(parent, 'pxgo-e2e-'));
    this.home = path.join(this.directory, 'home');
    this.temporary = path.join(this.directory, 'temporary');
    fs.mkdirSync(this.home);
    fs.mkdirSync(this.temporary);
    this.logPath = path.join(this.directory, 'backend.log');
    this.jdbcUrl = `jdbc:h2:file:${path.join(this.directory, 'pxgo').replaceAll('\\', '/')};DB_CLOSE_ON_EXIT=FALSE`;
  }

  /** Base URL such as `http://127.0.0.1:54321`; throws until `start()` has succeeded. */
  get url(): string {
    assert.ok(this.baseUrl, 'Start the owned backend before using its URL');
    return this.baseUrl;
  }

  /** PID of the owned JVM; `undefined` before launch or when the JVM could not be spawned. */
  get pid(): number | undefined {
    return this.child?.pid;
  }

  /**
   * Compiles `StopBackend` (30s), launches the JVM and waits at most 120s for the log line `Tomcat started on port N`
   * plus `/actuator/health` reporting `UP`, failing early if the child exits or cannot be spawned. The child and the
   * log descriptor are recorded before the first wait. Call once, inside the caller's `try`; on failure the caller's
   * `finally` still calls `close()`.
   */
  async start(): Promise<void> {
    assert.ok(fs.existsSync(jar), `Build the backend first: npm --prefix frontend-legacy run build:backend (missing ${jar})`);
    execFileSync('javac', ['--add-modules', 'jdk.attach', '-d', this.directory, stopBackendSource],
      { timeout: JAVAC_TIMEOUT_MS, stdio: 'pipe', windowsHide: true });
    this.launch();
    this.baseUrl = await this.awaitReady();
  }

  /** Throws if the JVM failed to spawn, never became ready or has exited; call after the test body ran. */
  assertRunning(): void {
    if (this.launchError) {
      throw new Error(`Owned backend could not be launched: ${this.launchError.message}`, { cause: this.launchError });
    }
    assert.ok(this.baseUrl, 'Owned backend has not finished starting');
    if (this.exit) {
      throw new Error(`Owned backend exited during the test: ${JSON.stringify(this.exit)}; inspect ${this.logPath}`);
    }
  }

  /**
   * Synchronously copies the log (never the database) to `destination`, creating its parent directories. Always
   * leaves a file there: if the JVM never got far enough to write a log, it holds a note naming `directory`.
   */
  copyLog(destination: string): void {
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    if (fs.existsSync(this.logPath)) fs.copyFileSync(this.logPath, destination);
    else fs.writeFileSync(destination, `The owned backend wrote no log; retained diagnostics: ${this.directory}\n`);
  }

  /**
   * Stops the JVM this instance spawned, if any, and releases the log descriptor. Safe after a failed or missing
   * `start()`. Three independent stages always run: (1) ask `StopBackend` (45s) to shut down this PID, which refuses
   * unless the application reports this instance's exact JDBC URL; (2) wait up to 30s for exit code 0 plus Spring's
   * `Graceful shutdown complete` and Hikari's `Shutdown completed.` log lines, even when stage 1 failed; (3) close the
   * descriptor. There is no signal, kill or fallback. Failures are reported together, each with its `cause`, and the
   * message always ends with where the diagnostics were retained.
   */
  async close(): Promise<void> {
    try {
      await finishCleanup(undefined, [
        ['Request normal shutdown through StopBackend', () => this.requestShutdown()],
        ['Verify exit code 0 and Spring/Hikari shutdown logs', () => this.verifyExit()],
        ['Close log descriptor', () => this.closeLog()],
      ]);
    } catch (error) {
      throw new Error(`Owned backend close failed; retained diagnostics: ${this.directory}\n${asError(error).message}`,
        { cause: error });
    }
  }

  private launch(): void {
    this.logDescriptor = fs.openSync(this.logPath, 'wx');
    const child = spawn('java', [`-Duser.home=${this.home}`, `-Djava.io.tmpdir=${this.temporary}`, '-jar', jar,
      '--spring.profiles.active=local-dev', `--spring.datasource.url=${this.jdbcUrl}`,
      '--server.address=127.0.0.1', '--server.port=0', '--spring.application.admin.enabled=true'], {
      cwd: root, stdio: ['ignore', this.logDescriptor, this.logDescriptor], windowsHide: true,
    });
    // Everything close() needs is recorded before the first await; a failed spawn only reports through 'error'.
    this.child = child;
    child.once('error', error => { this.launchError = error; });
    child.once('exit', (code, signal) => { this.exit = { code, signal }; });
    child.once('close', () => { this.closed = true; });
  }

  private async awaitReady(): Promise<string> {
    const deadline = Date.now() + READY_TIMEOUT_MS;
    while (Date.now() < deadline) {
      if (this.launchError) throw this.launchError;
      if (this.exit) {
        throw new Error(`Owned backend exited before readiness: ${JSON.stringify(this.exit)}; inspect ${this.logPath}`);
      }
      const port = /Tomcat started on port (\d+) \(http\)/.exec(fs.readFileSync(this.logPath, 'utf8'))?.[1];
      if (port) {
        const candidate = `http://127.0.0.1:${port}`;
        if (await isHealthy(candidate)) return candidate;
      }
      await delay(POLL_MS);
    }
    throw new Error(`Owned backend readiness deadline of ${READY_TIMEOUT_MS}ms; inspect ${this.logPath}`);
  }

  private requestShutdown(): void {
    const pid = this.child?.pid;
    if (pid === undefined || this.exit) return; // Never spawned, or already gone: nothing to ask.
    execFileSync('java', ['--add-modules', 'jdk.attach', '-cp', this.directory, 'StopBackend',
      String(pid), this.jdbcUrl], { timeout: STOP_REQUEST_TIMEOUT_MS, stdio: 'pipe', windowsHide: true });
  }

  private async verifyExit(): Promise<void> {
    const pid = this.child?.pid;
    if (pid === undefined) return;
    const deadline = Date.now() + EXIT_TIMEOUT_MS;
    while (!this.closed && Date.now() < deadline) await delay(POLL_MS);
    assert.ok(this.closed, `Owned JVM PID ${pid} is still running after ${EXIT_TIMEOUT_MS}ms`);
    assert.equal(this.exit?.code, 0, `Owned backend exit: ${JSON.stringify(this.exit)}`);
    const log = fs.readFileSync(this.logPath, 'utf8');
    assert.match(log, /Graceful shutdown complete/, 'Backend log lacks Spring "Graceful shutdown complete"');
    assert.match(log, /Shutdown completed\./, 'Backend log lacks Hikari "Shutdown completed."');
    console.log(`Owned backend PID ${pid}: Spring/Hikari normal shutdown, exit 0; retained diagnostics: ${this.directory}`);
  }

  private closeLog(): void {
    const descriptor = this.logDescriptor;
    this.logDescriptor = undefined;
    if (descriptor !== undefined) fs.closeSync(descriptor);
  }
}
