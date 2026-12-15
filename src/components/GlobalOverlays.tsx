import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertCircle, CheckCircle2, Info, RotateCcw, X } from 'lucide-react-native';
import { useKlioStore } from '@/src/store/klioStore';
import { useKlioColors } from '@/src/theme/colors';
import { FileInspectorSheet } from './FileInspectorSheet';
import { MediaViewerModal } from './MediaViewerModal';
import { TransferSheet } from './TransferSheet';

export function GlobalOverlays() {
  const insets = useSafeAreaInsets();
  const colors = useKlioColors();
  const toast = useKlioStore((s) => s.toast);
  const dismissToast = useKlioStore((s) => s.dismissToast);
  const undoBanner = useKlioStore((s) => s.undoBanner);
  const executeUndo = useKlioStore((s) => s.executeUndo);
  const dismissUndo = useKlioStore((s) => s.dismissUndo);

  return (
    <>
      <MediaViewerModal />
      <FileInspectorSheet />
      <TransferSheet />

      {/* Top Floating Toast */}
      {toast && (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            top: insets.top + 8,
            left: 16,
            right: 16,
            zIndex: 100,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              backgroundColor: colors.card,
              borderRadius: 16,
              borderWidth: 1,
              borderColor:
                toast.tone === 'error'
                  ? colors.destructive
                  : toast.tone === 'success'
                    ? colors.success
                    : colors.border,
              paddingHorizontal: 14,
              paddingVertical: 12,
              shadowColor: '#000',
              shadowOpacity: 0.14,
              shadowRadius: 16,
              shadowOffset: { width: 0, height: 6 },
            }}
          >
            {toast.tone === 'error' ? (
              <AlertCircle size={18} color={colors.destructive} />
            ) : toast.tone === 'success' ? (
              <CheckCircle2 size={18} color={colors.success} />
            ) : (
              <Info size={18} color={colors.accent} />
            )}
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.text }}>
                {toast.title}
              </Text>
              {toast.message ? (
                <Text numberOfLines={2} style={{ fontSize: 12, color: colors.muted, marginTop: 1 }}>
                  {toast.message}
                </Text>
              ) : null}
            </View>
            <Pressable onPress={dismissToast} hitSlop={8}>
              <X size={16} color={colors.muted} />
            </Pressable>
          </View>
        </View>
      )}

      {/* Bottom Floating Undo Snackbar */}
      {undoBanner && (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            bottom: insets.bottom + 86,
            left: 16,
            right: 16,
            zIndex: 99,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              backgroundColor: colors.isDark ? '#26272B' : '#18181A',
              borderRadius: 16,
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.1)',
              paddingHorizontal: 14,
              paddingVertical: 12,
            }}
          >
            <Text numberOfLines={1} style={{ flex: 1, color: '#F5F5F7', fontSize: 13.5, fontWeight: '500' }}>
              {undoBanner.message}
            </Text>
            <Pressable
              onPress={executeUndo}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 999,
                backgroundColor: '#389BFF',
              }}
            >
              <RotateCcw size={13} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' }}>Annuler</Text>
            </Pressable>
            <Pressable onPress={dismissUndo} hitSlop={8}>
              <X size={16} color="#9898A2" />
            </Pressable>
          </View>
        </View>
      )}
    </>
  );
}
