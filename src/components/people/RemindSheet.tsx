import { useRef } from 'react';
import type { MockPerson } from '../../data/mockPeople';
import { useT } from '../../i18n';
import { calculateBalance } from '../../lib/balance';
import { haptics } from '../../lib/haptics';
import { formatAmount } from '../../lib/money';
import { createPersonStatementPdf } from '../../lib/personStatementPdf';
import { createImageFile, shareFile, showShareError } from '../../lib/shareFile';
import { openWhatsApp, sendFileOnWhatsApp } from '../../lib/whatsapp';
import { useProfile } from '../../store/useProfileStore';
import { OptionSheet } from '../OptionSheet';
import { ShareCaptureHost, useShareCapture } from '../ShareCapture';
import { PersonShareCard } from './PersonShareCard';

interface RemindSheetProps {
  person: MockPerson;
  todayKey: string;
  visible: boolean;
  onClose: () => void;
}

export function RemindSheet({ person, todayKey, visible, onClose }: RemindSheetProps) {
  const t = useT();
  const { name: ownerName } = useProfile();
  const { cardRef, mounted, onLayout, capture } = useShareCapture();
  const busy = useRef(false);
  const message = t('people.detail.reminderMessage', {
    name: person.name,
    amount: formatAmount(calculateBalance(person.entries)),
  });
  const dialogTitle = t('people.remind.title', { name: person.name });

  async function sendProof(uri: string, mimeType: string, UTI: string) {
    if (await sendFileOnWhatsApp(person.phone, { uri, mimeType }, message)) return;
    await shareFile(uri, mimeType, UTI, dialogTitle);
  }

  async function run(task: () => Promise<unknown>) {
    if (busy.current) return;
    busy.current = true;
    haptics.tap();
    onClose();
    try {
      await task();
    } catch (error) {
      showShareError(error);
    } finally {
      busy.current = false;
    }
  }

  return (
    <>
      <OptionSheet
        visible={visible}
        title={dialogTitle}
        subtitle={t('people.remind.subtitle')}
        onClose={onClose}
        options={[
          {
            key: 'photo',
            icon: 'image',
            title: t('people.remind.photo'),
            body: t('people.remind.photoBody'),
            onPress: () =>
              run(async () =>
                sendProof(createImageFile(await capture(), person.name), 'image/png', 'public.png'),
              ),
          },
          {
            key: 'pdf',
            icon: 'receipt',
            title: t('people.remind.pdf'),
            body: t('people.remind.pdfBody'),
            onPress: () => 
              run(async () =>
                sendProof(
                  await createPersonStatementPdf(person, { message, ownerName }),
                  'application/pdf',
                  'com.adobe.pdf',
                ),
              ),
          },
          {
            key: 'text',
            icon: 'whatsapp',
            title: t('people.remind.text'),
            body: t('people.remind.textBody', { name: person.name }),
            onPress: () => run(() => openWhatsApp(person.phone, message)),
          },
        ]}
      />
      <ShareCaptureHost mounted={mounted} onLayout={onLayout}>
        <PersonShareCard
          ref={cardRef}
          person={person}
          todayKey={todayKey}
          ownerName={ownerName}
          message={message}
        />
      </ShareCaptureHost>
    </>
  );
}
