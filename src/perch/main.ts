// Starts Canary on the Perch.
import { homedir } from "node:os";
import { join } from "node:path";
import { CHEAPEST, CURRENT, PREVIOUS } from "./arms.ts";
import { startPerch } from "./perch.ts";
import { spriteSchedule } from "./schedule.ts";
import { spriteSharing } from "./sharing.ts";
import { spriteCage } from "./sprite-cage.ts";
import { spriteEnv } from "./sprite-env.ts";
import { readTasks } from "./tasks.ts";

const { CANARY_CAGE, CANARY_CHECKPOINT, CANARY_RECORDS, CANARY_BUDGET, PAGE_PORT, OWNER_PORT } = process.env;
if (!CANARY_CAGE || !CANARY_CHECKPOINT) throw new Error("Set CANARY_CAGE and CANARY_CHECKPOINT.");
const nightlyBudget = Number(CANARY_BUDGET || 5);
if (!(nightlyBudget > 0)) throw new Error("CANARY_BUDGET is a number of dollars.");

/** Where the Owner is, by the schedule that starts each Night (scripts/install.sh). */
async function scheduledZone() {
  for (let tries = 1; ; tries++) {
    try {
      const schedule = await spriteSchedule.read();
      if (!schedule) console.error("No Night is scheduled, so days are counted in UTC.");
      return schedule?.timeZone ?? "UTC";
    } catch (error) {
      // A guess would put Nights on the wrong day.
      if (tries === 5) throw error;
      await Bun.sleep(2000);
    }
  }
}

const perch = startPerch({
  cage: spriteCage(CANARY_CAGE),
  bridge: "http://sprite.internal",
  records: CANARY_RECORDS ?? join(homedir(), "canary.sqlite"),
  checkpoint: CANARY_CHECKPOINT,
  tasks: await readTasks(join(import.meta.dir, "../../tasks")),
  arms: [CURRENT, PREVIOUS, CHEAPEST],
  nightlyBudget,
  timeZone: await scheduledZone(),
  schedule: spriteSchedule,
  sharing: spriteSharing,
  checkpointPerch: async () => void (await spriteEnv("checkpoint", "create", "--comment", "After a night")),
  pagePort: Number(PAGE_PORT ?? 8080),
  ownerPort: Number(OWNER_PORT ?? 8081),
  pollMs: 2000,
});
process.on("SIGTERM", async () => {
  await perch.stop();
  process.exit(0);
});
console.log(`page ${perch.page}, owner ${perch.owner}`);
