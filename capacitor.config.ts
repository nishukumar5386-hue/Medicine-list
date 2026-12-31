// Capacitor configuration for building an Android APK from the Vite dist/ bundle.
// Note: @capacitor/cli and @capacitor/android should be installed locally when packaging the APK.
// See ANDROID_APK_GUIDE.md for complete build commands.

const config = {
  appId: 'com.expmed.manager',
  appName: 'Expense & Medicine Manager',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#0F2A4A',
  },
};

export default config;
