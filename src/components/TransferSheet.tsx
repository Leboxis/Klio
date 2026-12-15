import React, { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ArrowDownToLine, ArrowUpFromLine, X } from 'lucide-react-native';
import { ThinkingOrb } from '@/components/libraries-dev/thinking-orbs';
import { Sheet, SheetScrollView } from '@/components/swipeui/sheet/sheet';
import { Button } from '@/components/swipeui/ui/button';
import { EmptyState } from '@/components/swipeui/ui/empty-state';
import { Progress } from '@/components/swipeui/ui/progress';
import { formatBytes } from '@/src/core/format';
import { klioEngine } from '@/src/core/klioEngine';
import { useKlioStore } from '@/src/store/klioStore';
import { useKlioColors } from '@/src/theme/colors';

export function TransferSheet() {
  const colors = useKlioColors();
  const open = useKlioStore((s) => s.showTransferSheet);
  const setOpen = useKlioStore((s) => s.setShowTransferSheet);
  const transfers = useKlioStore((s) => s.activeTransfers);
  const refreshTransfers = useKlioStore((s) => s.refreshTransfers);
  const hasRunning = transfers.some((t) => t.status === 'running');

  useEffect(() => {
    if (!open) return;
    refreshTransfers();
    const timer = setInterval(refreshTransfers, 700);
    return () => clearInterval(timer);
  }, [open, refreshTransfers]);

  return (
    <Sheet open={open} onOpenChange={setOpen} engine="gorhom" snapPoints={['55%', '85%']} scrollable>
      <SheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 36, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontSize: 19, fontWeight: '700', color: colors.text, letterSpacing: -0.4 }}>
              Transferts
            </Text>
            {hasRunning && (
              <ThinkingOrb size={20} state="working" theme={colors.isDark ? 'dark' : 'light'} />
            )}
          </View>
          {transfers.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onPress={() => {
                klioEngine.clearFinishedTransfers();
                refreshTransfers();
              }}
            >
              Effacer terminés
            </Button>
          )}
        </View>

        {transfers.length === 0 ? (
          <EmptyState
            title="Aucun transfert en cours"
            description="Les téléversements et téléchargements kDrive apparaîtront ici en temps réel."
            appearance="transparent"
          />
        ) : (
          transfers.map((t) => {
            const pct = t.total > 0 ? Math.min(100, Math.round((t.loaded / t.total) * 100)) : 0;
            const isUpload = t.kind === 'upload';
            return (
              <View
                key={t.id}
                style={{
                  backgroundColor: colors.card,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: colors.border,
                  padding: 14,
                  gap: 8,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 9,
                      backgroundColor: colors.accentSoft,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {isUpload ? (
                      <ArrowUpFromLine size={16} color={colors.accent} />
                    ) : (
                      <ArrowDownToLine size={16} color={colors.accent} />
                    )}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>
                      {t.name}
                    </Text>
                    <Text style={{ fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] }}>
                      {formatBytes(t.loaded)} / {formatBytes(t.total)} · {t.status}
                    </Text>
                  </View>
                  {t.status === 'running' && (
                    <Pressable
                      onPress={() => {
                        klioEngine.cancelTransfer(t.id);
                        refreshTransfers();
                      }}
                      hitSlop={8}
                    >
                      <X size={16} color={colors.muted} />
                    </Pressable>
                  )}
                </View>
                <Progress value={pct} />
                {t.error && (
                  <Text style={{ fontSize: 12, color: colors.destructive }}>{t.error}</Text>
                )}
              </View>
            );
          })
        )}
      </SheetScrollView>
    </Sheet>
  );
}
