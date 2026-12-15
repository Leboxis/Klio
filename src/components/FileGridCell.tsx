import React, { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Check, Heart, Link2, Lock, Play } from 'lucide-react-native';
import { formatDuration } from '@/src/core/format';
import { klioEngine } from '@/src/core/klioEngine';
import type { FileItem, ThumbQualityMode, VideoMeta } from '@/src/core/types';
import { useKlioColors } from '@/src/theme/colors';
import { FileMediaIcon, isVisualMedia } from './FileMediaIcon';

interface FileGridCellProps {
  file: FileItem;
  columns: 2 | 3 | 4;
  thumbMode: ThumbQualityMode;
  proxyReady: boolean;
  isTrashed?: boolean;
  videoMeta?: VideoMeta;
  selected?: boolean;
  selectionMode?: boolean;
  onPress: (file: FileItem) => void;
  onLongPress: (file: FileItem) => void;
}

export const FileGridCell = memo(function FileGridCell({
  file,
  columns,
  thumbMode,
  proxyReady,
  isTrashed = false,
  videoMeta,
  selected = false,
  selectionMode = false,
  onPress,
  onLongPress,
}: FileGridCellProps) {
  const colors = useKlioColors();
  const visual = isVisualMedia(file);
  const thumbUri =
    proxyReady && (file.has_thumbnail || visual)
      ? klioEngine.buildThumbUrl(file, thumbMode, isTrashed)
      : null;

  const isCompact = columns === 4;
  const durationLabel =
    file.media_kind === 'Video' && videoMeta?.duration_secs
      ? formatDuration(videoMeta.duration_secs)
      : '';

  return (
    <Pressable
      onPress={() => onPress(file)}
      onLongPress={() => onLongPress(file)}
      delayLongPress={260}
      style={({ pressed }) => ({
        flex: 1,
        margin: columns === 4 ? 3 : 5,
        borderRadius: columns === 4 ? 10 : 14,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: selected ? colors.accent : colors.border,
        overflow: 'hidden',
        transform: [{ scale: pressed ? 0.975 : 1 }],
      })}
    >
      <View
        style={{
          aspectRatio: 1,
          width: '100%',
          backgroundColor: colors.elevated,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        {thumbUri ? (
          <Image
            source={{ uri: thumbUri }}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
            transition={140}
            cachePolicy="memory-disk"
          />
        ) : (
          <FileMediaIcon
            kind={file.media_kind}
            folderColor={file.color}
            size={isCompact ? 22 : 28}
            containerSize={isCompact ? 44 : 56}
          />
        )}

        {/* Video badge */}
        {file.media_kind === 'Video' && (
          <View
            style={{
              position: 'absolute',
              bottom: 6,
              right: 6,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 3,
              backgroundColor: 'rgba(18, 18, 22, 0.78)',
              paddingHorizontal: 6,
              paddingVertical: 3,
              borderRadius: 999,
            }}
          >
            <Play size={10} color="#FFFFFF" fill="#FFFFFF" />
            {durationLabel ? (
              <Text
                style={{
                  color: '#FFFFFF',
                  fontSize: 10,
                  fontWeight: '600',
                  fontVariant: ['tabular-nums'],
                }}
              >
                {durationLabel}
              </Text>
            ) : null}
          </View>
        )}

        {/* Top-left indicators: Favorite / Share / Lock */}
        {(file.is_favorite || file.has_sharelink || file.is_locked) && !selectionMode && (
          <View
            style={{
              position: 'absolute',
              top: 6,
              left: 6,
              flexDirection: 'row',
              gap: 4,
            }}
          >
            {file.is_favorite && (
              <View
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 999,
                  backgroundColor: 'rgba(18, 18, 22, 0.7)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Heart size={11} color="#FB7185" fill="#FB7185" />
              </View>
            )}
            {file.has_sharelink && (
              <View
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 999,
                  backgroundColor: 'rgba(18, 18, 22, 0.7)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Link2 size={11} color="#389BFF" />
              </View>
            )}
            {file.is_locked && (
              <View
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 999,
                  backgroundColor: 'rgba(18, 18, 22, 0.7)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Lock size={11} color="#FBBF24" />
              </View>
            )}
          </View>
        )}

        {/* Multi-selection checkmark */}
        {selectionMode && (
          <View
            style={{
              position: 'absolute',
              top: 7,
              right: 7,
              width: 22,
              height: 22,
              borderRadius: 999,
              backgroundColor: selected ? colors.accent : 'rgba(18, 18, 22, 0.52)',
              borderWidth: 1.5,
              borderColor: selected ? colors.accent : '#FFFFFF',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {selected && <Check size={13} color="#FFFFFF" strokeWidth={2.8} />}
          </View>
        )}
      </View>

      {!isCompact && (
        <View style={{ paddingHorizontal: 10, paddingVertical: 8, gap: 2 }}>
          <Text
            numberOfLines={1}
            style={{
              fontSize: 13,
              fontWeight: '600',
              color: colors.text,
              letterSpacing: -0.2,
            }}
          >
            {file.name}
          </Text>
          <Text
            numberOfLines={1}
            style={{
              fontSize: 11,
              color: colors.muted,
              fontVariant: ['tabular-nums'],
            }}
          >
            {file.media_kind === 'Folder' ? 'Dossier' : file.formatted_size || '—'}
          </Text>
        </View>
      )}
    </Pressable>
  );
});
