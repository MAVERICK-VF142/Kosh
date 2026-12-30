import type { CapacitorConfig } from '@capacitor/cli';

export default {
  appId: 'app.kosh.money', // never change: a different id is a different app
  appName: 'Kosh',
  webDir: 'dist-app',
  backgroundColor: '#0f1038',
  plugins: {
    SystemBars: { style: 'DARK', initialViewportFitValueHint: 'cover' },
    CapacitorSQLite: { androidIsEncryption: true },
  },
} satisfies CapacitorConfig;
