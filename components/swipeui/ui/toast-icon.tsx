// swipeui:toast@5.1.3
import Svg, { Path } from 'react-native-svg';

/** Small original 24-unit status symbols; the close mark has its own 44pt parent target. */
export function ToastIcon({
  kind,
  color,
}: {
  kind: 'info' | 'success' | 'warning' | 'error' | 'close' | 'up' | 'down';
  color: string;
}) {
  const circle = 'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0';
  const path =
    kind === 'down'
      ? 'M6 9l6 6 6-6'
      : kind === 'up'
        ? 'M6 15l6-6 6 6'
        : kind === 'close'
          ? 'M7 7l10 10M17 7L7 17'
          : kind === 'success'
            ? `${circle}M7.5 12l3 3L17 8.5`
            : kind === 'error'
              ? `${circle}M8.5 8.5l7 7M15.5 8.5l-7 7`
              : kind === 'warning'
                ? 'M12 3L22 20H2L12 3M12 9v5M12 17v.1'
                : `${circle}M12 11v6M12 7v.1`;
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" accessible={false}>
      <Path
        d={path}
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}
