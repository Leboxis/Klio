import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { friendlyErrorMessage } from '@/src/core/format';
import { DEFAULT_DRIVE_ID, klioEngine } from '@/src/core/klioEngine';
import type {
  Category,
  DriveInfo,
  FileItem,
  ThumbQualityMode,
  TransferProgress,
  TrashCount,
  UserProfile,
} from '@/src/core/types';

const KEY_TOKEN = 'klio.api.token';
const KEY_DRIVE_ID = 'klio.drive.id';
const KEY_LOCK = 'klio.security.lock';
const KEY_PREFS = 'klio.ui.prefs';

export type PresentationMode = 'grid' | 'list';
export type ThemePreference = 'system' | 'light' | 'dark';

export interface UndoBannerState {
  id: string;
  cancelId: string;
  message: string;
  validUntil: number | null;
}

export interface MediaViewerPresentation {
  files: FileItem[];
  startIndex: number;
  isTrashed: boolean;
}

export interface ToastNotice {
  id: string;
  title: string;
  message?: string;
  tone: 'info' | 'success' | 'error';
}

interface PersistedPrefs {
  presentationMode: PresentationMode;
  gridColumns: 2 | 3 | 4;
  thumbQualityMode: ThumbQualityMode;
  thumbCacheLimitMB: number;
  themePreference: ThemePreference;
}

const DEFAULT_PREFS: PersistedPrefs = {
  presentationMode: 'grid',
  gridColumns: 3,
  thumbQualityMode: 'retina',
  thumbCacheLimitMB: 1024,
  themePreference: 'system',
};

async function savePrefs(prefs: PersistedPrefs): Promise<void> {
  try {
    await SecureStore.setItemAsync(KEY_PREFS, JSON.stringify(prefs));
  } catch {
    // Ignore secure store errors on unsupported environments
  }
}

interface KlioState {
  isHydrated: boolean;
  isNativeReady: boolean;
  hasToken: boolean;
  driveId: number;
  driveInfo: DriveInfo | null;
  userProfile: UserProfile | null;
  categories: Category[];
  trashCount: TrashCount | null;
  proxyReady: boolean;

  presentationMode: PresentationMode;
  gridColumns: 2 | 3 | 4;
  thumbQualityMode: ThumbQualityMode;
  thumbCacheLimitMB: number;
  themePreference: ThemePreference;

  isAppLockEnabled: boolean;
  isUnlocked: boolean;

  dataRevision: number;
  activeViewer: MediaViewerPresentation | null;
  inspectorFile: FileItem | null;
  showTransferSheet: boolean;
  activeTransfers: TransferProgress[];
  undoBanner: UndoBannerState | null;
  toast: ToastNotice | null;

  hydrate: () => Promise<void>;
  bootstrap: () => Promise<void>;
  configureCredentials: (token: string, driveId: number) => Promise<void>;
  switchDrive: (driveId: number) => Promise<void>;
  disconnectToken: () => Promise<void>;
  authenticateBiometrics: () => Promise<boolean>;
  setAppLock: (enabled: boolean) => Promise<void>;
  lockIfEnabled: () => void;

  setPresentationMode: (mode: PresentationMode) => void;
  setGridColumns: (cols: 2 | 3 | 4) => void;
  setThumbQualityMode: (mode: ThumbQualityMode) => void;
  setThumbCacheLimitMB: (mb: number) => void;
  setThemePreference: (pref: ThemePreference) => void;

  bumpRevision: () => void;
  openViewer: (files: FileItem[], startIndex: number, isTrashed?: boolean) => void;
  closeViewer: () => void;
  openInspector: (file: FileItem) => void;
  closeInspector: () => void;
  setShowTransferSheet: (open: boolean) => void;
  refreshTransfers: () => void;

  presentUndo: (cancelId: string | null, validUntil: number | null, message: string) => void;
  executeUndo: () => Promise<void>;
  dismissUndo: () => void;
  showToast: (title: string, message?: string, tone?: 'info' | 'success' | 'error') => void;
  showError: (title: string, error: unknown) => void;
  dismissToast: () => void;
}

let undoTimer: ReturnType<typeof setTimeout> | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;

export const useKlioStore = create<KlioState>((set, get) => ({
  isHydrated: false,
  isNativeReady: klioEngine.isNativeAvailable,
  hasToken: false,
  driveId: DEFAULT_DRIVE_ID,
  driveInfo: null,
  userProfile: null,
  categories: [],
  trashCount: null,
  proxyReady: false,

  ...DEFAULT_PREFS,

  isAppLockEnabled: false,
  isUnlocked: true,

  dataRevision: 0,
  activeViewer: null,
  inspectorFile: null,
  showTransferSheet: false,
  activeTransfers: [],
  undoBanner: null,
  toast: null,

  hydrate: async () => {
    try {
      const [storedToken, storedDriveRaw, storedLock, storedPrefsRaw] = await Promise.all([
        SecureStore.getItemAsync(KEY_TOKEN).catch(() => null),
        SecureStore.getItemAsync(KEY_DRIVE_ID).catch(() => null),
        SecureStore.getItemAsync(KEY_LOCK).catch(() => null),
        SecureStore.getItemAsync(KEY_PREFS).catch(() => null),
      ]);

      const parsedDrive = storedDriveRaw ? Number.parseInt(storedDriveRaw, 10) : DEFAULT_DRIVE_ID;
      const driveId = Number.isFinite(parsedDrive) && parsedDrive > 0 ? parsedDrive : DEFAULT_DRIVE_ID;
      const lockEnabled = storedLock === '1';

      let prefs: PersistedPrefs = { ...DEFAULT_PREFS };
      if (storedPrefsRaw) {
        try {
          prefs = { ...DEFAULT_PREFS, ...(JSON.parse(storedPrefsRaw) as Partial<PersistedPrefs>) };
        } catch {
          prefs = { ...DEFAULT_PREFS };
        }
      }

      const nativeReady = klioEngine.init(driveId, storedToken ?? null);
      let cachedCategories: Category[] = [];
      if (nativeReady) {
        klioEngine.setThumbCacheLimitMb(prefs.thumbCacheLimitMB);
        try {
          cachedCategories = klioEngine.cachedCategories();
        } catch {
          cachedCategories = [];
        }
      }

      set({
        isHydrated: true,
        isNativeReady: nativeReady,
        hasToken: Boolean(storedToken && storedToken.trim().length > 0),
        driveId,
        isAppLockEnabled: lockEnabled,
        isUnlocked: !lockEnabled,
        categories: cachedCategories,
        ...prefs,
      });

      if (storedToken && nativeReady) {
        await get().bootstrap();
      }
    } catch {
      set({ isHydrated: true });
    }
  },

  bootstrap: async () => {
    const state = get();
    if (!state.hasToken || !state.isNativeReady) return;
    try {
      await klioEngine.ensureMediaProxy();
      set({ proxyReady: true });
    } catch {
      // Proxy will retry lazily when media is requested
    }

    const [driveInfo, userProfile, categories, trashCount] = await Promise.all([
      klioEngine.getDriveInfo().catch(() => null),
      klioEngine.getProfile().catch(() => null),
      klioEngine.listCategories().catch(() => null),
      klioEngine.getTrashCount().catch(() => null),
    ]);

    set((prev) => ({
      driveInfo: driveInfo ?? prev.driveInfo,
      userProfile: userProfile ?? prev.userProfile,
      categories: categories ?? prev.categories,
      trashCount: trashCount ?? prev.trashCount,
    }));
  },

  configureCredentials: async (token: string, driveId: number) => {
    const cleaned = token.trim();
    if (!cleaned) {
      throw new Error('Le jeton kDrive ne peut pas être vide.');
    }
    const targetDrive = driveId > 0 ? driveId : DEFAULT_DRIVE_ID;
    if (!klioEngine.isNativeAvailable) {
      throw new Error('Le moteur Rust natif est requis sur iOS pour se connecter à kDrive.');
    }

    klioEngine.init(targetDrive, cleaned);
    const info = await klioEngine.getDriveInfo();

    let persisted = true;
    try {
      await Promise.all([
        SecureStore.setItemAsync(KEY_TOKEN, cleaned),
        SecureStore.setItemAsync(KEY_DRIVE_ID, String(targetDrive)),
      ]);
    } catch {
      // Keychain can be unavailable (LiveContainer, unsigned installs). Keep the
      // session usable for this launch instead of failing the whole connection.
      persisted = false;
    }

    set((prev) => ({
      driveId: targetDrive,
      hasToken: true,
      driveInfo: info,
      dataRevision: prev.dataRevision + 1,
    }));

    await get().bootstrap();

    if (!persisted) {
      get().showToast(
        'Jeton non enregistré',
        'Le trousseau iOS est indisponible : la connexion reste active, mais le jeton devra être ressaisi au prochain lancement.',
        'error',
      );
    }
  },

  switchDrive: async (driveId: number) => {
    if (!klioEngine.isNativeAvailable) return;
    klioEngine.setDriveId(driveId);
    await SecureStore.setItemAsync(KEY_DRIVE_ID, String(driveId));
    set((prev) => ({
      driveId,
      driveInfo: null,
      categories: [],
      dataRevision: prev.dataRevision + 1,
    }));
    await get().bootstrap();
  },

  disconnectToken: async () => {
    await SecureStore.deleteItemAsync(KEY_TOKEN).catch(() => {});
    if (klioEngine.isNativeAvailable) {
      try {
        klioEngine.setToken(null);
      } catch {
        // Ignore if not initialized
      }
    }
    set((prev) => ({
      hasToken: false,
      driveInfo: null,
      userProfile: null,
      categories: [],
      trashCount: null,
      activeViewer: null,
      inspectorFile: null,
      dataRevision: prev.dataRevision + 1,
    }));
  },

  authenticateBiometrics: async () => {
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      if (!hasHardware) {
        set({ isUnlocked: true });
        return true;
      }
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Déverrouiller votre kDrive Klio',
        cancelLabel: 'Annuler',
        disableDeviceFallback: false,
      });
      if (res.success) {
        set({ isUnlocked: true });
      }
      return res.success;
    } catch {
      return false;
    }
  },

  setAppLock: async (enabled: boolean) => {
    await SecureStore.setItemAsync(KEY_LOCK, enabled ? '1' : '0').catch(() => {});
    set({
      isAppLockEnabled: enabled,
      isUnlocked: enabled ? get().isUnlocked : true,
    });
  },

  lockIfEnabled: () => {
    if (get().isAppLockEnabled) {
      set({ isUnlocked: false });
    }
  },

  setPresentationMode: (presentationMode) => {
    set({ presentationMode });
    const s = get();
    void savePrefs({
      presentationMode,
      gridColumns: s.gridColumns,
      thumbQualityMode: s.thumbQualityMode,
      thumbCacheLimitMB: s.thumbCacheLimitMB,
      themePreference: s.themePreference,
    });
  },

  setGridColumns: (gridColumns) => {
    set({ gridColumns });
    const s = get();
    void savePrefs({
      presentationMode: s.presentationMode,
      gridColumns,
      thumbQualityMode: s.thumbQualityMode,
      thumbCacheLimitMB: s.thumbCacheLimitMB,
      themePreference: s.themePreference,
    });
  },

  setThumbQualityMode: (thumbQualityMode) => {
    set({ thumbQualityMode });
    const s = get();
    void savePrefs({
      presentationMode: s.presentationMode,
      gridColumns: s.gridColumns,
      thumbQualityMode,
      thumbCacheLimitMB: s.thumbCacheLimitMB,
      themePreference: s.themePreference,
    });
  },

  setThumbCacheLimitMB: (thumbCacheLimitMB) => {
    set({ thumbCacheLimitMB });
    if (klioEngine.isNativeAvailable) {
      try {
        klioEngine.setThumbCacheLimitMb(thumbCacheLimitMB);
      } catch {
        // Ignore if not initialized
      }
    }
    const s = get();
    void savePrefs({
      presentationMode: s.presentationMode,
      gridColumns: s.gridColumns,
      thumbQualityMode: s.thumbQualityMode,
      thumbCacheLimitMB,
      themePreference: s.themePreference,
    });
  },

  setThemePreference: (themePreference) => {
    set({ themePreference });
    const s = get();
    void savePrefs({
      presentationMode: s.presentationMode,
      gridColumns: s.gridColumns,
      thumbQualityMode: s.thumbQualityMode,
      thumbCacheLimitMB: s.thumbCacheLimitMB,
      themePreference,
    });
  },

  bumpRevision: () => set((prev) => ({ dataRevision: prev.dataRevision + 1 })),

  openViewer: (files, startIndex, isTrashed = false) =>
    set({ activeViewer: { files, startIndex, isTrashed } }),

  closeViewer: () => set({ activeViewer: null }),

  openInspector: (file) => set({ inspectorFile: file }),

  closeInspector: () => set({ inspectorFile: null }),

  setShowTransferSheet: (showTransferSheet) => {
    set({ showTransferSheet });
    if (showTransferSheet) {
      get().refreshTransfers();
    }
  },

  refreshTransfers: () => {
    if (!klioEngine.isNativeAvailable) return;
    try {
      const transfers = klioEngine.listTransfers();
      set({ activeTransfers: transfers });
    } catch {
      // Ignore
    }
  },

  presentUndo: (cancelId, validUntil, message) => {
    if (!cancelId) return;
    if (undoTimer) clearTimeout(undoTimer);
    set({
      undoBanner: {
        id: `${Date.now()}`,
        cancelId,
        message,
        validUntil,
      },
    });
    undoTimer = setTimeout(() => {
      set({ undoBanner: null });
    }, 8000);
  },

  executeUndo: async () => {
    const banner = get().undoBanner;
    if (!banner) return;
    if (undoTimer) clearTimeout(undoTimer);
    set({ undoBanner: null });
    try {
      await klioEngine.cancelActions([banner.cancelId]);
      get().bumpRevision();
      get().showToast('Action annulée', undefined, 'success');
    } catch (err) {
      get().showError('Annulation impossible', err);
    }
  },

  dismissUndo: () => {
    if (undoTimer) clearTimeout(undoTimer);
    set({ undoBanner: null });
  },

  showToast: (title, message, tone = 'info') => {
    if (toastTimer) clearTimeout(toastTimer);
    set({
      toast: {
        id: `${Date.now()}`,
        title,
        message,
        tone,
      },
    });
    toastTimer = setTimeout(() => {
      set({ toast: null });
    }, 3600);
  },

  showError: (title, error) => {
    get().showToast(title, friendlyErrorMessage(error), 'error');
  },

  dismissToast: () => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast: null });
  },
}));
