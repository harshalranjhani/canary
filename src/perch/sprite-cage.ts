import { join } from "node:path";
import type { Cage, Job, JobResult } from "./cage.ts";

// Limits measured on real Sprites on 28 December 2026 (spec.md, item 2).
const ARGUMENT_BYTES = 8000; // 16,000 in one argument is refused
const ARGUMENTS = 10;
const READ_BYTES = 250_000; // 900,000 bytes of output broke the bridge
const HOLD_MAX_SECONDS = 3600;

/** The Cage as a Sprite the Perch holds grants to exec into and restore. */
export function spriteCage(sprite: string): Cage {
  async function exec(script: string, ...args: string[]) {
    const answer = await spriteEnv("sprite", "exec", sprite, "--no-stream", "--max-output-bytes", "1048576", "--", "sh", "-c", script, "sh", ...args);
    // sprite-env exits 0 even when the command in the Cage failed, so its own answer decides.
    const { exit_status, stdout, stderr, truncated } = JSON.parse(answer);
    if (exit_status !== 0) throw new Error(`The Cage answered ${exit_status}: ${stderr || stdout}`);
    if (truncated) throw new Error("The Cage's answer was cut short.");
    return stdout as string;
  }

  const stayAwake = async (seconds: number) => void (await spriteEnv("keep-awake", "--for", hold(seconds)));

  return {
    stayAwake,

    async restore(checkpoint) {
      // Restoring a sleeping Cage fails and leaves it unusable for two minutes, so wake it first.
      await exec(`sprite-env keep-awake --for ${hold(60)}`);
      await spriteEnv("sprite", "restore", sprite, checkpoint);
    },

    async checkpoint(name) {
      await exec('rm -rf "$HOME/.canary"');
      await spriteEnv("sprite", "checkpoint", sprite, name);
    },

    async network() {
      return JSON.parse(await exec("sprite-env policy network get")).rules;
    },

    async startJob(job) {
      const folder = `$HOME/.canary/${job.name}`;
      await exec(`rm -rf "${folder}" && mkdir -p "${folder}"`);

      const wrapper = await Bun.file(join(import.meta.dir, "../cage/job.ts")).text();
      await exec(`printf %s "$@" > "${folder}/job.ts"`, ...pieces(wrapper));

      const { files, script, env } = job;
      const packed = pieces(Buffer.from(Bun.gzipSync(JSON.stringify({ files, script, env }))).toString("base64"));
      for (let i = 0; i < packed.length; i += ARGUMENTS)
        await exec(`printf %s "$@" >> "${folder}/job.b64"`, ...packed.slice(i, i + ARGUMENTS));

      // Both Sprites are held: background work alone keeps neither awake.
      await stayAwake(job.seconds);
      await exec(
        `sprite-env keep-awake --for ${hold(job.seconds)} &&
         { setsid nohup bun "${folder}/job.ts" "${folder}" >"${folder}/log" 2>&1 </dev/null & }`,
      );
    },

    async readResult(name) {
      const file = `$HOME/.canary/${name}/result.b64`;
      const size = Number(await exec(`if [ -f "${file}" ]; then wc -c < "${file}"; else echo 0; fi`));
      if (size === 0) return null;
      let packed = "";
      while (packed.length < size) packed += await exec(`tail -c +${packed.length + 1} "${file}" | head -c ${READ_BYTES}`);
      return JSON.parse(Buffer.from(Bun.gunzipSync(Buffer.from(packed, "base64"))).toString()) as JobResult;
    },
  };
}

async function spriteEnv(...args: string[]) {
  const child = Bun.spawn(["sprite-env", ...args], { stdin: "ignore", stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, exit] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (exit !== 0 || stdout.includes('"type":"error"')) throw new Error((stderr || stdout).trim());
  return stdout;
}

function hold(seconds: number) {
  return `${Math.min(Math.ceil(seconds), HOLD_MAX_SECONDS)}s`;
}

function pieces(text: string) {
  return text.match(new RegExp(`[^]{1,${ARGUMENT_BYTES}}`, "g")) ?? [""];
}
