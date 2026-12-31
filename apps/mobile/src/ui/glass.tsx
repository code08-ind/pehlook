import { color, frost, radius, size, space, type GradientName } from '@pehlook/tokens';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  Platform,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
  type ImageSourcePropType,
  type TextInputProps,
} from 'react-native';
import { BlurTargetView } from 'expo-blur';
import { Path, Svg } from 'react-native-svg';
import { t } from '../lib/text';
import {
  BlurTargetProvider,
  Button,
  fontFamily,
  Frost,
  Icon,
  IconButton,
  Photo,
  Press,
  Surface,
  Text,
  useHighContrast,
  useLineHeight,
  type IconName,
} from './base';
import { onKeys } from './slide';

/** The Glass set, copied from R2 to R5. See docs/08-UI-UX-Design.md section 9.2. */

export function ProfileHeader({
  name,
  text,
  photo,
  search,
  alerts,
}: {
  name: string;
  text: string;
  photo?: ImageSourcePropType;
  search: { label: string; onPress: () => void };
  alerts: { label: string; onPress: () => void; dot?: boolean };
}) {
  return (
    <View style={styles.profile}>
      <Photo source={photo} side={56} corner={18} />
      <View style={styles.profileName}>
        <Text variant="heading" numberOfLines={1}>
          {name}
        </Text>
        <Text variant="label" quiet numberOfLines={1}>
          {text}
        </Text>
      </View>
      <IconButton icon="search" {...search} />
      <IconButton icon="bell" {...alerts} />
    </View>
  );
}

export type Status = 'done' | 'locked' | { icon: IconName } | { percent: number };

/** Periwinkle with a tick, pink with a lock, a ring with a percentage, or a white icon tile. */
export function StatusTile({ status }: { status: Status }) {
  if (typeof status === 'object' && 'percent' in status) {
    const percent = Math.min(100, Math.max(0, status.percent));
    // A rounded square drawn from the top middle, so the ring fills clockwise.
    const ring =
      'M24 2H30A16 16 0 0 1 46 18V30A16 16 0 0 1 30 46H18A16 16 0 0 1 2 30V18A16 16 0 0 1 18 2Z';
    const length = 48 + 32 * Math.PI;
    return (
      <View style={styles.tile}>
        <Svg width={size.tile} height={size.tile} style={StyleSheet.absoluteFill}>
          <Path d={ring} fill={color.glass.white} stroke={color.glass.track} strokeWidth={2.5} />
          {percent > 0 && (
            <Path
              d={ring}
              fill="none"
              stroke={color.chart.peri}
              strokeWidth={2.5}
              strokeDasharray={[(length * percent) / 100, length]}
            />
          )}
        </Svg>
        <Text variant="label" maxFontSizeMultiplier={1.2} style={styles.percent}>
          {`${Math.round(percent)}%`}
        </Text>
      </View>
    );
  }
  const [fill, icon] =
    status === 'done'
      ? (['tilePeri', 'check'] as const)
      : status === 'locked'
        ? (['tilePink', 'lock'] as const)
        : ([color.glass.white, status.icon] as const);
  return (
    <View style={styles.tile}>
      <Surface fill={fill} corner={radius.glass.tile} />
      <Icon name={icon} />
    </View>
  );
}

/** Opens to white, with its sub-rows in a gradient panel. */
export function ExpandingRow({
  title,
  status,
  open,
  onToggle,
  disabled,
  children,
}: {
  title: string;
  status: Status;
  open: boolean;
  onToggle: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <View>
      <Surface fill={open ? color.glass.white : color.glass.row} corner={radius.glass.card} />
      <Press
        aria-expanded={open}
        corner={radius.glass.row}
        disabled={disabled}
        onPress={onToggle}
        style={styles.expandingRow}
      >
        <StatusTile status={status} />
        <Text variant="heading" style={styles.fill}>
          {title}
        </Text>
        <Icon name={open ? 'up' : 'down'} />
      </Press>
      {open && (
        <View style={styles.subPanel}>
          <Surface fill="sub" corner={radius.glass.inner} />
          {children}
        </View>
      )}
    </View>
  );
}

/** Keeps its size and place when selected, so nothing moves. */
export function SubRow({
  title,
  icon,
  selected,
  onPress,
  disabled,
}: {
  title: string;
  icon: IconName;
  selected?: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Press
      // Browsers only know a pressed button, and phones only a selected one.
      {...(Platform.OS === 'web' ? { 'aria-pressed': selected } : { 'aria-selected': selected })}
      disabled={disabled}
      onPress={onPress}
      style={styles.subRow}
    >
      {selected && <Surface fill="blackGlass" corner={radius.glass.button} />}
      <StatusTile status={{ icon }} />
      <Text
        variant="row"
        quiet
        ink={selected ? color.glass.onInk : color.glass.ink}
        style={styles.fill}
      >
        {title}
      </Text>
    </Press>
  );
}

export interface CameraControl {
  icon: IconName;
  label: string;
  onPress: () => void;
  /** The red last button. */
  red?: boolean;
  disabled?: boolean;
}

function CameraButton({
  icon,
  label,
  onPress,
  red,
  disabled,
  strength,
}: CameraControl & { strength: number }) {
  return (
    <Press aria-label={label} disabled={disabled} onPress={onPress} style={styles.cameraButton}>
      {red ? (
        <View
          style={[
            StyleSheet.absoluteFill,
            { borderRadius: radius.glass.button, backgroundColor: color.status.alert },
          ]}
        />
      ) : (
        <Frost corner={radius.glass.button} strength={strength} over={color.glass.ink} />
      )}
      <Icon name={icon} ink={color.glass.onInk} />
    </Press>
  );
}

/** A picture that fills the screen: scan, guided photo, AR and preview. */
export function CameraScreen({
  picture,
  title,
  text,
  left,
  right,
  controls,
  controlsLabel,
  top,
  bottom,
}: {
  picture: ReactNode;
  title: string;
  text?: string;
  left: CameraControl;
  right?: CameraControl;
  controls: readonly CameraControl[];
  controlsLabel: string;
  /** Space for the phone's status bar and home bar. */
  top: number;
  bottom: number;
}) {
  const behind = useRef<ComponentRef<typeof View>>(null);
  const contrast = useHighContrast();
  return (
    <View style={styles.camera}>
      <BlurTargetView ref={behind} style={StyleSheet.absoluteFill}>
        {picture}
      </BlurTargetView>
      <BlurTargetProvider value={behind}>
        <View style={[styles.cameraTop, { paddingTop: top + space.margin }]}>
          <CameraButton {...left} strength={frost.cameraTop} />
          <View style={[styles.cameraTitle, contrast && { backgroundColor: color.glass.ink }]}>
            <Text
              variant="title"
              quiet
              role="heading"
              ink={color.glass.onInk}
              style={styles.centred}
            >
              {title}
            </Text>
            {text && (
              <Text variant="label" quiet ink={color.glass.onInk} style={styles.centred}>
                {text}
              </Text>
            )}
          </View>
          {right ? (
            <CameraButton {...right} strength={frost.cameraTop} />
          ) : (
            <View style={{ width: size.button }} />
          )}
        </View>
        <View
          role="group"
          aria-label={controlsLabel}
          style={[styles.cameraControls, { paddingBottom: bottom + space.bottom }]}
        >
          {controls.map((control) => (
            <CameraButton key={control.label} {...control} strength={frost.cameraControl} />
          ))}
        </View>
      </BlurTargetProvider>
    </View>
  );
}

/** Received messages are white and sent ones are black glass. */
export function Message({
  name,
  time,
  text,
  sent,
  photo,
  children,
}: {
  name: string;
  time: string;
  text: string;
  sent?: boolean;
  photo?: ImageSourcePropType;
  /** An `ActionMessage` inside the bubble. */
  children?: ReactNode;
}) {
  const contrast = useHighContrast();
  const ink = sent ? color.glass.onInk : color.glass.ink;
  return (
    <View style={styles.message}>
      {sent ? (
        <View style={{ width: size.small }} />
      ) : (
        <Photo source={photo} side={40} corner={14} />
      )}
      <View style={styles.bubble}>
        <Surface fill={sent ? 'blackGlass' : color.glass.bubble} corner={radius.glass.bubble} />
        <View style={styles.messageTop}>
          <Text ink={ink} style={styles.shrink}>
            {name}
          </Text>
          <View style={styles.messageTime}>
            {sent && <Icon name="sent" side={16} ink={ink} />}
            <Text variant="label" quiet ink={sent || contrast ? ink : color.glass.time}>
              {time}
            </Text>
          </View>
        </View>
        <Text ink={ink}>{text}</Text>
        {children}
      </View>
    </View>
  );
}

/** A product or vote inside a chat. */
export function ActionMessage({
  text,
  pictures,
  action,
}: {
  text: string;
  pictures?: ReactNode;
  action: { label: string; onPress: () => void };
}) {
  return (
    <View style={styles.actionMessage}>
      <Surface fill="promo" corner={radius.glass.black} />
      <View style={styles.actionTop}>
        <Text ink={color.glass.onInk} style={styles.fill}>
          {text}
        </Text>
        {pictures}
      </View>
      <Press corner={10} hitSlop={8} onPress={action.onPress} style={styles.actionButton}>
        <Text variant="label">{action.label}</Text>
      </Press>
    </View>
  );
}

export function AttachmentChip({
  icon,
  children,
  onPress,
  disabled,
}: {
  icon: IconName;
  children: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Press
      corner={radius.glass.chip}
      disabled={disabled}
      hitSlop={{ top: 6, bottom: 6 }}
      onPress={onPress}
      style={styles.attachment}
    >
      <Surface fill={color.glass.bubble} corner={radius.glass.chip} />
      <Icon name={icon} side={18} />
      <Text variant="label">{children}</Text>
    </Press>
  );
}

/** Five whole lines fit before the field scrolls, so no line is cut in half. */
const INPUT_LINE = 20;

/** The label is read aloud. The placeholder only shows an example. */
export function MessageField({
  label,
  value,
  onSend,
  ...rest
}: Omit<TextInputProps, 'style'> & { label: string; value: string; onSend: () => void }) {
  const [focused, setFocused] = useState(false);
  const contrast = useHighContrast();
  const lineHeight = useLineHeight();
  const { fontScale } = useWindowDimensions();
  return (
    <View style={styles.fieldRow}>
      <View style={styles.field}>
        <Surface fill={color.glass.white} corner={radius.glass.button} />
        <TextInput
          {...rest}
          aria-label={label}
          multiline
          rows={1}
          value={value}
          placeholderTextColor={contrast ? color.glass.ink : color.glass.quiet}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[
            styles.input,
            { lineHeight: lineHeight(INPUT_LINE), maxHeight: 36 + 5 * INPUT_LINE * fontScale },
            focused && styles.inputFocused,
          ]}
        />
      </View>
      <Press
        aria-label={t('ui.send')}
        disabled={value.trim() === ''}
        onPress={onSend}
        style={styles.send}
      >
        <Surface fill="blackGlass" corner={radius.glass.button} />
        <Icon name="send" side={20} ink={color.glass.onInk} />
      </Press>
    </View>
  );
}

/** Offers, items to compare and shop items. */
export function GradientCard({
  tone,
  title,
  text,
  date,
  action,
  alert,
}: {
  tone: Extract<GradientName, 'pink' | 'peri' | 'coral' | 'orchid'>;
  title: string;
  text?: string;
  date?: string;
  action?: { label: string; onPress: () => void };
  alert?: { label: string; onPress: () => void; on?: boolean };
}) {
  return (
    <View style={styles.gradientCard}>
      <Surface fill={tone} corner={radius.glass.card} />
      <View style={styles.gradientTop}>
        <View style={styles.fill}>
          <Text variant="title" role="heading" level={2}>
            {title}
          </Text>
          {text && <Text quiet>{text}</Text>}
        </View>
        {alert && (
          <Press
            role="switch"
            aria-label={alert.label}
            aria-checked={!!alert.on}
            corner={radius.glass.chip}
            hitSlop={4}
            onPress={alert.onPress}
            style={styles.bell}
          >
            <Surface
              fill={alert.on ? 'blackGlass' : color.glass.white}
              opacity={alert.on ? 1 : frost.chip}
              corner={radius.glass.chip}
            />
            <Icon name="bell" side={20} ink={alert.on ? color.glass.onInk : color.glass.ink} />
          </Press>
        )}
      </View>
      {(date || action) && (
        <View style={styles.gradientBottom}>
          {date ? (
            <View accessible style={styles.date}>
              <Surface fill={color.glass.white} opacity={frost.chip} corner={radius.glass.chip} />
              <Icon name="calendar" side={20} />
              <Text variant="label">{date}</Text>
            </View>
          ) : (
            <View />
          )}
          {action && (
            <Button small icon="arrowRight" onPress={action.onPress}>
              {action.label}
            </Button>
          )}
        </View>
      )}
    </View>
  );
}

const clampShare = (share: number) => Math.min(1, Math.max(0, share));

/** `share` runs from 0 to 1. `value` is how a person reads it, such as "65 of 100". */
export function ThickProgress({
  label,
  value,
  share,
  tone = 'peri',
}: {
  label: string;
  value: string;
  share: number;
  tone?: 'peri' | 'pink';
}) {
  const done = clampShare(share);
  return (
    <View
      accessible
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(done * 100)}
      aria-valuetext={value}
      style={{ gap: 8 }}
    >
      <View style={styles.progressTop}>
        <Text style={styles.shrink}>{label}</Text>
        <Text>{value}</Text>
      </View>
      <View style={[styles.track, { backgroundColor: color.track[tone] }]}>
        {done > 0 && (
          <View style={{ width: `${done * 100}%`, height: '100%' }}>
            <Surface fill={tone === 'peri' ? 'barPeri' : 'barPink'} corner={radius.glass.chip} />
          </View>
        )}
      </View>
    </View>
  );
}

/** Vote results and top items. */
export function PersonRow({
  name,
  figure,
  share,
  photo,
  fallback,
}: {
  name: string;
  figure: string;
  share: number;
  photo?: ImageSourcePropType;
  fallback?: IconName;
}) {
  return (
    <View accessible style={styles.person}>
      <Photo source={photo} fallback={fallback} side={56} corner={18} />
      <View style={[styles.fill, { gap: 8 }]}>
        <Text numberOfLines={1}>{name}</Text>
        <View style={styles.thinTrack}>
          <View style={[styles.thinBar, { width: `${clampShare(share) * 100}%` }]} />
        </View>
      </View>
      <Text variant="number" quiet>
        {figure}
      </Text>
    </View>
  );
}

/** The options open below and push the page down, so they never cover anything. */
export function DropDown<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const chosen = options.find((option) => option.value === value)?.label ?? '';
  return (
    <View
      style={styles.dropDown}
      {...onKeys(({ key, currentTarget }) => {
        if (key !== 'Escape' || !open) return false;
        setOpen(false);
        (currentTarget as HTMLElement).querySelector<HTMLElement>('[aria-expanded]')?.focus();
        return true;
      })}
    >
      <Surface fill={color.glass.white} corner={radius.glass.chip} />
      <Press
        aria-label={`${label}: ${chosen}`}
        aria-expanded={open}
        corner={radius.glass.chip}
        onPress={() => setOpen(!open)}
        style={styles.dropTop}
      >
        <Text style={styles.shrink}>{chosen}</Text>
        <Icon name={open ? 'up' : 'down'} side={20} />
      </Press>
      {open && (
        <View role="radiogroup" aria-label={label}>
          {options.map((option) => (
            <Press
              key={option.value}
              role="radio"
              aria-checked={option.value === value}
              corner={radius.glass.chip}
              onPress={() => {
                setOpen(false);
                onChange(option.value);
              }}
              style={styles.dropTop}
            >
              <Text style={styles.shrink}>{option.label}</Text>
              {option.value === value && <Icon name="check" side={20} />}
            </Press>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  centred: { textAlign: 'center' },
  profile: { flexDirection: 'row', alignItems: 'center', gap: space.button },
  profileName: { flex: 1, minWidth: 0, gap: 1, paddingLeft: 4 },
  tile: { width: size.tile, height: size.tile, alignItems: 'center', justifyContent: 'center' },
  percent: { letterSpacing: -0.4 },
  expandingRow: {
    minHeight: size.row,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 9,
    paddingLeft: 10,
    paddingRight: 18,
  },
  subPanel: { margin: 6, marginTop: 8, paddingVertical: 8, paddingHorizontal: 6, gap: 8 },
  subRow: {
    minHeight: size.selectedRow,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 7,
    paddingLeft: 7,
    paddingRight: 12,
  },
  camera: { flex: 1, justifyContent: 'space-between', backgroundColor: color.glass.ink },
  cameraTop: { flexDirection: 'row', gap: 12, paddingHorizontal: space.margin },
  cameraTitle: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.glass.chip,
  },
  cameraButton: {
    width: size.button,
    height: size.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraControls: { flexDirection: 'row', justifyContent: 'center', gap: space.button },
  message: { flexDirection: 'row', alignItems: 'flex-end', gap: space.button },
  bubble: { flex: 1, gap: 8, paddingHorizontal: 15, paddingVertical: 14 },
  messageTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  messageTime: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionMessage: { gap: 14, padding: 14, marginTop: 4 },
  actionTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  actionButton: {
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: color.glass.white,
  },
  attachment: {
    minHeight: 37,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
  },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: space.button },
  field: { flex: 1 },
  input: {
    // Without this a browser paints the white shape over the words.
    position: 'relative',
    zIndex: 1,
    minHeight: 57,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 18,
    borderRadius: radius.glass.button,
    color: color.glass.ink,
    fontFamily: fontFamily.main,
    fontSize: 15,
    outlineStyle: 'solid',
    outlineColor: color.glass.ink,
    outlineOffset: 2,
    outlineWidth: 0,
  },
  inputFocused: { outlineWidth: 2 },
  send: { width: 54, height: 54, alignItems: 'center', justifyContent: 'center' },
  gradientCard: { gap: 24, padding: 20 },
  gradientTop: { flexDirection: 'row', gap: 12 },
  gradientBottom: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: space.button,
  },
  bell: { width: size.small, height: size.small, alignItems: 'center', justifyContent: 'center' },
  date: {
    minHeight: size.small,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  progressTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  track: { height: 44, borderRadius: radius.glass.chip },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thinTrack: { height: 8, borderRadius: 4, backgroundColor: color.glass.track, overflow: 'hidden' },
  thinBar: { height: 8, borderRadius: 4, backgroundColor: color.glass.ink },
  dropDown: { alignSelf: 'flex-start' },
  dropTop: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 14,
  },
});
