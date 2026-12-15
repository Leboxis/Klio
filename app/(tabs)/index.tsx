import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import {
  ArrowDownUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Film,
  Folder,
  FolderPlus,
  HardDrive,
  Heart,
  Image as ImageIcon,
  LayoutGrid,
  Link2,
  List as ListIcon,
  Shuffle,
  SlidersHorizontal,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react-native';
import { BorderBeam } from '@/components/libraries-dev/border-beam';
import { ThinkingOrb } from '@/components/libraries-dev/thinking-orbs';
import { Sheet } from '@/components/swipeui/sheet/sheet';
import { Button } from '@/components/swipeui/ui/button';
import { Chip } from '@/components/swipeui/ui/chip';
import { EmptyState } from '@/components/swipeui/ui/empty-state';
import { IconButton } from '@/components/swipeui/ui/icon-button';
import { SearchField } from '@/components/swipeui/ui/search-field';
import { SegmentedControl } from '@/components/swipeui/ui/segmented-control';
import { Skeleton } from '@/components/swipeui/ui/skeleton';
import { TextField } from '@/components/swipeui/ui/text-field';
import { FileGridCell } from '@/src/components/FileGridCell';
import { FileListRow } from '@/src/components/FileListRow';
import { isVisualMedia } from '@/src/components/FileMediaIcon';
import { klioEngine } from '@/src/core/klioEngine';
import type { FileItem, SearchTarget, SpecialCollection, VideoMeta } from '@/src/core/types';
import { useKlioStore } from '@/src/store/klioStore';
import { useKlioColors } from '@/src/theme/colors';

interface Crumb {
  id: number;
  name: string;
}

type SortKey = 'name' | 'last_modified_at' | 'size';
type CloudLens = 'drive' | 'recents' | 'photos' | 'videos' | 'docs' | 'shared' | 'links' | 'largest';

const CLOUD_LENSES: Array<{
  id: CloudLens;
  label: string;
  icon: typeof Folder;
}> = [
  { id: 'drive', label: 'Dossiers', icon: Folder },
  { id: 'recents', label: 'Récents', icon: Clock },
  { id: 'photos', label: 'Photos', icon: ImageIcon },
  { id: 'videos', label: 'Vidéos', icon: Film },
  { id: 'docs', label: 'Documents', icon: FileText },
  { id: 'shared', label: 'Partagés', icon: Users },
  { id: 'links', label: 'Liens', icon: Link2 },
  { id: 'largest', label: 'Volumineux', icon: HardDrive },
];

export default function HomeScreen() {
  const colors = useKlioColors();
  const insets = useSafeAreaInsets();

  const driveInfo = useKlioStore((s) => s.driveInfo);
  const categories = useKlioStore((s) => s.categories);
  const proxyReady = useKlioStore((s) => s.proxyReady);
  const presentationMode = useKlioStore((s) => s.presentationMode);
  const gridColumns = useKlioStore((s) => s.gridColumns);
  const thumbQualityMode = useKlioStore((s) => s.thumbQualityMode);
  const dataRevision = useKlioStore((s) => s.dataRevision);

  const setPresentationMode = useKlioStore((s) => s.setPresentationMode);
  const setGridColumns = useKlioStore((s) => s.setGridColumns);
  const openViewer = useKlioStore((s) => s.openViewer);
  const openInspector = useKlioStore((s) => s.openInspector);
  const setShowTransferSheet = useKlioStore((s) => s.setShowTransferSheet);
  const bumpRevision = useKlioStore((s) => s.bumpRevision);
  const presentUndo = useKlioStore((s) => s.presentUndo);
  const showToast = useKlioStore((s) => s.showToast);
  const showError = useKlioStore((s) => s.showError);

  const [breadcrumbs, setBreadcrumbs] = useState<Crumb[]>([{ id: 1, name: 'kDrive' }]);
  const currentDir = breadcrumbs[breadcrumbs.length - 1] ?? { id: 1, name: 'kDrive' };

  const [lens, setLens] = useState<CloudLens>('drive');
  const [files, setFiles] = useState<FileItem[]>([]);
  const [videoMetaMap, setVideoMetaMap] = useState<Record<string, VideoMeta>>({});
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [shuffling, setShuffling] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchTarget, setSearchTarget] = useState<SearchTarget>('All');
  const [sortBy, setSortBy] = useState<SortKey>('name');
  const [sortDesc, setSortDesc] = useState(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const selectionMode = selectedIds.size > 0;

  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);

  const categoriesById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  const isFiltered = searchQuery.trim().length > 0 || lens !== 'drive' || searchTarget !== 'All';

  const loadDirectory = useCallback(
    async (opts?: { refresh?: boolean; nextCursor?: string | null }) => {
      if (!klioEngine.isNativeAvailable) {
        setLoading(false);
        return;
      }
      const trimmedQuery = searchQuery.trim();
      const isNextPage = Boolean(opts?.nextCursor);

      if (!isNextPage && !opts?.refresh && !trimmedQuery && lens === 'drive') {
        try {
          const cached = klioEngine.cachedDirectoryFiles(currentDir.id, sortBy, sortDesc);
          if (cached.length > 0) {
            setFiles(cached);
            setLoading(false);
          }
        } catch {
          // Ignore cache miss
        }
      }

      if (opts?.refresh) setRefreshing(true);
      else if (!isNextPage && files.length === 0) setLoading(true);

      try {
        let page;
        if (trimmedQuery || lens === 'photos' || lens === 'videos' || lens === 'docs') {
          const types =
            lens === 'photos'
              ? ['image']
              : lens === 'videos'
                ? ['video']
                : lens === 'docs'
                  ? ['pdf', 'text']
                  : [];
          page = await klioEngine.searchFiles(
            {
              query: trimmedQuery || null,
              scope: 'all',
              directory_id: currentDir.id === 1 || lens !== 'drive' ? null : currentDir.id,
              category_ids: [],
              category_mode_and: true,
              types,
              extensions: [],
              modified_at: null,
              modified_after: null,
              modified_before: null,
              order_by: sortBy,
              order_dir: sortDesc ? 'desc' : 'asc',
              target: searchTarget,
            },
            opts?.nextCursor ?? null,
            150,
          );
        } else if (lens !== 'drive') {
          const collectionMap: Record<Exclude<CloudLens, 'drive' | 'photos' | 'videos' | 'docs'>, SpecialCollection> = {
            recents: 'Recents',
            shared: 'SharedWithMe',
            links: 'Links',
            largest: 'Largest',
          };
          page = await klioEngine.listSpecialCollection(
            collectionMap[lens],
            opts?.nextCursor ?? null,
            150,
            sortBy,
            sortDesc ? 'desc' : 'asc',
          );
        } else {
          page = await klioEngine.listDirectory(
            currentDir.id,
            opts?.nextCursor ?? null,
            150,
            sortBy,
            sortDesc ? 'desc' : 'asc',
          );
        }

        const merged = isNextPage ? [...files, ...page.files] : page.files;
        setFiles(merged);
        setCursor(page.cursor);
        setHasMore(page.has_more);

        const videoIds = page.files.filter((f) => f.media_kind === 'Video').map((f) => f.id);
        if (videoIds.length > 0) {
          try {
            const batch = klioEngine.cachedVideoMetaBatch(videoIds);
            setVideoMetaMap((prev) => ({ ...prev, ...batch }));
          } catch {
            // Ignore
          }
        }
      } catch (err) {
        showError('Chargement impossible', err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [currentDir.id, lens, searchQuery, searchTarget, sortBy, sortDesc, showError],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadDirectory();
    }, searchQuery.trim() ? 240 : 0);
    return () => clearTimeout(timer);
  }, [currentDir.id, lens, searchQuery, searchTarget, sortBy, sortDesc, dataRevision]);

  const visualFiles = useMemo(() => files.filter(isVisualMedia), [files]);

  const handlePressFile = useCallback(
    (file: FileItem) => {
      if (selectionMode) {
        setSelectedIds((prev) => {
          const next = new Set(prev);
          if (next.has(file.id)) next.delete(file.id);
          else next.add(file.id);
          return next;
        });
        return;
      }

      if (file.media_kind === 'Folder') {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        setLens('drive');
        setBreadcrumbs((prev) => [...prev, { id: file.id, name: file.name }]);
        setSearchQuery('');
        return;
      }

      if (isVisualMedia(file)) {
        const idx = visualFiles.findIndex((f) => f.id === file.id);
        openViewer(visualFiles, Math.max(0, idx), false);
        return;
      }

      openInspector(file);
    },
    [selectionMode, visualFiles, openViewer, openInspector],
  );

  const handleLongPressFile = useCallback((file: FileItem) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(file.id)) next.delete(file.id);
      else next.add(file.id);
      return next;
    });
  }, []);

  const handleRandomMedia = async () => {
    if (!klioEngine.isNativeAvailable || shuffling) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setShuffling(true);
    try {
      const picked = await klioEngine.pickRandomMedia({
        view: 'drive',
        dirId: currentDir.id,
        query: searchQuery.trim() || null,
      });
      if (picked) {
        openViewer([picked], 0, false);
      } else {
        showToast('Aucun média trouvé', 'Ce dossier ne contient pas encore de photo ou vidéo.', 'info');
      }
    } catch (err) {
      showError('Sélection aléatoire impossible', err);
    } finally {
      setShuffling(false);
    }
  };

  const handleCreateFolder = async () => {
    const name = newFolderName.trim();
    if (!name) return;
    setCreatingFolder(true);
    try {
      await klioEngine.createDirectory(currentDir.id, name, null);
      setNewFolderName('');
      setNewFolderOpen(false);
      bumpRevision();
      showToast('Dossier créé', name, 'success');
    } catch (err) {
      showError('Création impossible', err);
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleUploadDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
      if (result.canceled || !result.assets?.length) return;
      setShowTransferSheet(true);
      for (const asset of result.assets) {
        const localPath = asset.uri.replace(/^file:\/\//, '');
        await klioEngine.uploadFile(
          `up-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          localPath,
          currentDir.id,
          asset.name,
          'rename',
        );
      }
      bumpRevision();
      showToast('Import terminé', `${result.assets.length} fichier(s)`, 'success');
    } catch (err) {
      showError('Import échoué', err);
    }
  };

  const handleBulkFavorite = async () => {
    const ids = Array.from(selectedIds);
    setSelectedIds(new Set());
    try {
      await Promise.all(ids.map((id) => klioEngine.setFavorite(id, true)));
      bumpRevision();
      showToast('Ajouté aux favoris', `${ids.length} élément(s)`, 'success');
    } catch (err) {
      showError('Favoris impossible', err);
    }
  };

  const handleBulkTrash = async () => {
    const ids = Array.from(selectedIds);
    setSelectedIds(new Set());
    try {
      let lastCancelId: string | null = null;
      let lastValidUntil: number | null = null;
      for (const id of ids) {
        const res = await klioEngine.trashFile(id);
        if (res.cancel_id) {
          lastCancelId = res.cancel_id;
          lastValidUntil = res.valid_until;
        }
      }
      bumpRevision();
      presentUndo(lastCancelId, lastValidUntil, `${ids.length} élément(s) déplacé(s) dans la corbeille`);
    } catch (err) {
      showError('Suppression impossible', err);
    }
  };

  const cycleGridColumns = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (presentationMode === 'list') {
      setPresentationMode('grid');
      return;
    }
    const nextCols: 2 | 3 | 4 = gridColumns === 2 ? 3 : gridColumns === 3 ? 4 : 2;
    setGridColumns(nextCols);
  };

  const activeLensLabel = CLOUD_LENSES.find((l) => l.id === lens)?.label ?? 'Dossiers';
  const headerTitle =
    lens !== 'drive'
      ? activeLensLabel
      : currentDir.id === 1
        ? driveInfo?.name || 'Klio'
        : currentDir.name;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* Top Header */}
      <View style={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 10, gap: 11 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            {lens === 'drive' && breadcrumbs.length > 1 && (
              <IconButton
                variant="secondary"
                size="sm"
                accessibilityLabel="Dossier parent"
                onPress={() => setBreadcrumbs((prev) => prev.slice(0, -1))}
                icon={({ color, size }) => <ChevronLeft size={size} color={color} />}
              />
            )}
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: 28,
                    fontWeight: '700',
                    color: colors.text,
                    letterSpacing: -0.8,
                  }}
                >
                  {headerTitle}
                </Text>
                {(loading || refreshing || shuffling) && (
                  <ThinkingOrb
                    size={20}
                    state={searchQuery.trim() ? 'searching' : 'working'}
                    theme={colors.isDark ? 'dark' : 'light'}
                  />
                )}
              </View>
              <Text style={{ fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] }}>
                {files.length} élément{files.length > 1 ? 's' : ''}
                {isFiltered ? ' · Filtre actif' : ''}
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <IconButton
              variant="secondary"
              size="sm"
              accessibilityLabel="Média aléatoire"
              onPress={handleRandomMedia}
              icon={({ color, size }) => <Shuffle size={size - 1} color={color} />}
            />
            <IconButton
              variant="secondary"
              size="sm"
              accessibilityLabel="Transferts"
              onPress={() => setShowTransferSheet(true)}
              icon={({ color, size }) => <ArrowUpDown size={size - 1} color={color} />}
            />
            <IconButton
              variant="secondary"
              size="sm"
              accessibilityLabel="Nouveau dossier"
              onPress={() => setNewFolderOpen(true)}
              icon={({ color, size }) => <FolderPlus size={size - 1} color={color} />}
            />
            <IconButton
              variant="default"
              size="sm"
              accessibilityLabel="Importer un fichier"
              onPress={handleUploadDocument}
              icon={({ color, size }) => <Upload size={size - 1} color={color} />}
            />
          </View>
        </View>

        {/* Breadcrumb trail */}
        {lens === 'drive' && breadcrumbs.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ alignItems: 'center', gap: 4 }}
          >
            {breadcrumbs.map((crumb, idx) => (
              <React.Fragment key={`${crumb.id}-${idx}`}>
                {idx > 0 && <ChevronRight size={13} color={colors.muted} />}
                <Pressable
                  onPress={() => setBreadcrumbs((prev) => prev.slice(0, idx + 1))}
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 8,
                    backgroundColor: idx === breadcrumbs.length - 1 ? colors.accentSoft : colors.elevated,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '600',
                      color: idx === breadcrumbs.length - 1 ? colors.accent : colors.muted,
                    }}
                  >
                    {crumb.name}
                  </Text>
                </Pressable>
              </React.Fragment>
            ))}
          </ScrollView>
        )}

        {/* Libraries.dev BorderBeam Search Bar */}
        <BorderBeam
          size="line"
          colorVariant="ocean"
          theme={colors.isDark ? 'dark' : 'light'}
          active={isFiltered}
          borderRadius={16}
          strength={0.85}
        >
          <SearchField
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Rechercher dans kDrive (nom, type, dossier)…"
            clearButton="while-editing"
          />
        </BorderBeam>

        {/* Smart Cloud & Multimedia Lenses */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 7, alignItems: 'center' }}
        >
          {CLOUD_LENSES.map((item) => {
            const Icon = item.icon;
            return (
              <Chip
                key={item.id}
                size="sm"
                selected={lens === item.id}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setLens(item.id);
                }}
                icon={({ color, size }) => <Icon size={size} color={color} />}
              >
                {item.label}
              </Chip>
            );
          })}
        </ScrollView>

        {/* View & Sort Controls */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 7, alignItems: 'center' }}
        >
          <Chip
            size="sm"
            selected={presentationMode === 'grid'}
            onPress={cycleGridColumns}
            icon={({ color, size }) => <LayoutGrid size={size} color={color} />}
          >
            Grille {gridColumns}×
          </Chip>
          <Chip
            size="sm"
            selected={presentationMode === 'list'}
            onPress={() => setPresentationMode('list')}
            icon={({ color, size }) => <ListIcon size={size} color={color} />}
          >
            Liste
          </Chip>
          <Chip
            size="sm"
            selected={sortBy === 'name'}
            onPress={() => {
              if (sortBy === 'name') setSortDesc((d) => !d);
              else {
                setSortBy('name');
                setSortDesc(false);
              }
            }}
            icon={({ color, size }) => <ArrowDownUp size={size} color={color} />}
          >
            Nom {sortBy === 'name' ? (sortDesc ? '↓' : '↑') : ''}
          </Chip>
          <Chip
            size="sm"
            selected={sortBy === 'last_modified_at'}
            onPress={() => {
              if (sortBy === 'last_modified_at') setSortDesc((d) => !d);
              else {
                setSortBy('last_modified_at');
                setSortDesc(true);
              }
            }}
          >
            Date {sortBy === 'last_modified_at' ? (sortDesc ? '↓' : '↑') : ''}
          </Chip>
          <Chip
            size="sm"
            selected={sortBy === 'size'}
            onPress={() => {
              if (sortBy === 'size') setSortDesc((d) => !d);
              else {
                setSortBy('size');
                setSortDesc(true);
              }
            }}
          >
            Taille {sortBy === 'size' ? (sortDesc ? '↓' : '↑') : ''}
          </Chip>
          <Chip
            size="sm"
            selected={searchTarget !== 'All'}
            onPress={() => setFilterSheetOpen(true)}
            icon={({ color, size }) => <SlidersHorizontal size={size} color={color} />}
          >
            Filtres
          </Chip>
        </ScrollView>
      </View>

      {/* Multi-selection bar wrapped with Libraries.dev BorderBeam */}
      {selectionMode && (
        <View style={{ marginHorizontal: 16, marginBottom: 8 }}>
          <BorderBeam
            size="line"
            colorVariant="ocean"
            theme={colors.isDark ? 'dark' : 'light'}
            borderRadius={14}
            active
          >
            <View
              style={{
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderRadius: 14,
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: colors.border,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] }}>
                {selectedIds.size} sélectionné{selectedIds.size > 1 ? 's' : ''}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Pressable onPress={handleBulkFavorite} hitSlop={8}>
                  <Heart size={19} color={colors.favorite} />
                </Pressable>
                <Pressable onPress={handleBulkTrash} hitSlop={8}>
                  <Trash2 size={19} color={colors.destructive} />
                </Pressable>
                <Pressable onPress={() => setSelectedIds(new Set())} hitSlop={8}>
                  <X size={19} color={colors.muted} />
                </Pressable>
              </View>
            </View>
          </BorderBeam>
        </View>
      )}

      {/* Main Content */}
      {loading && files.length === 0 ? (
        <View style={{ paddingHorizontal: 16, gap: 10, paddingTop: 6 }}>
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-2xl" />
          ))}
        </View>
      ) : files.length === 0 ? (
        <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 24, paddingBottom: 90 }}>
          <EmptyState
            title={isFiltered ? 'Aucun résultat' : 'Dossier vide'}
            description={
              isFiltered
                ? 'Aucun fichier ne correspond à vos filtres ou votre recherche.'
                : 'Créez un dossier ou importez des fichiers dans cet espace kDrive.'
            }
            action={{
              label: isFiltered ? 'Réinitialiser les filtres' : 'Importer un fichier',
              onPress: () => {
                if (isFiltered) {
                  setSearchQuery('');
                  setLens('drive');
                  setSearchTarget('All');
                } else {
                  void handleUploadDocument();
                }
              },
            }}
          />
        </View>
      ) : (
        <FlashList
          key={`${presentationMode}-${gridColumns}-${lens}`}
          data={files}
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
              onRefresh={() => void loadDirectory({ refresh: true })}
              tintColor={colors.accent}
            />
          }
          onEndReached={() => {
            if (hasMore && cursor && !refreshing) {
              void loadDirectory({ nextCursor: cursor });
            }
          }}
          onEndReachedThreshold={0.4}
          renderItem={({ item }) =>
            presentationMode === 'grid' ? (
              <FileGridCell
                file={item}
                columns={gridColumns}
                thumbMode={thumbQualityMode}
                proxyReady={proxyReady}
                videoMeta={videoMetaMap[String(item.id)]}
                selected={selectedIds.has(item.id)}
                selectionMode={selectionMode}
                onPress={handlePressFile}
                onLongPress={handleLongPressFile}
              />
            ) : (
              <FileListRow
                file={item}
                thumbMode={thumbQualityMode}
                proxyReady={proxyReady}
                categoriesById={categoriesById}
                selected={selectedIds.has(item.id)}
                selectionMode={selectionMode}
                onPress={handlePressFile}
                onLongPress={handleLongPressFile}
                onInspect={openInspector}
              />
            )
          }
        />
      )}

      {/* Advanced Sort & Search Scope Sheet */}
      <Sheet open={filterSheetOpen} onOpenChange={setFilterSheetOpen} engine="gorhom" snapPoints={['52%']}>
        <View style={{ paddingHorizontal: 20, paddingVertical: 12, gap: 16 }}>
          <Text style={{ fontSize: 19, fontWeight: '700', color: colors.text, letterSpacing: -0.4 }}>
            Tri & Portée de recherche
          </Text>

          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.muted }}>Trier par</Text>
            <SegmentedControl<SortKey>
              value={sortBy}
              onValueChange={setSortBy}
              options={[
                { value: 'name', label: 'Nom' },
                { value: 'last_modified_at', label: 'Date' },
                { value: 'size', label: 'Taille' },
              ]}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.muted }}>Ordre</Text>
            <SegmentedControl<'asc' | 'desc'>
              value={sortDesc ? 'desc' : 'asc'}
              onValueChange={(v) => setSortDesc(v === 'desc')}
              options={[
                { value: 'asc', label: 'Croissant' },
                { value: 'desc', label: 'Décroissant' },
              ]}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.muted }}>Cible de recherche</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(
                [
                  { id: 'All', label: 'Tout le Drive' },
                  { id: 'Favorites', label: 'Favoris' },
                  { id: 'SharedWithMe', label: 'Partagés' },
                  { id: 'Links', label: 'Liens publics' },
                ] as const
              ).map((t) => (
                <Chip
                  key={t.id}
                  size="sm"
                  selected={searchTarget === t.id}
                  onPress={() => setSearchTarget(t.id)}
                >
                  {t.label}
                </Chip>
              ))}
            </View>
          </View>

          <Button variant="default" onPress={() => setFilterSheetOpen(false)} className="w-full">
            Appliquer
          </Button>
        </View>
      </Sheet>

      {/* New Folder Sheet */}
      <Sheet open={newFolderOpen} onOpenChange={setNewFolderOpen} engine="gorhom" snapPoints={['40%']}>
        <View style={{ paddingHorizontal: 20, paddingVertical: 12, gap: 16 }}>
          <Text style={{ fontSize: 19, fontWeight: '700', color: colors.text, letterSpacing: -0.4 }}>
            Nouveau dossier
          </Text>
          <TextField
            label="Nom du dossier"
            value={newFolderName}
            onChangeText={setNewFolderName}
            placeholder="Ex. Factures 2026"
            autoFocus
          />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button variant="outline" onPress={() => setNewFolderOpen(false)} className="flex-1">
              Annuler
            </Button>
            <Button
              variant="default"
              loading={creatingFolder}
              onPress={handleCreateFolder}
              className="flex-1"
            >
              Créer
            </Button>
          </View>
        </View>
      </Sheet>
    </SafeAreaView>
  );
}
