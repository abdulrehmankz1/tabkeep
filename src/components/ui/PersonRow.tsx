import { useState } from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useT } from '../../i18n';
import { haptics } from '../../lib/haptics';
import { formatAmount } from '../../lib/money';
import type { ShareInfo } from '../../lib/shareLink';
import {
  controlHeight,
  fontFamily,
  maxFontScale,
  minTouchTarget,
  spacing,
  textStyles,
  useTheme,
} from '../../theme';
import { Avatar } from '../Avatar';
import { Icon } from '../icons';
import { badgeKind, ViewingBadge } from '../people/ViewingBadge';
import { AmountText } from './AmountText';
import { Hairline, useCardGutter, useInCard } from './Card';
import { toneForBalance } from './format';
import { IconButton } from './IconButton';

export interface PersonRowProps {
  name: string;
  balance: number;
  lastActivity?: string | null;
  liveShare?: ShareInfo;
  photo?: string | null;
  compact?: boolean;
  selected?: boolean;
  last?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  onRemind?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function balanceWordKey(balance: number): string {
  if (balance > 0) return 'common.balance.owesYou';
  if (balance < 0) return 'common.balance.youOwe';
  return 'common.balance.settled';
}

export function PersonRow({
  name,
  balance,
  lastActivity,
  liveShare,
  photo = null,
  compact = false,
  selected,
  last,
  onPress,
  onLongPress,
  onRemind,
  style,
  testID,
}: PersonRowProps) {
  const t = useT();
  const colors = useTheme();
  const inCard = useInCard();
  const gutter = useCardGutter();
  const [pressed, setPressed] = useState(false);
  const tone = toneForBalance(balance);
  const settled = tone === 'neutral';
  const word = t(balanceWordKey(balance));
  const showRemind = !compact && balance > 0 && !!onRemind;
  const live = !compact && badgeKind(liveShare) !== 'none';
  const meta = lastActivity
    ? t('common.person.lastEntry', { when: lastActivity })
    : t('common.person.noEntries');
  const a11y = settled
    ? t('common.person.a11ySettled', { name })
    : t(balance > 0 ? 'common.person.a11yOwesYou' : 'common.person.a11yYouOwe', {
        name,
        amount: formatAmount(Math.abs(balance)),
      });

  return (
    <View style={style}>
      <View style={[styles.wrap, pressed && { backgroundColor: colors.bgPressed }]}>
        <Pressable
          onPressIn={() => setPressed(true)}
          onPressOut={() => setPressed(false)}
          onPress={
            onPress
              ? () => {
                  haptics.tap();
                  onPress();
                }
              : undefined
          }
          onLongPress={
            onLongPress
              ? () => {
                  haptics.select();
                  onLongPress();
                }
              : undefined
          }
          disabled={!onPress && !onLongPress}
          testID={testID}
          accessibilityRole={onPress ? 'button' : 'text'}
          accessibilityState={selected === undefined ? undefined : { selected }}
          accessibilityLabel={a11y}
          style={[
            styles.row,
            {
              minHeight: compact ? controlHeight.row : controlHeight.rowWithMeta + spacing.sm,
              paddingLeft: gutter,
              paddingRight: showRemind ? spacing.sm : gutter,
            },
          ]}
        >
          <Avatar name={name} photo={photo} size={compact ? 32 : 44} />
          <View style={styles.body}>
            <Text
              style={[styles.name, { color: settled ? colors.textSecondary : colors.textPrimary }]}
              maxFontSizeMultiplier={maxFontScale.title}
            >
              {name}
            </Text>
            {!compact &&
              (live ? (
                <ViewingBadge share={liveShare} name={name} compact />
              ) : (
                <Text
                  style={[styles.meta, { color: colors.textTertiary }]}
                  maxFontSizeMultiplier={maxFontScale.meta}
                >
                  {meta}
                </Text>
              ))}
          </View>
          <View style={styles.amountCol}>
            {!settled && (
              <AmountText
                amount={balance}
                tone={tone}
                role="numeric"
                sign
                textStyle={styles.amount}
                accessibilityLabel=""
              />
            )}
            <Text
              style={[styles.word, { color: settled ? colors.textTertiary : tone === 'in' ? colors.moneyIn : colors.moneyOut }]}
              maxFontSizeMultiplier={maxFontScale.meta}
            >
              {word}
            </Text>
          </View>
          {selected !== undefined && (
            <View style={styles.checkSlot}>
              {selected && <Icon name="check" size={18} color={colors.textPrimary} />}
            </View>
          )}
        </Pressable>
        {showRemind && (
          <IconButton
            icon="whatsapp"
            size={minTouchTarget}
            iconSize={22}
            outline
            onPress={() => {
              haptics.tap();
              onRemind?.();
            }}
            accessibilityLabel={t('common.person.remindA11y', { name })}
            style={{ marginRight: gutter ? spacing.stackGap : 0 }}
          />
        )}
      </View>
      {!inCard && !last && <Hairline />}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center' },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.stackGap,
    paddingVertical: spacing.stackGap - 2,
  },
  body: { flex: 1, minWidth: 0, gap: 2 },
  name: { ...textStyles.button },
  meta: { ...textStyles.meta },
  amountCol: { alignItems: 'flex-end', justifyContent: 'center', maxWidth: '52%', gap: 2 },
  amount: { fontFamily: fontFamily.bold },
  checkSlot: { width: 18, alignItems: 'center' },
  word: { ...textStyles.meta, fontFamily: fontFamily.semiBold, textAlign: 'right' },
});
