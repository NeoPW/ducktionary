import { createContext, use, useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";

import { useConfirm } from "@/components/confirm-dialog";
import { useToast } from "@/components/toast";
import { onLibraryChanged } from "@/db/events";
import {
  cancelReminder,
  loadReminderState,
  REMINDER_DAYS,
  remindersSupported,
  requestReminderPermission,
  saveReminderState,
  scheduleReminder,
  type ReminderState,
} from "@/reminders/inactivity";
import { toError } from "@/utils/errors";

/** "denied": the phone doesn't allow notifications for the app (only its settings can change that). */
export type EnableResult = "on" | "off" | "denied";

type ReminderContextValue = {
  supported: boolean;
  enabled: boolean;
  setEnabled: (enabled: boolean) => Promise<EnableResult>;
};

const ReminderContext = createContext<ReminderContextValue>({
  supported: false,
  enabled: false,
  setEnabled: async () => "off",
});

export function useReminder(): ReminderContextValue {
  return use(ReminderContext);
}

/** Pause before the one-time question, so it doesn't land on top of the save's own navigation. */
const OFFER_DELAY_MS = 900;

/**
 * Keeps the inactivity reminder in step with the library: each change the user makes restarts the countdown.
 * The first such change (while the reminder is off and was never offered) asks once whether they want it.
 */
export function ReminderProvider({ children }: { children: ReactNode }) {
  const confirm = useConfirm();
  const toast = useToast();
  const [state, setState] = useState<ReminderState>(loadReminderState);
  // The listener below reads the latest state without re-subscribing.
  const stateRef = useRef(state);

  const update = (next: ReminderState) => {
    stateRef.current = next;
    saveReminderState(next);
    setState(next);
  };

  const setEnabled = async (enabled: boolean): Promise<EnableResult> => {
    if (!remindersSupported) return "off";
    if (!enabled) {
      update({ ...stateRef.current, enabled: false, offered: true });
      await cancelReminder();
      return "off";
    }
    if (!(await requestReminderPermission())) {
      update({ ...stateRef.current, enabled: false, offered: true });
      return "denied";
    }
    update({ ...stateRef.current, enabled: true, offered: true });
    await scheduleReminder();
    return "on";
  };
  /** Asks once whether the user wants the reminder, and switches it on if so. */
  const offer = useEffectEvent(async () => {
    const yes = await confirm({
      title: "Want a little nudge?",
      message: `If nothing changes in your library for ${REMINDER_DAYS} days, the goose can send you one reminder. You can switch it off in Settings.`,
      confirmText: "Remind me",
      cancelText: "No thanks",
      mood: "reading",
    });
    if (!yes) return;
    try {
      const result = await setEnabled(true);
      toast(
        result === "on"
          ? `Reminder on — see you within ${REMINDER_DAYS} days!`
          : "Notifications are off for Ducktionary — allow them in your phone's settings.",
        result === "on" ? "reading" : "confused",
      );
    } catch (error) {
      toast(`Couldn't set the reminder: ${toError(error).message}`, "confused");
    }
  });

  useEffect(() => {
    if (!remindersSupported) return;
    let offerTimer: ReturnType<typeof setTimeout> | undefined;

    const unsubscribe = onLibraryChanged((source) => {
      if (source !== "user") return;
      const current = stateRef.current;
      if (current.enabled) {
        scheduleReminder().catch(() => {}); // Not critical: the next change tries again.
        return;
      }
      if (current.offered) return;
      // Ask only once, whatever the answer.
      update({ ...current, offered: true });
      offerTimer = setTimeout(offer, OFFER_DELAY_MS);
    });

    return () => {
      unsubscribe();
      clearTimeout(offerTimer);
    };
  }, []);

  return (
    <ReminderContext value={{ supported: remindersSupported, enabled: state.enabled, setEnabled }}>
      {children}
    </ReminderContext>
  );
}
