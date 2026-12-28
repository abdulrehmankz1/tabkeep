import { createElement } from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { PersonShareCard } from '../components/people/PersonShareCard';
import { RemindSheet } from '../components/people/RemindSheet';
import type { MockPerson } from '../data/mockPeople';

const mockPdf = jest.fn(async (..._args: unknown[]) => 'file:///s.pdf');
const mockShare = jest.fn(async (..._args: unknown[]) => undefined);
const mockSend = jest.fn(async (..._args: unknown[]) => true);
const mockWhatsApp = jest.fn(async (..._args: unknown[]) => true);
let mockOptions: { key: string; onPress: () => Promise<void> }[] = [];

jest.mock('../lib/haptics', () => ({ haptics: { tap: jest.fn() } }));
jest.mock('../lib/personStatementPdf', () => ({
  createPersonStatementPdf: (...a: unknown[]) => mockPdf(...a),
}));
jest.mock('../lib/shareFile', () => ({
  createImageFile: (uri: string) => uri,
  shareFile: (...a: unknown[]) => mockShare(...a),
  showShareError: jest.fn(),
}));
jest.mock('../lib/whatsapp', () => ({
  openWhatsApp: (...a: unknown[]) => mockWhatsApp(...a),
  sendFileOnWhatsApp: (...a: unknown[]) => mockSend(...a),
}));
jest.mock('../store/useProfileStore', () => ({ useProfile: () => ({ name: 'Owner' }) }));
jest.mock('../components/OptionSheet', () => ({
  OptionSheet: (props: { options: typeof mockOptions }) => {
    mockOptions = props.options;
    return null;
  },
}));
jest.mock('../components/ShareCapture', () => ({
  ShareCaptureHost: () => null,
  useShareCapture: () => ({
    cardRef: { current: null },
    mounted: false,
    onLayout: jest.fn(),
    capture: async () => 'file:///card.png',
  }),
}));

const person: MockPerson = {
  id: 'p',
  name: 'Ali',
  phone: '03001234567',
  entries: [
    { id: 'e', amount: 50_000, direction: 'gave', date: '2026-11-01', time: '1:00 PM', occurredAt: 1 },
  ],
};

function render(el: React.ReactElement): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  return r;
}

it('sends the photo or PDF as proof with the message, or only the text', async () => {
  const onClose = jest.fn();
  render(createElement(RemindSheet, { person, todayKey: '2026-12-28', visible: true, onClose }));
  const press = (key: string) =>
    act(async () => {
      await mockOptions.find((o) => o.key === key)?.onPress();
    });
  await press('photo');
  expect(mockSend).toHaveBeenLastCalledWith(
    '03001234567',
    { uri: 'file:///card.png', mimeType: 'image/png' },
    expect.stringContaining('500'),
  );
  expect(mockShare).not.toHaveBeenCalled();
  mockSend.mockResolvedValueOnce(false);
  await press('pdf');
  expect(mockPdf).toHaveBeenCalledWith(person, {
    ownerName: 'Owner',
    message: expect.stringContaining('500'),
  });
  expect(mockShare).toHaveBeenCalledWith('file:///s.pdf', 'application/pdf', 'com.adobe.pdf', expect.any(String));
  await press('text');
  expect(mockWhatsApp).toHaveBeenCalledWith('03001234567', expect.stringContaining('Ali'));
  expect(onClose).toHaveBeenCalledTimes(3);
});

it('words the card so the person receiving it cannot misread who owes', () => {
  const text = JSON.stringify(
    render(
      createElement(PersonShareCard, { person, todayKey: '2026-12-28', ownerName: 'Owner', message: 'Hello Ali' }),
    ).toJSON(),
  );
  expect(text).toContain('Ali has to pay');
  expect(text).toContain('Account with Owner');
  expect(text).toContain('Hello Ali');
  expect(text).not.toContain('You will receive');
});
