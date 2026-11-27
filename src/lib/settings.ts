import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { appSettings } from '@/lib/db/schema';

export type AnnouncementTone = 'info' | 'warning' | 'success';

export interface AppSettingsShape {
  registration_open: boolean;
  max_decks_per_user: number;
  max_questions_per_deck: number;
  max_file_mb: number;
  announcement_banner: string;
  announcement_tone: AnnouncementTone;
  maintenance_mode: boolean;
}

export const SETTING_DEFAULTS: AppSettingsShape = {
  registration_open: true,
  max_decks_per_user: 30,
  max_questions_per_deck: 3000,
  max_file_mb: 15,
  announcement_banner: '',
  announcement_tone: 'info',
  maintenance_mode: false,
};

export type SettingKey = keyof AppSettingsShape;

/** Reads one setting from the DB, falling back to the default when missing or of the wrong type. */
export async function getSetting<K extends SettingKey>(
  key: K,
  fallback: AppSettingsShape[K] = SETTING_DEFAULTS[key],
): Promise<AppSettingsShape[K]> {
  const rows = await db.select().from(appSettings).where(eq(appSettings.key, key)).limit(1);
  const value = rows[0]?.value;
  if (value === undefined || value === null) return fallback;
  if (typeof value !== typeof fallback) return fallback;
  return value as AppSettingsShape[K];
}

export async function getAllSettings(): Promise<AppSettingsShape> {
  const rows = await db.select().from(appSettings);
  const result: AppSettingsShape = { ...SETTING_DEFAULTS };
  for (const row of rows) {
    if (row.key in SETTING_DEFAULTS) {
      const key = row.key as SettingKey;
      if (typeof row.value === typeof SETTING_DEFAULTS[key]) {
        (result as unknown as Record<string, unknown>)[key] = row.value;
      }
    }
  }
  return result;
}

export async function setSetting<K extends SettingKey>(
  key: K,
  value: AppSettingsShape[K],
): Promise<void> {
  await db
    .insert(appSettings)
    .values({ key, value })
    .onConflictDoUpdate({ target: appSettings.key, set: { value, updatedAt: new Date() } });
}
