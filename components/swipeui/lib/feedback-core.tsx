// swipeui:feedback-core@1.1.0
import Svg, { Path } from 'react-native-svg';
import { useCSSVariable } from 'uniwind';

/** Semantic status independent of a surface's appearance. */
export type FeedbackTone = 'neutral' | 'info' | 'success' | 'warning' | 'error';
/** Original built-in status and empty-state affordances. */
export type FeedbackGlyphName =
  | FeedbackTone
  | 'offline'
  | 'server'
  | 'clock'
  | 'search'
  | 'team'
  | 'inbox'
  | 'files'
  | 'retry'
  | 'copy'
  | 'close';
const PATHS: Record<FeedbackGlyphName, string> = {
  neutral: 'M4 6h16M4 12h12M4 18h8',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 11v6M12 7v.1',
  success: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M7.5 12l3 3 6-6',
  warning: 'M12 3 22 20H2L12 3M12 9v5M12 17v.1',
  error: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v6M12 17v.1',
  offline:
    'M3 3l18 18M2 8a17 17 0 0 1 4-2M10 5a17 17 0 0 1 12 3M5 12a11 11 0 0 1 5-2M15 10a11 11 0 0 1 4 2M8 16a6 6 0 0 1 7-1M12 20h.01',
  server: 'M4 4h16v6H4zM4 14h16v6H4zM7 7h.01M7 17h.01M16 7h2M16 17h2',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2',
  search: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14M15 15l6 6',
  team: 'M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8M2 21v-3a6 6 0 0 1 12 0v3M16 4a4 4 0 0 1 0 8M18 16h4M20 14v4',
  inbox: 'M4 4h16l2 12v4H2v-4L4 4M2 15h6l2 3h4l2-3h6',
  files: 'M3 6h7l2 2h9v12H3zM3 6V4h7l2 2',
  retry: 'M20 8a8 8 0 1 0 0 8M20 3v5h-5',
  copy: 'M8 8h12v13H8zM16 8V3H3v13h5',
  close: 'M6 6l12 12M18 6 6 18',
};
/** Token colour for a status. */
export function useFeedbackColor(tone: FeedbackTone = 'neutral') {
  return String(
    useCSSVariable(
      tone === 'neutral'
        ? '--color-foreground'
        : tone === 'error'
          ? '--color-destructive'
          : `--color-${tone}`,
    ),
  );
}
/** Decorative glyph; its parent carries the accessible message. */
export type FeedbackGlyphProps = {
  /** Authored decorative symbol. */ name: FeedbackGlyphName;
  /** Semantic token colour. @default 'neutral' */ tone?: FeedbackTone;
  /** Glyph diameter in points. @default 24 */ size?: number;
  /** Caller colour override. @default semantic token */ color?: string;
  /** Stroke weight in the glyph's 24-unit view box. @default 1.75 */ strokeWidth?: number;
};
export function FeedbackGlyph({
  name,
  tone = 'neutral',
  size = 24,
  color: override,
  strokeWidth = 1.75,
}: FeedbackGlyphProps) {
  const color = useFeedbackColor(tone);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      <Path
        d={PATHS[name]}
        stroke={override ?? color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}
/** Reusable notice names, suitable for alerts and floating notifications. */
export type FeedbackPreset = keyof typeof FEEDBACK_PRESETS;
export const FEEDBACK_PRESETS = {
  offline: {
    title: 'Wi-Fi disconnected',
    description: 'Your changes will sync when you reconnect.',
    tone: 'warning',
    glyph: 'offline',
  },
  maintenance: {
    title: 'Scheduled maintenance',
    description: 'Some services will be temporarily unavailable. Please try again later.',
    tone: 'warning',
    glyph: 'clock',
  },
  'load-failed': {
    title: 'Items couldn’t load',
    description: 'Check your connection and try again.',
    tone: 'error',
    glyph: 'retry',
  },
  'server-unreachable': {
    title: 'Server unavailable',
    description: 'We couldn’t reach the server. Please try again shortly.',
    tone: 'error',
    glyph: 'server',
  },
  timeout: {
    title: 'Request timed out',
    description: 'The server took too long to respond. Try again.',
    tone: 'error',
    glyph: 'clock',
  },
  'slow-request': {
    title: 'Taking a little longer',
    description: 'Your request is still running. You can keep this screen open.',
    tone: 'info',
    glyph: 'clock',
  },
  saved: {
    title: 'Changes saved',
    description: 'Your latest changes are ready.',
    tone: 'success',
    glyph: 'success',
  },
  copied: { title: 'Copied', description: undefined, tone: 'success', glyph: 'copy' },
  sent: { title: 'Message sent', description: undefined, tone: 'success', glyph: 'success' },
  uploaded: { title: 'Upload complete', description: undefined, tone: 'success', glyph: 'files' },
  reconnected: {
    title: 'You’re back online',
    description: undefined,
    tone: 'success',
    glyph: 'success',
  },
} as const;
/** A custom title or a preset is required; explicit props override preset content. */
export type FeedbackContent = (
  { preset: FeedbackPreset; title?: string } | { preset?: undefined; title: string }
) & {
  /** Optional detail; null removes the preset detail. @default preset detail */
  description?: string | null;
  /** Semantic status override. @default preset tone or info */
  tone?: FeedbackTone;
};
/** Resolve a reusable notice without supplying application behaviour. */
export function resolveFeedback(content: FeedbackContent) {
  const preset = content.preset ? FEEDBACK_PRESETS[content.preset] : undefined;
  return {
    title: content.title ?? preset?.title ?? '',
    description: content.description === undefined ? preset?.description : content.description,
    tone: content.tone ?? preset?.tone ?? 'info',
    glyph: preset?.glyph,
  };
}
