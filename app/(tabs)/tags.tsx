import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import * as Haptics from 'expo-haptics';
import { Plus, Shuffle, Tag as TagIcon, Trash2 } from 'lucide-react-native';
import { BorderBeam } from '@/components/libraries-dev/border-beam';
import { DistortionWave, type DistortionWaveHandle } from '@/components/libraries-dev/distortion-waves';
import { ThinkingOrb } from '@/components/libraries-dev/thinking-orbs';
import { Sheet } from '@/components/swipeui/sheet/sheet';
import { Badge } from '@/components/swipeui/ui/badge';
import { Button } from '@/components/swipeui/ui/button';
import { Chip } from '@/components/swipeui/ui/chip';
import { EmptyState } from '@/components/swipeui/ui/empty-state';
import { IconButton } from '@/components/swipeui/ui/icon-button';
import { SegmentedControl } from '@/components/swipeui/ui/segmented-control';
import { Skeleton } from '@/components/swipeui/ui/skeleton';
import { TextField } from '@/components/swipeui/ui/text-field';
import { FileGridCell } from '@/src/components/FileGridCell';
import { FileListRow } from '@/src/components/FileListRow';
import { isVisualMedia } from '@/src/components/FileMediaIcon';
import { klioEngine } from '@/src/core/klioEngine';
import type { FileItem } from '@/src/core/types';
import { useKlioStore } from '@/src/store/klioStore';
import { useKlioColors } from '@/src/theme/colors';

const TAG_SWATCHES = ['#007AFF', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#14B8A6', '#64748B'];

export default function TagsScreen() {
  const colors = useKlioColors();
  const insets = useSafeAreaInsets();
  const waveRef = useRef<DistortionWaveHandle>(null);

  const categories = useKlioStore((s) => s.categories);
  const proxyReady = useKlioStore((s) => s.proxyReady);
  const presentationMode = useKlioStore((s) => s.presentationMode);
  const gridColumns = useKlioStore((s) => s.gridColumns);
  const thumbQualityMode = useKlioStore((s) => s.thumbQualityMode);
  const dataRevision = useKlioStore((s) => s.dataRevision);

  const bootstrap = useKlioStore((s) => s.bootstrap);
  const openViewer = useKlioStore((s) => s.openViewer);
  const openInspector = useKlioStore((s) => s.openInspector);
  const showToast = useKlioStore((s) => s.showToast);
  const showError = useKlioStore((s) => s.showError);

  const [selectedTagIds, setSelectedTagIds] = useState<number[]>([]);
  const [matchMode, setMatchMode] = useState<'and' | 'or'>('and');
  const [files, setFiles] = useState<FileItem[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [tagName, setTagName] = useState('');
  const [tagColor, setTagColor] = useState(TAG_SWATCHES[0]);
  const [creating, setCreating] = useState(false);

  const categoriesById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  const loadTaggedFiles = useCallback(async () => {
    if (!klioEngine.isNativeAvailable || selectedTagIds.length === 0) {
      setFiles([]);
      return;
    }
    setLoadingFiles(true);
    try {
      const page =
        selectedTagIds.length === 1
          ? await klioEngine.listCategoryFiles(selectedTagIds[0], null, 200)
          : await klioEngine.searchFiles(
              {
                query: null,
                scope: 'all',
                directory_id: null,
                category_ids: selectedTagIds,
                category_mode_and: matchMode === 'and',
                types: [],
                extensions: [],
                modified_at: null,
                modified_after: null,
                modified_before: null,
                order_by: 'last_modified_at',
                order_dir: 'desc',
                target: 'All',
              },
              null,
              200,
            );
      setFiles(page.files);
    } catch (err) {
      showError('Chargement des tags impossible', err);
    } finally {
      setLoadingFiles(false);
    }
  }, [selectedTagIds, matchMode, showError]);

  useEffect(() => {
    void loadTaggedFiles();
  }, [loadTaggedFiles, dataRevision]);

  const toggleTag = (id: number) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedTagIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleCreateTag = async () => {
    const trimmed = tagName.trim();
    if (!trimmed) return;
    setCreating(true);
    try {
      await klioEngine.createCategory(trimmed, tagColor);
      setTagName('');
      setCreateOpen(false);
      await bootstrap();
      showToast('Tag créé', trimmed, 'success');
    } catch (err) {
      showError('Création du tag impossible', err);
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteTag = async (catId: number, name: string) => {
    try {
      await klioEngine.deleteCategory(catId);
      setSelectedTagIds((prev) => prev.filter((id) => id !== catId));
      await bootstrap();
      showToast('Tag supprimé', name, 'info');
    } catch (err) {
      showError('Suppression impossible', err);
    }
  };

  const visualFiles = useMemo(() => files.filter(isVisualMedia), [files]);

  const handlePressFile = useCallback(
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

  const handleShuffleTagged = () => {
    if (visualFiles.length === 0) return;
    waveRef.current?.play();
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
                Tags
              </Text>
              {loadingFiles && (
                <ThinkingOrb size={20} state="searching" theme={colors.isDark ? 'dark' : 'light'} />
              )}
            </View>
            <Text style={{ fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] }}>
              {categories.length} catégorie{categories.length > 1 ? 's' : ''}
              {selectedTagIds.length > 0 ? ` · ${selectedTagIds.length} actif(s)` : ''}
            </Text>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {visualFiles.length > 0 && (
              <IconButton
                variant="secondary"
                size="sm"
                accessibilityLabel="Média aléatoire pour ces tags"
                onPress={handleShuffleTagged}
                icon={({ color, size }) => <Shuffle size={size - 1} color={color} />}
              />
            )}
            <IconButton
              variant="default"
              size="sm"
              accessibilityLabel="Nouveau tag"
              onPress={() => setCreateOpen(true)}
              icon={({ color, size }) => <Plus size={size} color={color} />}
            />
          </View>
        </View>

        {selectedTagIds.length >= 2 && (
          <DistortionWave
            ref={waveRef}
            palette={colors.accent}
            appearance={colors.isDark ? 'dark' : 'light'}
          >
            <BorderBeam
              size="line"
              colorVariant="ocean"
              theme={colors.isDark ? 'dark' : 'light'}
              borderRadius={16}
              active
            >
              <SegmentedControl
                value={matchMode}
                onValueChange={(v) => {
                  setMatchMode(v);
                  waveRef.current?.play();
                }}
                options={[
                  { value: 'and', label: 'Croisement ET (tous)' },
                  { value: 'or', label: 'Union OU (au moins un)' },
                ]}
              />
            </BorderBeam>
          </DistortionWave>
        )}

        {/* Horizontal tag selector pills */}
        {categories.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {categories.map((cat) => {
              const selected = selectedTagIds.includes(cat.id);
              return (
                <Chip
                  key={cat.id}
                  size="sm"
                  selected={selected}
                  onSelectedChange={() => toggleTag(cat.id)}
                  leading={
                    !selected ? (
                      <View
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 999,
                          backgroundColor: cat.color || colors.accent,
                        }}
                      />
                    ) : undefined
                  }
                >
                  {cat.name}
                </Chip>
              );
            })}
          </ScrollView>
        )}
      </View>

      {selectedTagIds.length === 0 ? (
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: insets.bottom + 100,
            gap: 10,
          }}
          refreshControl={
            <RefreshControl refreshing={false} onRefresh={() => void bootstrap()} tintColor={colors.accent} />
          }
        >
          {categories.length === 0 ? (
            <View style={{ paddingTop: 60 }}>
              <EmptyState
                title="Aucun tag kDrive"
                description="Créez des tags colorés pour classer et croiser vos fichiers en un geste."
                action={{ label: 'Créer un tag', onPress: () => setCreateOpen(true) }}
              />
            </View>
          ) : (
            categories.map((cat) => (
              <Pressable
                key={cat.id}
                onPress={() => toggleTag(cat.id)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: colors.card,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: colors.border,
                  paddingHorizontal: 14,
                  paddingVertical: 13,
                  gap: 12,
                  transform: [{ scale: pressed ? 0.985 : 1 }],
                })}
              >
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 11,
                    backgroundColor: `${cat.color || colors.accent}22`,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <TagIcon size={17} color={cat.color || colors.accent} />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text, letterSpacing: -0.2 }}>
                    {cat.name}
                  </Text>
                  <Text style={{ fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] }}>
                    {cat.user_uses != null ? `${cat.user_uses} fichier(s)` : 'Catégorie kDrive'}
                  </Text>
                </View>

                {cat.is_predefined ? (
                  <Badge variant="secondary">Système</Badge>
                ) : (
                  <Pressable
                    onPress={() => void handleDeleteTag(cat.id, cat.name)}
                    hitSlop={10}
                    style={{ padding: 6 }}
                  >
                    <Trash2 size={16} color={colors.muted} />
                  </Pressable>
                )}
              </Pressable>
            ))
          )}
        </ScrollView>
      ) : loadingFiles ? (
        <View style={{ paddingHorizontal: 16, gap: 10 }}>
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-2xl" />
          ))}
        </View>
      ) : files.length === 0 ? (
        <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 24, paddingBottom: 90 }}>
          <EmptyState
            title="Aucun fichier associé"
            description="Aucun élément ne correspond à cette combinaison de tags."
            action={{ label: 'Réinitialiser', onPress: () => setSelectedTagIds([]) }}
          />
        </View>
      ) : (
        <FlashList
          key={`tags-${presentationMode}-${gridColumns}`}
          data={files}
          numColumns={presentationMode === 'grid' ? gridColumns : 1}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{
            paddingHorizontal: presentationMode === 'grid' ? 11 : 0,
            paddingBottom: insets.bottom + 100,
            paddingTop: 4,
          }}
          renderItem={({ item }) =>
            presentationMode === 'grid' ? (
              <FileGridCell
                file={item}
                columns={gridColumns}
                thumbMode={thumbQualityMode}
                proxyReady={proxyReady}
                onPress={handlePressFile}
                onLongPress={openInspector}
              />
            ) : (
              <FileListRow
                file={item}
                thumbMode={thumbQualityMode}
                proxyReady={proxyReady}
                categoriesById={categoriesById}
                onPress={handlePressFile}
                onLongPress={openInspector}
                onInspect={openInspector}
              />
            )
          }
        />
      )}

      {/* Create Tag Sheet */}
      <Sheet open={createOpen} onOpenChange={setCreateOpen} engine="gorhom" snapPoints={['46%']}>
        <View style={{ paddingHorizontal: 20, paddingVertical: 12, gap: 16 }}>
          <Text style={{ fontSize: 19, fontWeight: '700', color: colors.text, letterSpacing: -0.4 }}>
            Nouveau tag
          </Text>
          <TextField
            label="Nom du tag"
            value={tagName}
            onChangeText={setTagName}
            placeholder="Ex. Urgent, Voyages, Impôts…"
            autoFocus
          />
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            {TAG_SWATCHES.map((swatch) => (
              <Pressable
                key={swatch}
                onPress={() => setTagColor(swatch)}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 999,
                  backgroundColor: swatch,
                  borderWidth: tagColor === swatch ? 3 : 0,
                  borderColor: colors.text,
                }}
              />
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button variant="outline" onPress={() => setCreateOpen(false)} className="flex-1">
              Annuler
            </Button>
            <Button variant="default" loading={creating} onPress={handleCreateTag} className="flex-1">
              Créer
            </Button>
          </View>
        </View>
      </Sheet>
    </SafeAreaView>
  );
}
