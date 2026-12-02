# iOS 1.2.6 Salt-Okuma Kod Denetimi (Carbon)

- **Tarih:** 2026-12-02
- **Kapsam:** `apps/mobile` (`fix/kible-vakit-denetim` dalı, TestFlight yerine statik iOS/Swift + Expo/React Native denetimi)
- **Yöntem:** Salt-okuma kod ve yapılandırma incelemesi (cihaz/derleyici çalıştırılmadan)

---

## 1. Widget Uzantısı Derlemesi ve iOS 16.4 / 17.0 Uyumluluğu

İncelenen dosyalar: `apps/mobile/targets/namaz-widget/expo-target.config.js`, `NamazWidget.swift`, `NamazPayload.swift`, `NamazViews.swift`, `EmirWidget.swift`, `EmirPayload.swift`, `PrivacyInfo.xcprivacy` ve `@bacons/apple-targets@5.0.0` eklenti çıktıları.

- **Derleme / Swift doğrulaması:** 5 Swift dosyasının tamamında sözdizimi, tip çıkarımı, `import` bildirimleri (`SwiftUI`, `WidgetKit`, `AppIntents`, `Foundation`), `Codable`/`Equatable`/`Hashable`/`Sendable` sentezleri (`PrayerSegmentState.current(fraction: Double)` dahil) hatasızdır. `@main` yalnızca `NamazWidget.swift:84` (`KuranYoluWidgets: WidgetBundle`) üzerinde tanımlıdır; `@bacons/apple-targets@5.0.0` ek bir `index.swift` üretmediği için giriş noktası çakışması yoktur. `AppIntent`, `Button(intent:)` ve `.containerBackground(for: .widget)` API'leri `deploymentTarget: "17.0"` ile tam uyumludur.
- **iOS 16.4 cihazda kurulum/açılış:** Ana uygulama (`Expo.podspec:39` → iOS `16.4`) iOS 16.4–16.7 cihazlara **sorunsuz kurulur ve açılır** (Kesin). Apple dağıtım kurallarında gömülü `.appex` uzantısının `MinimumOSVersion` (`17.0`) değerinin ana uygulamadan (`16.4`) yüksek olması kurulumu engellemez; iOS 16.x sistemi yalnızca uzantıyı yüklemez (widget galeride görünmez). Ana uygulamaya bağlanan `ExtensionStorageModule.swift` içinde `WidgetKit` (iOS 14+) kullanılır ve `ControlCenter` çağrısı `if #available(iOS 18.0, *)` ile korunmuştur; iOS 16.4'te sembol hatası oluşmaz.

### Bulgular (Madde 1)

- **[DÜŞÜK | Şüphe] Yerel/özel derlemelerde ana uygulama ile widget uzantısı `CFBundleVersion` (`CURRENT_PROJECT_VERSION`) ayrışması riski**
  - **Konum:** `apps/mobile/app.config.js:15`, `apps/mobile/eas.json:3,16`, `apps/mobile/targets/namaz-widget/expo-target.config.js:2-6` (`@bacons/apple-targets/build/with-widget.js:254` üzerinden)
  - **Kullanıcı ne yaşar:** Son kullanıcı etkilenmez; ancak App Store Connect yüklemesinde ana uygulama ile `NamazWidget.appex` `CFBundleVersion` değerleri eşleşmezse yükleme uyarı/red (`ITMS-90473`) alabilir.
  - **Somut senaryo:** `app.config.js` içinde `ios.buildNumber` tanımlı olmadığı için prebuild aşamasında widget hedefinin `CURRENT_PROJECT_VERSION` değeri `1` olarak üretilir (`MARKETING_VERSION` ise `1.2.6` olarak senkronlanır). Bulut EAS Build (`appVersionSource: "remote"`, `autoIncrement: true`) tüm hedefleri güncellese de yerel Xcode arşivlemesi veya remote version adımı atlanan akışlarda `.appex` build numarası `1`'de kalabilir.
  - **Önerilen düzeltme:** İlk arşiv/TestFlight yüklemesinde üretilen IPA içindeki `PlugIns/NamazWidget.appex/Info.plist` → `CFBundleVersion` değerinin ana uygulama ile aynı olduğunu doğrulayın; ayrışma görülürse `app.config.js` içinde `ios.buildNumber` alanı tanımlayın veya config plugin ile senkronlayın.

---

## 2. JS → Swift Veri Sözleşmesi ve App Group Uyumu

İncelenen dosyalar: `apps/mobile/src/widgets/iosWidget.ts`, `src/widgets/iosEmirWidget.ts`, `src/widgets/namazWidgetData.ts`, `src/widgets/widgetRefresh.ts`, `targets/namaz-widget/NamazPayload.swift`, `targets/namaz-widget/EmirPayload.swift`, `app.config.js`, `expo-target.config.js`.

- **App Group tutarlılığı:** `group.com.kuranapp.mobile` değeri `app.config.js:37`, `expo-target.config.js:13-16`, `iosWidget.ts:10`, `NamazPayload.swift:40` ve `EmirPayload.swift:34` noktalarının tamamında birebir aynıdır; `@bacons/apple-targets` ayrıca `REGISTER_APP_GROUPS = YES` derleme ayarını kurar.
- **Anahtar adları ve serileştirme:** `namazWidgetV1` (`iosWidget.ts:11,136` ↔ `NamazPayload.swift:41,52`), `emirWidgetV1` (`iosEmirWidget.ts:9`, `iosWidget.ts:145` ↔ `EmirPayload.swift:35,51`) ve Swift-içi `emirRefreshV1` (`EmirPayload.swift:36,66,83`) UTF-8 JSON dizgesi olarak `UserDefaults(suiteName:)` üzerinden yazılıp okunur; tip uyuşmazlığı yoktur.
- **Alanlar, optional'lar ve zaman birimleri:**
  - `NamazWidgetPayload`: `v` (`Int`), `lang` (`String`), `theme` (`String?` ← JS `"light"|"dark"|null`), `city`, `tz`, `approximate` (`Bool?` ← JS `true|undefined`), `emptyText`, `focusHeading`, `nextLabel`, `a11yNext`, `names` (`[String: String]`), `toLabels` (`[String: String]`), `days` (`[NamazDayRecord]` → `PrayerKey` raw değerleri `"Fajr"..."Isha"`, `atMs: Double`, `time: String`), `writtenAtMs` (`Double?`) birebir eşleşir.
  - `EmirWidgetPayload`: `v`, `lang`, `theme` (`String?`), `refreshA11y`, `emptyText`, `slots` (`startMs: Double`, `i: Int`), `extras` (`[Int]`), `ayets` (`key`, `surah: Int`, `ayah: Int`, `badge`, `arabic: String?` ← JS `string|null`, `meal`, `a11y`), `writtenAtMs` (`Double?`) birebir eşleşir.
  - Tüm zaman damgaları (`atMs`, `startMs`, `writtenAtMs`, `untilMs`) JS ve Swift tarafında tutarlı biçimde **epoch milisaniye** cinsindendir; Swift `Date(timeIntervalSince1970: ms / 1000.0)` ve `date.timeIntervalSince1970 * 1000.0` dönüşümlerini doğru uygular.
- **Bilgi notu (hata değil):** `NamazWidgetPayload.focusHeading` alanı (`iosWidget.ts:24,52-54`, `NamazPayload.swift:29`) taşınıp decode edilmekte ancak Swift görünümlerinde kullanılmamaktadır (`SmallNamazView` bunun yerine `nextLabel` + `city` kullanır). Kod kırılmasına yol açmaz.

---

## 3. Emir Ayetleri Widget Davranışı

İncelenen dosyalar: `apps/mobile/src/widgets/iosEmirWidget.ts`, `src/widgets/emirRotation.ts`, `targets/namaz-widget/EmirWidget.swift`, `targets/namaz-widget/EmirPayload.swift`.

- **14 günlük ufuk ve 6 dilim:** `iosEmirWidget.ts:11-15,117-137` mevcut yerel 4 saatlik bloğun başından itibaren `84` dilim (`14 × 6`) üretir; `new Date(year, month, day, currentBlockHour + k * 4, 0, 0, 0)` kullanımı yaz/kış saati (DST) geçişlerinde yerel dilim hizasını korur.
- **Yenilemede ayetin gün içinde sabit kalması:** `extras` dizisi (24 yedek ayet) `mulberry32(localDaySeed(now))` (`iosEmirWidget.ts:17-30,139`) ile yerel güne göre deterministik üretilir ve `writeIosWidgetPayload` çalıştığında `emirRefreshV1` silinmez. Böylece kullanıcı `↻` ile ayet değiştirdikten sonra uygulamayı açıp kapatsa bile mevcut 4 saatlik dilim bitene kadar aynı yenilenmiş ayet korunur.
- **Ufuk sonu ve boş veri davranışı:** 14 gün boyunca uygulama hiç açılmazsa `EmirCalculator.currentSlot` (`EmirPayload.swift:132-149`) son dilimin (`slot[83]`) ayetinde kalır ve `EmirTimelineProvider` gelecekte girdi kalmadığından `policy: .never` (`EmirWidget.swift:129-130`) ile sonsuz yeniden yükleme döngüsünü önler. Uygulama kurulumdan sonra hiç açılmamışsa ana ekranda `emptyText` ("Ayet için uygulamayı açın" / "Open the app to load verses"), widget galerisinde (`context.isPreview`) ise Kevser 108:2 örnek verisi gösterilir.

### Bulgular (Madde 3)

- **[ORTA | Muhtemel] `↻` yenileme düğmesinin 44×44 dokunma alanı sağdan sola Arapça ayetin ilk satırıyla çakışıyor**
  - **Konum:** `apps/mobile/targets/namaz-widget/EmirWidget.swift:165-200`
  - **Kullanıcı ne yaşar:** Kullanıcı widget'taki Arapça ayetin başlangıç kısmına (sağ üst tarafa) dokunup ayeti uygulamada açmak istediğinde uygulama açılmak yerine `EmirRefreshIntent` tetiklenir ve ekrandaki ayet başka bir ayetle değişir.
  - **Somut senaryo:** `Button(intent: EmirRefreshIntent())` içindeki 44×44 çerçeveye `.padding(.vertical, -12)` verilerek üst `HStack` yüksekliği ~20pt'ye düşürülmüştür; düğmenin alt 12pt'lik dokunma alanı `HStack` dışına aşağı sarkar. Hemen `2pt` (`systemMedium`) / `4pt` (`systemLarge`) altında başlayan `Text(arabic)` `.rightToLeft` yönünde sağ kenardan başladığı için ilk kelimelerin üst ~8–10pt'lik bölgesi yenileme düğmesinin görünmez hit-test alanıyla örtüşür.
  - **Önerilen düzeltme:** Düğme yüksekliğini 28–32pt (`padding(.vertical, -4)`) ile sınırlayın veya `VStack` üst boşluğunu artırarak `Button` hit alanının `Text(arabic)` satır kutusuna taşmamasını sağlayın.

- **[DÜŞÜK | Muhtemel] 14 günlük ufuk bittikten sonra `↻` basıldığında `untilDate` sınırında IEEE-754 yuvarlama kayması**
  - **Konum:** `apps/mobile/targets/namaz-widget/EmirWidget.swift:31-37,120-127`, `EmirPayload.swift:173-177`
  - **Kullanıcı ne yaşar:** Uygulama 14+ gün açılmadıktan sonra `↻` ile değiştirilen ayet, 4 saatlik süre dolduğunda WidgetKit `.atEnd` yenilemesini bütçe nedeniyle geciktirirse son ufuk ayetine dönmek yerine ekranda kalmaya devam edebilir.
  - **Somut senaryo:** Ufuk sonunda `untilMs = nowMs + 14_400_000.0` küsuratlı milisaniye üretir. `Date(timeIntervalSince1970: refresh.untilMs / 1000.0)` oluşturulduktan sonra görünümde tekrar `entry.date.timeIntervalSince1970 * 1000.0` hesaplandığında `/ 1000.0` → `* 1000.0` ikili kayan nokta yuvarlaması `nowMs` değerini `refresh.untilMs`'ten 1 ULP (~0,0002 ms) küçük bırakabilir; bu durumda `untilDate` girdisinde `refresh.untilMs > nowMs` hâlâ `true` çıkar.
  - **Önerilen düzeltme:** `EmirRefreshIntent` içinde `untilMs` değerini tam saniyeye yuvarlayın (`ceil(untilMs / 1000.0) * 1000.0`) veya `untilDate` girdisini `Date(timeIntervalSince1970: refresh.untilMs / 1000.0 + 0.05)` olarak üretin.

- **[DÜŞÜK | Kesin] Widget galerisi başlık/açıklama ve önizlemesi uygulama içi dil tercihini değil cihaz dilini kullanıyor**
  - **Konum:** `apps/mobile/targets/namaz-widget/EmirWidget.swift:228-241`, `EmirPayload.swift:38-40,86-118`, `NamazWidget.swift:51-63`, `NamazPayload.swift:43-45,66-139`
  - **Kullanıcı ne yaşar:** Telefon dili İngilizce olup uygulama içi dili Türkçe seçen (veya tersi) kullanıcı, iOS widget galerisinde başlık/açıklama ve örnek önizlemeyi telefon dilinde görür; widget'ı ana ekrana eklediğinde ise içerik uygulama diline döner.
  - **Somut senaryo:** İngilizce iOS kullanan bir kullanıcı `Daha Fazla → Dil → Türkçe` seçer, ardından widget galerisini açar; `isPreferredTurkish()` yalnızca `Locale.preferredLanguages.first` değerine baktığı için galeride "Verses of Command" / "Prayer Times" ve İngilizce örnek metin görünür.
  - **Önerilen düzeltme:** `getSnapshot` (`context.isPreview`) ve statik metinlerde önce App Group'taki `emirWidgetV1` / `namazWidgetV1` `lang` alanına bakıp yalnızca kayıt yoksa `Locale.preferredLanguages.first` yedeğine düşün.

---

## 4. Arapça Metin, Hizalama ve Kur'an İşaretleri

İncelenen dosyalar: `apps/mobile/targets/namaz-widget/EmirWidget.swift`, `src/widgets/iosEmirWidget.ts`, `src/lib/mushafText.ts`, `src/data/emirAyetleri.json`, `app/_layout.tsx`.

- **Sağdan sola (RTL) hizalama ve satır kırma:** `EmirWidget.swift:192-199` zincirinde `.environment(\.layoutDirection, .rightToLeft)` en dışta verildiği için hem `.frame(maxWidth: .infinity, alignment: .leading)` hem `.multilineTextAlignment(.leading)` RTL bağlamında çalışır; tek satırlı kısa ayetler dahil tüm Arapça metinler sağ kenara doğru hizalanır. `iosEmirWidget.ts:87` vakıf işaretlerinden (`U+06D6–U+06DC`) önceki sıradan boşluğu `vakifBosluguKoru` (`U+00A0` NBSP) ile koruyarak vakıf işaretinin yeni satır başına tek başına düşmesini önler.
- **Gömülü font durumu ve ayet havuzu karakterleri:** Ana uygulamada `UthmanicHafs.ttf` (242 KB, `app/_layout.tsx:293`) kullanılmasına karşın widget hedefine (`targets/namaz-widget/`) özel font **gömülmemiştir** (`EmirWidget.swift:193` → `.font(.system(size: isLarge ? 18 : 15))`). `emirAyetleri.json` verisinde Tanzil Osmani imlâ karakterlerinin tamamı fiilen mevcuttur: `U+0670` (üst elif), `U+0671` (vasıl hemzesi), `U+0653` (med), `U+06D6–U+06DC` (vakıf işaretleri, ör. `10:20`, `10:49`, `10:101`, `16:32`), `U+06DE` (`۞`, ör. `10:53`), `U+06DF` (`۟` yuvarlak sıfır, ör. `106:3`), `U+06E0` (`۠`, ör. `10:41`), `U+06E2` (`ۢ` üst mim, ör. `10:53`, `110:3`), `U+06E5`/`U+06E6` (`ۥ`/`ۦ`, ör. `10:20`), `U+06E7` (`ۧ` üst ye, ör. `3:21`, `5:111`), `U+06E9` (`۩` secde, ör. `96:19`), `U+06EA` (`۪` imâle, ör. `11:41` `مَجْر۪ىٰهَا`) ve `U+06ED` (`ۭ` alt mim, ör. `37:11`, `67:30`).

### Bulgular (Madde 4)

- **[ORTA | Şüphe] Widget'ta özel Mushaf fontu gömülü olmadığı için sistem fontu kaskadında Osmani işaretlerde noktalı daire (`◌`) / üst üste binme riski**
  - **Konum:** `apps/mobile/targets/namaz-widget/EmirWidget.swift:192-199`, `apps/mobile/src/widgets/iosEmirWidget.ts:87`
  - **Kullanıcı ne yaşar:** Kutu (`□` tofu) çıkma olasılığı iOS 17 CoreText font kaskadı (`SF Arabic` → `Geeza Pro` / `Damascus`) sayesinde düşüktür; ancak boşluk (`U+00A0` NBSP) üzerine binen vakıf işaretleri (`U+06D6–U+06DC`) ile `U+06DF` (`۟`), `U+06EA` (`۪`), `U+06E7` (`ۧ`), `U+06ED` (`ۭ`) gibi Kur'an'a özgü birleştirici işaretlerde sistem UI fontu kesikli daire (`◌`), kaymış hareke veya sıkışık satır yüksekliğinde üst/alt kırpılma gösterebilir.
  - **Somut senaryo:** `10:101` (`وَٱلْأَرْضِ\u00A0ۚ`), `11:41` (`مَجْر۪ىٰهَا`) veya `3:21` (`ٱلنَّبِيِّـۧنَ`) ayeti `EmirWidget` üzerinde gösterildiğinde CoreText, UI amaçlı `SF Arabic` ile yedek font arasında glif bölünmesi yaşayabilir ve dar varsayılan satır aralığında üst vakıf/med işaretleri kırpılabilir.
  - **Önerilen düzeltme:** `assets/fonts/UthmanicHafs.ttf` (242 KB) dosyasını widget hedefinin kaynaklarına + `Info.plist` (`UIAppFonts`) içine ekleyip `.font(.custom("UthmanicHafs", size: ...))` ve uygun `.lineSpacing(...)` kullanın (bu durumda `iosEmirWidget.ts:87` içinde `vakifBosluguKoru` yerine `mushafMetniHazirla` çağrılmalıdır; aksi hâlde `UthmanicHafs` fontunda `U+06DF` siyah leke çizer).

---

## 5. Derin Bağlantılar (Deep Links) ve Soğuk Açılış

İncelenen dosyalar: `apps/mobile/app.config.js:14`, `targets/namaz-widget/EmirWidget.swift:141,146-154`, `targets/namaz-widget/NamazViews.swift:58,67`, `app/_layout.tsx:146-190,245-246,381`, `app/surah/[surahId]/ayah/[ayahNumber].tsx`, `app/ayah/[surahId]/[ayahNumber].tsx`.

- **Şema ve rota eşleşmesi:** `app.config.js:14` `scheme: 'kuranyolu'` tanımlar.
  - `EmirWidget` ayet varken `kuranyolu://surah/{S}/ayah/{A}` üretir; `expo-router` (`extractPathFromURL.js`) `host + pathname` birleşimiyle bunu `/surah/[surahId]/ayah/[ayahNumber]` rotasına eşler, bu ekran da `<Redirect href="/ayah/${surahId}/${ayahNumber}" />` ile gerçek ayet detay ekranını açar. Ayet yokken (`emptyText`) `kuranyolu://` ile ana sayfaya (`/(tabs)`) düşer.
  - `NamazWidget` (kilit ekranı aileleri dahil) `kuranyolu://` açar; bu adres namaz vakitleri kartının bulunduğu Ana Sayfa sekmesine (`/(tabs)` → `index.tsx`) gider.
- **Soğuk açılış davranışı:** iOS'ta `expo-router` `Linking.getLinkingURL()` değerini ilk render'da senkron okuyup `store.state` içine yazar (`linking.js:62-69`, `useStore.js:59-68`). `AppSplash` (600 ms) bittiğinde `<Stack>` bu başlangıç durumunu devralır; henüz onboarding tamamlanmamışsa bile `NavigationGate` (`app/_layout.tsx:157-185`) hedef yolu `PendingNavigation` içinde saklayıp onboarding bitince ilgili ayeti açar.

### Bulgular (Madde 5)

- **[ORTA | Kesin] Soğuk açılışla widget'tan ayete gidildiğinde çevrimdışı hata ekranındaki "Geri" düğmesi çalışmıyor**
  - **Konum:** `apps/mobile/app/ayah/[surahId]/[ayahNumber].tsx:748-753` (karşılaştırın: satır `566-569` `handleBack`)
  - **Kullanıcı ne yaşar:** Uygulama kapalıyken ve internet yokken (ör. Uçak Modu / metro) Emir Ayetleri widget'ına dokunan kullanıcı ayet yüklenemediğinde hata ekranına düşer; bu ekranda alt sekme çubuğu yoktur ve "Geri" düğmesine bastığında hiçbir şey olmaz (ekranda mahsur kalır).
  - **Somut senaryo:** Uygulama tamamen kapalıyken internet kesikken `EmirWidget` → `kuranyolu://surah/108/ayah/2` → `<Redirect href="/ayah/108/2" />` ile açılır. `api.ayah.get` hata verince `if (error || !data)` dalı `topBar` olmadan çizilir ve "Geri" düğmesi `handleBack` yerine doğrudan `router.back()` çağırır; yığında önceki ekran olmadığından (`router.canGoBack() === false`) `GO_BACK` eylemi yutulur.
  - **Önerilen düzeltme:** `app/ayah/[surahId]/[ayahNumber].tsx:751` satırındaki `onPress={() => router.back()}` çağrısını `onPress={handleBack}` (`router.canGoBack() ? router.back() : router.replace("/(tabs)")`) ile değiştirin.

---

## 6. Namaz Widget'ı (Yaklaşık İşareti, Geri Sayım, Kilit Ekranı, 16 Gün Sonu, Tema)

İncelenen dosyalar: `apps/mobile/targets/namaz-widget/NamazWidget.swift`, `NamazPayload.swift`, `NamazViews.swift`, `src/widgets/iosWidget.ts`, `src/widgets/namazWidgetData.ts`, `src/widgets/prayerWidgetFallback.ts`.

- **16 günlük pencere ve boş metin:** `iosWidget.ts:13-14` `[-1..+14]` gün aralığını yazar. Penceredeki son vakit geçince `NamazCalculator.compute` `prayer: nil` ve `emptyText` ("Vakitler için uygulamayı açın" / "Open the app to load prayer times") döndürür (`Small`, `Medium`, `accessoryRectangular`); dar kilit ekranı ailelerinde (`accessoryInline`, `accessoryCircular`) `"—"` gösterir ve `policy: .never` ile gereksiz yenilemeyi durdurur.
- **Yaklaşık (`approximate`) güvenlik sınırı:** `NamazPayload.swift:209-223` yaklaşık Aladhan yedeğinde hem IANA saat dilimi eşleşmesini (`TimeZone.autoupdatingCurrent.identifier`) hem 14 günlük yaş sınırını kontrol eder; saat dilimi değişirse yanlış vakit göstermek yerine boş metne düşer.
- **Açık/koyu tema:** Uygulama içi tema seçilmişse (`light`/`dark`) zorlanır, `null` ise `@Environment(\.colorScheme)` ile iOS sistem açık/koyu modunu izler.

### Bulgular (Madde 6)

- **[ORTA | Muhtemel] iOS 18 "Renkli" (Tinted) ana ekran modunda ve iOS 17 StandBy gece görünümünde aktif vakit kutusu okunmaz oluyor**
  - **Konum:** `apps/mobile/targets/namaz-widget/NamazViews.swift:43-50,202-221,334-368` (ayrıca `SmallNamazView` satır `156-162`)
  - **Kullanıcı ne yaşar:** iOS 18'de ana ekran simgelerini "Renkli" (Tinted) moda alan veya iOS 17/18 StandBy (Beklemede) modunu kullanan kullanıcıda orta boy (`systemMedium`) Namaz widget'ındaki sıradaki vaktin adı ve saati dolu renkli dikdörtgenin içinde kaybolur; ilerleme çubuğunun 6 dilimi de tek tip dolu blok gibi görünür.
  - **Somut senaryo:** `.accented` render kipinde WidgetKit RGB rengini yok sayıp yalnızca alfa (opaklık) kanalını kullanır. `MediumNamazView` içinde aktif vakit arka planı `palette.soft` (`opacity: 1.0`) ve üzerindeki metin `palette.onSoft` (`opacity: 1.0`) olduğundan ikisi de %100 opak aynı tonda üst üste biner. Benzer biçimde `SegmentsBarView` içindeki `pastColor`, `trackColor`, `fillColor` da %100 opaktır (`AccessoryRectangularNamazView` ise `.opacity(0.22)`/`.opacity(0.55)` kullandığı için bu sorundan etkilenmez).
  - **Önerilen düzeltme:** `@Environment(\.widgetRenderingMode)` okuyarak `widgetRenderingMode != .fullColor` olduğunda `cell.isNext` arka plan dolgusunu `.primary.opacity(0.18)` yapın (veya `.widgetAccentable()` uygulayın) ve `SegmentsBarView` iz/geçmiş renklerinde kilit ekranındaki gibi düşük opaklık kullanın.

- **[ORTA | Muhtemel] 3 saatlik dakikalık timeline `policy: .atEnd` ile sıfır tampon bıraktığı için Düşük Güç Modu / bütçe ertelemesinde geri sayım donabilir**
  - **Konum:** `apps/mobile/targets/namaz-widget/NamazWidget.swift:37-48`
  - **Kullanıcı ne yaşar:** Düşük Güç Modu açıkken veya iOS WidgetKit `.atEnd` yenilemesini 15–45 dk geciktirdiğinde, widget ve kilit ekranı geri sayımı 179. dakikadaki değerde (ör. `"23 dk kaldı"` / `"0:23"`) donup vakit geçtikten sonra bile eski vakti gösterebilir.
  - **Somut senaryo:** `getTimeline` 180 adet 1 dakikalık girdi üretip tam son girdide (`+179 dk`) `policy: .atEnd` ister; 180. dakikadan sonrası için hiçbir yedek girdi yoktur. WidgetKit yenilemeyi ertelediğinde son girdi ekranda asılı kalır.
  - **Önerilen düzeltme:** 180 dakikalık girdi üretmeye devam ederken yeniden yükleme politikasını `.after(now.addingTimeInterval(120 * 60))` (2 saat) yaparak 1 saatlik güvenlik tamponu bırakın ve 180. dakikadan sonraki vakit geçiş anları (`prayer.atMs`) için de temel timeline girdileri ekleyin (veya canlı geri sayımda `Text(timerInterval:countsDown:)` değerlendirin).

- **[DÜŞÜK | Kesin] Kilit ekranı `accessoryInline` ve `accessoryCircular` ailelerinde yaklaşık vakit `(~)` işareti gösterilmiyor**
  - **Konum:** `apps/mobile/targets/namaz-widget/NamazViews.swift:246-257,303-332`
  - **Kullanıcı ne yaşar:** Diyanet kapsama alanı dışında (Aladhan yaklaşık hesabı) kilit ekranında üst satır (`accessoryInline`) veya dairesel (`accessoryCircular`) widget kullanan kullanıcı, vakitlerin yaklaşık olduğunu belirten `(~)` işaretini görmez.
  - **Somut senaryo:** `SmallNamazView`, `MediumNamazView` ve `AccessoryRectangularNamazView` `prayer.approximate` iken `(~)` basarken `AccessoryInlineNamazView` yalnızca `"\(prayer.name) \(prayer.time)"` yazar.
  - **Önerilen düzeltme:** Alanın yeterli olduğu `AccessoryInlineNamazView` içinde `prayer.approximate ? "\(prayer.name) \(prayer.time) (~)" : "\(prayer.name) \(prayer.time)"` gösterin (`accessoryCircular` darlığında isteğe bağlı `~` öneki eklenebilir).

---

## 7. İzinler, Info.plist, Yerelleştirme ve Kıble Sensör API'si

İncelenen dosyalar: `apps/mobile/app.config.js:5-8,23-26,51-60,202-210,276-277`, `languages/tr.json`, `languages/en.json`, `plugins/with-ios-no-background-audio.js`, `app/kible.tsx:357-445`, `node_modules/expo-location/plugin/build/withLocation.js`, `node_modules/expo-sensors/plugin/build/withSensors.js`, `node_modules/@expo/config-plugins/build/ios/Permissions.js`, `node_modules/expo-location/ios/LocationModule.swift`.

- **`NSLocationWhenInUseUsageDescription` ve konum anahtarları:** Hem `app.config.js:52` hem `expo-location` eklentisinde Türkçe metinle tanımlıdır; `locationAlwaysAndWhenInUsePermission: false` ve `locationAlwaysPermission: false` sayesinde gereksiz arka plan konum izin anahtarları `Info.plist`'ten silinir. `NSLocationDefaultAccuracyReduced: true` (`app.config.js:56`) ile varsayılan olarak yaklaşık konum istenir.
- **`NSMotionUsageDescription` (`expo-location`'dan `motionUsagePermission` kaldırılması sonrası):** `['expo-sensors', { motionPermission: MOTION_USAGE_TR }]` (`app.config.js:210`) bu anahtarı Türkçe metinle ekler. `@expo/config-plugins` `applyPermissions` (`Permissions.js:32`: `permissions[permission] || infoPlist[permission] || description`) mantığı gereği, `expo-location` içinde `motionUsagePermission` tanımsız (`undefined`) bırakıldığında `expo-sensors`'ın yazdığı `MOTION_USAGE_TR` değeri **ezilmez ve aynen korunur** (Kesin).
- **Türkçe / İngilizce yerelleştirme:** `locales` (`languages/tr.json`, `languages/en.json`) ve `CFBundleLocalizations: ['tr', 'en']` her iki izin açıklamasını da eksiksiz ve doğru çevirir. `with-ios-no-background-audio` eklentisi `expo-audio`'dan önce tanımlandığı için (ters mod sırasıyla `expo-audio`'dan sonra çalışarak) `UIBackgroundModes` içindeki `"audio"` değerini temizler; `microphonePermission: false` ile `NSMicrophoneUsageDescription` eklenmez.
- **Kıble pusulası iOS API'si ve izin gereksinimi:**
  - **Yön (heading):** iOS'ta `DeviceMotion` yerine `Location.watchHeadingAsync` (`app/kible.tsx:357,437`) → `CoreLocation` `CLLocationManager` kullanılır. `expo-location` native katmanı (`LocationModule.swift:95-96` `watchDeviceHeading`) başında `try ensureForegroundLocationPermissions(appContext)` çağırdığı için **Konum "Uygulama Kullanılırken" izni ve açık Konum Servisleri gerektirir** (bu durumun Konum Servisi kapalıyken yarattığı hata Madde 10'da raporlanmıştır).
  - **Eğim (tilt):** Yardımcı eğim uyarısı için `Accelerometer.addListener` (`app/kible.tsx:439-443`) → `CoreMotion` `CMMotionManager` kullanılır. iOS'ta ham ivmeölçer okuması çalışma zamanında "Hareket ve Fitness" izin penceresi açmaz; `Info.plist`'te `NSMotionUsageDescription` bulunması yeterlidir.

*(Madde 7 kapsamında `Info.plist` izin metinleri ve yerelleştirmede bulgu yoktur; `watchHeadingAsync` kaynaklı iOS çalışma zamanı hatası kapsam tanımı gereği Madde 10 altında verilmiştir.)*

---

## 8. Privacy Manifest (`PrivacyInfo.xcprivacy`) Doğrulaması

İncelenen dosyalar: `apps/mobile/app.config.js:67-123`, `targets/namaz-widget/PrivacyInfo.xcprivacy`, `node_modules/@expo/config-plugins/build/ios/PrivacyInfo.js`.

- **Anahtar ve değer geçerliliği:** `app.config.js:67-123` altındaki tüm anahtarlar ve Apple sabitleri **birebir geçerlidir** (Kesin):
  - Üst düzey: `NSPrivacyTracking` (`false`), `NSPrivacyAccessedAPITypes`, `NSPrivacyCollectedDataTypes` (`mergePrivacyInfo` ayrıca `NSPrivacyTrackingDomains: []` ekler).
  - Required Reason API nedenleri: `NSPrivacyAccessedAPICategoryUserDefaults` (`CA92.1`, `1C8F.1`), `NSPrivacyAccessedAPICategoryFileTimestamp` (`C617.1`), `NSPrivacyAccessedAPICategoryDiskSpace` (`E174.1`), `NSPrivacyAccessedAPICategorySystemBootTime` (`35F9.1`).
  - `NSPrivacyCollectedDataTypes` kayıtları: `NSPrivacyCollectedDataType`, `NSPrivacyCollectedDataTypeLinked` (`boolean`), `NSPrivacyCollectedDataTypeTracking` (`boolean`), `NSPrivacyCollectedDataTypePurposes` (`string[]`) anahtar adları; `NSPrivacyCollectedDataTypeCoarseLocation`, `NSPrivacyCollectedDataTypeUserID`, `NSPrivacyCollectedDataTypeOtherUserContent`, `NSPrivacyCollectedDataTypeSearchHistory`, `NSPrivacyCollectedDataTypeProductInteraction`, `NSPrivacyCollectedDataTypeCrashData`, `NSPrivacyCollectedDataTypePerformanceData` veri tipleri ve `NSPrivacyCollectedDataTypePurposeAppFunctionality`, `NSPrivacyCollectedDataTypePurposeAnalytics` amaç sabitleri Apple'ın resmî şemasına tam uygundur.
- **Widget uzantısı gizlilik manifesti:** `apps/mobile/targets/namaz-widget/PrivacyInfo.xcprivacy` dosyası da geçerli biçimde `NSPrivacyAccessedAPICategoryUserDefaults` → `1C8F.1` (App Group erişimi) beyan etmektedir.

---

## 9. iPad Kısıtlaması ve `widget-ekle` iOS 17/18 Arayüz Uyumu

İncelenen dosyalar: `apps/mobile/app.config.js:28-31`, `app/(tabs)/daha-fazla.tsx:17-19,53`, `app/widget-ekle.tsx`, `src/i18n/strings/misc1.ts:31-48,83-99`, `node_modules/@bacons/apple-targets/build/configuration-list.js:568,606`.

- **iPad desteği ve iOS 16 koruması:** `app.config.js:31` `ios.supportsTablet: false` ile ana uygulamada `UIDeviceFamily = [1]` (yalnız iPhone) üretir. Ayrıca `daha-fazla.tsx:19` `Platform.Version >= 17` kontrolüyle iOS 16.4–16.7 cihazlarda `/widget-ekle` menü satırını doğru biçimde gizler.
- **iOS 17 / 18 ekleme adımları:** İngilizce metinler (`widgetStep1Ios`–`widgetStep4Ios`, `widgetLockSteps`) iOS 18'deki "Edit → Add Widget", iOS 17'deki "+" düğmesi ve Kilit Ekranı "Customize → Lock Screen" akışıyla birebir uyumludur. Widget adları ("Namaz Vakitleri" / "Prayer Times", "Emir Ayetleri" / "Verses of Command") Swift `configurationDisplayName` değerleriyle eşleşir.

### Bulgular (Madde 9)

- **[DÜŞÜK | Kesin] Türkçe iOS widget ekleme adımlarında Apple'ın resmî sistem terimi olan "Araç Takımı Ekle" yerine "Widget Ekle" yazıyor**
  - **Konum:** `apps/mobile/src/i18n/strings/misc1.ts:40,42`
  - **Kullanıcı ne yaşar:** Telefonunu Türkçe kullanan iOS 17/18 kullanıcısı sol üstten "Düzenle"ye bastığında veya galeride boyutu seçtiğinde ekranda `"Widget Ekle"` yazısını arar; ancak Apple Türkçe iOS arayüzünde her iki düğme de **"Araç Takımı Ekle"** olarak adlandırılmıştır.
  - **Somut senaryo:** Türkçe iPhone'da ana ekrana basılı tutup sol üstteki "Düzenle"ye dokunulduğunda açılan menüde `"Araç Takımı Ekle"`, `"Özelleştir"`, `"Sayfaları Düzenle"` seçenekleri çıkar; `"Widget Ekle"` seçeneği yoktur.
  - **Önerilen düzeltme:** `widgetStep2Ios` ve `widgetStep4Ios` Türkçe metinlerinde `“Araç Takımı Ekle” (Widget Ekle)` ifadesini kullanın.

- **[DÜŞÜK | Şüphe] Ana uygulama `supportsTablet: false` (`1`) iken widget uzantısı `TARGETED_DEVICE_FAMILY = "1,2"` ile derleniyor**
  - **Konum:** `apps/mobile/app.config.js:31`, `apps/mobile/targets/namaz-widget/expo-target.config.js:2-6` (`@bacons/apple-targets/build/configuration-list.js:568,606`)
  - **Kullanıcı ne yaşar:** iPhone kullanıcıları etkilenmez; iPad'de uygulamayı iPhone uyumluluk modunda kuran kullanıcılarda widget galerisi davranışı veya Xcode arşiv doğrulamasında cihaz ailesi farklılığı görülebilir.
  - **Somut senaryo:** `@bacons/apple-targets@5.0.0` içindeki `createWidgetConfigurationList`, `with-widget.js`'in hesapladığı `deviceFamilies: ["phone"]` değerini yok sayarak sabit `TARGETED_DEVICE_FAMILY: "1,2"` yazar. App Store Connect uzantının üst küme (`1,2` ⊇ `1`) olmasını genellikle kabul etse de hedefler arası `UIDeviceFamily` farklıdır.
  - **Önerilen düzeltme:** İstenirse küçük bir `withXcodeProject` config plugin adımıyla `NamazWidget` hedefinin `TARGETED_DEVICE_FAMILY` ayarını `"1"` olarak eşitleyin.

---

## 10. iOS'a Özgü Diğer Riskler (Bildirimler, BGTaskScheduler, Platform Dalları, Kıble)

İncelenen dosyalar: `apps/mobile/src/lib/namazNotifications.ts`, `src/lib/backgroundRefresh.ts`, `src/widgets/widgetRefresh.ts`, `app/kible.tsx`, `app/bildirimler.tsx`, `app/onboarding.tsx`, `src/components/AyahShareModal.tsx`, `src/hooks/useStoreReview.ts`, `src/lib/cloudBackup.ts`, `modules/exact-alarm/index.ts`.

- **Bildirim sınırı (64) ve iOS uyumu:** 7 gün × 6 vakit (`42`; saat dilimi taşması olan en uç durumda `48`) + 7 gün × 2 günlük ayet/dua (`14`) = normalde en çok **56** (uç durumda **62**) planlı bildirim üretilir; iOS'un **64 yerel bildirim sınırının altındadır**. Android bildirim kanalı çağrıları `Platform.OS !== "android"` ile korunmuştur; `interruptionLevel: "timeSensitive"` ve `app.config.js:39` `'com.apple.developer.usernotifications.time-sensitive': true` yetkisi birbiriyle tam uyumludur.
- **Arka plan görevi (`BGTaskScheduler`):** `expo-background-task` eklentisi `Info.plist` içine `UIBackgroundModes: ["processing"]` ve `BGTaskSchedulerPermittedIdentifiers: ["com.expo.modules.backgroundtask.processing"]` yazar; native `BackgroundTaskConstants.BackgroundWorkerIdentifier` ile birebir aynıdır. `widgetRefresh.ts:41` iOS'ta gereksiz ikinci görev kurmaz; `namaz-bildirim-tazeleme` sonunda `refreshPrayerWidgetsNow()` ile her iki iOS widget'ının veri penceresi güncellenir.

### Bulgular (Madde 10)

- **[YÜKSEK | Muhtemel] Ayet paylaşım modalında "Metin Olarak Paylaş" seçildiğinde iOS `<Modal>` kapanış animasyonu `Share.share` sayfasını düşürebilir**
  - **Konum:** `apps/mobile/src/components/AyahShareModal.tsx:66-69,72`, `apps/mobile/app/ayah/[surahId]/[ayahNumber].tsx:628-633`
  - **Kullanıcı ne yaşar:** Ayet detay ekranında Paylaş'a basıp kart önizlemesinden **"Metin Olarak Paylaş"**a dokunan iPhone kullanıcısında modal kapanır ancak iOS paylaşım penceresi (`UIActivityViewController`) hiç açılmaz.
  - **Somut senaryo:** Production derlemede `react-native-view-shot` ve `expo-sharing` mevcut olduğundan `isImageShareAvailable === true` olur ve `<Modal animationType="fade">` açılır. Görsel paylaşım (`handleShareImage`) önce paylaşım sayfasının kapanmasını bekleyip sonra `onClose()` çağırırken, `handleShareText` aynı senkron tik içinde önce `onClose()`, hemen ardından `onShareText()` (`Share.share`) çağırır. UIKit'te modal `dismiss(animated: true)` geçişi sürerken yeni `UIActivityViewController` sunumu çakışır ve sessizce reddedilir.
  - **Önerilen düzeltme:** iOS'ta metin paylaşımını `<Modal onDismiss={...}>` callback'inde tetikleyin veya `Share.share` tamamlanana dek modalı kapatmayın (`await onShareText(); onClose();`).

- **[YÜKSEK | Kesin] iOS'ta Konum Servisi kapalıyken (kayıtlı konum varken) Kıble ekranı pusulayı çalıştırmayıp yanıltıcı "manyetometre yok" hatası gösteriyor**
  - **Konum:** `apps/mobile/app/kible.tsx:357-378,432-445,526-540,860-862` (`node_modules/expo-location/ios/LocationModule.swift:95-96` ile birlikte)
  - **Kullanıcı ne yaşar:** Daha önce konum almış bir iPhone kullanıcısı sistem Konum Servislerini kapatıp Kıble ekranını açtığında ibre hiç dönmez ve ekranda *"Pusula verisi alınamıyor. Bu cihazda manyetometre yok/kapalı olabilir — başka bir telefonda dene."* hatası çıkar.
  - **Somut senaryo:** `servicesEnabled === false` iken `kible.tsx:528-539` kayıtlı `lastKnownCoords` ile `setStep("compass")` durumuna geçer. Android'de `DeviceMotion`/`Magnetometer` konum servisinden bağımsız çalıştığı için pusula döner; iOS dalı (`kible.tsx:432-437`) ise yalnızca `Location.watchHeadingAsync` çağırır. `expo-location` iOS `watchDeviceHeading` metodu başında `ensureForegroundLocationPermissions` kontrolü yaptığı için Konum Servisi kapalıyken anında hata fırlatır; `.catch` bloğu `startMagnetometer()` yedeğine düşmek yerine doğrudan `setCompassStatus(false)` yapar.
  - **Önerilen düzeltme:** iOS'ta `watchHeadingAsync` `.catch(...)` içinde `startMagnetometer()` (`expo-sensors`) yedeğine düşün; ayrıca `locationServicesOff` aktifken pusula verisi alınamazsa "manyetometre yok" yerine konum servisinin açılması gerektiğini söyleyin.

- **[ORTA | Muhtemel] iOS `BGProcessingTask` ertelendiğinde 7 günlük bildirim penceresi sessizce sona eriyor**
  - **Konum:** `apps/mobile/src/lib/namazNotifications.ts:138,348-357`, `apps/mobile/src/lib/backgroundRefresh.ts:45-97`
  - **Kullanıcı ne yaşar:** Uygulamayı 7+ gün açmayan ve Düşük Güç Modu açık / Arka Planda Uygulama Yenileme kapalı olan iPhone kullanıcısında namaz ve günlük ayet bildirimleri 8. günden itibaren sessizce durur.
  - **Somut senaryo:** `expo-background-task` iOS'ta `BGProcessingTaskRequest` (`requiresNetworkConnectivity = true`) kullanır; iOS bu görevi pil/kullanım alışkanlığına göre günlerce çalıştırmayabilir. Widget ufku 14–16 gün iken bildirim ufku 7 gündür ve 7. gün sonunda kullanıcıyı uyaran son bir bildirim yoktur.
  - **Önerilen düzeltme:** 64 bildirim kotasında boşta kalan paydan (normalde ≤56 bildirim) yararlanarak 7. günün sonuna tek bir yerel "Namaz bildirimlerinin sürmesi için uygulamayı açın" hatırlatması ekleyin.

- **[DÜŞÜK | Kesin] Karşılama (`onboarding`) ekranındaki dil değişikliği iOS widget payload'unu güncellemiyor**
  - **Konum:** `apps/mobile/app/onboarding.tsx:109`
  - **Kullanıcı ne yaşar:** İlk açılışta karşılama ekranından dili değiştiren kullanıcının ana ekrana eklediği widget, uygulama arka plana atılıp tekrar öne gelene kadar ilk sistem dilinde kalır.
  - **Somut senaryo:** Açılışta `registerWidgetRefresh()` sistem dilinde App Group verisini yazar; `onboarding.tsx:109` yalnız `setLangPreference(l)` çağırır, `daha-fazla.tsx:127`'deki gibi `refreshPrayerWidgetsNow()` çağırmaz.
  - **Önerilen düzeltme:** `onboarding.tsx:109` içinde `setLangPreference(l)` tamamlandığında `refreshPrayerWidgetsNow()` çağırın.

- **[DÜŞÜK | Şüphe] EAS iOS derlemesinde `GOOGLE_SERVICES_PLIST` ortam değişkeni tanımlı değilse prebuild başarısız olur**
  - **Konum:** `apps/mobile/app.config.js:44-45,278`, `apps/mobile/eas.json:6-23`
  - **Kullanıcı ne yaşar:** Son kullanıcı etkilenmez; ancak EAS iOS ortamında `GOOGLE_SERVICES_PLIST` file-secret tanımlanmamışsa derleme aşamasında `@react-native-firebase/app` hata verir.
  - **Somut senaryo:** `GoogleService-Info.plist` repoda tutulmadığı (gitignore) için EAS bulut derlemesi tamamen `GOOGLE_SERVICES_PLIST` secret varlığına bağlıdır.
  - **Önerilen düzeltme:** EAS projesinde iOS `production`/`preview` profilleri için `GOOGLE_SERVICES_PLIST` secret kaydının tanımlı olduğunu derleme öncesi doğrulayın.

---

## Kontrol Ettim, Sorun Bulmadım

- **Swift sözdizimi ve hedef yapılandırması (`targets/namaz-widget/*.swift`, `expo-target.config.js`):** 5 Swift dosyasının tamamında tip uyumu, `Codable`/`Equatable`/`Sendable` sentezleri, tekil `@main` (`KuranYoluWidgets: WidgetBundle`), framework bağlantıları (`SwiftUI`, `WidgetKit`, `AppIntents`) ve iOS 17 API'leri hatasızdır.
- **iOS 16.4 cihazda kurulum ve açılış:** Ana uygulama (`16.4`) + widget uzantısı (`17.0`) kombinasyonu iOS 16.4–16.7 cihazlarda kurulumu/açılışı engellemez; `ExtensionStorageModule.swift` iOS 18 çağrılarını `#available(iOS 18.0, *)` ile korur, `daha-fazla.tsx:19` iOS 16'da widget ekleme menüsünü gizler.
- **JS ↔ Swift veri sözleşmesi ve App Group (`group.com.kuranapp.mobile`):** `namazWidgetV1`, `emirWidgetV1`, `emirRefreshV1` anahtarları, tüm alan adları/tipleri/optional'ları ve milisaniye (`Double`) zaman birimleri JS ile Swift arasında birebir uyumludur.
- **Emir Ayetleri 14 günlük dilim hesabı ve günlük PRNG:** 84×4 saatlik yerel dilim üretimi DST geçişlerine dayanıklıdır; `mulberry32(localDaySeed)` sayesinde gün içinde uygulama açılıp kapansa bile `↻` ile seçilen ayet dilim sonuna dek sabit kalır; ufuk bitiminde `policy: .never` ile sonsuz reload önlenir.
- **Arapça RTL hizalama ve vakıf boşluğu:** `.environment(\.layoutDirection, .rightToLeft)` en dışta verildiği için tek ve çok satırlı Arapça ayetler sağa hizalanır; `vakifBosluguKoru` (`U+00A0`) vakıf işaretlerinin satır başına tek başına düşmesini engeller.
- **Derin bağlantı şeması ve soğuk açılış yönlendirmesi:** `kuranyolu://surah/{S}/ayah/{A}` → `/surah/[surahId]/ayah/[ayahNumber]` → `<Redirect href="/ayah/..." />` ve `kuranyolu://` → `/(tabs)` rotaları hem açık uygulamada hem soğuk açılışta (`AppSplash` ve `PendingNavigation` dahil) doğru ekrana ulaşır.
- **Namaz widget'ı yaklaşık (`approximate`) güvenlik sınırı ve tema:** Yaklaşık Aladhan verisinde IANA saat dilimi + 14 gün yaş sınırı Swift tarafında da doğrulanır; 16 günlük pencere bitiminde boş metne ve `policy: .never` durumuna güvenli geçiş yapılır; açık/koyu tema seçimi doğru çalışır.
- **İzin metinleri, koordinat yuvarlama ve Privacy Manifest:** `NSLocationWhenInUseUsageDescription` ve `NSMotionUsageDescription` (`expo-sensors` üzerinden) TR/EN yerelleştirmeleriyle eksiksizdir; arka plan konum, mikrofon ve arka plan `audio` modları temizlenmiştir; Diyanet, Aladhan ve ters geokodlama çağrılarının tamamı `roundCoord2` (~1 km) kullandığından `NSPrivacyCollectedDataTypeCoarseLocation` beyanı ve `PrivacyInfo.xcprivacy` anahtar/değerleri doğrudur.
- **App Store değerlendirme, exact-alarm ve bulut yedek iOS dalları:** `useStoreReview.ts` (`?action=write-review`), `modules/exact-alarm/index.ts` (iOS'ta güvenli `null`/no-op), `bildirimler.tsx` (`IosAuthorizationStatus.PROVISIONAL` desteği) ve `gizlilik.tsx` uygulama içi bulut yedeği/hesap silme akışı (App Review 5.1.1(v)) iOS ile uyumludur.

Denetim tamamlandı
