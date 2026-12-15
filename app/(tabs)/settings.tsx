import React, { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import * as Updates from 'expo-updates';
import {
  Activity,
  Database,
  HardDrive,
  KeyRound,
  LogOut,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react-native';
import { BorderBeam } from '@/components/libraries-dev/border-beam';
import { MetalBadge } from '@/components/libraries-dev/metal-fx';
import { ThinkingOrb } from '@/components/libraries-dev/thinking-orbs';
import { MetricCard } from '@/components/swipeui/card/metric-card';
import { Sheet, SheetScrollView } from '@/components/swipeui/sheet/sheet';
import { Avatar } from '@/components/swipeui/ui/avatar';
import { Badge } from '@/components/swipeui/ui/badge';
import { Button } from '@/components/swipeui/ui/button';
import { CopyButton } from '@/components/swipeui/ui/copy-button';
import { EmptyState } from '@/components/swipeui/ui/empty-state';
import { HoldToConfirm } from '@/components/swipeui/ui/hold-to-confirm';
import { ListRow } from '@/components/swipeui/ui/list-row';
import { ListSection } from '@/components/swipeui/ui/list-section';
import { SegmentedControl } from '@/components/swipeui/ui/segmented-control';
import { Switch } from '@/components/swipeui/ui/switch';
import { UsageMeter } from '@/components/swipeui/ui/usage-meter';
import { OnboardingScreen } from '@/src/components/OnboardingScreen';
import { formatBytes, formatRelativeDate } from '@/src/core/format';
import { klioEngine } from '@/src/core/klioEngine';
import type {
  ActivityEntry,
  CacheStats,
  DriveInfo,
  DriveUser,
  FileItem,
  StorageAnalytics,
  ThumbQualityMode,
} from '@/src/core/types';
import { type ThemePreference, useKlioStore } from '@/src/store/klioStore';
import { useKlioColors } from '@/src/theme/colors';

const SIDESTORE_URL = 'https://raw.githubusercontent.com/Leboxis/Klio/main/source.json';

export default function SettingsScreen() {
  const colors = useKlioColors();
  const insets = useSafeAreaInsets();

  const driveId = useKlioStore((s) => s.driveId);
  const driveInfo = useKlioStore((s) => s.driveInfo);
  const userProfile = useKlioStore((s) => s.userProfile);
  const trashCount = useKlioStore((s) => s.trashCount);
  const gridColumns = useKlioStore((s) => s.gridColumns);
  const thumbQualityMode = useKlioStore((s) => s.thumbQualityMode);
  const themePreference = useKlioStore((s) => s.themePreference);
  const isAppLockEnabled = useKlioStore((s) => s.isAppLockEnabled);

  const setGridColumns = useKlioStore((s) => s.setGridColumns);
  const setThumbQualityMode = useKlioStore((s) => s.setThumbQualityMode);
  const setThemePreference = useKlioStore((s) => s.setThemePreference);
  const setAppLock = useKlioStore((s) => s.setAppLock);
  const switchDrive = useKlioStore((s) => s.switchDrive);
  const disconnectToken = useKlioStore((s) => s.disconnectToken);
  const bootstrap = useKlioStore((s) => s.bootstrap);
  const showToast = useKlioStore((s) => s.showToast);
  const showError = useKlioStore((s) => s.showError);

  const [refreshing, setRefreshing] = useState(false);
  const [cacheStats, setCacheStats] = useState<CacheStats | null>(null);
  const [analytics, setAnalytics] = useState<StorageAnalytics | null>(null);
  const [drives, setDrives] = useState<DriveInfo[]>([]);

  const [tokenModalOpen, setTokenModalOpen] = useState(false);
  const [trashSheetOpen, setTrashSheetOpen] = useState(false);
  const [trashedFiles, setTrashedFiles] = useState<FileItem[]>([]);
  const [adminSheetOpen, setAdminSheetOpen] = useState(false);
  const [driveUsers, setDriveUsers] = useState<DriveUser[]>([]);
  const [activities, setActivities] = useState<ActivityEntry[]>([]);

  const refreshAll = useCallback(async () => {
    if (!klioEngine.isNativeAvailable) return;
    setRefreshing(true);
    try {
      await bootstrap();
      setCacheStats(klioEngine.cacheStats());
      const [stats, accessible] = await Promise.all([
        klioEngine.getStorageAnalytics().catch(() => null),
        klioEngine.listAccessibleDrives().catch(() => []),
      ]);
      if (stats) setAnalytics(stats);
      if (accessible.length) setDrives(accessible);
    } finally {
      setRefreshing(false);
    }
  }, [bootstrap]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const openTrashSheet = async () => {
    setTrashSheetOpen(true);
    if (!klioEngine.isNativeAvailable) return;
    try {
      const page = await klioEngine.listTrashDirectory(1, null, 150);
      setTrashedFiles(page.files);
    } catch (err) {
      showError('Corbeille indisponible', err);
    }
  };

  const openAdminSheet = async () => {
    setAdminSheetOpen(true);
    if (!klioEngine.isNativeAvailable) return;
    try {
      const [users, acts] = await Promise.all([
        klioEngine.listDriveUsers().catch(() => []),
        klioEngine.listDriveActivities(null, null, 40).catch(() => []),
      ]);
      setDriveUsers(users);
      setActivities(acts);
    } catch (err) {
      showError('Administration indisponible', err);
    }
  };

  const handlePurgeCache = async () => {
    try {
      await klioEngine.purgeCaches();
      setCacheStats(klioEngine.cacheStats());
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast('Cache purgé', 'Miniatures et index SWR réinitialisés', 'success');
    } catch (err) {
      showError('Purge impossible', err);
    }
  };

  const handleEmptyTrash = async () => {
    try {
      await klioEngine.emptyTrash();
      setTrashedFiles([]);
      await bootstrap();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast('Corbeille vidée', undefined, 'success');
    } catch (err) {
      showError('Vidage impossible', err);
    }
  };

  const usedGb = (analytics?.used_size ?? driveInfo?.used_size ?? 0) / 1_073_741_824;
  const totalGb = Math.max(1, (analytics?.drive_size ?? driveInfo?.size ?? 1) / 1_073_741_824);
  const usageSegments =
    analytics && analytics.categories.length > 0
      ? analytics.categories
          .filter((c) => c.total_bytes > 0)
          .map((c) => ({
            id: c.key,
            label: c.label,
            value: Number((c.total_bytes / 1_073_741_824).toFixed(2)),
          }))
      : [{ id: 'used', label: 'Utilisé', value: Number(usedGb.toFixed(2)) }];

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 6,
          paddingBottom: insets.bottom + 110,
          gap: 20,
        }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refreshAll} tintColor={colors.accent} />
        }
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontSize: 28, fontWeight: '700', color: colors.text, letterSpacing: -0.8 }}>
              Réglages
            </Text>
            {refreshing && (
              <ThinkingOrb size={20} state="working" theme={colors.isDark ? 'dark' : 'light'} />
            )}
          </View>
          <MetalBadge
            preset="silver"
            theme={colors.isDark ? 'dark' : 'light'}
            scale={0.95}
          >
            {driveInfo?.pack ? driveInfo.pack.slice(0, 10) : 'kDrive'}
          </MetalBadge>
        </View>

        {/* Account Card with Libraries.dev BorderBeam */}
        <BorderBeam
          size="pulse-outside"
          colorVariant="ocean"
          theme={colors.isDark ? 'dark' : 'light'}
          borderRadius={20}
          strength={0.55}
        >
          <View
            style={{
              backgroundColor: colors.card,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: colors.border,
              padding: 16,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 14,
            }}
          >
            <Avatar
              name={userProfile?.display_name || driveInfo?.name || 'Klio'}
              source={userProfile?.avatar ? { uri: userProfile.avatar } : undefined}
              size="lg"
            />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text numberOfLines={1} style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>
                {userProfile?.display_name || driveInfo?.name || `kDrive #${driveId}`}
              </Text>
              <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>
                {userProfile?.email || `Drive ID ${driveId}`}
              </Text>
              <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
                <Badge variant="secondary">#{driveId}</Badge>
                {driveInfo?.pack && <Badge variant="outline">{driveInfo.pack}</Badge>}
              </View>
            </View>
          </View>
        </BorderBeam>

        {/* Storage UsageMeter & Metrics */}
        <View style={{ gap: 12 }}>
          <UsageMeter
            label="Espace kDrive"
            limit={Number(totalGb.toFixed(1))}
            unit="Go"
            segments={usageSegments}
            messages={{
              within: 'Normal',
              near: 'Presque plein',
              exceeded: 'Quota atteint',
            }}
          />

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <MetricCard
                title="Utilisé"
                value={`${usedGb.toFixed(1)} Go`}
                surface="outline"
              />
            </View>
            <View style={{ flex: 1 }}>
              <MetricCard
                title="Corbeille"
                value={`${trashCount?.count ?? 0}`}
                description="éléments"
                surface="outline"
              />
            </View>
          </View>
        </View>

        {/* Appearance & Grid Section */}
        <View
          style={{
            backgroundColor: colors.card,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: colors.border,
            padding: 16,
            gap: 14,
          }}
        >
          <Text
            style={{
              fontSize: 11,
              fontWeight: '700',
              letterSpacing: 0.7,
              textTransform: 'uppercase',
              color: colors.muted,
            }}
          >
            Apparence & Miniatures
          </Text>

          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.text }}>Thème</Text>
            <SegmentedControl<ThemePreference>
              value={themePreference}
              onValueChange={setThemePreference}
              options={[
                { value: 'system', label: 'Système' },
                { value: 'light', label: 'Clair' },
                { value: 'dark', label: 'Sombre' },
              ]}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.text }}>Colonnes de grille</Text>
            <SegmentedControl<string>
              value={String(gridColumns)}
              onValueChange={(v) => setGridColumns(Number(v) as 2 | 3 | 4)}
              options={[
                { value: '2', label: '2 col.' },
                { value: '3', label: '3 col.' },
                { value: '4', label: '4 col.' },
              ]}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.text }}>Qualité des miniatures</Text>
            <SegmentedControl<ThumbQualityMode>
              value={thumbQualityMode}
              onValueChange={setThumbQualityMode}
              options={[
                { value: 'api400', label: 'Rapide' },
                { value: 'retina', label: 'Retina HD' },
                { value: 'ultra', label: 'Ultra 4K' },
              ]}
            />
          </View>
        </View>

        {/* Storage, Trash & Admin */}
        <ListSection title="Espace & Administration">
          <ListRow
            title="Corbeille"
            subtitle={`${trashCount?.count ?? 0} élément(s) récupérable(s)`}
            leading={<Trash2 size={19} color={colors.destructive} />}
            onPress={openTrashSheet}
          />
          <ListRow
            title="Administration & Activité"
            subtitle="Membres du Drive et journal récent"
            leading={<Activity size={19} color={colors.accent} />}
            onPress={openAdminSheet}
          />
          {drives.length > 1 &&
            drives.map((d) => (
              <ListRow
                key={d.id}
                title={d.name}
                subtitle={`Drive #${d.id} · ${formatBytes(d.used_size)} / ${formatBytes(d.size)}`}
                leading={<HardDrive size={19} color={d.id === driveId ? colors.accent : colors.muted} />}
                trailing={d.id === driveId ? <Badge variant="default">Actif</Badge> : undefined}
                onPress={() => void switchDrive(d.id)}
              />
            ))}
        </ListSection>

        {/* Cache & Security */}
        <ListSection title="Sécurité & Cache Rust">
          <ListRow
            title="Verrouillage Face ID"
            subtitle="Verrouiller automatiquement en arrière-plan"
            leading={<Shield size={19} color={colors.success} />}
            chevron={false}
            trailing={
              <Switch
                checked={isAppLockEnabled}
                onCheckedChange={(v) => void setAppLock(v)}
                accessibilityLabel="Verrouillage Face ID"
              />
            }
          />
          <ListRow
            title="Cache local (redb + miniatures)"
            subtitle={
              cacheStats
                ? `${formatBytes(cacheStats.thumb_disk_bytes)} disque · ${cacheStats.db_cached_files} fichiers indexés`
                : 'Statistiques disponibles sur iOS'
            }
            leading={<Database size={19} color={colors.accent} />}
            chevron={false}
          />
        </ListSection>

        <HoldToConfirm
          label="Maintenir pour purger le cache local"
          confirmedLabel="Cache purgé"
          pendingLabel="Purge…"
          onConfirm={handlePurgeCache}
          variant="secondary"
          className="w-full"
        />

        {/* Account Actions & SideStore */}
        <ListSection title="Compte, OTA & SideStore">
          <ListRow
            title="Mise à jour UI (EAS Update)"
            subtitle={
              Updates.isEnabled
                ? `Canal actif · runtime ${Updates.runtimeVersion || '0.2.0'}`
                : 'Ajoutez EXPO_PROJECT_ID pour activer les OTA'
            }
            leading={<RefreshCw size={19} color={colors.accent} />}
            onPress={async () => {
              if (!Updates.isEnabled) {
                showToast('EAS Update non activé', 'Ajoutez EXPO_PROJECT_ID et EXPO_TOKEN dans GitHub Secrets.', 'info');
                return;
              }
              try {
                const res = await Updates.checkForUpdateAsync();
                if (!res.isAvailable) {
                  showToast('Klio est à jour', 'Aucune mise à jour UI disponible.', 'success');
                  return;
                }
                showToast('Mise à jour détectée', 'Téléchargement en cours…', 'info');
                await Updates.fetchUpdateAsync();
                await Updates.reloadAsync();
              } catch (err) {
                showError('Mise à jour OTA impossible', err);
              }
            }}
          />
          <ListRow
            title="Mettre à jour le jeton API"
            subtitle="Modifier le Bearer token ou l'ID du Drive"
            leading={<KeyRound size={19} color={colors.accent} />}
            onPress={() => setTokenModalOpen(true)}
          />
          <ListRow
            title="Source SideStore"
            subtitle="Klio v0.2 · React Native + Rust Core"
            leading={<Sparkles size={19} color="#8B5CF6" />}
            chevron={false}
            trailing={<CopyButton value={SIDESTORE_URL} />}
          />
          <ListRow
            title="Déconnecter ce Drive"
            subtitle="Supprime le jeton du Trousseau iOS"
            leading={<LogOut size={19} color={colors.destructive} />}
            onPress={() => void disconnectToken()}
          />
        </ListSection>
      </ScrollView>

      {/* Update Token Modal */}
      <Modal visible={tokenModalOpen} animationType="slide" presentationStyle="pageSheet">
        <View style={{ flex: 1, backgroundColor: colors.bg }}>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'flex-end',
              paddingHorizontal: 16,
              paddingTop: 14,
            }}
          >
            <Pressable onPress={() => setTokenModalOpen(false)} hitSlop={10}>
              <X size={22} color={colors.muted} />
            </Pressable>
          </View>
          <OnboardingScreen isModal onComplete={() => setTokenModalOpen(false)} />
        </View>
      </Modal>

      {/* Trash Sheet */}
      <Sheet open={trashSheetOpen} onOpenChange={setTrashSheetOpen} engine="gorhom" snapPoints={['65%', '90%']} scrollable>
        <SheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 36, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: 19, fontWeight: '700', color: colors.text }}>Corbeille</Text>
            <Badge variant="secondary">{trashedFiles.length} élém.</Badge>
          </View>

          {trashedFiles.length > 0 && (
            <HoldToConfirm
              label="Maintenir pour vider la corbeille"
              confirmedLabel="Corbeille vidée"
              pendingLabel="Vidage…"
              onConfirm={handleEmptyTrash}
              variant="destructive"
              className="w-full"
            />
          )}

          {trashedFiles.length === 0 ? (
            <EmptyState
              title="Corbeille vide"
              description="Aucun fichier supprimé en attente."
              appearance="transparent"
            />
          ) : (
            trashedFiles.map((item) => (
              <View
                key={item.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: colors.card,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: colors.border,
                  paddingHorizontal: 14,
                  paddingVertical: 11,
                  gap: 10,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>
                    {item.name}
                  </Text>
                  <Text style={{ fontSize: 12, color: colors.muted }}>{item.formatted_size || 'Dossier'}</Text>
                </View>
                <Button
                  variant="secondary"
                  size="sm"
                  leadingIcon={({ color, size }) => <RotateCcw size={size} color={color} />}
                  onPress={async () => {
                    try {
                      await klioEngine.restoreTrashedFile(item.id, null);
                      setTrashedFiles((prev) => prev.filter((f) => f.id !== item.id));
                      showToast('Fichier restauré', item.name, 'success');
                    } catch (err) {
                      showError('Restauration impossible', err);
                    }
                  }}
                >
                  Restaurer
                </Button>
              </View>
            ))
          )}
        </SheetScrollView>
      </Sheet>

      {/* Drive Admin Sheet */}
      <Sheet open={adminSheetOpen} onOpenChange={setAdminSheetOpen} engine="gorhom" snapPoints={['65%', '90%']} scrollable>
        <SheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 36, gap: 16 }}>
          <Text style={{ fontSize: 19, fontWeight: '700', color: colors.text }}>Administration kDrive</Text>

          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Users size={15} color={colors.muted} />
              <Text style={{ fontSize: 11, fontWeight: '700', letterSpacing: 0.7, textTransform: 'uppercase', color: colors.muted }}>
                Utilisateurs ({driveUsers.length})
              </Text>
            </View>
            {driveUsers.map((u) => (
              <View
                key={u.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  backgroundColor: colors.card,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: colors.border,
                  padding: 12,
                }}
              >
                <Avatar name={u.display_name} source={u.avatar ? { uri: u.avatar } : undefined} size="sm" />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>{u.display_name}</Text>
                  <Text style={{ fontSize: 12, color: colors.muted }}>{u.email}</Text>
                </View>
                {u.role && <Badge variant="secondary">{u.role}</Badge>}
              </View>
            ))}
          </View>

          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Activity size={15} color={colors.muted} />
              <Text style={{ fontSize: 11, fontWeight: '700', letterSpacing: 0.7, textTransform: 'uppercase', color: colors.muted }}>
                Activité récente ({activities.length})
              </Text>
            </View>
            {activities.slice(0, 20).map((act) => (
              <View
                key={act.id}
                style={{
                  backgroundColor: colors.card,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: colors.border,
                  padding: 12,
                  gap: 3,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.text }}>
                    {act.file_name || act.action}
                  </Text>
                  <Text style={{ fontSize: 11.5, color: colors.muted }}>
                    {formatRelativeDate(act.created_at)}
                  </Text>
                </View>
                <Text style={{ fontSize: 12, color: colors.muted }}>
                  {act.user_name ? `${act.user_name} · ` : ''}
                  {act.action}
                </Text>
              </View>
            ))}
          </View>
        </SheetScrollView>
      </Sheet>
    </SafeAreaView>
  );
}
