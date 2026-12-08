import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../../src/components/icons';
import { OptionSheet } from '../../src/components/OptionSheet';
import { ShareCaptureHost, useShareCapture } from '../../src/components/ShareCapture';
import { PersonShareCard } from '../../src/components/people/PersonShareCard';
import { useLanguage, useT } from '../../src/i18n';
import { KeyButton } from '../../src/components/people/KeyButton';
import { PersonActions } from '../../src/components/people/PersonActions';
import { PersonEmptyTimeline } from '../../src/components/people/PersonEmptyTimeline';
import { LiveShareSheet } from '../../src/components/people/LiveShareSheet';
import { ViewingBadge } from '../../src/components/people/ViewingBadge';
import { PersonHero } from '../../src/components/people/PersonHero';
import { useTodayKey } from '../../src/components/home/useTodayKey';
import { computeStats, groupEntries } from '../../src/components/people/personStats';
import { PersonTimeline } from '../../src/components/people/PersonTimeline';
import { PressableScale } from '../../src/components/people/PressableScale';
import { calculateBalance, isSettled } from '../../src/lib/balance';
import { haptics } from '../../src/lib/haptics';
import { formatAmount } from '../../src/lib/money';
import { safePush, safeBack } from '../../src/lib/navGuard';
import { shareImageFile, showShareError } from '../../src/lib/shareFile';
import { sharePersonStatementPdf } from '../../src/lib/personStatementPdf';
import { openWhatsApp } from '../../src/lib/whatsapp';
import { confirmMoveToBinPerson, usePeopleStore } from '../../src/store/usePeopleStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { useShareStore } from '../../src/store/useShareStore';
import { fontFamily, radius, spacing, textStyles, ThemeColors, useTheme } from '../../src/theme';

export default function PersonDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  const language = useLanguage();
  useSettingsStore((s) => s.currencyCode);
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const todayKey = useTodayKey();
  const person = usePeopleStore((s) => s.people.find((p) => p.id === id));
  const entries = person?.entries;
  const balance = useMemo(() => calculateBalance(entries ?? []), [entries]);
  const stats = useMemo(() => computeStats(entries ?? [], todayKey, language), [entries, todayKey, language]);
  const groups = useMemo(() => groupEntries(entries ?? [], todayKey, language), [entries, todayKey, language]);

  const [sharing, setSharing] = useState(false);
  const sharingRef = useRef(false);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [liveOpen, setLiveOpen] = useState(false);
  const liveShare = useShareStore((s) => (id ? s.shares[id] : undefined));
  useEffect(() => {
    useShareStore.getState().startPolling();
    return () => useShareStore.getState().stopPolling();
  }, []);
  const { cardRef, mounted, onLayout, capture } = useShareCapture();

  const backButton = (
    <PressableScale
      style={styles.headerButton}
      onPress={() => safeBack()}
      accessibilityLabel={t('people.detail.back')}
    >
      <Icon name="chevronleft" size={22} color={colors.textPrimary} />
    </PressableScale>
  );

  if (!person) {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <View style={styles.header}>
          {backButton}
          <Text style={styles.headerLabel}>{t('people.detail.person')}</Text>
          <View style={styles.headerButton} />
        </View>
        <Text style={styles.missing}>{t('people.detail.missing')}</Text>
      </SafeAreaView>
    );
  }

  const settled = isSettled(balance);
  const addEntry = (direction: 'gave' | 'received') =>
    safePush(`/add-transaction?personId=${person.id}&direction=${direction}`);

  function sendReminder() {
    if (!person) return;
    haptics.tap();
    openWhatsApp(
      person.phone,
      t('people.detail.reminderMessage', { name: person.name, amount: formatAmount(balance) }),
    ).catch(() => undefined);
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
    setChooserOpen(false);
    if (!person) return;
    runShare(() => sharePersonStatementPdf(person));
  }

  function shareImage() {
    setChooserOpen(false);
    if (!person) return;
    runShare(async () => {
      const uri = await capture();
      await shareImageFile(uri, person.name, t('people.detail.shareStatement'));
    });
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        {backButton}
        <Text style={styles.headerLabel} numberOfLines={1}>
          {t('people.detail.khata')}
        </Text>
        <View style={styles.headerActions}>
          <PressableScale
            style={styles.headerButton}
            accessibilityLabel={t('people.detail.editA11y', { name: person.name })}
            onPress={() => safePush(`/add-person?personId=${person.id}`)}
          >
            <Icon name="edit" size={20} color={colors.textTertiary} />
          </PressableScale>
          <PressableScale
            style={styles.headerButton}
            accessibilityLabel={t('people.detail.moveToBinA11y', { name: person.name })}
            onPress={() => confirmMoveToBinPerson(person.id, person.name, () => safeBack())}
          >
            <Icon name="trash" size={20} color={colors.textTertiary} />
          </PressableScale>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {liveShare && (
          <View style={styles.badgeRow}>
            <ViewingBadge share={liveShare} name={person.name} />
          </View>
        )}
        <PersonHero name={person.name} phone={person.phone} balance={balance} stats={stats} />

        {!settled && (
          <View style={styles.secondaryRow}>
            <KeyButton
              style={styles.grow}
              travel={2}
              face={styles.secondaryButton}
              edgeColor={colors.keyEdge}
              accessibilityLabel={t('people.detail.settleUpA11y', { amount: formatAmount(Math.abs(balance)) })}
              onPress={() => {
                haptics.tap();
                safePush(
                  `/add-transaction?personId=${person.id}&direction=${balance > 0 ? 'received' : 'gave'}&amount=${Math.abs(balance)}`,
                );
              }}
            >
              <Icon name="check" size={18} color={colors.brand} />
              <Text style={styles.secondaryText} numberOfLines={1}>
                {t('people.detail.settleUp')}
              </Text>
            </KeyButton>
            {balance > 0 && (
              <KeyButton
                style={styles.grow}
                travel={2}
                face={styles.secondaryButton}
                edgeColor={colors.keyEdge}
                accessibilityLabel={t('people.detail.sendReminderA11y', { name: person.name })}
                onPress={sendReminder}
              >
                <Icon name="bell" size={18} color={colors.brand} />
                <Text style={styles.secondaryText} numberOfLines={1}>
                  {t('people.detail.sendReminder')}
                </Text>
              </KeyButton>
            )}
          </View>
        )}

        {stats.count > 0 && (
          <View style={styles.secondaryRow}>
            <KeyButton
              style={styles.grow}
              travel={2}
              face={styles.secondaryButton}
              edgeColor={colors.keyEdge}
              disabled={sharing}
              accessibilityLabel={t('people.detail.shareStatementA11y', { name: person.name })}
              onPress={() => {
                if (sharingRef.current) return;
                haptics.tap();
                setChooserOpen(true);
              }}
            >
              <Icon name="share" size={18} color={colors.brand} />
              <Text style={styles.secondaryText} numberOfLines={1}>
                {t('people.detail.shareStatement')}
              </Text>
            </KeyButton>
            <KeyButton
              style={styles.grow}
              travel={2}
              face={styles.secondaryButton}
              edgeColor={colors.keyEdge}
              accessibilityLabel={t('people.live.buttonA11y', { name: person.name })}
              onPress={() => {
                haptics.tap();
                setLiveOpen(true);
              }}
            >
              <Icon name="eye" size={18} color={colors.brand} />
              <Text style={styles.secondaryText} numberOfLines={1}>
                {t('people.live.button')}
              </Text>
            </KeyButton>
          </View>
        )}

        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle} accessibilityRole="header">
            {t('people.detail.entries')}
          </Text>
          {stats.count > 0 && (
            <Text style={styles.sectionMeta}>{t('people.detail.entriesCount', { count: stats.count })}</Text>
          )}
        </View>

        {groups.length === 0 ? (
          <PersonEmptyTimeline name={person.name} onAdd={() => addEntry('gave')} />
        ) : (
          <PersonTimeline groups={groups} personId={person.id} />
        )}
      </ScrollView>

      <ShareCaptureHost mounted={mounted} onLayout={onLayout}>
        <PersonShareCard ref={cardRef} person={person} todayKey={todayKey} />
      </ShareCaptureHost>

      <OptionSheet
        visible={chooserOpen}
        title={t('people.detail.shareChooseTitle')}
        onClose={() => setChooserOpen(false)}
        options={[
          { key: 'pdf', icon: 'share', title: t('people.detail.shareAsPdf'), body: t('people.detail.shareAsPdfBody'), onPress: sharePdf },
          { key: 'image', icon: 'image', title: t('people.detail.shareAsImage'), body: t('people.detail.shareAsImageBody'), onPress: shareImage },
        ]}
      />

      <LiveShareSheet
        visible={liveOpen}
        personId={person.id}
        personName={person.name}
        phone={person.phone}
        onClose={() => setLiveOpen(false)}
      />

      <View style={[styles.actionBar, { paddingBottom: spacing.sm + 4 + insets.bottom }]}>
        <PersonActions name={person.name} onGave={() => addEntry('gave')} onGot={() => addEntry('received')} />
      </View>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.paper,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.xs + 2,
      minHeight: 48,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    headerButton: {
      width: 44,
      height: 44,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerLabel: {
      ...textStyles.label,
      color: colors.textTertiary,
      flex: 1,
      textAlign: 'center',
    },
    content: {
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm,
      paddingBottom: spacing.lg,
    },
    badgeRow: {
      marginBottom: spacing.sm,
    },
    secondaryRow: {
      flexDirection: 'row',
      gap: spacing.sm + 4,
      marginTop: spacing.sm + 4,
    },
    grow: {
      flex: 1,
    },
    secondaryButton: {
      gap: spacing.sm,
      minHeight: 48,
      paddingHorizontal: spacing.sm,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.rule,
    },
    secondaryText: {
      color: colors.textPrimary,
      fontSize: 15,
      fontFamily: fontFamily.bodySemiBold,
      flexShrink: 1,
    },
    sectionHead: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      marginTop: spacing.lg,
      marginBottom: spacing.sm,
    },
    sectionTitle: {
      ...textStyles.title,
      color: colors.textPrimary,
    },
    sectionMeta: {
      ...textStyles.meta,
      color: colors.textTertiary,
    },
    missing: {
      ...textStyles.body,
      color: colors.textSecondary,
      textAlign: 'center',
      marginTop: spacing.xl,
    },
    actionBar: {
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm + 4,
      backgroundColor: colors.paper,
      borderTopWidth: 1,
      borderTopColor: colors.rule,
    },
  });
