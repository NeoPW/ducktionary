import { StyleSheet, View } from "react-native";

import { AppText } from "@/components/app-text";
import { radii, spacing } from "@/theme/tokens";
import { useTheme } from "@/theme/use-theme";
import type { BookStatus } from "@/types";
import { statusLabel } from "@/utils/book-status";

/**
 * A small pill naming a book's reading status. "Reading" is highlighted; "Not started" and "Finished" are
 * outlined, so a shelf of mostly finished books stays calm.
 */
export function StatusTag({ status }: { status: BookStatus }) {
  const { colors } = useTheme();
  const reading = status === "reading";
  return (
    <View
      style={[
        styles.tag,
        { backgroundColor: reading ? colors.accent : colors.surface, borderColor: reading ? colors.accent : colors.border },
      ]}
    >
      <AppText variant="caption" numberOfLines={1}>
        {statusLabel(status)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    alignSelf: "flex-start",
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
});
