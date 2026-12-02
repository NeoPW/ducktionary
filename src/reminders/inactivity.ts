/**
 * The inactivity reminder: one local notification, REMINDER_DAYS after the user last changed their library.
 * Every change pushes it back; opening the app doesn't. Nothing leaves the phone — no push server involved.
 */
import { Asset } from "expo-asset";
import { File, Paths } from "expo-file-system";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { readSetting, writeSetting } from "@/storage/settings";

export const REMINDER_DAYS = 10;

const ID = "inactivity-reminder";
const CHANNEL = "reminders";
/** Device-only: notification permission belongs to this phone, so this isn't part of backups. */
const KEY = "reminder.v1";

/** The suspicious goose, 256 px (Android notification pictures must stay small). */
const GOOSE = require("../../assets/images/notification-goose.png") as number;

export const remindersSupported = Platform.OS === "android" || Platform.OS === "ios";

export type ReminderState = {
  enabled: boolean;
  /** The one-time "want a nudge?" question has been asked. */
  offered: boolean;
};

export function loadReminderState(): ReminderState {
  try {
    const raw = JSON.parse(readSetting(KEY) ?? "null") as Partial<ReminderState> | null;
    return { enabled: raw?.enabled === true, offered: raw?.offered === true };
  } catch {
    return { enabled: false, offered: false };
  }
}

export function saveReminderState(state: ReminderState): void {
  writeSetting(KEY, JSON.stringify(state));
}

/** Android 13+ only shows the permission prompt once a channel exists. */
async function ensureChannel() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: "Reading reminders",
    description: `A nudge after ${REMINDER_DAYS} days without changes to your library.`,
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

const allowed = (permissions: Notifications.NotificationPermissionsStatus) =>
  permissions.granted || permissions.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;

/** True when notifications may be shown — asks the user if it still can. */
export async function requestReminderPermission(): Promise<boolean> {
  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  if (allowed(current)) return true;
  if (!current.canAskAgain) return false;
  return allowed(await Notifications.requestPermissionsAsync());
}

/**
 * iOS: the suspicious goose as the notification's picture. iOS moves an attachment's file into its own store
 * when the notification is scheduled, so every reminder gets a fresh copy. (Android shows the same goose as the
 * notification's large icon, which is set at build time — see plugins/with-notification-large-icon.js.)
 */
async function gooseAttachment(): Promise<Notifications.NotificationContentAttachmentIos[]> {
  if (Platform.OS !== "ios") return [];
  try {
    const asset = await Asset.fromModule(GOOSE).downloadAsync();
    if (!asset.localUri) return [];
    const copy = new File(Paths.cache, "reminder-goose.png");
    if (copy.exists) copy.delete();
    new File(asset.localUri).copy(copy);
    return [{ identifier: "goose", url: copy.uri, type: null, typeHint: "public.png" }];
  } catch {
    return []; // The reminder still goes out, just without the goose.
  }
}

/** (Re)starts the countdown: the reminder fires REMINDER_DAYS from now unless something changes before. */
export async function scheduleReminder(now = Date.now()): Promise<void> {
  await cancelReminder();
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    identifier: ID,
    content: {
      title: "Have you forgotten the geese?",
      body: `${REMINDER_DAYS} days without a single honk from your library. The goose is getting suspicious… Reading anything?`,
      attachments: await gooseAttachment(),
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(now + REMINDER_DAYS * 86_400_000),
      channelId: CHANNEL,
    },
  });
}

export async function cancelReminder(): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(ID);
  } catch {
    // Nothing scheduled.
  }
}
