import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Circle, Line, Path, Text as SvgText } from "react-native-svg";

import { AppText } from "@/components/app-text";
import type { Bar } from "@/stats/charts";
import { niceTicks } from "@/stats/ticks";
import { fonts, spacing } from "@/theme/tokens";
import { useTheme } from "@/theme/use-theme";
import { formatCount, type Unit } from "@/utils/format";
import { textWidth } from "@/utils/text-width";

const PLOT_HEIGHT = 150;
const TOP_PAD = 20; // room for the value label above the tallest bar
const AXIS_WIDTH = 32;
const LABEL_HEIGHT = 20;
const MAX_BAR_WIDTH = 24;
const LABEL_SIZE = 10;
const VALUE_SIZE = 11;
const LABEL_MARGIN = 3; // clear space between neighbouring labels
const MIN_UPRIGHT_SLOT = 9; // the narrowest column that still has room for sideways text

type CartesianChartProps = {
  bars: Bar[];
  variant: "bar" | "line";
  unit: Unit;
  accessibilityLabel: string;
  /** Compact value for ticks and the peak label (default: 4.4k). */
  formatShort?: (value: number) => string;
  /** Exact value for the detail line; when given, the unit words are left out (e.g. "12,99 €"). */
  formatFull?: (value: number) => string;
  /** Opens the books behind the selected column ("Show these books" under the chart). */
  onOpen?: (bar: Bar) => void;
};

/**
 * Single-series column or line chart on one shared axis. Every column/point has its name, every
 * column its value; both turn sideways when they don't fit next to each other. Values on a crowded
 * line would run into it, so there only the peak is labelled. Tapping a column/point highlights it
 * and names it underneath, so values never depend on hover.
 */
export function CartesianChart({
  bars,
  variant,
  unit,
  accessibilityLabel,
  formatShort = formatCount,
  formatFull,
  onOpen,
}: CartesianChartProps) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const max = Math.max(0, ...bars.map((b) => b.value));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1];
  const peak = max > 0 ? bars.findIndex((b) => b.value === max) : -1;
  const selected = bars.findIndex((b) => b.key === selectedKey);
  const active = selected >= 0 ? selected : peak;

  const plotWidth = Math.max(0, width - AXIS_WIDTH);
  const slot = bars.length ? plotWidth / bars.length : 0;
  const barWidth = Math.max(2, Math.min(MAX_BAR_WIDTH, slot * 0.7, slot - 2));

  const nameWidth = Math.max(0, ...bars.map((bar) => textWidth(bar.label, LABEL_SIZE)));
  const namesTurned = nameWidth + LABEL_MARGIN > slot;
  const nameHeight = namesTurned ? nameWidth + 12 : LABEL_HEIGHT;
  // Only with dozens of columns is there no room for every name, even sideways.
  const labelEvery = namesTurned ? Math.max(1, Math.ceil(MIN_UPRIGHT_SLOT / Math.max(slot, 1))) : 1;

  const valueWidth = Math.max(0, ...bars.map((bar) => textWidth(formatShort(bar.value), VALUE_SIZE)));
  const valuesFit = valueWidth + LABEL_MARGIN <= slot;
  const valuesTurned = variant === "bar" && !valuesFit && slot >= MIN_UPRIGHT_SLOT;
  const showAllValues = valuesFit || valuesTurned;

  const topPad = valuesTurned ? valueWidth + 10 : TOP_PAD;
  const baseline = topPad + PLOT_HEIGHT;
  const y = (value: number) => baseline - (value / top) * PLOT_HEIGHT;
  const cx = (i: number) => AXIS_WIDTH + i * slot + slot / 2;
  const points = bars.map((bar, i) => ({ x: cx(i), y: y(bar.value) }));
  // Markers on every point only while they stay uncluttered; otherwise just the active one.
  const allMarkers = bars.length <= 12;

  const activeBar = active >= 0 ? bars[active] : null;

  return (
    <View>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="image"
        accessibilityLabel={accessibilityLabel}
      >
        {width > 0 && (
          <Svg width={width} height={baseline + nameHeight}>
            {ticks.map((tick) => (
              <Line
                key={`grid-${tick}`}
                x1={AXIS_WIDTH}
                x2={width}
                y1={y(tick)}
                y2={y(tick)}
                stroke={colors.border}
                strokeWidth={StyleSheet.hairlineWidth}
              />
            ))}
            {ticks.map((tick) => (
              <SvgText
                key={`tick-${tick}`}
                x={AXIS_WIDTH - 6}
                y={y(tick) + 4}
                fontSize={10}
                fontFamily={fonts.sans}
                fill={colors.muted}
                textAnchor="end"
              >
                {formatShort(tick)}
              </SvgText>
            ))}

            {variant === "bar" &&
              bars.map((bar, i) => {
                if (bar.value <= 0) return null;
                const x = AXIS_WIDTH + i * slot + (slot - barWidth) / 2;
                return <Path key={bar.key} d={columnPath(x, y(bar.value), barWidth, baseline)} fill={colors.chart} />;
              })}

            {variant === "line" && points.length > 0 && (
              <>
                <Path d={areaPath(points, baseline)} fill={colors.chart} fillOpacity={0.1} />
                <Path
                  d={linePath(points)}
                  stroke={colors.chart}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  fill="none"
                />
                {points.map((p, i) =>
                  allMarkers || i === active ? (
                    <Circle
                      key={`dot-${bars[i].key}`}
                      cx={p.x}
                      cy={p.y}
                      r={i === active ? 5 : 4}
                      fill={colors.chart}
                      stroke={colors.surface}
                      strokeWidth={2}
                    />
                  ) : null,
                )}
              </>
            )}

            {bars.map((bar, i) =>
              (showAllValues || i === active) && (bar.value > 0 || variant === "line") ? (
                <SvgText
                  key={`value-${bar.key}`}
                  {...(valuesTurned
                    ? sideways(cx(i), y(bar.value) - 6, VALUE_SIZE, "start")
                    : { x: cx(i), y: y(bar.value) - (variant === "line" ? 10 : 6), textAnchor: "middle" })}
                  fontSize={VALUE_SIZE}
                  fontFamily={i === active ? fonts.sansBold : fonts.sans}
                  fill={colors.text}
                >
                  {formatShort(bar.value)}
                </SvgText>
              ) : null,
            )}

            {bars.map((bar, i) =>
              i % labelEvery === 0 || i === active ? (
                <SvgText
                  key={`label-${bar.key}`}
                  {...(namesTurned
                    ? sideways(cx(i), baseline + 6, LABEL_SIZE, "end")
                    : { x: cx(i), y: baseline + 14, textAnchor: "middle" })}
                  fontSize={LABEL_SIZE}
                  fontFamily={i === active ? fonts.sansBold : fonts.sans}
                  fill={i === active ? colors.text : colors.muted}
                >
                  {bar.label}
                </SvgText>
              ) : null,
            )}
          </Svg>
        )}

        {/* Tap targets: the full column slot, much bigger than the bar itself. */}
        <View style={[StyleSheet.absoluteFill, styles.hitRow, { left: AXIS_WIDTH }]}>
          {bars.map((bar) => (
            <Pressable
              key={bar.key}
              style={styles.hit}
              accessibilityLabel={`${bar.label}: ${
                formatFull ? formatFull(bar.value) : `${bar.value} ${bar.value === 1 ? unit.one : unit.many}`
              }`}
              onPress={() => setSelectedKey(bar.key)}
            />
          ))}
        </View>
      </View>

      <AppText variant="caption" color="muted" style={styles.detail}>
        {activeBar
          ? `${activeBar.label}: ${
              formatFull
                ? formatFull(activeBar.value)
                : `${activeBar.value.toLocaleString()} ${activeBar.value === 1 ? unit.one : unit.many}`
            }`
          : "Nothing to show yet."}
        {activeBar && selected < 0 ? ` (highest) · tap a ${variant === "bar" ? "column" : "point"} for others` : ""}
      </AppText>
      {onOpen && activeBar?.filter && activeBar.value > 0 && (
        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => onOpen(activeBar)} style={styles.open}>
          <AppText variant="label" color="primary">
            Show these books ›
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

/** Text reading upwards, centred on `x`: it starts at `y` ("start") or ends there ("end"). */
function sideways(x: number, y: number, fontSize: number, textAnchor: "start" | "end") {
  const middle = x + fontSize * 0.35; // half a capital's height
  return { x: middle, y, textAnchor, transform: `rotate(-90 ${middle} ${y})` };
}

type Point = { x: number; y: number };

function linePath(points: Point[]) {
  return points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
}

function areaPath(points: Point[], baseline: number) {
  const first = points[0];
  const last = points[points.length - 1];
  return `${linePath(points)} L${last.x},${baseline} L${first.x},${baseline} Z`;
}

/** Column with 4px rounded data-end and a square baseline. */
function columnPath(x: number, top: number, width: number, baseline: number) {
  const r = Math.min(4, width / 2, baseline - top);
  return [
    `M${x},${baseline}`,
    `V${top + r}`,
    `Q${x},${top} ${x + r},${top}`,
    `H${x + width - r}`,
    `Q${x + width},${top} ${x + width},${top + r}`,
    `V${baseline}`,
    "Z",
  ].join(" ");
}

const styles = StyleSheet.create({
  hitRow: { flexDirection: "row", bottom: 0 },
  hit: { flex: 1 },
  detail: { marginTop: spacing.xs },
  open: { marginTop: spacing.xs, alignSelf: "flex-start" },
});
