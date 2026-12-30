import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { TextField } from "@/components/form/text-field";
import { Mascot } from "@/components/mascot";
import { Screen } from "@/components/screen";
import { useToast } from "@/components/toast";
import { useBackup } from "@/sync/backup-provider";
import { friendlyError } from "@/sync/cloud";
import { spacing } from "@/theme/tokens";

/** Sign in to the backup server with an access code. */
export default function AccountScreen() {
  const backup = useBackup();
  const toast = useToast();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (backup.busy || !code.trim()) return;
    setError(null);
    try {
      await backup.signIn(code);
      toast("Signed in — your library is backed up from now on.", "celebrating");
      router.back();
    } catch (e) {
      setError(friendlyError(e));
    }
  };

  return (
    <Screen>
      <View style={styles.hero}>
        <Mascot mood="scanning" size={88} />
        <AppText color="muted" style={styles.flex}>
          Sign in to back up your library automatically and restore it on a new phone.
        </AppText>
      </View>
      <TextField
        label="Access code"
        value={code}
        onChangeText={setCode}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="current-password"
        textContentType="password"
        onSubmitEditing={submit}
        error={error}
      />
      <Button
        title={backup.busy ? "Signing in…" : "Sign in"}
        onPress={submit}
        disabled={backup.busy || !code.trim()}
      />
      <AppText variant="caption" color="muted">
        There is no sign-up: whoever runs this app&apos;s backup server gives out the access codes. Ask them for yours.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  flex: { flex: 1 },
});
