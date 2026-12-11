import TextRecognition from '@react-native-ml-kit/text-recognition';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { deleteTempImage, orientUpright, releaseImage } from './orientImage';
import {
  AmountMatch,
  assessReceipt,
  extractAmountDetailed,
  parseReceiptText,
  ReceiptQuality,
  reconstructText,
  voteAmount,
} from './receiptParser';

export interface ReceiptScanResult {
  imageUri: string;
  amountPaisas: number | null;
  amountConfident: boolean;
  merchant: string | null;
  date: Date | null;
  dateConfident: boolean;
  category: string;
}

export type ReceiptScan = ({ ok: true } & ReceiptScanResult) | { ok: false; reason: 'unclear' | 'no-total' };

// Two full-page scales plus an enlarged bottom crop, where totals live, give three independent reads.
const FULL_WIDTHS = [1600, 2400];
const BOTTOM_CROP = { fromRatio: 0.4, width: 2000 };

interface ReceiptPass {
  quality: ReceiptQuality;
  text: string;
  amount: AmountMatch;
}

type CropRect = { originX: number; originY: number; width: number; height: number };

async function readPass(uri: string, width: number, crop?: CropRect): Promise<ReceiptPass> {
  const base = ImageManipulator.manipulate(uri);
  const context = crop ? base.crop(crop) : base;
  const imageRef = await context.resize({ width }).renderAsync();
  const saved = await imageRef.saveAsync({ compress: 0.92, format: SaveFormat.JPEG });
  releaseImage(imageRef);
  let recognized: Awaited<ReturnType<typeof TextRecognition.recognize>>;
  try {
    recognized = await TextRecognition.recognize(saved.uri);
  } finally {
    deleteTempImage(saved.uri);
  }
  const blocks = recognized.blocks ?? [];
  const rowText = reconstructText(
    blocks.map((b) => ({
      lines: b.lines.map((l) => ({
        text: l.text,
        top: l.frame?.top ?? 0,
        left: l.frame?.left ?? 0,
        height: l.frame?.height ?? 1,
      })),
    })),
  );
  const text = rowText || recognized.text;
  return { quality: assessReceipt(text, blocks), text, amount: extractAmountDetailed(text) };
}

type ImageSize = { width: number; height: number };

async function imageSize(uri: string): Promise<ImageSize> {
  const ref = await ImageManipulator.manipulate(uri).renderAsync();
  const size = { width: ref.width, height: ref.height };
  releaseImage(ref);
  return size;
}

async function readBottomPass(uri: string, knownSize: ImageSize | null): Promise<ReceiptPass> {
  const size = knownSize ?? (await imageSize(uri));
  const originY = Math.round(size.height * BOTTOM_CROP.fromRatio);
  return readPass(uri, BOTTOM_CROP.width, { originX: 0, originY, width: size.width, height: size.height - originY });
}

function rank(pass: ReceiptPass): number {
  return (pass.quality === 'ok' ? 1e7 : 0) + pass.amount.priority * 1e6 + pass.text.length;
}

export async function scanReceipt(inputUri: string): Promise<ReceiptScan> {
  const oriented = await orientUpright(inputUri);
  const rawUri = oriented.uri;
  const knownSize = oriented.width && oriented.height ? { width: oriented.width, height: oriented.height } : null;
  const full: ReceiptPass[] = [];
  for (const width of FULL_WIDTHS) {
    const pass = await readPass(rawUri, width).catch(() => null);
    if (pass) full.push(pass);
  }
  const bottom = await readBottomPass(rawUri, knownSize).catch(() => null);
  const all = bottom ? [...full, bottom] : full;
  const usable = all.filter((p) => p.quality !== 'unclear' || p.amount.priority >= 2);
  if (usable.length === 0) return { ok: false, reason: 'unclear' };

  const vote = voteAmount(usable.map((p) => p.amount));
  if (vote.amountPaisas === null) return { ok: false, reason: 'no-total' };

  const [best, other] = [...full].sort((a, b) => rank(b) - rank(a)).map((p) => parseReceiptText(p.text));
  const date = best?.date ?? other?.date ?? null;
  const category = best?.category === 'Other' && other ? other.category : (best?.category ?? 'Other');
  return {
    ok: true,
    imageUri: rawUri,
    amountPaisas: vote.amountPaisas,
    amountConfident: vote.confident,
    merchant: best?.merchant ?? other?.merchant ?? null,
    date,
    dateConfident: date !== null,
    category,
  };
}
