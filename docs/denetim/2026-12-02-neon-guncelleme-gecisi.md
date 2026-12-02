# 1.2.5 → 1.2.6 Güncelleme Geçişi Denetim Raporu

- **Denetçi:** Neon (salt-okuma kod denetimi)
- **Tarih:** 2026-12-02
- **Kapsam:** 1.2.5 kurulu cihazların (Android + iOS) mevcut yerel verileri, bildirim planları, Android widget durumu ve iOS App Group verileri üzerine 1.2.6 (`fix/kible-vakit-denetim` HEAD) kurulduğunda ilk açılış ve açılış öncesi (arka plan / widget) davranışları.
- **Genel Özet:** Güncelleme geçişi genel olarak sağlam tasarlanmış; KRİTİK veya YÜKSEK düzeyde veri kaybı, bildirim silinmesi, çift bildirim veya güncelleme sonrası çökme riski görülmedi. Ancak dil tercihi sistem dilinden farklı olan kullanıcılarda (2 adet ORTA bulgu), eski koordinat önbelleğinin diskten temizlenmesinde (1 adet DÜŞÜK bulgu) ve iOS 16 widget hedef sürümüyle ilgili doğrulanması gereken 1 adet ŞÜPHE kaydı tespit edildi.

---

## Bulgular

### 1. [ORTA] Seçili uygulama dili sistem dilinden farklıysa, ilk açılışta veya arka planda bildirimler yanlış dilde yeniden kurulabilir

- **Platform:** Android | iOS
- **Emin olma derecesi:** Muhtemel
- **Dosya:satır:**
  - `apps/mobile/src/lib/namazNotifications.ts:48-59`, `649-684`
  - `apps/mobile/src/i18n/index.ts:41-61`
  - `apps/mobile/src/lib/backgroundRefresh.ts:45-49`

**Kullanıcı ne yaşar:**
Telefon dili Türkçe ama Kuran Yolu'nu İngilizce kullanan (veya telefon dili İngilizce ama uygulamayı Türkçe kullanan) bir kişi 1.2.6'ya güncellediğinde, uygulama kapalıyken çalışan arka plan görevi veya soğuk açılış sırasında namaz ve günlük ayet bildirimleri kullanıcının seçtiği dil yerine telefonun sistem diline dönebilir.

**Somut senaryo:**
- Cihazda sistem dili Türkçe, kullanıcı 1.2.5'te uygulama içinden dili İngilizce (`uiLanguage = "en"`) seçmiş ve bildirimleri İngilizce kurulu (`SCHED_DAY_KEY` içinde `|en|` var).
- 1.2.6 güncellemesinden sonra uygulama hiç açılmadan `namaz-bildirim-tazeleme` arka plan görevi headless JS ortamında başlar (veya kullanıcı uygulamayı soğuk başlatır).
- `src/i18n/index.ts` modülü yüklenirken dil önce cihazın sistem dili (`detectSystemLang()` → `"tr"`) olarak başlar; kayıtlı `"uiLanguage"` değeri AsyncStorage'dan asenkron okunur (`languageReady` sözü).
- `ensureNotificationsFreshInner` bu `languageReady` sözünü beklemeden `fullSchedStamp()` → `schedStamp()` → `getLang()` çağırır. Paralel AsyncStorage okumalarında `NOTIF_KEY`/`DAILY_VERSE_KEY` okumaları `uiLanguage` okumasından önce dönerse (özellikle arka plan görevinde `setTimeout(0)` gecikmesi de yoktur), `getLang()` geçici olarak `"tr"` döner.
- Üretilen yeni damga (`...|tr|...`) kayıtlı damgayla (`...|en|...`) uyuşmaz; mevcut İngilizce bildirimler iptal edilip Türkçe olarak yeniden planlanır ve damga `"tr"` ile kaydedilir. (Karşılaştırma: `src/widgets/namazWidgetData.ts:108` aynı yarış durumunu `await i18n.languageReady` ile önlemiştir.)

**Önerilen düzeltme:**
`namazNotifications.ts` içinde bildirim damgası hesaplanmadan ve bildirim metinleri üretilmeden önce (`ensureNotificationsFreshInner` ve `fullSchedStamp` girişinde) `i18n.languageReady` promise'inin tamamlanması beklenmelidir.

---

### 2. [ORTA] Android "Emir Ayetleri" widget'ı güncelleme sonrası uygulama açılmadan yenilenirse yanlış dilde görünebilir

- **Platform:** Android
- **Emin olma derecesi:** Kesin
- **Dosya:satır:**
  - `apps/mobile/src/widgets/widget-task-handler.tsx:31-48`
  - `apps/mobile/src/widgets/widgetRefresh.ts:56-69`
  - `apps/mobile/src/widgets/EmirAyetWidget.tsx:41-82`
  - `apps/mobile/src/i18n/index.ts:50-61`

**Kullanıcı ne yaşar:**
Telefon dili ile uygulama dili farklı olan bir Android kullanıcısı 1.2.6'ya güncelledikten sonra, uygulamayı açmadan önce ana ekrandaki "Emir Ayetleri" widget'ı kendi kendine yenilenirse veya kullanıcı widget üzerindeki `↻` yenileme simgesine dokunursa, ayet meali ve sure adı seçili uygulama dili yerine telefonun sistem dilinde görünebilir.

**Somut senaryo:**
- Android cihazda sistem dili Türkçe, kullanıcı 1.2.5'te Kuran Yolu arayüz dilini İngilizce (`uiLanguage = "en"`) seçmiş.
- 1.2.6 güncellemesi sonrası uygulama kapalıyken Android widget'a `WIDGET_UPDATE` gönderir veya kullanıcı widget üzerindeki `↻` (`REFRESH_AYET`) düğmesine basar.
- `widgetTaskHandler` içinde `NamazSerit`/`NamazOdak` dalı `readNamazWidgetData()` → `readPrayerWidgetSource()` üzerinden `await i18n.languageReady` beklerken, `EmirAyetleri` dalı yalnızca `await readWidgetThemePreference()` bekleyip doğrudan `buildEmirWidgetRepresentation(...)` çağırır. Aynı eksiklik arka plan görevi `widgetRefresh.ts:56` içindeki `refreshWidget()` fonksiyonunda da vardır.
- `EmirAyetWidget.tsx` içindeki `widgetSurahName`, `widgetMeal` ve `widgetStrings` fonksiyonları senkron `getLang()` okur; `uiLanguage` diskten henüz yüklenmediyse widget sistem dilinde çizilir.

**Önerilen düzeltme:**
`widget-task-handler.tsx` dosyasındaki `EmirAyetleri` dallarında ve `widgetRefresh.ts` içindeki `refreshWidget()` fonksiyonunda, widget çizilmeden önce `try/catch` içinde `await i18n.languageReady` beklenmelidir (tıpkı `namazWidgetData.ts:108`'de yapıldığı gibi).

---

### 3. [DÜŞÜK] 1.2.5'te diske yazılmış eski `geo:` vakit kayıtları ilk açılışta diskten temizlenmez

- **Platform:** Android | iOS
- **Emin olma derecesi:** Kesin (yalnızca 1.2.5'te `prayerDayRepoV1` içine `geo:` kayıtları yazıldıysa geçerlidir)
- **Dosya:satır:** `apps/mobile/src/lib/prayerDayRepository.ts:116-149` (özellikle satır 127 ve 135-138)

**Kullanıcı ne yaşar:**
Kullanıcı ekranda herhangi bir hata veya yanlış namaz vakti görmez. Ancak 1.2.6'da gizlilik gerekçesiyle diskte tutulmaması kararlaştırılan koordinat tabanlı (`geo:lat,lon`) eski önbellek kayıtları, yeni bir ay verisi indirilip önbellek tekrar diske yazılana kadar cihaz deposunda artıktan durmaya devam eder.

**Somut senaryo:**
- 1.2.5'te Diyanet şehri olmayan bir konumda kullanılmış cihazda `prayerDayRepoV1` anahtarında `cityKey` değeri `"geo:..."` ile başlayan kayıtlar varsa:
- 1.2.6 açıldığında `hydrate()` satır 127'de `r.cityKey.startsWith("geo:")` kontrolüyle bu kayıtları belleğe almadan atlar.
- Ardından satır 135-138'de `const before = cache.size; prune(); if (cache.size < before) void persist();` çalışır. Atlanan `geo:` kayıtları `before` sayısına hiç girmediği için `prune()` ayrıca kayıt silmezse `persist()` çağrılmaz ve eski `geo:` satırları bir sonraki `fetchMonth` yazımına kadar AsyncStorage'da kalır.

**Önerilen düzeltme:**
`hydrate()` döngüsünde `geo:` veya geçersiz olduğu için atlanan herhangi bir kayıt olduğunda bir bayrak (`dropped = true`) tutulup, `if (dropped || cache.size < before) void persist();` koşuluyla temizlenmiş önbellek hemen diske yazılmalıdır.

---

### 4. [ŞÜPHE — DOĞRULANMALI] iOS widget uzantısının `deploymentTarget: "17.0"` olması — iOS 16 geriye uyum kontrolü

- **Platform:** iOS
- **Emin olma derecesi:** Şüphe (salt-okuma denetimde 1.2.5 git geçmişindeki `expo-target.config.js` okunamadı)
- **Dosya:satır:**
  - `apps/mobile/targets/namaz-widget/expo-target.config.js:6`
  - `apps/mobile/targets/namaz-widget/EmirWidget.swift:1, 5, 176`

**Kullanıcı ne yaşar:**
Eğer 1.2.5 sürümünde iOS Namaz Vakitleri widget'ı iOS 16 cihazlarda çalışıyorduysa ve 1.2.6'da yeni "Emir Ayetleri" widget'ındaki etkileşimli yenileme düğmesi (`AppIntents` / `Button(intent:)`) nedeniyle tüm widget uzantısının en düşük sürümü iOS 17.0'a yükseltildiyse, iOS 16 kullanan iPhone'larda 1.2.6 güncellemesi sonrası mevcut Namaz Vakitleri widget'ı ana ekrandan/kilit ekranından kaybolabilir.

**Doğrulanması gereken:**
1.2.5 yayın commit'indeki (`a25accb7` veya 1.2.5 etiketi) `apps/mobile/targets/namaz-widget/expo-target.config.js` dosyasındaki `deploymentTarget` değeri kontrol edilmelidir. 1.2.5'te de zaten `"17.0"` ise bu bir gerileme değildir ve bu madde kapatılabilir. 1.2.5'te `"16.0"` idiyse, iOS 16 kullanıcılarının widget'ını kaybetmemesi için `deploymentTarget: "16.0"` korunup `EmirWidget` veya `Button(intent:)` kısmı `#available(iOS 17.0, *)` ile koşullandırılmalıdır.

---

## Kontrol Ettim, Sorun Bulmadım

Aşağıdaki tüm geçiş senaryoları Android ve iOS için ayrı ayrı incelendi ve geriye uyumun doğru çalıştığı doğrulandı:

1. **`lastKnownCoords` biçim değişimi (`{lat, lng}` → `{lat, lng, at}`):**
   - **Android | iOS:** `parseSavedCoordsWithAge` (`src/lib/locationCoords.ts:12-25`) `at` alanı olmayan 1.2.5 kayıtlarını geçerli sayar ve `ageMs: null` döner. `getSavedCoords()`, `savedCoordsOrIstanbul()`, `getHomeLocation()`, `getLocationSilent()` ve `bildirimler.tsx` eski kaydı sorunsuz kullanır.
   - Kıble ekranı (`app/kible.tsx:529-538`, `573-599` ve `src/lib/qiblaLocation.ts:11-13`) yaşı bilinmeyen eski kaydı (`ageMs: null`) güvenli biçimde `isLocationOld(null) === true` olarak işaretler; pusulayı hemen açar ama yeşil hizalama vermeden arka planda taze konum ister ve yeni konum gelince `{lat, lng, at}` biçimine yükseltir.

2. **Bildirim planı damgası (`SCHED_DAY_KEY`, `PLAN_CACHE_KEY`, `LEGACY_PLAN_CACHE_KEY`), kaybolma ve çift kurulum kontrolü:**
   - **Android | iOS — İlk açılış (aynı gün, Diyanet şehri `c<id>` / `m<id>`):** `savedStamp === stamp` eşleşir; `coldStart: true` nedeniyle `readNotificationPlan` v2 önbelleğini okur (`src/lib/notificationRecovery.ts:128-146`), 1.2.5'te olmayan `open` alanını sorunsuz atlar, eski `"gunun-ayeti"` kanalını `"gunun-ayeti-v2"`ye çevirir ve çevrimdışı olsa bile planı geri kurar.
   - **Android | iOS — İlk açılış (damga değişmiş: ör. yurtdışı `-` → `geo:lat,lon` veya gün değişimi) + çevrimdışı:** `applyNotificationsInner` (`src/lib/namazNotifications.ts:496-517`) içerik ve vakitleri hazırlamadan `cancelAllScheduledNotificationsAsync()` çağırmadığı için, ağ hatasında OS'te kurulu mevcut 1.2.5 bildirimleri **kaybolmaz**.
   - **Android | iOS — Çift bildirim riski:** Tüm planlama/iptal/tercih işlemleri tek `SerialQueue` içinden geçer; iptal sonrası kurulumda native hata olursa `rollback` (v2 yoksa v1 `LEGACY_PLAN_CACHE_KEY` üzerinden) devreye girer. `syncNotificationsForResolvedCity` de aynı kuyruğu kullandığı için çift bildirim kurulmaz.
   - **Android | iOS — Uygulama açılmadan arka plan görevi (`backgroundRefresh.ts`):** `interactive: false` ile çalışır, izin penceresi açmaz. Aynı gün ve aynı damgada gereksiz yeniden planlama yapmaz; gün veya damga değiştiyse tazeler (yalnız Bulgu 1'deki dil yarışı hariç).
   - **Android | iOS — Eski bildirime dokunma (`notificationTarget.ts`):** 1.2.5'te planlanmış `{ route: "/namaz" }`, `{ route: "/ayah/x/y" }` ve daha eski `{ surahId, ayahNumber }` bildirimleri doğru hedef ekrana gider.

3. **`prayerDayRepository` (`prayerDayRepoV1`, version 1):**
   - **Android | iOS:** `c<id>` ve `m<id>` kayıtlarının tüm alanları (`sourceDate`, `cityKey`, `cityTimeZone`, `source`, `atMs`, `fetchedAt`, `hijri`, `cityDisplayName`) 1.2.5 ile uyumludur; `hydrate()` kayıtları eksiksiz okur ve `revision` değerini yeniden üretir.

4. **`diyanetCityV1`, `diyanetManualCityV1` ve `NO_CITY` TTL değişimi (7 gün → 1 gün):**
   - **Android | iOS:** Her iki anahtarın JSON şeması 1.2.5 ile aynıdır (`parseCityCache`, `parseManualCity`). 1.2.5'te 1 günden önce yazılmış `{ city: null }` kayıtları 1.2.6'da süresi dolmuş kabul edilip yeniden sorgulanır; ağ yoksa `staleFallback` `undefined` dönerek Aladhan yedeğine güvenli geçiş yapılır.

5. **Android bildirim kanalları ve `exact_alarm_prefs` yeni anahtarı:**
   - **Android:** `ensureAndroidChannel()` (`src/lib/namazNotifications.ts:207-238`) 1.2.5'teki `"gunun-ayeti"` kanalının kullanıcı tarafından sessizleştirilmiş/düşürülmüş önemini (`NONE..DEFAULT`) yeni `"gunun-ayeti-v2"` kanalına taşır, dokunulmamış `HIGH` kanalı ise `DEFAULT`'a çeker ve ardından eski `"gunun-ayeti"` kanalını siler. Bu işlem bildirim içeriği başarıyla hazırlandıktan sonra yapıldığı için, çevrimdışı ilk açılışta eski kanal erken silinmez ve 1.2.5'ten kalan bildirimler sessizce yutulmaz.
   - **Android:** `exact_alarm_prefs` SharedPreferences dosyası ve `reschedule_needed` anahtarı 1.2.5'te bulunmadığından `hasExactAlarmRescheduleNeeded()` güvenle `false` döner; yalnızca Android 12+ ayarlarından izin değiştiğinde `WidgetTickReceiver` tarafından `true` yapılır.
   - **iOS:** Bu iki mekanizma iOS'ta no-op'tur (`Platform.OS !== "android"` ve `native = null`).

6. **iOS App Group (`namazWidgetV1` + yeni `emirWidgetV1` / `emirRefreshV1`):**
   - **iOS — Mevcut `NamazWidget`:** `NamazWidgetPayload` (`targets/namaz-widget/NamazPayload.swift:24-39`) içinde 1.2.6'da eklenen `approximate` ve `writtenAtMs` alanları optional (`Bool?`, `Double?`) tanımlanmış ve widget kimliği (`kind = "NamazWidget"`) korunmuştur. 1.2.5'ten kalan `namazWidgetV1` verisi uygulama hiç açılmadan başarıyla okunur; 16 günlük pencere hâlâ geçerliyse vakitler ve geri sayım kesintisiz görünür. Pencere süresi dolmuşsa güvenli boş metin ("Vakitler için uygulamayı açın") gösterilir.
   - **iOS — Yeni `EmirWidget`:** Güncelleme sonrası uygulama açılmadan widget eklenirse galeride örnek ayet (Kevser 108:2), ana ekranda `emirWidgetV1` henüz olmadığı için güvenli boş metin ("Ayet için uygulamayı açın") görünür; uygulamaya dokunulup açıldığında `_layout.tsx:365` → `registerWidgetRefresh()` → `writeIosWidgetPayload()` çalışarak hem `namazWidgetV1` hem `emirWidgetV1` yazar ve `ExtensionStorage.reloadWidget()` ile widget hemen dolar.

7. **Android widget'ları (`NamazSerit`, `NamazOdak`) güncelleme sonrası uygulama açılmadan:**
   - **Android:** `WidgetTickReceiver` `ACTION_MY_PACKAGE_REPLACED` olayını yakalayıp kurulu `NamazSerit`/`NamazOdak` widget'larına `ACTION_APPWIDGET_UPDATE` gönderir. Diyanet şehri kayıtlı kullanıcılar `prayerDayRepoV1` verisiyle uygulama açılmadan doğru vakitleri ve (İngilizce arayüzde) yeni İngilizce şehir adlarını görür. Diyanet şehri olmayan kullanıcıda `prayerWidgetFallbackV1` henüz oluşmadığından uygulama ilk kez açılana dek boş metin görünür (1.2.5 ile aynı; açılışta yaklaşık vakit yedeği yazılıp widget dolar).

8. **Onboarding, tur ve izin pencereleri:**
   - **Android | iOS:** `onboarding_completed = "1"`, `app_tour_completed` veya `namazNotifEnabled` kaydı olan 1.2.5 kullanıcılarında `needsWelcome()` `false` döner; karşılama ekranı yeniden açılmaz. `loadGuideState()` eski kullanıcıyı `legacyHandled` / `existingUser` olarak korur; ana sayfa rehber teklifi veya otomatik ipuçları çıkmaz. Bildirim tercihi zaten `"1"`/`"0"` olduğu için sistem bildirim/konum izin penceresi tekrar açılmaz. Android'de `exactAlarmPrompted = "1"` kayıtlıysa tam zamanlı alarm diyaloğu da tekrar gösterilmez.

9. **Kullanıcı verileri ve tercihler (dil, tema, favoriler, notlar, hatim, seri, bulut yedek):**
   - **Android | iOS:** `uiLanguage`, `nightMode`, `favoriteVerses`, `verseNotes`, `hatimTakibi`, `readingStreak`, `mushaf_bookmark`, `mushaf_son_sayfa`, `elifba*`, `derslerProgress`, `tajweedEnabled`, `ayahFontScale`, `surahArabicEnabled` anahtarları ve JSON biçimleri 1.2.5 ile birebir aynıdır; veri kaybı veya şema uyumsuzluğu yoktur. Eski `/hatim` derin bağlantısı da `/mushaf-sayfa?hatim=1` yönlendirmesiyle korunmuştur.
