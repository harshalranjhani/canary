import { chmodSync, cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import policy from "../../cage/network.json";
import type { Cage, Job, JobResult } from "../cage.ts";

/**
 * A Cage that is a folder on this computer: jobs really run, and a checkpoint is a copy of the folder.
 * `claude` is a shell script that stands in for the coding agent.
 */
export class LocalCage implements Cage {
  log: string[] = [];
  private root = mkdtempSync(join(tmpdir(), "canary-cage-"));
  private home = join(this.root, "home");
  private running: Bun.Subprocess | null = null;
  private folder = "";

  constructor(claude = "") {
    for (const folder of ["home", "bin", "checkpoints/built"]) mkdirSync(join(this.root, folder), { recursive: true });
    writeFileSync(join(this.root, "bin/claude"), `#!/bin/sh\n[ "$1" = --version ] && echo "2.1.286 (Claude Code)" && exit\n${claude}\n`);
    chmodSync(join(this.root, "bin/claude"), 0o755);
  }

  async remove() {
    await this.reboot();
    rmSync(this.root, { recursive: true, force: true });
  }

  /** Running jobs don't survive a restore. */
  private async reboot() {
    if (this.running?.exitCode === null) process.kill(-this.running.pid, "SIGKILL");
    await this.running?.exited;
    this.running = null;
  }

  async restore(checkpoint: string) {
    this.log.push(`restore ${checkpoint}`);
    await this.reboot();
    rmSync(this.home, { recursive: true, force: true });
    cpSync(join(this.root, "checkpoints", checkpoint), this.home, { recursive: true, verbatimSymlinks: true });
  }

  async checkpoint(name: string) {
    this.log.push(`checkpoint ${name}`);
    rmSync(join(this.home, ".canary"), { recursive: true, force: true });
    cpSync(this.home, join(this.root, "checkpoints", name), { recursive: true, verbatimSymlinks: true });
  }

  async stayAwake() {}

  async network() {
    return policy.rules;
  }

  async startJob({ name, files, script, env }: Job) {
    this.log.push(name.replace(/^run-\d+-/, ""));
    const folder = join(this.home, ".canary", name);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "job.b64"), Buffer.from(Bun.gzipSync(JSON.stringify({ files, script, env }))).toString("base64"));
    this.folder = folder;
    this.running = Bun.spawn([process.execPath, join(import.meta.dir, "../../cage/job.ts"), folder], {
      env: { PATH: `${join(this.root, "bin")}:${process.env.PATH}`, HOME: this.home },
      stdio: ["ignore", "ignore", "inherit"],
      detached: true,
    });
  }

  /** Waits for the job, which costs less than being asked again and again. */
  async readResult() {
    await this.running?.exited;
    const result = Bun.file(join(this.folder, "result.b64"));
    if (!(await result.exists())) return null;
    return JSON.parse(Buffer.from(Bun.gunzipSync(Buffer.from(await result.text(), "base64"))).toString()) as JobResult;
  }
}
