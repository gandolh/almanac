import { DEFAULT_TIME_ZONE, type Settings, type SettingsPatch } from "@almanac/shared";
import type { Db } from "../../db/open.js";

export interface SettingsStore {
  get(userId: string): Settings;
  set(userId: string, patch: SettingsPatch): Settings;
}

export function createSettingsStore(db: Db): SettingsStore {
  const getRow = db.prepare<[string], Settings>("SELECT time_zone AS timeZone FROM user_settings WHERE user_id = ?");
  const upsert = db.prepare<[string, string]>(`
    INSERT INTO user_settings (user_id, time_zone) VALUES (?, ?)
    ON CONFLICT (user_id) DO UPDATE SET time_zone = excluded.time_zone`);

  const get = (userId: string): Settings => getRow.get(userId) ?? { timeZone: DEFAULT_TIME_ZONE };

  return {
    get,
    set(userId, patch) {
      if (patch.timeZone !== undefined) upsert.run(userId, patch.timeZone);
      return get(userId);
    },
  };
}
