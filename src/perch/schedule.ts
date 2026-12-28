import { spriteEnv } from "./sprite-env.ts";

/** When a Night starts each day, where the Owner is. */
export type Schedule = {
  /** As in "02:30", or empty if the schedule isn't once a day. */
  time: string;
  timeZone: string;
};

/** What the page can say of it: null when there is none. */
export type ScheduleSeen = Schedule | null | "unreadable";

/** The schedule that starts each Night. The platform keeps it, so Canary has no copy that could differ. */
export interface NightSchedule {
  /** Null when there is none. */
  read(): Promise<Schedule | null>;
  setTime(time: string): Promise<void>;
}

/** Made from outside by scripts/schedule-nights.sh. */
const NAME = "canary-night";

export const spriteSchedule: NightSchedule = {
  async read() {
    try {
      const { expression, timezone } = JSON.parse(await spriteEnv("automation", "get", NAME)).data.when;
      const [, minute, hour] = expression.match(/^(\d{1,2}) (\d{1,2}) \* \* \*$/) ?? [];
      return { time: hour ? `${hour.padStart(2, "0")}:${minute.padStart(2, "0")}` : "", timeZone: timezone ?? "UTC" };
    } catch (error) {
      if (String(error).includes('"not_found"')) return null;
      throw error;
    }
  },

  /** Changing the time leaves the time zone as it was. */
  async setTime(time) {
    const [hour, minute] = time.split(":");
    await spriteEnv("automation", "update", NAME, "--cron", `${minute} ${hour} * * *`);
  },
};
