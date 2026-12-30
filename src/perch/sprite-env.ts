/** Longer than an exec in another Sprite can last, so that a call that hangs ends at some point. */
const LONGEST_MS = 11 * 60 * 1000;

/** Runs the command every Sprite has for talking to the platform. */
export async function spriteEnv(...args: string[]) {
  // Only retry an explicit refusal. An interrupted exec may already have run.
  const deadline = Date.now() + 150_000;
  for (let delay = 1000; ; delay = Math.min(delay * 2, 10_000)) {
    try {
      return await invoke(args);
    } catch (error) {
      if (!(error instanceof Error) || !/status=409\b.*"code"\s*:\s*"sprite_operation_in_progress"/s.test(error.message)) throw error;
      if (Date.now() + delay > deadline) throw new Error("Fly is still busy with another Sprite operation. Try again in a few minutes.");
      await Bun.sleep(delay);
    }
  }
}

async function invoke(args: string[]) {
  const child = Bun.spawn(["sprite-env", ...args], { stdin: "ignore", stdout: "pipe", stderr: "pipe", timeout: LONGEST_MS });
  const [stdout, stderr, exit] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (exit !== 0 || stdout.includes('"type":"error"')) throw new Error((stderr || stdout).trim());
  return stdout;
}
