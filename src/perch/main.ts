// Starts Canary on the Perch.
import { homedir } from "node:os";
import { join } from "node:path";
import { CURRENT } from "./arms.ts";
import { startPerch } from "./perch.ts";
import { spriteCage } from "./sprite-cage.ts";
import { readTasks } from "./tasks.ts";

const { CANARY_CAGE, CANARY_CHECKPOINT, CANARY_RECORDS, CANARY_BUDGET, PAGE_PORT, OWNER_PORT } = process.env;
if (!CANARY_CAGE || !CANARY_CHECKPOINT) throw new Error("Set CANARY_CAGE and CANARY_CHECKPOINT.");
const nightlyBudget = Number(CANARY_BUDGET || 5);
if (!(nightlyBudget > 0)) throw new Error("CANARY_BUDGET is a number of dollars.");

const perch = startPerch({
  cage: spriteCage(CANARY_CAGE),
  bridge: "http://sprite.internal",
  records: CANARY_RECORDS ?? join(homedir(), "canary.sqlite"),
  checkpoint: CANARY_CHECKPOINT,
  tasks: await readTasks(join(import.meta.dir, "../../tasks")),
  arms: [CURRENT],
  nightlyBudget,
  pagePort: Number(PAGE_PORT ?? 8080),
  ownerPort: Number(OWNER_PORT ?? 8081),
  pollMs: 2000,
});
process.on("SIGTERM", async () => {
  await perch.stop();
  process.exit(0);
});
console.log(`page ${perch.page}, owner ${perch.owner}`);
