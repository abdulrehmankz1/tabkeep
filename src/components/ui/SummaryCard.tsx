import { Fragment, ReactNode } from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import {
  borderWidth,
  maxFontScale,
  radius,
  spacing,
  textStyles,
  ThemeColors,
  useTheme,
} from '../../theme';
import { toneColor, TextTone } from './AppText';
import { Tone } from './format';

export const SUMMARY_CARD = {
  padding: spacing.card,
  labelGap: spacing.sm,
  metaGap: spacing.stackGap,
  sectionGap: spacing.md,
  statGap: spacing.xs,
  statInset: spacing.stackGap,
};

const PREFIX_SCALE = 0.5;
const TINT_RULE_OPACITY = 0.3;

export interface SummaryStat {
  key: string;
  label: string;
  value: string;
  tone?: TextTone;
  accessibilityLabel?: string;
}

export interface SummaryCardProps {
  eyebrow: string;
  eyebrowLines?: number;
  leading?: ReactNode;
  trailing?: ReactNode;
  value: string;
  valuePrefix?: string;
  valueAccessibilityLabel?: string;
  tone?: Tone;
  supporting?: string;
  supportingTone?: TextTone;
  supportingLines?: number;
  stats?: SummaryStat[];
  children?: ReactNode;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  layout?: 'stacked' | 'compact';
}

export const COMPACT_SUMMARY = {
  paddingVertical: spacing.md,
  paddingHorizontal: spacing.card,
  badge: 40,
  gap: spacing.stackGap,
  amountSize: 28,
  amountLineHeight: 34,
  amountMinScale: 0.7,
  badgeTintOpacity: 0.14,
};

interface Palette {
  background: string;
  line: string;
  eyebrow: string;
  hero: string;
  prefix: string;
  meta: string;
  tinted: boolean;
}

export function summaryPalette(tone: Tone, colors: ThemeColors): Palette {
  if (tone === 'neutral') {
    return {
      background: colors.bgSurface,
      line: colors.borderSoft,
      eyebrow: colors.textSecondary,
      hero: colors.textPrimary,
      prefix: colors.textSecondary,
      meta: colors.textTertiary,
      tinted: false,
    };
  }
  const ink = tone === 'in' ? colors.moneyIn : colors.moneyOut;
  return {
    background: tone === 'in' ? colors.moneyInSoft : colors.moneyOutSoft,
    line: ink,
    eyebrow: ink,
    hero: ink,
    prefix: ink,
    meta: colors.textSecondary,
    tinted: true,
  };
}

export function SummaryCard({
  eyebrow,
  eyebrowLines,
  leading,
  trailing,
  value,
  valuePrefix,
  valueAccessibilityLabel,
  tone = 'neutral',
  supporting,
  supportingTone = 'secondary',
  supportingLines,
  stats,
  children,
  accessibilityLabel,
  style,
  testID,
  layout = 'stacked',
}: SummaryCardProps) {
  if (layout === 'compact') {
    return (
      <CompactSummaryCard
        eyebrow={eyebrow}
        eyebrowLines={eyebrowLines}
        leading={leading}
        trailing={trailing}
        value={value}
        valuePrefix={valuePrefix}
        valueAccessibilityLabel={valueAccessibilityLabel}
        tone={tone}
        stats={stats}
        accessibilityLabel={accessibilityLabel}
        style={style}
        testID={testID}
      />
    );
  }
  return (
    <StackedSummaryCard
      eyebrow={eyebrow}
      eyebrowLines={eyebrowLines}
      leading={leading}
      trailing={trailing}
      value={value}
      valuePrefix={valuePrefix}
      valueAccessibilityLabel={valueAccessibilityLabel}
      tone={tone}
      supporting={supporting}
      supportingTone={supportingTone}
      supportingLines={supportingLines}
      stats={stats}
      accessibilityLabel={accessibilityLabel}
      style={style}
      testID={testID}
    >
      {children}
    </StackedSummaryCard>
  );
}

function CompactSummaryCard({
  eyebrow,
  eyebrowLines = 2,
  leading,
  trailing,
  value,
  valuePrefix,
  valueAccessibilityLabel,
  tone = 'neutral',
  stats,
  accessibilityLabel,
  style,
  testID,
}: SummaryCardProps) {
  const colors = useTheme();
  const palette = summaryPalette(tone, colors);
  const hasStats = !!stats && stats.length > 0;

  return (
    <View
      testID={testID}
      accessible={accessibilityLabel ? true : undefined}
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.card,
        styles.compactCard,
        { backgroundColor: palette.background, borderColor: palette.line },
        style,
      ]}
    >
      <View style={styles.compactTop}>
        {!!leading && (
          <View testID={testID ? `${testID}-badge` : undefined} style={styles.badge}>
            <View
              style={[
                StyleSheet.absoluteFill,
                styles.badgeTint,
                { backgroundColor: palette.tinted ? palette.line : colors.bgPressed },
              ]}
            />
            {leading}
          </View>
        )}
        <View style={styles.compactText}>
          <Text
            style={[textStyles.bodyStrong, { color: palette.eyebrow }]}
            numberOfLines={eyebrowLines}
            maxFontSizeMultiplier={maxFontScale.body}
          >
            {eyebrow}
          </Text>
          {typeof trailing === 'string' ? (
            <Text
              style={[textStyles.meta, { color: colors.textTertiary }]}
              numberOfLines={1}
              maxFontSizeMultiplier={maxFontScale.meta}
            >
              {trailing}
            </Text>
          ) : (
            trailing
          )}
        </View>
        <Text
          style={[textStyles.heroAmount, styles.compactAmount, { color: palette.hero }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={COMPACT_SUMMARY.amountMinScale}
          maxFontSizeMultiplier={maxFontScale.heroAmount}
          accessibilityLabel={
            valueAccessibilityLabel ?? (valuePrefix ? `${valuePrefix} ${value}` : value)
          }
        >
          {!!valuePrefix && (
            <Text style={[styles.compactPrefix, { color: palette.prefix }]}>
              {`${valuePrefix} `}
            </Text>
          )}
          {value}
        </Text>
      </View>

      {hasStats && (
        <>
          <View
            style={[
              styles.compactDivider,
              { backgroundColor: palette.line },
              palette.tinted && styles.tintRule,
            ]}
          />
          <View style={styles.compactStats}>
            {stats.map((stat, i) => (
              <View
                key={stat.key}
                style={[styles.compactStat, i > 0 && styles.compactStatEnd]}
                accessible
                accessibilityLabel={stat.accessibilityLabel ?? `${stat.label}, ${stat.value}`}
              >
                <Text
                  style={[textStyles.meta, { color: palette.meta }]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={maxFontScale.meta}
                >
                  {stat.label}
                </Text>
                <Text
                  style={[
                    textStyles.numericSmall,
                    styles.compactStatValue,
                    { color: stat.tone ? toneColor(stat.tone, colors) : colors.textPrimary },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                  maxFontSizeMultiplier={maxFontScale.numeric}
                >
                  {stat.value}
                </Text>
              </View>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

function StackedSummaryCard({
  eyebrow,
  eyebrowLines = 1,
  leading,
  trailing,
  value,
  valuePrefix,
  valueAccessibilityLabel,
  tone = 'neutral',
  supporting,
  supportingTone = 'secondary',
  supportingLines,
  stats,
  children,
  accessibilityLabel,
  style,
  testID,
}: SummaryCardProps) {
  const colors = useTheme();
  const palette = summaryPalette(tone, colors);
  const hasStats = !!stats && stats.length > 0;
  const valueIsLast = !supporting && !hasStats && !children;
  const rule = [
    { backgroundColor: palette.line },
    palette.tinted && styles.tintRule,
  ];

  return (
    <View
      testID={testID}
      accessible={accessibilityLabel ? true : undefined}
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.card,
        { backgroundColor: palette.background, borderColor: palette.line },
        style,
      ]}
    >
      <View style={styles.head}>
        {leading}
        <Text
          style={[textStyles.label, styles.eyebrow, { color: palette.eyebrow }]}
          numberOfLines={eyebrowLines}
          maxFontSizeMultiplier={maxFontScale.label}
        >
          {eyebrow}
        </Text>
        {typeof trailing === 'string' ? (
          <Text
            style={[textStyles.meta, styles.trailing, { color: palette.meta }]}
            numberOfLines={1}
            maxFontSizeMultiplier={maxFontScale.meta}
          >
            {trailing}
          </Text>
        ) : (
          trailing
        )}
      </View>

      <Text
        style={[
          textStyles.heroAmount,
          styles.value,
          { color: palette.hero },
          valueIsLast && styles.valueLast,
        ]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        maxFontSizeMultiplier={maxFontScale.heroAmount}
        accessibilityLabel={
          valueAccessibilityLabel ?? (valuePrefix ? `${valuePrefix} ${value}` : value)
        }
      >
        {!!valuePrefix && (
          <Text style={[styles.prefix, { color: palette.prefix }]}>{`${valuePrefix} `}</Text>
        )}
        {value}
      </Text>

      {!!supporting && (
        <Text
          style={[
            textStyles.body,
            styles.supporting,
            { color: toneColor(supportingTone, colors) },
          ]}
          numberOfLines={supportingLines}
          maxFontSizeMultiplier={maxFontScale.body}
        >
          {supporting}
        </Text>
      )}

      {hasStats && (
        <>
          <View style={[styles.divider, rule]} />
          <View style={styles.stats}>
            {stats.map((stat, i) => (
              <Fragment key={stat.key}>
                {i > 0 && <View style={[styles.statRule, rule]} />}
                <View
                  style={[
                    styles.stat,
                    i > 0 && styles.statAfter,
                    i < stats.length - 1 && styles.statBefore,
                  ]}
                  accessible
                  accessibilityLabel={stat.accessibilityLabel ?? `${stat.label}, ${stat.value}`}
                >
                  <Text
                    style={[textStyles.meta, { color: palette.meta }]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={maxFontScale.meta}
                  >
                    {stat.label}
                  </Text>
                  <Text
                    style={[
                      textStyles.numeric,
                      { color: stat.tone ? toneColor(stat.tone, colors) : colors.textPrimary },
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.7}
                    maxFontSizeMultiplier={maxFontScale.numeric}
                  >
                    {stat.value}
                  </Text>
                </View>
              </Fragment>
            ))}
          </View>
        </>
      )}

      {!!children && <View style={styles.extra}>{children}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: SUMMARY_CARD.padding,
    borderRadius: radius.card,
    borderWidth: borderWidth.hairline,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: SUMMARY_CARD.labelGap },
  eyebrow: { flex: 1, minWidth: 0 },
  trailing: { flexShrink: 0, maxWidth: '50%', textAlign: 'right' },
  value: { marginTop: SUMMARY_CARD.labelGap },
  valueLast: { marginBottom: -spacing.xs },
  prefix: { fontSize: textStyles.heroAmount.fontSize * PREFIX_SCALE },
  supporting: { marginTop: SUMMARY_CARD.metaGap },
  divider: { height: borderWidth.hairline, marginTop: SUMMARY_CARD.sectionGap },
  tintRule: { opacity: TINT_RULE_OPACITY },
  stats: { flexDirection: 'row', alignItems: 'stretch', marginTop: SUMMARY_CARD.sectionGap },
  stat: { flex: 1, flexBasis: 0, minWidth: 0, gap: SUMMARY_CARD.statGap },
  statAfter: { paddingLeft: SUMMARY_CARD.statInset },
  statBefore: { paddingRight: SUMMARY_CARD.statInset },
  statRule: { width: borderWidth.hairline },
  extra: { marginTop: SUMMARY_CARD.sectionGap },
  compactCard: {
    paddingVertical: COMPACT_SUMMARY.paddingVertical,
    paddingHorizontal: COMPACT_SUMMARY.paddingHorizontal,
  },
  compactTop: { flexDirection: 'row', alignItems: 'center', gap: COMPACT_SUMMARY.gap },
  badge: {
    width: COMPACT_SUMMARY.badge,
    height: COMPACT_SUMMARY.badge,
    borderRadius: COMPACT_SUMMARY.badge / 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  badgeTint: { opacity: COMPACT_SUMMARY.badgeTintOpacity },
  compactText: { flex: 1, minWidth: 0, gap: spacing.xs / 2 },
  compactAmount: {
    flexShrink: 0,
    maxWidth: '55%',
    textAlign: 'right',
    fontSize: COMPACT_SUMMARY.amountSize,
    lineHeight: COMPACT_SUMMARY.amountLineHeight,
  },
  compactPrefix: { fontSize: COMPACT_SUMMARY.amountSize * PREFIX_SCALE },
  compactDivider: { height: borderWidth.hairline, marginTop: COMPACT_SUMMARY.gap },
  compactStats: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: COMPACT_SUMMARY.gap,
    gap: COMPACT_SUMMARY.gap,
  },
  compactStat: {
    flex: 1,
    flexBasis: 0,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
  },
  compactStatEnd: { justifyContent: 'flex-end' },
  compactStatValue: { flexShrink: 1, minWidth: 0 },
});

export { styles as summaryCardStyles };
