/** Longer than an exec in another Sprite can last, so that a call that hangs ends at some point. */
const LONGEST_MS = 11 * 60 * 1000;

/** Runs the command every Sprite has for talking to the platform. */
export async function spriteEnv(...args: string[]) {
  const child = Bun.spawn(["sprite-env", ...args], { stdin: "ignore", stdout: "pipe", stderr: "pipe", timeout: LONGEST_MS });
  const [stdout, stderr, exit] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (exit !== 0 || stdout.includes('"type":"error"')) throw new Error((stderr || stdout).trim());
  return stdout;
}
