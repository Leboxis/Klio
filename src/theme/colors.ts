import { useTheme } from '@/components/swipeui/lib/theme';

export interface KlioPalette {
  isDark: boolean;
  bg: string;
  card: string;
  elevated: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accentSoft: string;
  success: string;
  warning: string;
  destructive: string;
  folder: string;
  favorite: string;
}

const LIGHT: KlioPalette = {
  isDark: false,
  bg: '#FAFAFA',
  card: '#FFFFFF',
  elevated: '#EBEBEB',
  border: '#E5E5EA',
  text: '#18181A',
  muted: '#6E6E73',
  accent: '#007AFF',
  accentSoft: '#E8F3FF',
  success: '#10B981',
  warning: '#D97706',
  destructive: '#DC2626',
  folder: '#007AFF',
  favorite: '#F43F5E',
};

const DARK: KlioPalette = {
  isDark: true,
  bg: '#18181A',
  card: '#1E1F22',
  elevated: '#26272B',
  border: '#2E2F36',
  text: '#F5F5F7',
  muted: '#9898A2',
  accent: '#389BFF',
  accentSoft: '#182A42',
  success: '#34D399',
  warning: '#FBBF24',
  destructive: '#F87171',
  folder: '#389BFF',
  favorite: '#FB7185',
};

export function useKlioColors(): KlioPalette {
  const { resolvedScheme } = useTheme();
  return resolvedScheme === 'dark' ? DARK : LIGHT;
}
