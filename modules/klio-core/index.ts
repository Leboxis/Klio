import { requireOptionalNativeModule } from 'expo-modules-core';

export interface KlioCoreNativeModule {
  defaultDriveId(): number;
  initEngine(dataDir: string, cacheDir: string, driveId: number, token: string | null): boolean;
  callSync(method: string, paramsJson: string): string;
  callAsync(method: string, paramsJson: string): Promise<string>;
}

const nativeModule = requireOptionalNativeModule<KlioCoreNativeModule>('KlioCore');

export default nativeModule;
