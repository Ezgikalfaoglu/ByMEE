/**
 * A small map drawn in the app's own colours: where you start, a pin for each
 * found option and, for the chosen one, the way there coloured by traffic
 * (green light, orange some, red heavy). Demo data only, no map service and
 * no tiles from other sites, so it looks the same on web, iOS and Android.
 */
import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { AppText } from '@/components';
import { colors, fonts, spacing } from '@/theme';
import type { Id } from '@/types/common';
import type { FoundOption, MapPoint, PlanMap, Traffic } from '../data/plan.mock';
import { Pulse } from './Motion';

export const TRAFFIC_COLOR: Record<Traffic, string> = {
  light: colors.success,
  moderate: colors.warn,
  heavy: colors.danger,
};

export type MapTexts = {
  you: string;
  demo: string;
  traffic: Record<Traffic, string>;
};

/** Faint streets so the drawing reads as a map. Same for every area. */
const STREETS: [MapPoint, MapPoint][] = [
  [
    { x: 0, y: 25 },
    { x: 100, y: 30 },
  ],
  [
    { x: 0, y: 58 },
    { x: 100, y: 50 },
  ],
  [
    { x: 30, y: 0 },
    { x: 38, y: 100 },
  ],
  [
    { x: 64, y: 0 },
    { x: 58, y: 100 },
  ],
  [
    { x: 10, y: 80 },
    { x: 90, y: 70 },
  ],
];

export function PlaceMap({
  map,
  options,
  selectedId,
  onSelect,
  texts,
  height = 190,
  testID = 'place-map',
}: {
  map: PlanMap;
  options: FoundOption[];
  /** The option whose way there is drawn. */
  selectedId?: Id;
  onSelect?: (option: FoundOption) => void;
  texts: MapTexts;
  height?: number;
  testID?: string;
}) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  const px = (p: MapPoint) => ({ x: (p.x / 100) * size.w, y: (p.y / 100) * size.h });
  const placed = options.filter((o) => o.place);
  const selected = placed.find((o) => o.id === selectedId);

  return (
    <View style={[styles.map, { height }]} onLayout={onLayout} testID={testID}>
      {(map.water ?? []).map((w, i) => (
        <View key={`water-${i}`} style={[styles.water, { left: `${w.x}%`, top: `${w.y}%`, width: `${w.w}%`, height: `${w.h}%` }]} />
      ))}
      {size.w > 0 ? STREETS.map(([a, b], i) => <Segment key={`street-${i}`} from={px(a)} to={px(b)} color={colors.surface} thickness={5} />) : null}
      {size.w > 0 && selected?.place
        ? [map.you, ...selected.place.route.slice(1)].map((point, i, all) =>
            i === 0 ? null : (
              <Segment
                key={`route-${i}`}
                from={px(all[i - 1])}
                to={px(point)}
                color={TRAFFIC_COLOR[selected.place!.route[i]?.traffic ?? 'light']}
                thickness={5}
                testID={`route-${selected.place!.route[i]?.traffic ?? 'light'}`}
              />
            ),
          )
        : null}

      <View
        style={[styles.youWrap, { left: `${map.you.x}%`, top: `${map.you.y}%` }]}
        accessible
        accessibilityLabel={`${texts.you}: ${map.from}`}
        testID="map-you"
      >
        <Pulse style={styles.youHalo} />
        <View style={styles.youDot} />
      </View>

      {placed.map((option) => {
        const isSelected = option.id === selectedId;
        const at = option.place!.at;
        return (
          <Pressable
            key={option.id}
            onPress={onSelect ? () => onSelect(option) : undefined}
            disabled={!onSelect}
            accessibilityRole={onSelect ? 'button' : undefined}
            accessibilityLabel={`${option.name}, ${option.place!.distance}`}
            hitSlop={10}
            style={[styles.pinWrap, { left: `${at.x}%`, top: `${at.y}%` }]}
            testID={`pin-${option.id}`}
          >
            <View style={[styles.pin, option.best && styles.pinBest, isSelected && styles.pinSelected]}>
              <Feather name={option.best ? 'star' : 'map-pin'} size={isSelected ? 14 : 12} color={colors.surface} />
            </View>
            {isSelected ? (
              <View style={styles.pinLabel}>
                <AppText style={styles.pinText} numberOfLines={1}>
                  {option.name}
                </AppText>
              </View>
            ) : null}
          </Pressable>
        );
      })}

      <View style={styles.badge}>
        <Feather name="map" size={11} color={colors.muted} />
        <AppText muted style={styles.badgeText} numberOfLines={1}>
          {map.area} · {texts.demo}
        </AppText>
      </View>
    </View>
  );
}

/** A straight stretch between two points: a thin rotated bar. */
function Segment({
  from,
  to,
  color,
  thickness,
  testID,
}: {
  from: { x: number; y: number };
  to: { x: number; y: number };
  color: string;
  thickness: number;
  testID?: string;
}) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.sqrt(dx * dx + dy * dy);
  const angle = Math.atan2(dy, dx);
  return (
    <View
      pointerEvents="none"
      testID={testID}
      style={{
        position: 'absolute',
        left: (from.x + to.x) / 2 - length / 2,
        top: (from.y + to.y) / 2 - thickness / 2,
        width: length,
        height: thickness,
        borderRadius: thickness,
        backgroundColor: color,
        transform: [{ rotate: `${angle}rad` }],
      }}
    />
  );
}

/** Green, orange and red with their words, under the map. */
export function TrafficLegend({ texts }: { texts: MapTexts }) {
  return (
    <View style={styles.legend} testID="traffic-legend">
      {(['light', 'moderate', 'heavy'] as Traffic[]).map((t) => (
        <View key={t} style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: TRAFFIC_COLOR[t] }]} />
          <AppText muted style={styles.legendText}>
            {texts.traffic[t]}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const PIN = 26;

const styles = StyleSheet.create({
  map: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 22,
    backgroundColor: colors.primarySoft,
  },
  water: { position: 'absolute', backgroundColor: colors.infoSoft },
  youWrap: { position: 'absolute', width: 28, height: 28, marginLeft: -14, marginTop: -14, alignItems: 'center', justifyContent: 'center' },
  youHalo: { position: 'absolute', width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(61,123,250,0.25)' },
  youDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: colors.blue, borderWidth: 3, borderColor: colors.surface },
  pinWrap: { position: 'absolute', marginLeft: -PIN / 2, marginTop: -PIN / 2, alignItems: 'center' },
  pin: {
    width: PIN,
    height: PIN,
    borderRadius: PIN / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.violet,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  pinBest: { backgroundColor: colors.nightSoft },
  pinSelected: { transform: [{ scale: 1.2 }] },
  pinLabel: {
    marginTop: 4,
    maxWidth: 130,
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  pinText: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 15, color: colors.ink },
  badge: {
    position: 'absolute',
    right: spacing.sm,
    bottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: { fontFamily: fonts.medium, fontSize: 10, lineHeight: 14 },
  legend: { flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 10, height: 4, borderRadius: 2 },
  legendText: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 15 },
});
