// Runs one job in the Cage and leaves its result in one file. The Perch sends this along with
// every job, so an update to Canary never has to touch the Cage's checkpoint.
import { mkdir, rename } from "node:fs/promises";
import { dirname, join } from "node:path";

const folder = process.argv[2]!;
const home = process.env.HOME!;
const packed = Buffer.from(await Bun.file(join(folder, "job.b64")).text(), "base64");
const job = JSON.parse(Buffer.from(Bun.gunzipSync(packed)).toString());

for (const [path, text] of Object.entries<string>(job.files)) {
  await mkdir(dirname(join(home, path)), { recursive: true });
  await Bun.write(join(home, path), text);
}
const out = join(folder, "out");
await mkdir(out, { recursive: true });

const script = Bun.spawn(["sh", "-c", job.script], {
  cwd: home,
  env: { ...process.env, ...job.env, OUT: out },
  stdio: ["ignore", "ignore", "ignore"],
});
const exit = await script.exited;

const outputs: Record<string, string> = {};
for (const name of new Bun.Glob("*").scanSync(out)) outputs[name] = await Bun.file(join(out, name)).text();

// Written beside and then renamed, so a result that can be seen is always complete.
const result = Buffer.from(Bun.gzipSync(JSON.stringify({ exit, outputs }))).toString("base64");
await Bun.write(join(folder, "result.part"), result);
await rename(join(folder, "result.part"), join(folder, "result.b64"));
