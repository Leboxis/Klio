import React, { Component, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

interface FxBoundaryProps {
  fallback?: ReactNode;
  children: ReactNode;
}

interface FxBoundaryState {
  hasError: boolean;
}

/**
 * Isolates Skia / Libraries.dev shader effects so a GPU or font issue
 * degrades gracefully to the plain child UI instead of crashing the screen.
 */
export class FxErrorBoundary extends Component<FxBoundaryProps, FxBoundaryState> {
  state: FxBoundaryState = { hasError: false };

  static getDerivedStateFromError(): FxBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(): void {
    // Degrade silently to fallback UI
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback ?? null;
    }
    return this.props.children;
  }
}

interface RootBoundaryProps {
  children: ReactNode;
}

interface RootBoundaryState {
  error: Error | null;
}

/**
 * Top-level safety net so Release builds never show a silent black screen.
 */
export class RootErrorBoundary extends Component<RootBoundaryProps, RootBoundaryState> {
  state: RootBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): RootBoundaryState {
    return { error };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <View
        style={{
          flex: 1,
          backgroundColor: '#18181A',
          padding: 24,
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            backgroundColor: '#1E1F22',
            borderRadius: 20,
            borderWidth: 1,
            borderColor: '#2E2F36',
            padding: 20,
            gap: 12,
          }}
        >
          <Text style={{ color: '#F5F5F7', fontSize: 18, fontWeight: '700' }}>
            Erreur au démarrage de Klio
          </Text>
          <ScrollView style={{ maxHeight: 220 }}>
            <Text style={{ color: '#F87171', fontSize: 13, fontFamily: 'Courier' }}>
              {error.message || String(error)}
            </Text>
          </ScrollView>
          <Pressable
            onPress={() => this.setState({ error: null })}
            style={{
              backgroundColor: '#389BFF',
              borderRadius: 12,
              paddingVertical: 12,
              alignItems: 'center',
            }}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '600' }}>Réessayer</Text>
          </Pressable>
        </View>
      </View>
    );
  }
}
