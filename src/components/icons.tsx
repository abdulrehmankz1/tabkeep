import type { ComponentType } from 'react';
import Svg, { G, Path } from 'react-native-svg';
import * as Io from 'iconoir-react-native';
import { Baby, Delete, Film, PawPrint, Pill } from 'lucide-react-native';
import { useTheme } from '../theme/useTheme';

export const ICON_SIZES = { sm: 16, md: 20, lg: 24 } as const;
export type IconSize = keyof typeof ICON_SIZES;

export function resolveIconSize(size: number | IconSize): number {
  return typeof size === 'number' ? size : ICON_SIZES[size];
}

interface IconProps {
  size?: number | IconSize;
  color?: string;
}

type LucideIcon = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

const io = (Glyph: (typeof Io)['Plus']): LucideIcon =>
  function IconoirGlyph({ size = 24, color, strokeWidth = 1.75 }) {
    return <Glyph width={size} height={size} color={color} strokeWidth={strokeWidth} />;
  };
const lu = (Glyph: LucideIcon): LucideIcon => Glyph;

const HANDSET_SCALE = 0.42;

export function WhatsAppGlyph({ size = 24, color, strokeWidth = 1.75 }: { size?: number; color?: string; strokeWidth?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
      <G transform={`translate(${12 - 12 * HANDSET_SCALE} ${12 - 12 * HANDSET_SCALE}) scale(${HANDSET_SCALE})`} strokeWidth={(strokeWidth / HANDSET_SCALE) * 0.8}>
        <Path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
      </G>
    </Svg>
  );
}

function ForkSpoonGlyph({ size = 24, color, strokeWidth = 1.75 }: { size?: number; color?: string; strokeWidth?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M4.5 2.5v5a3 3 0 0 0 6 0v-5" />
      <Path d="M7.5 2.5v19" />
      <Path d="M17 2.5c-1.9 0-3.25 2.1-3.25 4.6S15.1 11.5 17 11.5s3.25-1.9 3.25-4.4S18.9 2.5 17 2.5z" />
      <Path d="M17 11.5v10" />
    </Svg>
  );
}

const ICONS = {
  home: io(Io.HomeSimpleDoor),
  users: io(Io.Group),
  chart: io(Io.StatsUpSquare),
  user: io(Io.User),
  receipt: io(Io.Page),
  camera: io(Io.Camera),
  lock: io(Io.Lock),
  plus: io(Io.Plus),
  check: io(Io.Check),
  chevronright: io(Io.NavArrowRight),
  chevronleft: io(Io.NavArrowLeft),
  chevrondown: io(Io.NavArrowDown),
  chevronup: io(Io.NavArrowUp),
  columns: io(Io.ViewColumns3),
  arrowin: io(Io.ArrowDownLeft),
  arrowout: io(Io.ArrowUpRight),
  coffee: io(Io.CoffeeCup),
  building: io(Io.Building),
  zap: io(Io.Flash),
  truck: io(Io.Truck),
  logout: io(Io.LogOut),
  search: io(Io.Search),
  trash: io(Io.Trash),
  warntri: io(Io.WarningTriangle),
  share: io(Io.ShareAndroid),
  x: io(Io.Xmark),
  image: io(Io.MediaImage),
  currency: io(Io.Coins),
  theme: io(Io.HalfMoon),
  sync: io(Io.Refresh),
  info: io(Io.InfoCircle),
  mail: io(Io.Mail),
  link: io(Io.OpenInWindow),
  table: io(Io.Table),
  edit: io(Io.EditPencil),
  rotate: io(Io.RefreshDouble),
  rotateccw: io(Io.Undo),
  crop: io(Io.Crop),
  calculator: io(Io.Calculator),
  arrowup: io(Io.ArrowUpRight),
  arrowdown: io(Io.ArrowDownLeft),
  bell: io(Io.Bell),
  more: io(Io.MoreHoriz),
  languages: io(Io.Language),
  cart: io(Io.Cart),
  bag: io(Io.ShoppingBag),
  utensils: ForkSpoonGlyph,
  car: io(Io.Car),
  fuel: io(Io.GasTank),
  plane: io(Io.Airplane),
  wifi: io(Io.Wifi),
  phone: io(Io.SmartphoneDevice),
  health: io(Io.Heart),
  pill: lu(Pill),
  education: io(Io.GraduationCap),
  gift: io(Io.Gift),
  game: io(Io.Gamepad),
  film: lu(Film),
  dumbbell: io(Io.Gym),
  shirt: io(Io.Shirt),
  paw: lu(PawPrint),
  baby: lu(Baby),
  wrench: io(Io.Tools),
  briefcase: io(Io.Suitcase),
  tag: io(Io.Label),
  grid: io(Io.ViewGrid),
  calendar: io(Io.Calendar),
  clock: io(Io.Clock),
  eye: io(Io.Eye),
  eyeOff: io(Io.EyeClosed),
  cloud: io(Io.Cloud),
  cloudOff: io(Io.CloudXmark),
  download: io(Io.Download),
  filter: io(Io.Filter),
  wallet: io(Io.Wallet),
  transfer: io(Io.DataTransferBoth),
  swap: io(Io.ArrowSeparateVertical),
  refresh: io(Io.Refresh),
  history: io(Io.ClockRotateRight),
  contacts: io(Io.Book),
  minus: io(Io.Minus),
  erase: lu(Delete),
  whatsapp: WhatsAppGlyph,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 24,
  color,
  strokeWidth = 1.75,
}: IconProps & { name: IconName; strokeWidth?: number }) {
  const colors = useTheme();
  const Glyph: LucideIcon = ICONS[name];
  return <Glyph size={resolveIconSize(size)} color={color ?? colors.textPrimary} strokeWidth={strokeWidth} />;
}
