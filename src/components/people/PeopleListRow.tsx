import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useT } from '../../i18n';
import { haptics } from '../../lib/haptics';
import { formatAmount } from '../../lib/money';
import type { ShareInfo } from '../../lib/shareLink';
import { fontFamily, maxFontScale, spacing, textStyles, useTheme } from '../../theme';
import { Avatar } from '../Avatar';
import { rowExiting } from '../motion/peopleMotion';
import { RevealView } from '../motion/RevealView';
import { AmountText } from '../ui/AmountText';
import { toneForBalance } from '../ui/format';
import { balanceWordKey } from '../ui/PersonRow';
import { RoundAction, RowDivider } from './kit';
import { badgeKind, ViewingBadge } from './ViewingBadge';

export const PEOPLE_AVATAR = 40;

export interface PeopleListRowProps {
  index: number;
  name: string;
  balance: number;
  lastActivity?: string | null;
  meta?: string;
  liveShare?: ShareInfo;
  first?: boolean;
  entrance?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  onRemind?: () => void;
}

export function PeopleListRow({
  index,
  name,
  balance,
  lastActivity,
  meta: customMeta,
  liveShare,
  first,
  entrance = false,
  onPress,
  onLongPress,
  onRemind,
}: PeopleListRowProps) {
  const t = useT();
  const reduceMotion = useReducedMotion();
  const colors = useTheme();
  const [pressed, setPressed] = useState(false);
  const tone = toneForBalance(balance);
  const settled = tone === 'neutral';
  const showRemind = balance > 0 && !!onRemind;
  const live = badgeKind(liveShare) !== 'none';
  const activityMeta = lastActivity
    ? t('common.person.lastEntry', { when: lastActivity.replace(/ /g, '\u00A0') })
    : t('common.person.noEntries');
  const meta = customMeta ?? activityMeta;
  const toneTint =
    tone === 'in' ? colors.moneyIn : tone === 'out' ? colors.moneyOut : colors.textTertiary;
  const balanceA11y = settled
    ? t('common.person.a11ySettled', { name })
    : t(balance > 0 ? 'common.person.a11yOwesYou' : 'common.person.a11yYouOwe', {
        name,
        amount: formatAmount(Math.abs(balance)),
      });
  const a11y = customMeta ? `${balanceA11y}. ${customMeta}` : balanceA11y;

  return (
    <Animated.View exiting={rowExiting(reduceMotion)}>
      <RevealView index={entrance ? index : 0}>
      <RowDivider first={first} />
      <View
        style={[
          styles.wrap,
          showRemind && styles.wrapRemind,
          pressed && { backgroundColor: colors.bgPressed },
        ]}
      >
        <Pressable
          onPressIn={() => setPressed(true)}
          onPressOut={() => setPressed(false)}
          onPress={() => {
            haptics.tap();
            onPress();
          }}
          onLongPress={
            onLongPress
              ? () => {
                  haptics.select();
                  onLongPress();
                }
              : undefined
          }
          accessibilityRole="button"
          accessibilityLabel={a11y}
          style={[styles.row, showRemind && styles.rowRemind]}
        >
          <Avatar name={name} photo={null} size={PEOPLE_AVATAR} />
          <View style={styles.body}>
            <Text
              style={[
                textStyles.subtitle,
                { color: settled ? colors.textSecondary : colors.textPrimary },
              ]}
              maxFontSizeMultiplier={maxFontScale.subtitle}
              numberOfLines={1}
            >
              {name}
            </Text>
            {live ? (
              <ViewingBadge share={liveShare} name={name} compact />
            ) : (
              <Text
                style={[textStyles.meta, { color: colors.textTertiary }]}
                maxFontSizeMultiplier={maxFontScale.meta}
                numberOfLines={customMeta ? undefined : 2}
              >
                {meta}
              </Text>
            )}
          </View>
          <View style={styles.amountCol}>
            {!settled && (
              <AmountText
                amount={balance}
                tone={tone}
                sign
                role="numeric"
                accessibilityLabel=""
                textStyle={styles.amount}
              />
            )}
            <Text
              style={[textStyles.stamp, styles.word, { color: toneTint }]}
              maxFontSizeMultiplier={maxFontScale.meta}
            >
              {t(balanceWordKey(balance))}
            </Text>
          </View>
        </Pressable>
        {showRemind && (
          <View style={styles.remind}>
            <RoundAction
              icon="whatsapp"
              accessibilityLabel={t('common.person.remindA11y', { name })}
              onPress={() => onRemind?.()}
            />
          </View>
        )}
      </View>
      </RevealView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center' },
  wrapRemind: { paddingRight: spacing.md },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.stackGap,
    minHeight: 72,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
  },
  rowRemind: { paddingRight: spacing.sm },
  body: { flex: 1, minWidth: 0, gap: 2 },
  amountCol: { alignItems: 'flex-end', justifyContent: 'center', maxWidth: '50%', gap: 2 },
  amount: { fontFamily: fontFamily.bodyBold },
  word: { textAlign: 'right' },
  remind: {},
});

export { styles as peopleListRowStyles };
