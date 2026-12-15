import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { ClipboardPaste, Cloud, ShieldCheck, Sparkles, Zap } from 'lucide-react-native';
import { BorderBeam } from '@/components/libraries-dev/border-beam';
import { MetalBadge } from '@/components/libraries-dev/metal-fx';
import { Alert } from '@/components/swipeui/ui/alert';
import { Button } from '@/components/swipeui/ui/button';
import { PasswordField } from '@/components/swipeui/ui/password-field';
import { TextField } from '@/components/swipeui/ui/text-field';
import { FxErrorBoundary } from '@/src/components/SafeFx';
import { friendlyErrorMessage } from '@/src/core/format';
import { klioEngine } from '@/src/core/klioEngine';
import { useKlioStore } from '@/src/store/klioStore';
import { useKlioColors } from '@/src/theme/colors';

interface OnboardingScreenProps {
  onComplete?: () => void;
  isModal?: boolean;
}

export function OnboardingScreen({ onComplete, isModal = false }: OnboardingScreenProps) {
  const colors = useKlioColors();
  const initialDriveId = useKlioStore((s) => s.driveId);
  const configureCredentials = useKlioStore((s) => s.configureCredentials);

  const [driveIdText, setDriveIdText] = useState(String(initialDriveId));
  const [tokenText, setTokenText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePaste = async () => {
    const pasted = await Clipboard.getStringAsync();
    if (pasted) {
      setTokenText(pasted.trim());
      setError(null);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const handleConnect = async () => {
    const cleanedToken = tokenText.trim();
    if (!cleanedToken) {
      setError('Veuillez coller votre jeton API personnel Infomaniak kDrive.');
      return;
    }
    if (!klioEngine.isNativeAvailable) {
      setError(
        'Cette version de Klio a été compilée sans le moteur Rust natif, la connexion kDrive est impossible. Installez la dernière version depuis la source SideStore.',
      );
      return;
    }
    const parsedDrive = Number.parseInt(driveIdText.replace(/\D/g, ''), 10);
    setLoading(true);
    setError(null);
    try {
      await configureCredentials(cleanedToken, Number.isFinite(parsedDrive) ? parsedDrive : initialDriveId);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onComplete?.();
    } catch (err) {
      setError(friendlyErrorMessage(err));
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: 22,
            paddingTop: isModal ? 16 : 36,
            paddingBottom: 40,
            gap: 24,
          }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Brand Header */}
          <View style={{ gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 16,
                  backgroundColor: colors.isDark ? '#26272B' : '#18181A',
                  borderWidth: 1,
                  borderColor: colors.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Cloud size={28} color="#389BFF" strokeWidth={2} />
              </View>
              <FxErrorBoundary>
                <MetalBadge preset="chromatic" theme={colors.isDark ? 'dark' : 'light'} scale={1.0}>
                  120 Hz
                </MetalBadge>
              </FxErrorBoundary>
            </View>

            <View style={{ gap: 6 }}>
              <Text
                style={{
                  fontSize: 32,
                  fontWeight: '700',
                  color: colors.text,
                  letterSpacing: -0.9,
                }}
              >
                {isModal ? 'Mettre à jour la connexion' : 'Bienvenue sur Klio'}
              </Text>
              <Text
                style={{
                  fontSize: 15,
                  lineHeight: 22,
                  color: colors.muted,
                }}
              >
                Client personnel Infomaniak kDrive 120 Hz propulsé par un moteur Rust natif et une interface React Native + SwipeUI.
              </Text>
            </View>
          </View>

          {/* Feature Highlights (Mobbin-style quiet neutral cards) */}
          {!isModal && (
            <View
              style={{
                backgroundColor: colors.card,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: colors.border,
                padding: 14,
                gap: 12,
              }}
            >
              <FeaturePill
                icon={<Zap size={16} color={colors.accent} />}
                title="Cache SWR & Miniatures HD"
                subtitle="Ouverture instantanée et streaming vidéo natif 206 Range."
              />
              <View style={{ height: 1, backgroundColor: colors.border }} />
              <FeaturePill
                icon={<ShieldCheck size={16} color={colors.success} />}
                title="Trousseau iOS & Face ID"
                subtitle="Votre jeton reste chiffré localement dans SecureStore."
              />
              <View style={{ height: 1, backgroundColor: colors.border }} />
              <FeaturePill
                icon={<Sparkles size={16} color="#8B5CF6" />}
                title="Recherche & Tags croisés"
                subtitle="Croisement ET/OU, favoris, corbeille et statistiques stockage."
              />
            </View>
          )}

          {/* Credentials Card wrapped in Libraries.dev BorderBeam */}
          <BorderBeam
            size="pulse-outside"
            colorVariant="ocean"
            theme={colors.isDark ? 'dark' : 'light'}
            borderRadius={20}
            strength={0.65}
          >
            <View
              style={{
                backgroundColor: colors.card,
                borderRadius: 20,
                borderWidth: 1,
                borderColor: colors.border,
                padding: 18,
                gap: 16,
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
              Connexion kDrive
            </Text>

            <TextField
              label="Numéro de Drive"
              value={driveIdText}
              onChangeText={setDriveIdText}
              keyboardType="number-pad"
              placeholder="871043"
              autoCapitalize="none"
              autoCorrect={false}
            />

            <View style={{ gap: 6 }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted }}>
                  Jeton API Infomaniak (Bearer)
                </Text>
                <Pressable
                  onPress={handlePaste}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 999,
                    backgroundColor: colors.accentSoft,
                    opacity: pressed ? 0.75 : 1,
                  })}
                >
                  <ClipboardPaste size={13} color={colors.accent} />
                  <Text style={{ fontSize: 12, fontWeight: '600', color: colors.accent }}>
                    Coller
                  </Text>
                </Pressable>
              </View>

              <PasswordField
                value={tokenText}
                onChangeText={(v) => {
                  setTokenText(v);
                  if (error) setError(null);
                }}
                placeholder="Collez votre jeton API…"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            {error && <Alert tone="error" title="Connexion impossible" description={error} />}

              <Button
                variant="default"
                size="lg"
                loading={loading}
                onPress={handleConnect}
                className="w-full"
              >
                Se connecter à kDrive
              </Button>
            </View>
          </BorderBeam>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function FeaturePill({
  icon,
  title,
  subtitle,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
}) {
  const colors = useKlioColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View
        style={{
          width: 34,
          height: 34,
          borderRadius: 10,
          backgroundColor: colors.elevated,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {icon}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text, letterSpacing: -0.2 }}>
          {title}
        </Text>
        <Text style={{ fontSize: 12.5, color: colors.muted, lineHeight: 17 }}>{subtitle}</Text>
      </View>
    </View>
  );
}
