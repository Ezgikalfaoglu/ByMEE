import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components';
import { colors, fonts } from '@/theme';
import type { CompareView } from '../lib/compare';

type Props = { view: Pick<CompareView, 'columns' | 'rows'>; bestA11y: (name: string) => string };

const LABEL_WIDTH = 94;
const COLUMN_WIDTH = 80;
/** Up to three options fit the card side by side; more scroll sideways. */
const MAX_FIXED = 3;

/**
 * The side-by-side table of 25 (Figma "Kart" in frame 25): one column per option, the best match
 * highlighted, values that break a rule (over budget, a missing wish) in red.
 * Each row is one accessibility element that reads the label and every value.
 */
export function ComparisonTable({ view, bestA11y }: Props) {
  const { columns, rows } = view;
  const wide = columns.length > MAX_FIXED;
  const col = wide ? { width: COLUMN_WIDTH } : styles.flexCol;

  const table = (
    <View style={wide ? { width: LABEL_WIDTH + COLUMN_WIDTH * columns.length } : undefined}>
      <View style={styles.row} accessibilityRole="header">
        <View style={styles.label} />
        {columns.map((c) => (
          <View
            key={c.id}
            style={[styles.cell, col, c.best && styles.bestCell, c.best && styles.bestTop]}
            accessibilityLabel={c.best ? bestA11y(c.short) : c.short}
          >
            <AppText style={styles.head} numberOfLines={1}>
              {c.short}
            </AppText>
          </View>
        ))}
      </View>
      {rows.map((row, r) => {
        const last = r === rows.length - 1;
        return (
          <View key={row.field} style={styles.row} accessible accessibilityLabel={row.a11y}>
            <View style={[styles.label, styles.divider]}>
              <AppText style={styles.labelText} color={colors.muted} numberOfLines={2}>
                {row.label}
              </AppText>
            </View>
            {row.cells.map((cell, i) => {
              const best = columns[i].best;
              return (
                <View
                  key={columns[i].id}
                  style={[styles.cell, col, best ? styles.bestCell : styles.divider, best && last && styles.bestBottom]}
                >
                  <AppText style={styles.value} color={cell.bad ? colors.danger : colors.ink} numberOfLines={1}>
                    {cell.text}
                  </AppText>
                </View>
              );
            })}
          </View>
        );
      })}
    </View>
  );

  return (
    <View style={styles.card}>
      {wide ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {table}
        </ScrollView>
      ) : (
        table
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 12, paddingTop: 6, paddingBottom: 6 },
  row: { flexDirection: 'row', minHeight: 44 },
  label: { width: LABEL_WIDTH, justifyContent: 'center', paddingLeft: 6 },
  flexCol: { flex: 1 },
  cell: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth * 2, borderBottomColor: colors.line },
  bestCell: { backgroundColor: colors.primarySoft },
  bestTop: { borderTopLeftRadius: 14, borderTopRightRadius: 14 },
  bestBottom: { borderBottomLeftRadius: 14, borderBottomRightRadius: 14 },
  head: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink },
  labelText: { fontFamily: fonts.regular, fontSize: 13 },
  value: { fontFamily: fonts.semibold, fontSize: 15 },
});
