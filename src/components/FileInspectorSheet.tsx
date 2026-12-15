import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import {
  Copy,
  Download,
  Heart,
  History,
  Link2,
  MessageSquare,
  Pencil,
  Send,
  Tag,
  Trash2,
  X,
} from 'lucide-react-native';
import { Sheet, SheetScrollView } from '@/components/swipeui/sheet/sheet';
import { Badge } from '@/components/swipeui/ui/badge';
import { Button } from '@/components/swipeui/ui/button';
import { Chip } from '@/components/swipeui/ui/chip';
import { TextField } from '@/components/swipeui/ui/text-field';
import { formatBytes, formatRelativeDate } from '@/src/core/format';
import { klioEngine } from '@/src/core/klioEngine';
import type { FileComment, FileVersion, ShareLink } from '@/src/core/types';
import { useKlioStore } from '@/src/store/klioStore';
import { useKlioColors } from '@/src/theme/colors';
import { FileMediaIcon } from './FileMediaIcon';

export function FileInspectorSheet() {
  const colors = useKlioColors();
  const file = useKlioStore((s) => s.inspectorFile);
  const closeInspector = useKlioStore((s) => s.closeInspector);
  const categories = useKlioStore((s) => s.categories);
  const bumpRevision = useKlioStore((s) => s.bumpRevision);
  const presentUndo = useKlioStore((s) => s.presentUndo);
  const showToast = useKlioStore((s) => s.showToast);
  const showError = useKlioStore((s) => s.showError);

  const [isFav, setIsFav] = useState(false);
  const [assignedCats, setAssignedCats] = useState<number[]>([]);
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState('');
  const [shareLink, setShareLink] = useState<ShareLink | null>(null);
  const [versions, setVersions] = useState<FileVersion[]>([]);
  const [comments, setComments] = useState<FileComment[]>([]);
  const [commentDraft, setCommentDraft] = useState('');
  const [fileHash, setFileHash] = useState<string | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  useEffect(() => {
    if (!file) return;
    setIsFav(file.is_favorite);
    setAssignedCats(file.category_ids);
    setNewName(file.name);
    setRenaming(false);
    setShareLink(null);
    setVersions([]);
    setComments([]);
    setFileHash(null);

    if (!klioEngine.isNativeAvailable) return;
    setLoadingMeta(true);
    void Promise.all([
      klioEngine.getShareLink(file.id).catch(() => null),
      file.media_kind !== 'Folder' ? klioEngine.listVersions(file.id).catch(() => []) : Promise.resolve([]),
      klioEngine.listComments(file.id).catch(() => []),
      file.media_kind !== 'Folder' ? klioEngine.getFileHash(file.id).catch(() => null) : Promise.resolve(null),
    ])
      .then(([link, vers, comms, hash]) => {
        setShareLink(link);
        setVersions(vers);
        setComments(comms);
        setFileHash(hash);
      })
      .finally(() => setLoadingMeta(false));
  }, [file]);

  if (!file) return null;

  const handleToggleFavorite = async () => {
    const next = !isFav;
    setIsFav(next);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await klioEngine.setFavorite(file.id, next);
      bumpRevision();
      showToast(next ? 'Ajouté aux favoris' : 'Retiré des favoris', file.name, 'success');
    } catch (err) {
      setIsFav(!next);
      showError('Favori impossible', err);
    }
  };

  const handleRename = async () => {
    const trimmed = newName.trim();
    if (!trimmed || trimmed === file.name) {
      setRenaming(false);
      return;
    }
    setBusyAction('rename');
    try {
      const res = await klioEngine.renameFile(file.id, trimmed);
      setRenaming(false);
      bumpRevision();
      presentUndo(res.cancel_id, res.valid_until, `Renommé en « ${trimmed} »`);
      closeInspector();
    } catch (err) {
      showError('Renommage impossible', err);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDuplicate = async () => {
    setBusyAction('duplicate');
    try {
      await klioEngine.duplicateFile(file.id, null);
      bumpRevision();
      showToast('Fichier dupliqué', file.name, 'success');
      closeInspector();
    } catch (err) {
      showError('Duplication impossible', err);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownload = async () => {
    setBusyAction('download');
    try {
      const localPath = await klioEngine.downloadFile(`dl-${Date.now()}`, file.id, file.name, null);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(`file://${localPath}`);
      } else {
        showToast('Téléchargement terminé', file.name, 'success');
      }
    } catch (err) {
      showError('Téléchargement échoué', err);
    } finally {
      setBusyAction(null);
    }
  };

  const handleTrash = async () => {
    setBusyAction('trash');
    try {
      const res = await klioEngine.trashFile(file.id);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      bumpRevision();
      presentUndo(res.cancel_id, res.valid_until, `« ${file.name} » placé dans la corbeille`);
      closeInspector();
    } catch (err) {
      showError('Suppression impossible', err);
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleTag = async (catId: number) => {
    const active = assignedCats.includes(catId);
    const next = active ? assignedCats.filter((id) => id !== catId) : [...assignedCats, catId];
    setAssignedCats(next);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await klioEngine.setFileCategory(file.id, catId, !active);
      bumpRevision();
    } catch (err) {
      setAssignedCats(assignedCats);
      showError('Mise à jour du tag impossible', err);
    }
  };

  const handleCreateOrCopyShareLink = async () => {
    if (shareLink?.url) {
      await Clipboard.setStringAsync(shareLink.url);
      showToast('Lien public copié', shareLink.url, 'success');
      return;
    }
    setBusyAction('share');
    try {
      const created = await klioEngine.upsertShareLink(
        file.id,
        {
          right: 'public',
          password: null,
          valid_until: null,
          can_download: true,
          can_edit: false,
          can_comment: false,
          can_see_info: true,
          can_see_stats: false,
          can_request_access: false,
        },
        false,
      );
      setShareLink(created);
      await Clipboard.setStringAsync(created.url);
      bumpRevision();
      showToast('Lien public créé et copié', created.url, 'success');
    } catch (err) {
      showError('Création du lien impossible', err);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteShareLink = async () => {
    setBusyAction('unshare');
    try {
      await klioEngine.deleteShareLink(file.id);
      setShareLink(null);
      bumpRevision();
      showToast('Lien public supprimé', undefined, 'info');
    } catch (err) {
      showError('Suppression du lien impossible', err);
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddComment = async () => {
    const body = commentDraft.trim();
    if (!body) return;
    setBusyAction('comment');
    try {
      const created = await klioEngine.addComment(file.id, body, null);
      setComments((prev) => [created, ...prev]);
      setCommentDraft('');
    } catch (err) {
      showError('Commentaire impossible', err);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestoreVersion = async (versionId: number) => {
    setBusyAction(`ver-${versionId}`);
    try {
      await klioEngine.restoreVersion(file.id, versionId, null);
      bumpRevision();
      showToast('Version restaurée', file.name, 'success');
    } catch (err) {
      showError('Restauration impossible', err);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <Sheet
      open={Boolean(file)}
      onOpenChange={(open) => {
        if (!open) closeInspector();
      }}
      engine="gorhom"
      snapPoints={['65%', '92%']}
      scrollable
    >
      <SheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 20 }}>
        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 4 }}>
          <FileMediaIcon kind={file.media_kind} folderColor={file.color} size={24} containerSize={48} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text
              numberOfLines={2}
              style={{ fontSize: 17, fontWeight: '700', color: colors.text, letterSpacing: -0.3 }}
            >
              {file.name}
            </Text>
            <Text
              style={{
                fontSize: 12.5,
                color: colors.muted,
                fontVariant: ['tabular-nums'],
                marginTop: 2,
              }}
            >
              {file.media_kind === 'Folder' ? 'Dossier' : file.formatted_size || '—'} · Modifié{' '}
              {formatRelativeDate(file.last_modified_at ?? file.added_at)}
            </Text>
          </View>
          <Pressable
            onPress={closeInspector}
            style={{
              width: 32,
              height: 32,
              borderRadius: 999,
              backgroundColor: colors.elevated,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={16} color={colors.muted} />
          </Pressable>
        </View>

        {/* Quick Actions Grid */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <QuickActionTile
            icon={<Heart size={18} color={isFav ? colors.favorite : colors.text} fill={isFav ? colors.favorite : 'transparent'} />}
            label={isFav ? 'Favori' : 'Ajouter'}
            onPress={handleToggleFavorite}
          />
          {file.media_kind !== 'Folder' && (
            <QuickActionTile
              icon={<Download size={18} color={colors.text} />}
              label="Partager"
              loading={busyAction === 'download'}
              onPress={handleDownload}
            />
          )}
          <QuickActionTile
            icon={<Pencil size={18} color={colors.text} />}
            label="Renommer"
            onPress={() => setRenaming((r) => !r)}
          />
          {file.media_kind !== 'Folder' && (
            <QuickActionTile
              icon={<Copy size={18} color={colors.text} />}
              label="Dupliquer"
              loading={busyAction === 'duplicate'}
              onPress={handleDuplicate}
            />
          )}
          <QuickActionTile
            icon={<Trash2 size={18} color={colors.destructive} />}
            label="Corbeille"
            destructive
            loading={busyAction === 'trash'}
            onPress={handleTrash}
          />
        </View>

        {/* Inline Rename */}
        {renaming && (
          <View
            style={{
              backgroundColor: colors.elevated,
              borderRadius: 14,
              padding: 14,
              gap: 10,
            }}
          >
            <TextField
              label="Nouveau nom"
              value={newName}
              onChangeText={setNewName}
              autoFocus
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button variant="outline" size="sm" onPress={() => setRenaming(false)} className="flex-1">
                Annuler
              </Button>
              <Button
                variant="default"
                size="sm"
                loading={busyAction === 'rename'}
                onPress={handleRename}
                className="flex-1"
              >
                Enregistrer
              </Button>
            </View>
          </View>
        )}

        {/* Public Share Link */}
        <View
          style={{
            backgroundColor: colors.card,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: colors.border,
            padding: 14,
            gap: 10,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Link2 size={16} color={colors.accent} />
              <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>Lien de partage public</Text>
            </View>
            {shareLink && <Badge variant="secondary">{shareLink.views_count} vues</Badge>}
          </View>

          {shareLink ? (
            <View style={{ gap: 10 }}>
              <Text numberOfLines={1} style={{ fontSize: 12.5, color: colors.muted }}>
                {shareLink.url}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button variant="default" size="sm" onPress={handleCreateOrCopyShareLink} className="flex-1">
                  Copier le lien
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  loading={busyAction === 'unshare'}
                  onPress={handleDeleteShareLink}
                >
                  Révoquer
                </Button>
              </View>
            </View>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              loading={busyAction === 'share'}
              onPress={handleCreateOrCopyShareLink}
            >
              Créer un lien public
            </Button>
          )}
        </View>

        {/* Tags */}
        {categories.length > 0 && (
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Tag size={14} color={colors.muted} />
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  letterSpacing: 0.7,
                  textTransform: 'uppercase',
                  color: colors.muted,
                }}
              >
                Tags kDrive
              </Text>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {categories.map((cat) => (
                <Chip
                  key={cat.id}
                  selected={assignedCats.includes(cat.id)}
                  onSelectedChange={() => handleToggleTag(cat.id)}
                  size="sm"
                >
                  {cat.name}
                </Chip>
              ))}
            </View>
          </View>
        )}

        {/* Versions */}
        {file.media_kind !== 'Folder' && (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <History size={14} color={colors.muted} />
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  letterSpacing: 0.7,
                  textTransform: 'uppercase',
                  color: colors.muted,
                }}
              >
                Versions ({versions.length})
              </Text>
            </View>
            {loadingMeta ? (
              <ActivityIndicator color={colors.accent} />
            ) : versions.length === 0 ? (
              <Text style={{ fontSize: 13, color: colors.muted }}>Aucune version antérieure.</Text>
            ) : (
              versions.slice(0, 6).map((v) => (
                <View
                  key={v.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                  }}
                >
                  <View>
                    <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.text, fontVariant: ['tabular-nums'] }}>
                      Version {v.number ?? v.id} {v.is_current ? '· Actuelle' : ''}
                    </Text>
                    <Text style={{ fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] }}>
                      {formatBytes(v.size)} · {formatRelativeDate(v.created_at)}
                    </Text>
                  </View>
                  {!v.is_current && (
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={busyAction === `ver-${v.id}`}
                      onPress={() => handleRestoreVersion(v.id)}
                    >
                      Restaurer
                    </Button>
                  )}
                </View>
              ))
            )}
          </View>
        )}

        {/* Comments */}
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <MessageSquare size={14} color={colors.muted} />
            <Text
              style={{
                fontSize: 11,
                fontWeight: '700',
                letterSpacing: 0.7,
                textTransform: 'uppercase',
                color: colors.muted,
              }}
            >
              Commentaires ({comments.length})
            </Text>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <TextField
                value={commentDraft}
                onChangeText={setCommentDraft}
                placeholder="Ajouter un commentaire…"
              />
            </View>
            <Button
              variant="default"
              size="md"
              loading={busyAction === 'comment'}
              onPress={handleAddComment}
              leadingIcon={({ color, size }) => <Send size={size} color={color} />}
            >
              Envoyer
            </Button>
          </View>

          {comments.map((c) => (
            <View
              key={c.id}
              style={{
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: 12,
                padding: 12,
                gap: 4,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ fontSize: 13, fontWeight: '600', color: colors.text }}>{c.author_name}</Text>
                <Text style={{ fontSize: 11.5, color: colors.muted }}>{formatRelativeDate(c.created_at)}</Text>
              </View>
              <Text style={{ fontSize: 13.5, color: colors.text, lineHeight: 19 }}>{c.body}</Text>
            </View>
          ))}
        </View>

        {/* Technical Details */}
        <View
          style={{
            backgroundColor: colors.card,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: colors.border,
            padding: 14,
            gap: 8,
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
            Détails techniques
          </Text>
          <DetailLine label="Identifiant" value={String(file.id)} />
          <DetailLine label="Type MIME" value={file.mime_type || file.kind} />
          {file.path && <DetailLine label="Chemin" value={file.path} />}
          {fileHash && <DetailLine label="Empreinte" value={fileHash} />}
        </View>
      </SheetScrollView>
    </Sheet>
  );
}

function QuickActionTile({
  icon,
  label,
  onPress,
  destructive = false,
  loading = false,
}: {
  icon: React.ReactNode;
  label: string;
  onPress: () => void;
  destructive?: boolean;
  loading?: boolean;
}) {
  const colors = useKlioColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={loading}
      style={({ pressed }) => ({
        minWidth: 78,
        flexGrow: 1,
        paddingVertical: 12,
        paddingHorizontal: 10,
        borderRadius: 14,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
        gap: 6,
        opacity: pressed ? 0.8 : 1,
        transform: [{ scale: pressed ? 0.97 : 1 }],
      })}
    >
      {loading ? <ActivityIndicator size="small" color={colors.accent} /> : icon}
      <Text
        style={{
          fontSize: 12,
          fontWeight: '600',
          color: destructive ? colors.destructive : colors.text,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function DetailLine({ label, value }: { label: string; value: string }) {
  const colors = useKlioColors();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Text style={{ fontSize: 12.5, color: colors.muted }}>{label}</Text>
      <Text
        numberOfLines={1}
        style={{
          flex: 1,
          textAlign: 'right',
          fontSize: 12.5,
          color: colors.text,
          fontVariant: ['tabular-nums'],
        }}
      >
        {value}
      </Text>
    </View>
  );
}
