import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import { FileText, Film, Heart, Image as ImageIcon, LayoutGrid, List as ListIcon, Shuffle } from 'lucide-react-native';
import { BorderBeam } from '@/components/libraries-dev/border-beam';
import { ThinkingOrb } from '@/components/libraries-dev/thinking-orbs';
import { Chip } from '@/components/swipeui/ui/chip';
import { EmptyState } from '@/components/swipeui/ui/empty-state';
import { IconButton } from '@/components/swipeui/ui/icon-button';
import { Skeleton } from '@/components/swipeui/ui/skeleton';
import { FileGridCell } from '@/src/components/FileGridCell';
import { FileListRow } from '@/src/components/FileListRow';
import { isVisualMedia } from '@/src/components/FileMediaIcon';
import { klioEngine } from '@/src/core/klioEngine';
import type { FileItem } from '@/src/core/types';
import { useKlioStore } from '@/src/store/klioStore';
import { useKlioColors } from '@/src/theme/colors';

type MediaFilter = 'all' | 'photos' | 'videos' | 'docs';

export default function FavoritesScreen() {
  const colors = useKlioColors();
  const insets = useSafeAreaInsets();

  const categories = useKlioStore((s) => s.categories);
  const proxyReady = useKlioStore((s) => s.proxyReady);
  const presentationMode = useKlioStore((s) => s.presentationMode);
  const gridColumns = useKlioStore((s) => s.gridColumns);
  const thumbQualityMode = useKlioStore((s) => s.thumbQualityMode);
  const dataRevision = useKlioStore((s) => s.dataRevision);

  const setPresentationMode = useKlioStore((s) => s.setPresentationMode);
  const openViewer = useKlioStore((s) => s.openViewer);
  const openInspector = useKlioStore((s) => s.openInspector);
  const showError = useKlioStore((s) => s.showError);

  const [files, setFiles] = useState<FileItem[]>([]);
  const [filter, setFilter] = useState<MediaFilter>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const categoriesById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  const loadFavorites = useCallback(
    async (isRefresh = false) => {
      if (!klioEngine.isNativeAvailable) {
        setLoading(false);
        return;
      }
      if (!isRefresh) {
        try {
          const cached = klioEngine.cachedSpecialView('favorites');
          if (cached?.files?.length) {
            setFiles(cached.files);
            setLoading(false);
          }
        } catch {
          // Ignore cache miss
        }
      }
      if (isRefresh) setRefreshing(true);
      try {
        const page = await klioEngine.listSpecialCollection('Favorites', null, 200);
        setFiles(page.files);
      } catch (err) {
        showError('Favoris indisponibles', err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [showError],
  );

  useEffect(() => {
    void loadFavorites();
  }, [loadFavorites, dataRevision]);

  const filteredFiles = useMemo(() => {
    switch (filter) {
      case 'photos':
        return files.filter((f) => f.media_kind === 'Image' || f.media_kind === 'AnimatedImage');
      case 'videos':
        return files.filter((f) => f.media_kind === 'Video');
      case 'docs':
        return files.filter(
          (f) => f.media_kind === 'Pdf' || f.media_kind === 'Document' || f.media_kind === 'Text',
        );
      default:
        return files;
    }
  }, [files, filter]);

  const visualFiles = useMemo(() => filteredFiles.filter(isVisualMedia), [filteredFiles]);

  const handlePress = useCallback(
    (file: FileItem) => {
      if (isVisualMedia(file)) {
        const idx = visualFiles.findIndex((f) => f.id === file.id);
        openViewer(visualFiles, Math.max(0, idx), false);
      } else {
        openInspector(file);
      }
    },
    [visualFiles, openViewer, openInspector],
  );

  const handleShuffle = () => {
    if (visualFiles.length === 0) return;
    const idx = Math.floor(Math.random() * visualFiles.length);
    openViewer(visualFiles, idx, false);
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 10, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 28, fontWeight: '700', color: colors.text, letterSpacing: -0.8 }}>
                Favoris
              </Text>
              {(loading || refreshing) && (
                <ThinkingOrb size={20} state="working" theme={colors.isDark ? 'dark' : 'light'} />
              )}
            </View>
            <Text style={{ fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] }}>
              {filteredFiles.length} élément{filteredFiles.length > 1 ? 's' : ''}
            </Text>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {visualFiles.length > 0 && (
              <IconButton
                variant="secondary"
                size="sm"
                accessibilityLabel="Média favori aléatoire"
                onPress={handleShuffle}
                icon={({ color, size }) => <Shuffle size={size - 1} color={color} />}
              />
            )}
            <Chip
              size="sm"
              selected={presentationMode === 'grid'}
              onPress={() => setPresentationMode('grid')}
              icon={({ color, size }) => <LayoutGrid size={size} color={color} />}
            >
              Grille
            </Chip>
            <Chip
              size="sm"
              selected={presentationMode === 'list'}
              onPress={() => setPresentationMode('list')}
              icon={({ color, size }) => <ListIcon size={size} color={color} />}
            >
              Liste
            </Chip>
          </View>
        </View>

        <BorderBeam
          size="line"
          colorVariant="ocean"
          theme={colors.isDark ? 'dark' : 'light'}
          active={filter !== 'all'}
          borderRadius={16}
          strength={0.6}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
          >
            <Chip
              size="sm"
              selected={filter === 'all'}
              onPress={() => setFilter('all')}
              icon={({ color, size }) => <Heart size={size} color={color} />}
            >
              Tout
            </Chip>
            <Chip
              size="sm"
              selected={filter === 'photos'}
              onPress={() => setFilter('photos')}
              icon={({ color, size }) => <ImageIcon size={size} color={color} />}
            >
              Photos
            </Chip>
            <Chip
              size="sm"
              selected={filter === 'videos'}
              onPress={() => setFilter('videos')}
              icon={({ color, size }) => <Film size={size} color={color} />}
            >
              Vidéos
            </Chip>
            <Chip
              size="sm"
              selected={filter === 'docs'}
              onPress={() => setFilter('docs')}
              icon={({ color, size }) => <FileText size={size} color={color} />}
            >
              Documents
            </Chip>
          </ScrollView>
        </BorderBeam>
      </View>

      {loading && files.length === 0 ? (
        <View style={{ paddingHorizontal: 16, gap: 10 }}>
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-2xl" />
          ))}
        </View>
      ) : filteredFiles.length === 0 ? (
        <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 24, paddingBottom: 90 }}>
          <EmptyState
            title="Aucun favori"
            description="Marquez vos photos, vidéos et documents importants avec un cœur pour les retrouver instantanément ici."
          />
        </View>
      ) : (
        <FlashList
          key={`fav-${presentationMode}-${gridColumns}`}
          data={filteredFiles}
          numColumns={presentationMode === 'grid' ? gridColumns : 1}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{
            paddingHorizontal: presentationMode === 'grid' ? 11 : 0,
            paddingBottom: insets.bottom + 100,
            paddingTop: 4,
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadFavorites(true)}
              tintColor={colors.accent}
            />
          }
          renderItem={({ item }) =>
            presentationMode === 'grid' ? (
              <FileGridCell
                file={item}
                columns={gridColumns}
                thumbMode={thumbQualityMode}
                proxyReady={proxyReady}
                onPress={handlePress}
                onLongPress={openInspector}
              />
            ) : (
              <FileListRow
                file={item}
                thumbMode={thumbQualityMode}
                proxyReady={proxyReady}
                categoriesById={categoriesById}
                onPress={handlePress}
                onLongPress={openInspector}
                onInspect={openInspector}
              />
            )
          }
        />
      )}
    </SafeAreaView>
  );
}
