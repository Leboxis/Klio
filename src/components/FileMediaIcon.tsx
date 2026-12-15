import React from 'react';
import { View } from 'react-native';
import {
  File,
  FileArchive,
  FileAudio,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Folder,
} from 'lucide-react-native';
import type { FileItem, MediaKind } from '@/src/core/types';
import { useKlioColors } from '@/src/theme/colors';

interface FileMediaIconProps {
  kind: MediaKind;
  folderColor?: string | null;
  size?: number;
  containerSize?: number;
}

const KIND_ACCENTS: Record<MediaKind, { lightBg: string; darkBg: string; fg: string }> = {
  Folder: { lightBg: '#E8F3FF', darkBg: '#182A42', fg: '#007AFF' },
  Image: { lightBg: '#ECFDF5', darkBg: '#102A22', fg: '#10B981' },
  AnimatedImage: { lightBg: '#F0FDF4', darkBg: '#132A1B', fg: '#22C55E' },
  Video: { lightBg: '#EFF6FF', darkBg: '#16243D', fg: '#3B82F6' },
  Audio: { lightBg: '#FFFBEB', darkBg: '#2E2310', fg: '#F59E0B' },
  Pdf: { lightBg: '#FEF2F2', darkBg: '#331618', fg: '#EF4444' },
  Text: { lightBg: '#F5F3FF', darkBg: '#231D38', fg: '#8B5CF6' },
  Document: { lightBg: '#EEF2FF', darkBg: '#1B203D', fg: '#6366F1' },
  Archive: { lightBg: '#FFF7ED', darkBg: '#302013', fg: '#F97316' },
  Other: { lightBg: '#F4F4F5', darkBg: '#27272A', fg: '#71717A' },
};

export function FileMediaIcon({
  kind,
  folderColor,
  size = 22,
  containerSize = 44,
}: FileMediaIconProps) {
  const colors = useKlioColors();
  const palette = KIND_ACCENTS[kind] ?? KIND_ACCENTS.Other;
  const fg = kind === 'Folder' && folderColor ? folderColor : palette.fg;
  const bg =
    kind === 'Folder' && folderColor
      ? `${folderColor}22`
      : colors.isDark
        ? palette.darkBg
        : palette.lightBg;

  const iconProps = { size, color: fg, strokeWidth: 1.9 };

  const renderGlyph = () => {
    switch (kind) {
      case 'Folder':
        return <Folder {...iconProps} fill={`${fg}28`} />;
      case 'Image':
      case 'AnimatedImage':
        return <FileImage {...iconProps} />;
      case 'Video':
        return <FileVideo {...iconProps} />;
      case 'Audio':
        return <FileAudio {...iconProps} />;
      case 'Pdf':
        return <FileText {...iconProps} />;
      case 'Text':
        return <FileCode2 {...iconProps} />;
      case 'Document':
        return <FileSpreadsheet {...iconProps} />;
      case 'Archive':
        return <FileArchive {...iconProps} />;
      default:
        return <File {...iconProps} />;
    }
  };

  const radius = Math.max(8, Math.round(containerSize * 0.26));

  return (
    <View
      style={{
        width: containerSize,
        height: containerSize,
        borderRadius: radius,
        backgroundColor: bg,
        borderWidth: 1,
        borderColor: colors.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {renderGlyph()}
    </View>
  );
}

export function isVisualMedia(file: FileItem): boolean {
  return (
    file.media_kind === 'Image' ||
    file.media_kind === 'AnimatedImage' ||
    file.media_kind === 'Video'
  );
}
