import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Lock, ScanFace } from 'lucide-react-native';
import { Button } from '@/components/swipeui/ui/button';
import { useKlioStore } from '@/src/store/klioStore';
import { useKlioColors } from '@/src/theme/colors';

export function BiometricLockScreen() {
  const colors = useKlioColors();
  const authenticateBiometrics = useKlioStore((s) => s.authenticateBiometrics);
  const [busy, setBusy] = useState(false);

  const triggerUnlock = async () => {
    setBusy(true);
    try {
      await authenticateBiometrics();
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void triggerUnlock();
  }, []);

  return (
    <SafeAreaView
      style={{
        flex: 1,
        backgroundColor: colors.bg,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 32,
      }}
    >
      <View
        style={{
          width: '100%',
          maxWidth: 340,
          backgroundColor: colors.card,
          borderRadius: 24,
          borderWidth: 1,
          borderColor: colors.border,
          padding: 28,
          alignItems: 'center',
          gap: 18,
        }}
      >
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: 18,
            backgroundColor: colors.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Lock size={28} color={colors.accent} strokeWidth={2} />
        </View>

        <View style={{ alignItems: 'center', gap: 6 }}>
          <Text
            style={{
              fontSize: 22,
              fontWeight: '700',
              color: colors.text,
              letterSpacing: -0.5,
            }}
          >
            Klio est verrouillé
          </Text>
          <Text
            style={{
              fontSize: 14,
              color: colors.muted,
              textAlign: 'center',
              lineHeight: 20,
            }}
          >
            Authentifiez-vous avec Face ID ou votre code pour accéder à vos fichiers kDrive.
          </Text>
        </View>

        <Button
          variant="default"
          size="lg"
          loading={busy}
          onPress={triggerUnlock}
          leadingIcon={({ color, size }) => <ScanFace size={size} color={color} />}
          className="w-full"
        >
          Déverrouiller
        </Button>
      </View>
    </SafeAreaView>
  );
}
