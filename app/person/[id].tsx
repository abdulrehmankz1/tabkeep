import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../../src/components/icons';
import { useTodayKey } from '../../src/components/home/useTodayKey';
import { FadeInUpView } from '../../src/components/motion/FadeInUpView';
import { GUTTER, PillButton, SectionHead } from '../../src/components/people/kit';
import { LiveShareSheet } from '../../src/components/people/LiveShareSheet';
import { peopleMonthRoute } from '../../src/components/people/monthView';
import { PersonEmptyTimeline } from '../../src/components/people/PersonEmptyTimeline';
import { PersonShareCard } from '../../src/components/people/PersonShareCard';
import { PersonTimeline } from '../../src/components/people/PersonTimeline';
import { computeStats, groupEntriesByMonth } from '../../src/components/people/personStats';
import { RemindSheet } from '../../src/components/people/RemindSheet';
import { ViewingBadge } from '../../src/components/people/ViewingBadge';
import { Avatar } from '../../src/components/Avatar';
import { PersonSkeleton } from '../../src/components/skeleton/ScreenSkeletons';
import { ShareCaptureHost, useShareCapture } from '../../src/components/ShareCapture';
import {
  AppText,
  IconButton,
  OptionSheet,
  ScreenHeader,
  signFor,
  splitAmount,
  SummaryCard,
  toneForBalance,
} from '../../src/components/ui';
import type { SheetOption, SummaryStat } from '../../src/components/ui';
import { useLanguage, useT } from '../../src/i18n';
import { isSettled } from '../../src/lib/balance';
import { haptics } from '../../src/lib/haptics';
import { formatAmount } from '../../src/lib/money';
import { safeBack, safePush } from '../../src/lib/navGuard';
import { usePersonBalance } from '../../src/lib/peopleBalances';
import { sharePersonStatementPdf } from '../../src/lib/personStatementPdf';
import { shareImageFile, showShareError } from '../../src/lib/shareFile';
import { confirmMoveToBinPerson, usePeopleStore } from '../../src/store/usePeopleStore';
import { useProfile } from '../../src/store/useProfileStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { useShareStore } from '../../src/store/useShareStore';
import { maxFontScale, minTouchTarget, spacing, textStyles, useTheme } from '../../src/theme';

const SHEET_HANDOFF_MS = 260;

export default function PersonDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  const language = useLanguage();
  useSettingsStore((s) => s.currencyCode);
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const todayKey = useTodayKey();
  const hydrated = usePeopleStore((s) => s.hydrated);
  const row = usePersonBalance(id);
  const person = row?.person;
  const entries = person?.entries;
  const balance = row?.balance ?? 0;
  const stats = useMemo(
    () => computeStats(entries ?? [], todayKey, language),
    [entries, todayKey, language],
  );
  const groups = useMemo(() => groupEntriesByMonth(entries ?? [], language), [entries, language]);

  const [sharing, setSharing] = useState(false);
  const sharingRef = useRef(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [liveOpen, setLiveOpen] = useState(false);
  const [remindOpen, setRemindOpen] = useState(false);
  const { name: ownerName } = useProfile();
  const liveShare = useShareStore((s) => (id ? s.shares[id] : undefined));
  const { cardRef, mounted, onLayout, capture } = useShareCapture();

  useEffect(() => {
    useShareStore.getState().startPolling();
    return () => useShareStore.getState().stopPolling();
  }, []);

  if (!person) {
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
        <ScreenHeader backLabel={t('people.detail.back')} />
        {hydrated ? (
          <AppText variant="caption" tone="secondary" align="center" style={styles.missing}>
            {t('people.detail.missing')}
          </AppText>
        ) : (
          <PersonSkeleton />
        )}
      </SafeAreaView>
    );
  }

  const settled = isSettled(balance);
  const tone = toneForBalance(balance);
  const heroSentence = settled
    ? t('people.hero.allSettled')
    : t(balance > 0 ? 'people.hero.owesYou' : 'people.hero.youOwe', { name: person.name });
  const identityMeta = [person.phone?.trim(), t('people.detail.entryCount', { count: stats.count })]
    .filter(Boolean)
    .join(' · ');

  const addEntry = (direction: 'gave' | 'received') =>
    safePush(`/add-transaction?personId=${person.id}&direction=${direction}`);

  function sendReminder() {
    haptics.tap();
    setRemindOpen(true);
  }

  function settleUp() {
    if (!person) return;
    safePush(
      `/add-transaction?personId=${person.id}&direction=${balance > 0 ? 'received' : 'gave'}&amount=${Math.abs(balance)}`,
    );
  }

  async function runShare(task: () => Promise<void>) {
    if (!person || sharingRef.current) return;
    haptics.tap();
    sharingRef.current = true;
    setSharing(true);
    try {
      await task();
    } catch (error) {
      showShareError(error);
    } finally {
      sharingRef.current = false;
      setSharing(false);
    }
  }

  function sharePdf() {
    setShareOpen(false);
    if (!person) return;
    runShare(() => sharePersonStatementPdf(person, { ownerName }));
  }

  function shareImage() {
    setShareOpen(false);
    if (!person) return;
    runShare(async () => {
      const uri = await capture();
      await shareImageFile(uri, person.name, t('people.detail.shareStatement'));
    });
  }

  function openLive() {
    setShareOpen(false);
    setTimeout(() => setLiveOpen(true), SHEET_HANDOFF_MS);
  }

  function editPerson() {
    setMoreOpen(false);
    if (person) safePush(`/add-person?personId=${person.id}`);
  }

  function moveToBin() {
    setMoreOpen(false);
    if (!person) return;
    const { id: personId, name } = person;
    setTimeout(() => confirmMoveToBinPerson(personId, name, () => safeBack()), SHEET_HANDOFF_MS);
  }

  const moreOptions: SheetOption[] = [
    { key: 'edit', icon: 'edit', title: t('people.edit.title'), onPress: editPerson },
    {
      key: 'bin',
      icon: 'trash',
      title: t('people.detail.moveToBin'),
      danger: true,
      onPress: moveToBin,
    },
  ];

  const toneColor =
    tone === 'in' ? colors.moneyIn : tone === 'out' ? colors.moneyOut : colors.textSecondary;

  const balanceParts = splitAmount(Math.abs(balance));
  const totalsText = t('people.detail.totals', {
    given: formatAmount(stats.totalGave),
    received: formatAmount(stats.totalReceived),
  });
  const heroA11y = settled
    ? t('people.hero.a11ySettled', { name: person.name })
    : `${heroSentence} ${formatAmount(Math.abs(balance))}`;
  const heroStats: SummaryStat[] =
    stats.count > 0
      ? [
          { key: 'given', label: t('people.hero.given'), value: formatAmount(stats.totalGave) },
          {
            key: 'received',
            label: t('people.hero.received'),
            value: formatAmount(stats.totalReceived),
          },
        ]
      : [];

  function openShare() {
    if (sharingRef.current) return;
    haptics.tap();
    setShareOpen(true);
  }

  function openMonth() {
    if (!person) return;
    haptics.tap();
    safePush(peopleMonthRoute({ personId: person.id }));
  }

  function openLiveDirect() {
    haptics.tap();
    setLiveOpen(true);
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      <ScreenHeader
        backLabel={t('people.detail.back')}
        right={
          <>
            <IconButton
              icon="share"
              disabled={sharing}
              accessibilityLabel={t('people.detail.shareStatement')}
              onPress={openShare}
            />
            <IconButton
              icon="edit"
              accessibilityLabel={t('people.detail.editA11y', { name: person.name })}
              onPress={() => {
                haptics.tap();
                safePush(`/add-person?personId=${person.id}`);
              }}
            />
            <IconButton
              icon="more"
              accessibilityLabel={t('people.detail.more')}
              onPress={() => {
                haptics.tap();
                setMoreOpen(true);
              }}
            />
          </>
        }
      />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.pad, { paddingBottom: insets.bottom + spacing.xxl }]}
        showsVerticalScrollIndicator={false}
      >
        <FadeInUpView index={0} style={styles.identity}>
          <Avatar name={person.name} photo={null} size={56} />
          <View style={styles.identityText}>
            <AppText variant="screenTitle" accessibilityRole="header">
              {person.name}
            </AppText>
            <AppText variant="caption" tone="secondary">
              {identityMeta}
            </AppText>
          </View>
        </FadeInUpView>
        {liveShare && (
          <View style={styles.badge}>
            <ViewingBadge share={liveShare} name={person.name} />
          </View>
        )}

        <FadeInUpView index={1}>
          <SummaryCard
            testID="person-summary"
            style={styles.hero}
            layout="compact"
            tone={tone}
            accessibilityLabel={stats.count > 0 ? `${heroA11y}. ${totalsText}` : heroA11y}
            leading={
              settled ? (
                <Icon name="check" size={20} color={toneColor} />
              ) : (
                <Icon name={tone === 'in' ? 'arrowdown' : 'arrowup'} size={20} color={toneColor} />
              )
            }
            eyebrow={heroSentence}
            eyebrowLines={2}
            trailing={
              stats.lastActivity
                ? `${t('people.hero.last')} · ${stats.lastActivity}`
                : undefined
            }
            valuePrefix={[signFor(tone), balanceParts.symbol].filter(Boolean).join(' ')}
            value={balanceParts.number}
            stats={heroStats}
            action={{
              label: t('people.month.open'),
              accessibilityHint: t('people.month.openHint'),
              onPress: openMonth,
            }}
          />
        </FadeInUpView>

        <FadeInUpView index={2} style={styles.actions}>
          {balance > 0 && (
            <PillButton
              variant="lime"
              icon="whatsapp"
              label={t('people.detail.remindWhatsApp')}
              accessibilityLabel={t('people.remindA11y', { name: person.name })}
              onPress={sendReminder}
            />
          )}
          <View style={styles.pair}>
            <PillButton
              variant="ink"
              flex
              icon="arrowup"
              label={t('people.detail.iGave')}
              accessibilityLabel={t('people.detail.iGaveA11y', { name: person.name })}
              onPress={() => addEntry('gave')}
            />
            <PillButton
              flex
              icon="arrowdown"
              iconColor={colors.moneyIn}
              label={t('people.detail.iGot')}
              accessibilityLabel={t('people.detail.iGotA11y', { name: person.name })}
              onPress={() => addEntry('received')}
            />
          </View>
        </FadeInUpView>

        <SectionHead
          title={t('people.detail.entries')}
          right={
            !settled ? (
              <Pressable
                onPress={() => {
                  haptics.tap();
                  settleUp();
                }}
                accessibilityRole="button"
                accessibilityLabel={t('people.detail.settleUpA11y', {
                  amount: formatAmount(Math.abs(balance)),
                })}
                style={({ pressed }) => [styles.settle, pressed && styles.pressed]}
              >
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
                  style={[textStyles.label, styles.settleText, { color: colors.textSecondary }]}
                  maxFontSizeMultiplier={maxFontScale.label}
                >
                  {t('people.detail.settleUp')}
                </Text>
              </Pressable>
            ) : undefined
          }
        />
        {groups.length === 0 ? (
          <PersonEmptyTimeline />
        ) : (
          <PersonTimeline groups={groups} personId={person.id} todayKey={todayKey} />
        )}

        <View style={[styles.pair, styles.shareRow]}>
          <PillButton
            size="sm"
            flex
            icon="share"
            label={t('people.detail.shareStatement')}
            disabled={sharing}
            onPress={openShare}
            style={styles.shareBtn}
          />
          <PillButton
            size="sm"
            flex
            icon="eye"
            label={t('people.detail.liveLink')}
            onPress={openLiveDirect}
            style={styles.shareBtn}
          />
        </View>
      </ScrollView>

      <ShareCaptureHost mounted={mounted} onLayout={onLayout}>
        <PersonShareCard
          ref={cardRef}
          person={person}
          todayKey={todayKey}
          ownerName={ownerName}
        />
      </ShareCaptureHost>

      <RemindSheet
        person={person}
        todayKey={todayKey}
        visible={remindOpen}
        onClose={() => setRemindOpen(false)}
      />

      <OptionSheet
        visible={shareOpen}
        title={t('people.detail.share')}
        onClose={() => setShareOpen(false)}
        options={[
          ...(stats.count > 0
            ? ([
                {
                  key: 'pdf',
                  icon: 'share',
                  title: t('people.detail.shareAsPdf'),
                  body: t('people.detail.shareAsPdfBody'),
                  onPress: sharePdf,
                },
                {
                  key: 'image',
                  icon: 'image',
                  title: t('people.detail.shareAsImage'),
                  body: t('people.detail.shareAsImageBody'),
                  onPress: shareImage,
                },
              ] satisfies SheetOption[])
            : []),
          {
            key: 'live',
            icon: 'link',
            title: t('people.detail.liveLink'),
            body: t('people.detail.liveLinkBody'),
            onPress: openLive,
          },
        ]}
      />
      <OptionSheet
        visible={moreOpen}
        title={person.name}
        onClose={() => setMoreOpen(false)}
        options={moreOptions}
      />

      <LiveShareSheet
        visible={liveOpen}
        personId={person.id}
        personName={person.name}
        phone={person.phone}
        onClose={() => setLiveOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  pad: { paddingHorizontal: GUTTER },
  missing: { marginTop: spacing.xl, paddingHorizontal: GUTTER },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md - 2 },
  identityText: { flex: 1, minWidth: 0 },
  badge: { marginTop: spacing.stackGap },
  hero: { marginTop: spacing.md },
  actions: { marginTop: spacing.stackGap, gap: spacing.sm + 2 },
  pair: { flexDirection: 'row', gap: spacing.sm + 2 },
  settle: { minHeight: minTouchTarget, justifyContent: 'center' },
  settleText: { textDecorationLine: 'underline' },
  pressed: { opacity: 0.6 },
  shareRow: { marginTop: spacing.md },
  shareBtn: { minHeight: 52 },
});
