import type { CapacitorConfig } from '@capacitor/cli';

export default {
  appId: 'app.kosh.money', // never change: a different id is a different app
  appName: 'Kosh',
  webDir: 'dist-app',
  backgroundColor: '#0f1038',
  plugins: {
    SystemBars: { style: 'DARK', initialViewportFitValueHint: 'cover' },
    LocalNotifications: { smallIcon: 'ic_reminder', iconColor: '#FFC02E' },
    CapacitorSQLite: { androidIsEncryption: true },
  },
} satisfies CapacitorConfig;
