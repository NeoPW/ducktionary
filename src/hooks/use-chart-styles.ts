import { useState } from "react";

import { CHART_STYLES, CHARTS, type ChartKind, type ChartStyle } from "@/stats/charts";
import { SETTING_KEYS } from "@/storage/keys";
import { readSetting, writeSetting } from "@/storage/settings";

type ChosenStyles = Partial<Record<ChartKind, ChartStyle>>;

const isStyle = (value: unknown): value is ChartStyle => CHART_STYLES.includes(value as ChartStyle);

function loadChosen(): ChosenStyles {
  try {
    const stored: unknown = JSON.parse(readSetting(SETTING_KEYS.statsChartStyles) ?? "{}");
    if (typeof stored !== "object" || stored === null) return {};
    const styles = stored as Record<string, unknown>;
    return Object.fromEntries(
      CHARTS.flatMap(({ kind }) => (isStyle(styles[kind]) ? [[kind, styles[kind]]] : [])),
    ) as ChosenStyles;
  } catch {
    return {};
  }
}

function loadStartStyle(): ChartStyle {
  const stored = readSetting(SETTING_KEYS.statsChartStyle);
  return isStyle(stored) ? stored : "bar";
}

/** Bars, line or pie, remembered for each chart on its own. */
export function useChartStyles() {
  const [chosen, setChosen] = useState(loadChosen);
  const [startStyle] = useState(loadStartStyle);

  const setStyle = (kind: ChartKind, style: ChartStyle) => {
    const next = { ...chosen, [kind]: style };
    setChosen(next);
    writeSetting(SETTING_KEYS.statsChartStyles, JSON.stringify(next));
  };

  return { styleOf: (kind: ChartKind) => chosen[kind] ?? startStyle, setStyle };
}
