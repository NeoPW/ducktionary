import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, StyleSheet, Switch, View } from "react-native";

import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { useGoose } from "@/components/goose/goose-visits";
import { Mascot } from "@/components/mascot";
import { Screen } from "@/components/screen";
import { SegmentedControl } from "@/components/segmented-control";
import { BackupSection } from "@/components/settings/backup-section";
import { useToast } from "@/components/toast";
import { REMINDER_DAYS, scheduleReminder } from "@/reminders/inactivity";
import { useReminder } from "@/reminders/reminder-provider";
import { BACKGROUND_STRENGTHS, useBackground } from "@/theme/background";
import type { ColorScheme } from "@/theme/schemes";
import { radii, spacing } from "@/theme/tokens";
import { useTheme, type ThemePreference } from "@/theme/use-theme";
import { toError } from "@/utils/errors";

const MODES: readonly { value: ThemePreference; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export default function SettingsScreen() {
  const { colors, preference, setPreference, schemes, activeSchemeId, selectScheme, duplicateScheme } = useTheme();
  const goose = useGoose();

  const customise = (id: string) => {
    const copyId = duplicateScheme(id);
    router.push({ pathname: "/settings/scheme/[id]", params: { id: copyId } });
  };

  return (
    <Screen>
      <View style={styles.section}>
        <AppText variant="heading">Appearance</AppText>
        <SegmentedControl options={MODES} value={preference} onChange={setPreference} />
        <AppText variant="caption" color="muted">
          System follows your phone&apos;s light or dark setting.
        </AppText>
      </View>

      <View style={styles.section}>
        <AppText variant="heading">Colour scheme</AppText>
        {schemes.map((scheme) => (
          <SchemeRow
            key={scheme.id}
            scheme={scheme}
            selected={scheme.id === activeSchemeId}
            onSelect={() => selectScheme(scheme.id)}
            onEdit={() =>
              scheme.builtIn
                ? customise(scheme.id)
                : router.push({ pathname: "/settings/scheme/[id]", params: { id: scheme.id } })
            }
          />
        ))}
        <AppText variant="caption" color="muted">
          Built-in schemes stay as they are — “Customise” makes your own copy to edit.
        </AppText>
      </View>

      <BackgroundSection />

      <ReminderSection />

      <View style={styles.section}>
        <AppText variant="heading">Goose</AppText>
        <Card style={styles.gooseCard}>
          <Mascot mood="confused" size={64} />
          <View style={styles.flex}>
            <AppText variant="label">Surprise goose visits</AppText>
            <AppText variant="caption" color="muted">
              Every few minutes a goose or duckling may pop up or waddle by. Poke it and it runs.
            </AppText>
          </View>
          <Switch
            value={goose.enabled}
            onValueChange={goose.setEnabled}
            accessibilityLabel="Surprise goose visits"
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor={colors.surface}
          />
        </Card>
        <Button title="Choose visitors" variant="secondary" onPress={() => router.push("/settings/visitors")} />
        <Button title="Summon the goose" variant="secondary" disabled={!goose.canVisit} onPress={() => goose.summon()} />
        {!goose.canVisit && (
          <AppText variant="caption" color="muted">
            Every visitor is switched off — choose who may visit above.
          </AppText>
        )}
      </View>

      <BackupSection />
    </Screen>
  );
}

/** The one-off nudge after REMINDER_DAYS without changes to the library. */
function ReminderSection() {
  const { colors } = useTheme();
  const reminder = useReminder();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);

  if (!reminder.supported) return null;

  const toggle = async (on: boolean) => {
    setBusy(true);
    try {
      const result = await reminder.setEnabled(on);
      setDenied(result === "denied");
      if (result === "on") toast(`Reminder on — see you within ${REMINDER_DAYS} days!`, "reading");
    } catch (error) {
      toast(`Couldn't change the reminder: ${toError(error).message}`, "confused");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.section}>
      <AppText variant="heading">Reminder</AppText>
      <Card style={styles.gooseCard}>
        <View style={styles.flex}>
          <AppText variant="label">Nudge me after {REMINDER_DAYS} quiet days</AppText>
          <AppText variant="caption" color="muted">
            One notification when you haven&apos;t added, changed or removed a book for {REMINDER_DAYS} days. Just
            opening the app doesn&apos;t count.
          </AppText>
        </View>
        <Switch
          value={reminder.enabled}
          disabled={busy}
          onValueChange={toggle}
          accessibilityLabel={`Reminder after ${REMINDER_DAYS} quiet days`}
          trackColor={{ true: colors.primary, false: colors.border }}
          thumbColor={colors.surface}
        />
      </Card>
      {denied && (
        <>
          <AppText variant="caption" color="danger">
            Notifications are switched off for Ducktionary on this phone.
          </AppText>
          <Button title="Open phone settings" variant="secondary" onPress={() => Linking.openSettings()} />
        </>
      )}
      {__DEV__ && reminder.enabled && (
        <Button
          title="Send the reminder in 10 s (dev)"
          variant="ghost"
          onPress={async () => {
            // The real countdown, shifted so it ends 10 seconds from now. Leave the app to see it.
            await scheduleReminder(Date.now() - REMINDER_DAYS * 86_400_000 + 10_000);
            toast("Reminder in 10 seconds — leave the app to see it.");
          }}
        />
      )}
    </View>
  );
}

/** A photo behind every screen, and how much of it shows through. */
function BackgroundSection() {
  const { colors } = useTheme();
  const background = useBackground();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const choose = async () => {
    setBusy(true);
    try {
      if (await background.choose()) toast("New background — honk!");
    } catch (error) {
      toast(`Couldn't use that picture: ${toError(error).message}`, "confused");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.section}>
      <AppText variant="heading">Background picture</AppText>
      {background.uri ? (
        <>
          <Card style={styles.pictureCard}>
            <Image
              source={background.uri}
              style={[styles.thumbnail, { borderColor: colors.border }]}
              contentFit="cover"
              accessibilityLabel="Your background picture"
            />
            <View style={styles.pictureActions}>
              <Button title="Change" variant="secondary" disabled={busy} onPress={choose} />
              <Button title="Remove" variant="ghost" disabled={busy} onPress={background.remove} />
            </View>
          </Card>
          <SegmentedControl options={BACKGROUND_STRENGTHS} value={background.strength} onChange={background.setStrength} />
          <AppText variant="caption" color="muted">
            How much of the picture shows through. Cards stay solid, so everything stays readable.
          </AppText>
        </>
      ) : (
        <>
          <Button title={busy ? "Preparing…" : "Choose picture"} variant="secondary" disabled={busy} onPress={choose} />
          <AppText variant="caption" color="muted">
            A photo from your phone behind every screen. It stays on this phone and isn&apos;t part of backups.
          </AppText>
        </>
      )}
    </View>
  );
}

function SchemeRow({
  scheme,
  selected,
  onSelect,
  onEdit,
}: {
  scheme: ColorScheme;
  selected: boolean;
  onSelect: () => void;
  onEdit: () => void;
}) {
  const { colors, isDark } = useTheme();
  const base = isDark ? scheme.dark : scheme.light;
  const swatches = [base.background, base.surface, base.primary, base.accent, base.secondary];

  return (
    <View
      style={[
        styles.row,
        { backgroundColor: colors.surface, borderColor: selected ? colors.primary : colors.border },
        selected && styles.rowSelected,
      ]}
    >
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ checked: selected }}
        accessibilityLabel={scheme.name}
        onPress={onSelect}
        style={styles.select}
      >
        <View style={styles.swatches}>
          {swatches.map((color, i) => (
            <View key={i} style={[styles.swatch, { backgroundColor: color, borderColor: colors.border }]} />
          ))}
        </View>
        <View style={styles.flex}>
          <AppText variant="label" numberOfLines={1}>
            {scheme.name}
          </AppText>
          <AppText variant="caption" color="muted">
            {scheme.builtIn ? "Built in" : "Your scheme"}
            {selected ? " · in use" : ""}
          </AppText>
        </View>
        {selected && (
          <AppText variant="label" color="primary">
            ✓
          </AppText>
        )}
      </Pressable>
      <View style={styles.edit}>
        <Button title={scheme.builtIn ? "Customise" : "Edit"} variant="ghost" onPress={onEdit} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  gooseCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
  },
  flex: { flex: 1 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radii.card,
    borderWidth: 1,
    paddingLeft: spacing.md,
  },
  rowSelected: { borderWidth: 2 },
  select: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md },
  swatches: { flexDirection: "row" },
  swatch: { width: 18, height: 30, borderWidth: StyleSheet.hairlineWidth, marginRight: -4, borderRadius: 4 },
  edit: { minWidth: 110 },
  pictureCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md },
  thumbnail: { width: 72, height: 128, borderRadius: radii.cover, borderWidth: StyleSheet.hairlineWidth },
  pictureActions: { flex: 1, gap: spacing.sm },
});
