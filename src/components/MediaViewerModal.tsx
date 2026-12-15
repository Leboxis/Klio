import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import { Download, Heart, Info, Share2, X } from 'lucide-react-native';
import { ThinkingOrb } from '@/components/libraries-dev/thinking-orbs';
import { klioEngine } from '@/src/core/klioEngine';
import type { FileItem } from '@/src/core/types';
import { useKlioStore } from '@/src/store/klioStore';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

function VideoSlide({ file, isActive }: { file: FileItem; isActive: boolean }) {
  const uri = klioEngine.buildMediaUrl(file.id, 'download');
  const player = useVideoPlayer(uri ?? '', (p) => {
    p.loop = false;
  });

  useEffect(() => {
    if (isActive) {
      player.play();
    } else {
      player.pause();
    }
  }, [isActive, player]);

  if (!uri) {
    return (
      <View style={{ width: SCREEN_W, height: SCREEN_H, alignItems: 'center', justifyContent: 'center' }}>
        <ThinkingOrb size={64} state="working" theme="dark" />
      </View>
    );
  }

  return (
    <View style={{ width: SCREEN_W, height: SCREEN_H, backgroundColor: '#0C0C0E' }}>
      <VideoView
        player={player}
        style={{ width: SCREEN_W, height: SCREEN_H }}
        contentFit="contain"
        allowsPictureInPicture
        nativeControls
      />
    </View>
  );
}

function PhotoSlide({
  file,
  isTrashed,
  onToggleChrome,
}: {
  file: FileItem;
  isTrashed: boolean;
  onToggleChrome: () => void;
}) {
  const hdUri =
    file.media_kind === 'AnimatedImage'
      ? klioEngine.buildMediaUrl(file.id, 'download')
      : klioEngine.buildMediaUrl(file.id, 'preview');
  const thumbUri = klioEngine.buildThumbUrl(file, 'retina', isTrashed);

  return (
    <ScrollView
      style={{ width: SCREEN_W, height: SCREEN_H }}
      contentContainerStyle={{
        width: SCREEN_W,
        height: SCREEN_H,
        alignItems: 'center',
        justifyContent: 'center',
      }}
      maximumZoomScale={5}
      minimumZoomScale={1}
      centerContent
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
    >
      <Pressable onPress={onToggleChrome} style={{ width: SCREEN_W, height: SCREEN_H }}>
        <Image
          source={{ uri: hdUri ?? thumbUri ?? undefined }}
          placeholder={thumbUri ? { uri: thumbUri } : undefined}
          style={{ width: SCREEN_W, height: SCREEN_H }}
          contentFit="contain"
          transition={120}
          cachePolicy="memory-disk"
        />
      </Pressable>
    </ScrollView>
  );
}

export function MediaViewerModal() {
  const insets = useSafeAreaInsets();
  const activeViewer = useKlioStore((s) => s.activeViewer);
  const closeViewer = useKlioStore((s) => s.closeViewer);
  const openInspector = useKlioStore((s) => s.openInspector);
  const bumpRevision = useKlioStore((s) => s.bumpRevision);
  const showToast = useKlioStore((s) => s.showToast);
  const showError = useKlioStore((s) => s.showError);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [showChrome, setShowChrome] = useState(true);
  const [favOverrides, setFavOverrides] = useState<Record<number, boolean>>({});
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (activeViewer) {
      setCurrentIndex(activeViewer.startIndex);
      setShowChrome(true);
      setFavOverrides({});
    }
  }, [activeViewer]);

  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 60 }).current;
  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: Array<{ index?: number | null }> }) => {
      const first = viewableItems[0];
      if (first?.index != null) {
        setCurrentIndex(first.index);
      }
    },
  ).current;

  if (!activeViewer) return null;

  const currentFile = activeViewer.files[currentIndex] ?? activeViewer.files[0];
  if (!currentFile) return null;

  const isFav = favOverrides[currentFile.id] ?? currentFile.is_favorite;

  const handleToggleFavorite = async () => {
    const next = !isFav;
    setFavOverrides((prev) => ({ ...prev, [currentFile.id]: next }));
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await klioEngine.setFavorite(currentFile.id, next);
      bumpRevision();
    } catch (err) {
      setFavOverrides((prev) => ({ ...prev, [currentFile.id]: !next }));
      showError('Favori impossible', err);
    }
  };

  const handleDownloadAndShare = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const localPath = await klioEngine.downloadFile(
        `dl-${Date.now()}`,
        currentFile.id,
        currentFile.name,
        null,
      );
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(`file://${localPath}`);
      } else {
        showToast('Fichier téléchargé', currentFile.name, 'success');
      }
    } catch (err) {
      showError('Téléchargement échoué', err);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Modal visible animationType="fade" presentationStyle="overFullScreen" statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#0C0C0E' }}>
        <FlatList
          data={activeViewer.files}
          keyExtractor={(item) => String(item.id)}
          horizontal
          pagingEnabled
          initialScrollIndex={activeViewer.startIndex}
          getItemLayout={(_, index) => ({
            length: SCREEN_W,
            offset: SCREEN_W * index,
            index,
          })}
          showsHorizontalScrollIndicator={false}
          viewabilityConfig={viewabilityConfig}
          onViewableItemsChanged={onViewableItemsChanged}
          renderItem={({ item, index }) =>
            item.media_kind === 'Video' ? (
              <VideoSlide file={item} isActive={index === currentIndex} />
            ) : (
              <PhotoSlide
                file={item}
                isTrashed={activeViewer.isTrashed}
                onToggleChrome={() => setShowChrome((c) => !c)}
              />
            )
          }
        />

        {/* Top Chrome */}
        {showChrome && (
          <View
            pointerEvents="box-none"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              paddingTop: insets.top + 8,
              paddingHorizontal: 16,
              paddingBottom: 14,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: 'rgba(12, 12, 14, 0.72)',
            }}
          >
            <Pressable
              onPress={closeViewer}
              hitSlop={10}
              style={{
                width: 38,
                height: 38,
                borderRadius: 999,
                backgroundColor: 'rgba(255,255,255,0.14)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={20} color="#FFFFFF" />
            </Pressable>

            <View style={{ flex: 1, marginHorizontal: 14, alignItems: 'center' }}>
              <Text
                numberOfLines={1}
                style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '600', letterSpacing: -0.2 }}
              >
                {currentFile.name}
              </Text>
              <Text
                style={{
                  color: 'rgba(255,255,255,0.68)',
                  fontSize: 12,
                  fontVariant: ['tabular-nums'],
                }}
              >
                {currentIndex + 1} / {activeViewer.files.length}
                {currentFile.formatted_size ? ` · ${currentFile.formatted_size}` : ''}
              </Text>
            </View>

            <Pressable
              onPress={() => {
                closeViewer();
                openInspector(currentFile);
              }}
              hitSlop={10}
              style={{
                width: 38,
                height: 38,
                borderRadius: 999,
                backgroundColor: 'rgba(255,255,255,0.14)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Info size={19} color="#FFFFFF" />
            </Pressable>
          </View>
        )}

        {/* Bottom Chrome (non-video or always accessible bar) */}
        {showChrome && currentFile.media_kind !== 'Video' && (
          <View
            style={{
              position: 'absolute',
              bottom: insets.bottom + 18,
              alignSelf: 'center',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              backgroundColor: 'rgba(28, 28, 32, 0.86)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.12)',
              borderRadius: 999,
              paddingHorizontal: 16,
              paddingVertical: 10,
            }}
          >
            <Pressable
              onPress={handleToggleFavorite}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8 }}
            >
              <Heart
                size={19}
                color={isFav ? '#FB7185' : '#FFFFFF'}
                fill={isFav ? '#FB7185' : 'transparent'}
              />
              <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '600' }}>Favori</Text>
            </Pressable>

            <View style={{ width: 1, height: 18, backgroundColor: 'rgba(255,255,255,0.18)' }} />

            <Pressable
              onPress={handleDownloadAndShare}
              disabled={downloading}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8 }}
            >
              {downloading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Share2 size={18} color="#FFFFFF" />
              )}
              <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '600' }}>Partager</Text>
            </Pressable>

            <View style={{ width: 1, height: 18, backgroundColor: 'rgba(255,255,255,0.18)' }} />

            <Pressable
              onPress={handleDownloadAndShare}
              disabled={downloading}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8 }}
            >
              <Download size={18} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '600' }}>Enregistrer</Text>
            </Pressable>
          </View>
        )}
      </View>
    </Modal>
  );
}
