const path = require('path');

// iOS konum izni metni — hem infoPlist'te hem expo-location plugin'inde aynı
// metin kullanılır (plugin aksi halde İngilizce varsayılan metni yazıyor).
const LOCATION_USAGE_TR =
  "Namaz vakitleri için yaklaşık konumunuz en yakın Diyanet şehrini bulmak üzere sunucumuza, veri yoksa yaklaşık hesaplama için Aladhan.com'a gönderilir. Sunucumuzda saklanmaz. Kıble yönü cihazda hesaplanır.";
const MOTION_USAGE_TR =
  'Kıble pusulasının telefonunuzun yönünü doğru gösterebilmesi için hareket sensörleri kullanılır. Veriler cihazda kalır.';

module.exports = {
  expo: {
    name: 'Kuran Yolu',
    slug: 'kuran-analiz',
    scheme: 'kuranyolu',
    version: '1.2.6',
    sdkVersion: '56.0.0',
    orientation: 'portrait',
    icon: './assets/icon.png',
    description:
      "Kur'an-ı Kerim'i okuyun, anlayın ve yaşayın. Türkçe meal, kelime analizi, kök açıklamaları, dua kategorileri ve günlük okuma takibi.",
    assetBundlePatterns: ['**/*'],
    // iOS izin metinlerinin İngilizce karşılıkları (Türkçe varsayılan infoPlist'te).
    locales: {
      tr: './languages/tr.json',
      en: './languages/en.json',
    },
    ios: {
      // Uygulama dikey (portrait) kilitli ve tablet düzeni hiç tasarlanmadı/test
      // edilmedi — supportsTablet:true iPad'i "destekleniyor" gibi listeler ama
      // yatay moda hiç geçilemez, gerçekte tablet deneyimi yok.
      supportsTablet: false,
      bundleIdentifier: 'com.kuranapp.mobile',
      appStoreUrl: 'https://apps.apple.com/app/id6816732808',
      // Apple Developer > Membership details. @bacons/apple-targets widget hedefini bu takımla imzalar.
      appleTeamId: 'B58BQR745Y',
      entitlements: {
        'com.apple.security.application-groups': ['group.com.kuranapp.mobile'],
        // Vakit bildirimlerinin Odak moduna ulaşması için; EAS build Apple capability'sini otomatik açar.
        'com.apple.developer.usernotifications.time-sensitive': true,
      },
      // Firebase iOS yapılandırması: Android'deki google-services.json ile aynı
      // desen — EAS'te file-type env (GOOGLE_SERVICES_PLIST), yerelde gitignore'lı
      // dosya. Commit'lenmez.
      googleServicesFile:
        process.env.GOOGLE_SERVICES_PLIST || path.resolve(__dirname, 'GoogleService-Info.plist'),
      config: {
        // App yalnız standart HTTPS/TLS kullanıyor (muaf şifreleme) → App Store
        // Connect her build'de ihracat uyumluluğu sormasın.
        usesNonExemptEncryption: false,
      },
      infoPlist: {
        NSLocationWhenInUseUsageDescription: LOCATION_USAGE_TR,
        // İzin penceresi varsayılan olarak "yaklaşık konum" açılsın — Android'deki
        // COARSE-only kararıyla ve gizlilik metnindeki "hassas konum kullanılmaz"
        // beyanıyla tutarlı (kıble/namaz vakti için şehir düzeyi yeterli).
        NSLocationDefaultAccuracyReduced: true,
        // Arayüz tr + en; iOS'un uygulamayı İngilizce destekli tanıması için.
        CFBundleLocalizations: ['tr', 'en'],
        CFBundleAllowMixedLocalizations: true,
      },
      // Apple "required reason API" beyanı (PrivacyInfo.xcprivacy). AsyncStorage
      // (UserDefaults), expo-file-system (dosya zamanı/disk alanı) ve RN/Sentry
      // (sistem açılış süresi) bu API'leri kullanıyor; yalnız app-içi amaçlar.
      // 0A2A.1/3B52.1/85F4.1 SDK nedenlerini expo-file-system kendi PrivacyInfo.xcprivacy
      // dosyasında beyan eder; uygulama manifesti yalnız uygulama nedenlerini taşır.
      // 1C8F.1 = App Group paylaşımlı UserDefaults (iOS namaz widget'ı).
      privacyManifests: {
        NSPrivacyTracking: false,
        NSPrivacyAccessedAPITypes: [
          { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults', NSPrivacyAccessedAPITypeReasons: ['CA92.1', '1C8F.1'] },
          { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp', NSPrivacyAccessedAPITypeReasons: ['C617.1'] },
          { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace', NSPrivacyAccessedAPITypeReasons: ['E174.1'] },
          { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime', NSPrivacyAccessedAPITypeReasons: ['35F9.1'] },
        ],
        // App Store gizlilik etiketleriyle uyumlu uygulama içi veri toplama beyanı.
        NSPrivacyCollectedDataTypes: [
          {
            NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeCoarseLocation',
            NSPrivacyCollectedDataTypeLinked: false,
            NSPrivacyCollectedDataTypeTracking: false,
            NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
          },
          {
            NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeUserID',
            NSPrivacyCollectedDataTypeLinked: true,
            NSPrivacyCollectedDataTypeTracking: false,
            NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
          },
          {
            NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeOtherUserContent',
            NSPrivacyCollectedDataTypeLinked: true,
            NSPrivacyCollectedDataTypeTracking: false,
            NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
          },
          {
            NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeSearchHistory',
            NSPrivacyCollectedDataTypeLinked: false,
            NSPrivacyCollectedDataTypeTracking: false,
            NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
          },
          {
            NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeProductInteraction',
            NSPrivacyCollectedDataTypeLinked: false,
            NSPrivacyCollectedDataTypeTracking: false,
            NSPrivacyCollectedDataTypePurposes: [
              'NSPrivacyCollectedDataTypePurposeAnalytics',
              'NSPrivacyCollectedDataTypePurposeAppFunctionality',
            ],
          },
          {
            NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeCrashData',
            NSPrivacyCollectedDataTypeLinked: false,
            NSPrivacyCollectedDataTypeTracking: false,
            NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
          },
          {
            NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypePerformanceData',
            NSPrivacyCollectedDataTypeLinked: false,
            NSPrivacyCollectedDataTypeTracking: false,
            NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
          },
        ],
      },
    },
    android: {
      package: 'com.kuranapp.mobile',
      // Android Auto Backup (bedava): favori/not/ilerleme (AsyncStorage) kullanıcının
      // Google Drive'ına yedeklenir → kaldır-kur / yeni telefonda kısmi kurtarma.
      // Bizim sunucumuz yok; yedek Google tarafından yönetilir.
      allowBackup: true,
      googleServicesFile: process.env.GOOGLE_SERVICES_JSON || path.resolve(__dirname, 'google-services.json'),
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        backgroundColor: '#00030e',
      },
      permissions: [
        'android.permission.ACCESS_COARSE_LOCATION',
        'android.permission.POST_NOTIFICATIONS',
        // Namaz bildirimi tam vaktinde: expo-notifications izin varsa setExactAndAllowWhileIdle
        // kullanır; yoksa Android 19 dk–1 saat erteleyebiliyor (cihazda ölçüldü: 17 dk).
        // Kullanıcının verdiği izin (Alarmlar ve hatırlatıcılar); USE_EXACT_ALARM DEĞİL.
        'android.permission.SCHEDULE_EXACT_ALARM',
      ],
      // Otomatik eklenen ama İSTEMEDİĞİMİZ izinleri engelle:
      //  • ACCESS_FINE_LOCATION (expo-location ekler) → kıble/namaz için COARSE yeter,
      //    Play hassas-konum beyanı/incelemesi gerekmez.
      //  • AD_ID (Firebase Analytics ekler) → reklamsız app; reklam kimliği toplamayı
      //    kapatır, Play Veri Güvenliği'nde "reklam kimliği" beyanı gerekmez.
      //  • ACTIVITY_RECOGNITION (expo-sensors'ın Pedometer modülü ekler) → app yalnız
      //    Magnetometer/Accelerometer/DeviceMotion kullanıyor (kıble), adım sayar yok.
      //  • READ/WRITE_EXTERNAL_STORAGE (expo-file-system ekler, maxSdk 32) → app
      //    yalnız kendi cache/document dizinlerini kullanıyor, paylaşılan/genel
      //    depolamaya hiç erişmiyor.
      //  • SYSTEM_ALERT_WINDOW (react-native'in debug-only manifest'i ekler) →
      //    yalnız debug build'de dev-overlay için kullanılır, release AAB'a zaten
      //    girmez; burada engellenmesi yalnız debug build'i temiz tutar.
      blockedPermissions: [
        'android.permission.ACCESS_FINE_LOCATION',
        'com.google.android.gms.permission.AD_ID',
        'android.permission.ACTIVITY_RECOGNITION',
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.WRITE_EXTERNAL_STORAGE',
        'android.permission.SYSTEM_ALERT_WINDOW',
      ],
      // App Links: paylaşılan ayet URL'i (https://.../surah/x/ayah/y) uygulama
      // kuruluysa doğrudan içinde açılsın, tarayıcıya düşmesin. autoVerify için
      // web tarafında /.well-known/assetlinks.json'daki SHA256 imza parmak izinin
      // gerçek imzalama sertifikasıyla doldurulması ve yeni bir build gerekir.
      intentFilters: [
        {
          action: 'VIEW',
          autoVerify: true,
          data: [
            {
              scheme: 'https',
              host: 'kuran-app-web-ozan-s-projects8.vercel.app',
              pathPrefix: '/surah',
            },
          ],
          category: ['BROWSABLE', 'DEFAULT'],
        },
      ],
    },
    web: {
      bundler: 'metro',
      output: 'static',
    },
    plugins: [
      // Gradle clean görev sıralaması: autolinked modüllerin clean/CMake-cache
      // görevleri app'in externalNativeBuildClean'inden SONRA koşmalı, yoksa
      // app CMake yeniden yapılandırması silinmiş JNI kaynaklarını tüketmeye
      // çalışıyor. Bkz. plugins/with-native-clean-codegen-ordering.js.
      './plugins/with-native-clean-codegen-ordering',
      // Wi-Fi ve dikey ekranı "isteğe bağlı" beyan eder (Play uyumluluk uyarısı).
      './plugins/with-android-optional-features',
      'expo-router',
      // Cihaz dilini okur (src/i18n) — Türkçe dışı cihazlarda arayüz İngilizce.
      'expo-localization',
      // iOS: yalnız "uygulama kullanılırken" konum — arka plan/"her zaman" izni
      // istenmez (plugin varsayılanı bu anahtarları İngilizce metinle ekliyordu).
      // Android çıktısı değişmez (izinler yukarıdaki permissions/blocked listesiyle).
      [
        'expo-location',
        {
          locationWhenInUsePermission: LOCATION_USAGE_TR,
          locationAlwaysAndWhenInUsePermission: false,
          locationAlwaysPermission: false,
        },
      ],
      ['expo-sensors', { motionPermission: MOTION_USAGE_TR }],
      // R8/ProGuard release build'de açılırsa (bugün kapalı olabilir, ama garanti
      // değil) react-native-android-widget'ın WorkManager Worker sınıfını (arka
      // plan widget güncellemesi) reflection ile bulamayıp sessizce silebiliyor —
      // kütüphane kendi consumer-proguard kuralını içermiyor. Bu kurallar
      // Release R8 açıkken bu reflection giriş noktaları korunmalıdır.
      [
        'expo-build-properties',
        {
          android: {
            enableMinifyInReleaseBuilds: true,
            enableShrinkResourcesInReleaseBuilds: true,
            extraProguardRules:
              '-keep class * extends androidx.work.ListenableWorker { public <init>(android.content.Context, androidx.work.WorkerParameters); }\n' +
              '-keep class com.reactnativeandroidwidget.** { *; }\n' +
              // WidgetTickReceiver resolves these generated providers with Class.forName.
              '-keep class **.widget.NamazSerit { *; }\n' +
              '-keep class **.widget.NamazOdak { *; }\n' +
              // expo-task-manager arka plan görevinde uygulamayı bu sınıfla başlatır; sınıf adı
              // yalnız manifest meta-data'sında geçtiği için R8 siliyordu (A03'te ClassNotFound).
              '-keep class expo.modules.adapters.react.apploader.RNHeadlessAppLoader { *; }',
          },
          // iOS: React Native Firebase statik framework ister; RNFB pod'ları
          // precompiled RN ile modular-header çakışması yaşamasın diye statik linklenir.
          ios: {
            useFrameworks: 'static',
            forceStaticLinking: ['RNFBApp', 'RNFBAnalytics', 'RNFBAuth', 'RNFBFirestore'],
          },
        },
      ],
      [
        'expo-splash-screen',
        {
          image: './assets/splash.png',
          resizeMode: 'contain',
          backgroundColor: '#000517',
        },
      ],
      [
        'expo-notifications',
        {
          // Durum çubuğu ikonu: Android yalnız ALFA kanalını kullanır — beyaz/şeffaf
          // monokrom olmalı. Opak icon.png beyaz kare olarak görünüyordu.
          icon: './assets/notification-icon.png',
          color: '#059669',
          sounds: [],
        },
      ],
      'expo-status-bar',
      // Görsel ayet paylaşımı — kart görselini paylaşım sayfasına verir (native;
      // yeni EAS build gerektirir, JS tarafı guard'lı: modül yoksa metin paylaşımı)
      'expo-sharing',
      // Uygulama kapalıyken namaz vakti bildirimlerini tazeleyen arka plan görevi
      // (Android WorkManager / iOS BGTaskScheduler). iOS tarafına UIBackgroundModes
      // "processing" + BGTaskSchedulerPermittedIdentifiers ekler.
      'expo-background-task',
      // iOS widget uzantısı: targets/ klasörünü Xcode hedefi yapar (targets/namaz-widget).
      '@bacons/apple-targets',
      // App yalnızca ses ÇALAR (Kur'an tilaveti), kayıt YAPMAZ → RECORD_AUDIO
      // (mikrofon) iznini ekleme. Aksi halde expo-audio varsayılan olarak ekliyor;
      // reklamsız/minimal-izin app için gereksiz + Play Veri Güvenliği'nde mikrofon
      // beyanı gerektirirdi. MODIFY_AUDIO_SETTINGS (normal izin) korunur.
      // iOS'ta NSMicrophoneUsageDescription da eklenmesin.
      // iOS: expo-audio'nun eklediği arka plan "audio" modunu kaldırır (yalnız iOS).
      // expo-audio'dan ÖNCE listelenmeli: config mod'ları ters sırada çalışır,
      // bu plugin'in Info.plist mod'u expo-audio'nunkinden sonra işlesin.
      './plugins/with-ios-no-background-audio',
      ['expo-audio', { recordAudioAndroid: false, microphonePermission: false }],
      '@react-native-firebase/app',
      // iOS: reklam kimliği (IDFA) desteği olmadan kur — Android'de AD_ID engelli;
      // reklamsız app, ATT izni ve App Store "tracking" beyanı gerekmesin.
      ['@react-native-firebase/analytics', { ios: { withoutAdIdSupport: true } }],
      // Bulut yedek (anonim auth + Firestore tek doküman) — src/lib/cloudBackup.ts.
      // Firestore'un ayrı config plugin'i yok; native kodu paket kurulumuyla gelir.
      // Uygulama yalnız anonim giriş kullanır; reCAPTCHA/telefon doğrulaması yok.
      // Eklentinin AppDelegate'e yaptığı openURL yaması gereksiz ve kırılgan.
      ['@react-native-firebase/auth', { ios: { captchaOpenUrlFix: false } }],
      // Sentry: org/project burada (commit'li, EAS'e gider); AUTH TOKEN ise EAS
      // secret'ı (SENTRY_AUTH_TOKEN) — source map upload için. Olaylar 'react-native'
      // projesine gidiyor (DSN), source map de oraya yüklenmeli.
      ['@sentry/react-native', { organization: 'ozan-kartal', project: 'react-native', url: 'https://sentry.io/' }],
      // Widget seçicideki ad/açıklama dile göre (values = EN, values-tr = TR).
      // 'react-native-android-widget'tan ÖNCE gelmeli (bkz. plugins/with-widget-strings.js).
      [
        './plugins/with-widget-strings',
        {
          widgets: [
            {
              name: 'EmirAyetleri',
              en: { label: 'Verses of Command', description: 'Quran verses in the imperative mood, rotating 6 times a day.' },
              tr: { label: 'Emir Ayetleri', description: 'Kur\'an\'dan emir kipiyle gelen ayetler, günde 6 kez döner.' },
            },
            {
              name: 'NamazSerit',
              en: { label: 'Prayer Times', description: 'Six prayer times and the next prayer, available offline. 4×1 strip.' },
              tr: { label: 'Namaz Vakitleri', description: 'Altı vakit ve sıradaki namaz, çevrimdışı kullanılabilir. 4×1 şerit.' },
            },
            {
              name: 'NamazOdak',
              en: { label: 'Next Prayer', description: 'Next prayer time, remaining time and daily progress. 2×1.' },
              tr: { label: 'Sıradaki Vakit', description: 'Sıradaki namaz, kalan süre ve günün ilerleyişi. 2×1.' },
            },
          ],
        },
      ],
      // Android ana ekran widget'ı — "Emir Ayetleri" (bkz. src/widgets/). Sadece
      // Android'de native kod ekler, iOS/web build'ini etkilemez.
      // 'name' değeri src/widgets/emirRotation.ts'teki WIDGET_NAME ile AYNI OLMALI.
      // Widget'ların kilit ekranında da (keyguard) eklenebilmesi için widgetCategory'ye
      // "keyguard" ekler. 'react-native-android-widget'tan ÖNCE gelmeli: Expo mod'ları
      // sondan başa çalıştırır, böylece XML dosyaları üretildikten SONRA güncellenir.
      './plugins/with-widget-keyguard',
      [
        'react-native-android-widget',
        {
          widgets: [
            {
              name: 'EmirAyetleri',
              // Ad/açıklama dile göre: plugins/with-widget-strings.js (values + values-tr).
              label: '@string/widget_emirayetleri_label',
              description: 'Quran verses in the imperative mood, rotating 6 times a day.',
              minWidth: '250dp',
              minHeight: '110dp',
              targetCellWidth: 4,
              targetCellHeight: 2,
              resizeMode: 'horizontal|vertical',
              updatePeriodMillis: 14400000, // 4 saat = günde 6 dilim (Android minimumu 30 dk)
            },
            {
              name: 'NamazSerit',
              label: '@string/widget_namazserit_label',
              description: 'Six prayer times and the next prayer, available offline. 4×1 strip.',
              minWidth: '250dp', minHeight: '50dp', targetCellWidth: 4, targetCellHeight: 1,
              resizeMode: 'horizontal', updatePeriodMillis: 1800000,
              previewImage: './assets/images/widget/namazserit_preview.png',
            },
            {
              name: 'NamazOdak',
              label: '@string/widget_namazodak_label',
              description: 'Next prayer time, remaining time and daily progress. 2×1.',
              minWidth: '110dp', minHeight: '50dp', targetCellWidth: 2, targetCellHeight: 1,
              resizeMode: 'horizontal', updatePeriodMillis: 1800000,
              previewImage: './assets/images/widget/namazodak_preview.png',
            },
          ],
        },
      ],
    ],
    experiments: {
      typedRoutes: true,
    },
    extra: {
      router: {},
      eas: {
        projectId: 'c5c721bc-c06e-4e31-a486-bcdfd2e19589',
      },
    },
    owner: 'ozankartal',
  },
};
