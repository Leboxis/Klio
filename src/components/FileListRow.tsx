import React, { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Check, Ellipsis, Heart, Link2, Lock, Play } from 'lucide-react-native';
import { formatRelativeDate } from '@/src/core/format';
import { klioEngine } from '@/src/core/klioEngine';
import type { Category, FileItem, ThumbQualityMode } from '@/src/core/types';
import { useKlioColors } from '@/src/theme/colors';
import { FileMediaIcon, isVisualMedia } from './FileMediaIcon';

interface FileListRowProps {
  file: FileItem;
  thumbMode: ThumbQualityMode;
  proxyReady: boolean;
  categoriesById: Map<number, Category>;
  isTrashed?: boolean;
  selected?: boolean;
  selectionMode?: boolean;
  onPress: (file: FileItem) => void;
  onLongPress: (file: FileItem) => void;
  onInspect: (file: FileItem) => void;
}

export const FileListRow = memo(function FileListRow({
  file,
  thumbMode,
  proxyReady,
  categoriesById,
  isTrashed = false,
  selected = false,
  selectionMode = false,
  onPress,
  onLongPress,
  onInspect,
}: FileListRowProps) {
  const colors = useKlioColors();
  const visual = isVisualMedia(file);
  const thumbUri =
    proxyReady && (file.has_thumbnail || visual)
      ? klioEngine.buildThumbUrl(file, thumbMode, isTrashed)
      : null;

  const metaParts: string[] = [];
  if (file.media_kind === 'Folder') {
    metaParts.push('Dossier');
  } else if (file.formatted_size) {
    metaParts.push(file.formatted_size);
  }
  const dateStr = formatRelativeDate(file.last_modified_at ?? file.added_at);
  if (dateStr !== '—') metaParts.push(dateStr);

  const fileCats = file.category_ids
    .map((id) => categoriesById.get(id))
    .filter((c): c is Category => Boolean(c))
    .slice(0, 3);

  return (
    <Pressable
      onPress={() => onPress(file)}
      onLongPress={() => onLongPress(file)}
      delayLongPress={260}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 10,
        marginHorizontal: 16,
        marginVertical: 3,
        borderRadius: 14,
        backgroundColor: selected ? colors.accentSoft : colors.card,
        borderWidth: 1,
        borderColor: selected ? colors.accent : colors.border,
        gap: 12,
        opacity: pressed ? 0.9 : 1,
        transform: [{ scale: pressed ? 0.99 : 1 }],
      })}
    >
      {selectionMode && (
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: 999,
            backgroundColor: selected ? colors.accent : 'transparent',
            borderWidth: 1.5,
            borderColor: selected ? colors.accent : colors.muted,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {selected && <Check size={13} color="#FFFFFF" strokeWidth={2.8} />}
        </View>
      )}

      {thumbUri ? (
        <View
          style={{
            width: 46,
            height: 46,
            borderRadius: 10,
            overflow: 'hidden',
            backgroundColor: colors.elevated,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          <Image
            source={{ uri: thumbUri }}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
            transition={120}
            cachePolicy="memory-disk"
          />
          {file.media_kind === 'Video' && (
            <View
              style={{
                position: 'absolute',
                inset: 0,
                backgroundColor: 'rgba(0,0,0,0.24)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Play size={14} color="#FFFFFF" fill="#FFFFFF" />
            </View>
          )}
        </View>
      ) : (
        <FileMediaIcon kind={file.media_kind} folderColor={file.color} size={22} containerSize={46} />
      )}

      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text
            numberOfLines={1}
            style={{
              flexShrink: 1,
              fontSize: 15,
              fontWeight: '600',
              color: colors.text,
              letterSpacing: -0.25,
            }}
          >
            {file.name}
          </Text>
          {file.is_favorite && <Heart size={13} color={colors.favorite} fill={colors.favorite} />}
          {file.has_sharelink && <Link2 size={13} color={colors.accent} />}
          {file.is_locked && <Lock size={13} color={colors.warning} />}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text
            numberOfLines={1}
            style={{
              fontSize: 12.5,
              color: colors.muted,
              fontVariant: ['tabular-nums'],
            }}
          >
            {metaParts.join(' · ')}
          </Text>
          {fileCats.length > 0 && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              {fileCats.map((cat) => (
                <View
                  key={cat.id}
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 999,
                    backgroundColor: cat.color || colors.accent,
                  }}
                />
              ))}
            </View>
          )}
        </View>
      </View>

      {!selectionMode && (
        <Pressable
          onPress={() => onInspect(file)}
          hitSlop={10}
          style={({ pressed }) => ({
            width: 34,
            height: 34,
            borderRadius: 999,
            backgroundColor: pressed ? colors.elevated : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          })}
          accessibilityLabel={`Options pour ${file.name}`}
        >
          <Ellipsis size={18} color={colors.muted} />
        </Pressable>
      )}
    </Pressable>
  );
});
