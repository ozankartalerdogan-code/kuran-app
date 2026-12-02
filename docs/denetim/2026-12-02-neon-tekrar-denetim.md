# 1.2.6 Düzeltmeleri Tekrar Denetim Raporu (Neon)

**Tarih:** 2026-12-02  
**Kapsam:** `fix/kible-vakit-denetim` dalındaki Paket A, B1, B2, C ve D değişikliklerinin önceki iki denetim raporuna (`2026-12-02-neon-kible-konum.md` [K1–K9] ve `2026-12-02-neon-namaz-vakti.md` [V1–V10]) göre doğrulanması, yeni hata/regresyon taraması ve iOS özel değerlendirmesi.  
**Yöntem:** Salt-okuma kaynak kod incelemesi (kabuk/test çalıştırılmadan).

---

## Yönetici Özeti

Önceki iki rapordaki **19 bulgunun 17'si tamamen giderilmiş**, **2'si kısmen giderilmiştir** (`V4` ve `V5`). **KRİTİK** veya **YÜKSEK** düzeyde yeni bir hata ya da sonsuz döngü tespit edilmedi.

Bununla birlikte düzeltmelerin getirdiği veya açık bıraktığı **3 ORTA** ve **3 DÜŞÜK** düzeyde yeni bulgu saptandı. Özellikle **iOS widget ay geçişi ön-indirme sonrası App Group'a yeniden yazım eksikliği** ve **sıcak konum güncellemesinde `rememberCoords` eksikliği** yayından önce kolayca kapatılabilir.

| Önem | Adet | Özet |
|---|---:|---|
| KRİTİK | 0 | — |
| YÜKSEK | 0 | — |
| ORTA | 3 | Sıcak geçişte (`refreshHomeLocation`) yeni konumun kaydedilmemesi; 14 gün sonrası ön-indirme bitince iOS widget payload'ının güncellenmemesi; `syncNotificationsForResolvedCity` hatasında aynı oturum kilidi |
| DÜŞÜK | 3 | Bildirimler kapalı/widget yokken arka plan görevinin konum+ağ çağırması; Kıble'de konum servisi kapalıyken kayıtlı konum açıkça dönünce otomatik yenilenmeme; `geo:` damgasının diske düz metin yazılması ve izin kartı metni |

---

## 1. Önceki Bulguların Doğrulanması (K1–K9, V1–V10)

### Kıble ve Konum (K1–K9)

| Kod | Önceki Bulgu | Durum | Gerekçe |
|---|---|---|---|
| **K1** | Mekke/Kâbe yakınında yaklaşık konum uyarısı | **GİDERİLDİ** | `qiblaWarnings.ts` içine `NEAR_KAABA_KM = 20` ve `AT_KAABA_KM = 0.05` (50 m) eklendi; `canAlignQibla()` yakın mesafede yeşil hizalama/titreşimi kapatıyor, `kible.tsx` uyarı şeridi ve 50 m içinde "Kâbe'desiniz" metni gösteriyor. |
| **K2** | Pusulasız cihazda ibrenin 0°'de kalması | **GİDERİLDİ** | `kible.tsx:464-466` (`noDataTimer`) ve `kible.tsx:518-520` (`apply`) pusula verisi yoksa ibreyi hizalanma tetiklemeden `qiblaRef.current` açısına döndürüyor. |
| **K3** | Arka planda durmayan Kıble sensörleri | **GİDERİLDİ** | `kible.tsx` artık `appActive` durumunu `AppState` ile izliyor; uygulama arka plana geçince `useEffect` temizliği tüm sensör aboneliklerini ve zamanlayıcıları durduruyor, öne gelince temiz biçimde yeniden başlatıyor. |
| **K4** | Konum servisi kapalıyken erken tespit & Ayarlar dönüşü & izin reddi | **GİDERİLDİ** | `Location.hasServicesEnabledAsync()` en başta kontrol ediliyor; izin reddinde `Alert` + `goHome()` kaldırılıp ekran içi hata + "Ayarlara Git" eklendi; `step === "error"` iken `AppState` aktif olunca `getLocation()` otomatik tetikleniyor. (Kayıtlı konum varken konum servisi açılınca yenileme detayı Yeni Bulgu 5'te.) |
| **K5** | Eski konum yaş sınırı ve eski/bayat konumda yeşil hizalama | **GİDERİLDİ** | `locationCoords.ts` zaman damgası (`at`) kaydediyor; `qiblaLocation.ts` 24 saatten eski veya yaşı bilinmeyen konumları `isLocationOld` ile işaretliyor; `canAlignQibla` hem `locationStale` hem `locationOld` iken hizalamayı kapatıyor; sensör uyarısı varken bile alt satırda bayat/eski konum bilgisi görünmeye devam ediyor. |
| **K6** | Ana Sayfa ve bildirim kurulumlarında GPS gecikince İstanbul'a düşme | **GİDERİLDİ** | Ortak `resolveCoordsWithFallback` (`locationCoords.ts`) ile `getHomeLocation` (10 sn), `getLocationRequesting` (8 sn) ve `bildirimler.tsx:getUserLocation` (8 sn) önce `getLastKnownPositionAsync(10 dk)`, sonra canlı GPS, ardından kayıtlı son konum (`lastKnownCoords`), en son İstanbul kullanıyor; `getHomeLocation` başarılı konumu `rememberCoords` ile kaydediyor. |
| **K7** | 359,5°–359,99° açıda "360°" gösterimi | **GİDERİLDİ** | `kible.tsx:673` `degreesNorm = Math.round(qibla ?? 0) % 360` ile hem ekranda hem ekran okuyucu özetinde `0°` gösteriliyor. |
| **K8** | Konum zaman aşımı `setTimeout` temizliği | **GİDERİLDİ** | Ortak `withTimeout()` (`locationCoords.ts:28-40`) `finally` bloğunda `clearTimeout` çağırıyor; tüm konum akışları buna taşınmış. |
| **K9** | iOS `motionUsagePermission` anahtarı ve iOS 18+ ayar yolu metni | **GİDERİLDİ** | `app.config.js` `expo-location` plugin'inden gereksiz `motionUsagePermission` kaldırıldı (`expo-sensors` altında `motionPermission` korunuyor); `kible.ts` `permBodyIos` metni doğrudan "Ayarlara Git" düğmesine yönlendirecek biçimde sadeleştirildi. |

### Namaz Vakitleri, Bildirimler, Widget ve Sunucu (V1–V10)

| Kod | Önceki Bulgu | Durum | Gerekçe |
|---|---|---|---|
| **V1** | GPS gecikince Ana Sayfa'nın İstanbul'a düşmesi & güvenlik zamanlayıcısı | **GİDERİLDİ** | `getHomeLocation` zaman aşımı 10 sn'ye çekildi (12 sn güvenlik zamanlayıcısından kısa), başarılı konumda `rememberCoords` çağrılıyor ve hata/zaman aşımında kayıtlı son konuma düşülüyor. |
| **V2** | Ay geçişinde iOS ve Android widget'larının boşalması | **GİDERİLDİ** | `useDailyContent.ts:219`, `sehir-sec.tsx:72` ve `backgroundRefresh.ts:53-60` 14 gün sonrasını (`addDaysYmd(today, 14)`) önbelleğe indiriyor. (Ancak iOS'ta ön-indirme bittikten sonra App Group'a tekrar yazım eksikliği için Yeni Bulgu 2'ye bakınız.) |
| **V3** | Sistemden kapatılan bildirim izninin "Açık" görünmesi | **GİDERİLDİ** | `bildirimler.tsx` açılışta, ekran odağında ve `AppState === "active"` olduğunda `Notifications.getPermissionsAsync()` (iOS `PROVISIONAL` dahil) kontrol ediyor ve izin kapalıysa "Ayarları Aç" düğmeli uyarı kartı gösteriyor. |
| **V4** | Seyahat/şehir değişiminde bildirimlerin eski şehirde kalması & `geo:` | **KISMEN** | Soğuk açılışta otomatik şehir değişimi `syncNotificationsForResolvedCity` + `shouldRescheduleForCity` ile giderildi; `prayerCityStampPart` artık `geo:lat,lon` üretiyor. Ancak sıcak geçişte (`refreshHomeLocation`) `rememberCoords` çağrılmadığı için kapalı alanda eski şehrin vakitleri yeni şehir damgasıyla yazılabiliyor (Yeni Bulgu 1) ve ilk senkronizasyon hatasında oturum kilidi kalıyor (Yeni Bulgu 3). `geo:` çevrimdışı Ana Sayfa önbelleği ise bilinçli olarak kapsam dışı bırakılmış. |
| **V5** | Android 12+ exact-alarm izni geri alınınca bildirimlerin silinmesi | **KISMEN** | `WidgetTickReceiver.kt` izin değişiminde SharedPreferences bayrağı (`reschedule_needed`) bırakıyor; `ensureNotificationsFreshInner` bu bayrağı okuyup önbellekli planı atlayarak yeniden kuruyor ve temizliyor. Ancak yayın alındığı anda WorkManager tetiklenmediği için, kullanıcı uygulamayı açana veya ~12 saatlik arka plan görevi çalışana kadar bildirim boşluğu hâlâ oluşabilir. |
| **V6** | İstemcide 10 dk Diyanet backoff çalışmaması & `geo:` gereksiz `persist()` | **GİDERİLDİ** | `prayerDayRepository.ts` `days.length === 0` dönüşünde de 10 dk `diyanetRetryAt` kuruyor, `geo:` bağlamında Diyanet'i hiç çağırmıyor ve yalnızca `wrote === true` iken `persist()` çalıştırıyor. |
| **V7** | Sunucu yaz saati CDN 404 önbelleği & eksik ayda kota koruması | **GİDERİLDİ** | `/api/vakit/sehir` `404` `s-maxage=60` oldu, `tzOffsetsNear` ±2 saat yaz/kış saati geçiş penceresini kabul ediyor, istemci `NO_CITY_TTL_MS` 1 güne indi, `vakitService.ts` eksik/boş önbellekte 5 dk bekleme uyguluyor ve `diyanetSlot.ts` Redis üzerinde şehir başına günlük 80 istek tavanı tutuyor. |
| **V8** | Yatsıdan sonra İmsak kutusu uyuşmazlığı & gece yarısı Miladi tarih donması | **GİDERİLDİ** | `(tabs)/index.tsx:399` vurgulanan kutuda `nextPrayer.time` (yarının İmsak saati) gösteriyor; `gregorianToday` `useDailyContent`'ten dönen `prayerDate`'e bağlanarak gece yarısı geçişinde yenileniyor. |
| **V9** | İngilizce arayüzde widget'larda Türkçe şehir adı | **GİDERİLDİ** | `namazWidgetData.ts:136-138` Türkiye dışı şehirlerde `lang === "en"` iken önce `cityNameEn(city.id)` kullanıyor. |
| **V10** | Ana Sayfa vs widget 1 dk farkı & elle şehirde Bildirimler alt metni | **GİDERİLDİ** | `homePrayer.ts:33` `Math.floor` kullanıyor (widget ile birebir, `< 1` dalı artık çalışıyor); `bildirimler.tsx` elle seçili şehirde `prayerSubManual` ile şehir adını (EN yerelleştirmesi dahil) gösteriyor. |

---

## 2. Yeni Bulgular ve Regresyonlar

### Yeni Bulgu 1: Uygulama arka plandayken şehir değiştiren kullanıcı kapalı alanda uygulamayı açarsa bildirimler eski şehirde kalıp yeni şehir damgasıyla kilitlenebilir

- **Önem:** ORTA
- **Platform:** Android | iOS (ikisi de)
- **Dosya:** `apps/mobile/src/hooks/useDailyContent.ts:447-455`, `apps/mobile/src/lib/namazNotifications.ts:673-681`, `apps/mobile/src/lib/prayerContextDeps.ts:62-71`
- **Emin olma:** kesin

**Kullanıcı ne yaşar:**  
Otomatik konumda Ankara'dan İstanbul'a giden ve uygulamayı kapatmadan arka planda bırakmış bir kullanıcı, otel/ev gibi kapalı bir alanda Kuran Yolu'nu tekrar öne getirdiğinde Ana Sayfa İstanbul vakitlerini doğru gösterir; ancak namaz bildirimleri gün sonuna kadar **Ankara saatinde** çalmaya devam eder ve uygulama bildirimleri İstanbul için kurduğunu sandığı için kendiliğinden düzeltmez.

**Somut senaryo:**  
- **Android & iOS, Otomatik konum:** Kullanıcı yolculuk sırasında başka bir uygulama (ör. Haritalar) kullandığı için telefonun son bilinen konum önbelleğinde (`getLastKnownPositionAsync`) İstanbul koordinatı vardır; Kuran Yolu'nun kendi `lastKnownCoords` kaydı ise hâlâ Ankara'dır.
- Kapalı alanda Kuran Yolu öne gelir → `useDailyContent` içindeki `refreshHomeLocation()` çalışır (`useDailyContent.ts:447`).
- `refreshHomeLocation()` OS önbelleğinden İstanbul'u alır ve `buildPrayerContext()` çağırarak `DIYANET_CITY_KEY` önbelleğini İstanbul (`c9541`) yapar; ancak **`rememberCoords(coords)` çağırmaz**.
- Hemen ardından `syncNotificationsForResolvedCity("c9541")` → `ensureNotificationsFresh({ interactive: false })` tetiklenir.
- `ensureNotificationsFreshInner` işin başında `stamp = await fullSchedStamp()` ile **İstanbul (`c9541`)** damgasını okur.
- Ardından `getLocationSilent()` çağrılır. `getLocationSilent()` OS'un `getLastKnownPositionAsync` önbelleğine bakmadan doğrudan 8 sn canlı GPS dener; kapalı alanda zaman aşımına uğrayınca `getSavedCoords()`'a düşer ve **eski Ankara koordinatını** döndürür.
- `fetchPrayerDays` Ankara vakitlerini çeker (üstelik `DIYANET_CITY_KEY`'i de tekrar Ankara'ya çevirir), `applyNotificationsInner` **Ankara vakitlerini** planlar ama `SCHED_DAY_KEY`'e işin başında okunan **İstanbul damgasını (`c9541`)** yazar.

**Önerilen düzeltme:**  
`useDailyContent.ts` içindeki `refreshHomeLocation()` yeni konumu aldığında `rememberCoords(coords)` çağırmalı; ayrıca `getLocationSilent()` (`prayerContextDeps.ts`) da `getHomeLocation()` gibi canlı GPS'ten önce 10 dakikalık `getLastKnownPositionAsync` önbelleğini kullanmalıdır.

---

### Yeni Bulgu 2: 14 gün sonrası ay ön-indirmesi bittiğinde iOS widget'ının App Group verisi güncellenmiyor

- **Önem:** ORTA
- **Platform:** iOS (yüksek etki — 16 günlük çevrimdışı widget hedefi) | Android (düşük etki — Android widget'ı doğrudan ortak depodan okur)
- **Dosya:** `apps/mobile/src/hooks/useDailyContent.ts:199-205, 218-219`
- **Emin olma:** kesin

**Kullanıcı ne yaşar:**  
iOS'ta namaz widget'ı kullanan bir kişi ayın 18'i ile 25'i arasında (örneğin 20 Mayıs'ta) uygulamayı açıp kapatır ve ayın 1'ine kadar uygulamayı bir daha açmazsa — sistem arka plan görevi pil/kullanım kısıtı nedeniyle çalışmazsa — Haziran vakitleri cihazın içine indirilmiş olmasına rağmen 1 Haziran sabahı iOS widget'ı boş kalabilir.

**Somut senaryo:**  
- **iOS, 20 Mayıs:** Mayıs ayı zaten yerel depoda önbelleklidir. Kullanıcı Ana Sayfa'yı açar.
- `watchHomePrayerDays` `[20 Mayıs, 21 Mayıs]` için anında önbellekten döner; `day.source === "diyanet"` dalı çalışır (`useDailyContent.ts:199-205`), `lastFallbackSignature = "diyanet"` yapılır ve `refreshPrayerWidgetsNow()` (iOS'ta `writeIosWidgetPayload()`) **Haziran henüz inmeden** çalışarak App Group'a yalnızca Mayıs günlerini yazar.
- Aynı anda satır 219'daki `ensureDays(context, [addDaysYmd(today, 14)])` Haziran ayını sunucudan indirir ve depoya yazar.
- Depoya yazılan her gün için listener tetiklenir, `watchHomePrayerDays` yeniden `apply` çağırır; ancak satır 201'deki `if (!isActive() || lastFallbackSignature === "diyanet") return;` koruması nedeniyle `refreshPrayerWidgetsNow()` **bir daha çağrılmaz**.

**Önerilen düzeltme:**  
`useDailyContent.ts:219` satırındaki `ensureDays(context, [addDaysYmd(today, 14)])` çağrısının `.then(...)` devamında, bağlam hâlâ aktifse (`isActive()`) bir kez `refreshPrayerWidgetsNow()` çağırın (böylece yeni inen ay iOS App Group'a da hemen yazılır).

---

### Yeni Bulgu 3: `syncNotificationsForResolvedCity` geçici ağ hatasından sonra aynı oturumda bir daha tetiklenmiyor

- **Önem:** ORTA
- **Platform:** Android | iOS (ikisi de)
- **Dosya:** `apps/mobile/src/lib/namazNotifications.ts:695-707`
- **Emin olma:** kesin

**Kullanıcı ne yaşar:**  
Yeni bir şehre geçip uygulamayı internetsiz (veya zayıf bağlantıyla) açan kullanıcı, birkaç dakika sonra interneti açıp Ana Sayfa'yı aşağı çekerek yenilese bile bildirimler o oturumda yeni şehre güncellenmez; uygulamayı arka plana atıp tekrar öne getirmesi gerekir.

**Somut senaryo:**  
- **Android & iOS:** Kullanıcı Ankara'dan İstanbul'a gelir; Ana Sayfa `c9541` çözer ve `syncNotificationsForResolvedCity("c9541")` çağrılır.
- Satır 705'te `ensureNotificationsFresh` başlamadan önce `lastCitySyncAttempt = "c9541"` atanır.
- Tam o anda internet kesilir veya günlük ayet API'si hata verir; `ensureNotificationsFreshInner` `catch` bloğunda `SCHED_DAY_KEY`'i yazmadan çıkar (eski Ankara planı kalır).
- Kullanıcı interneti açıp Ana Sayfa'da aşağı çekerek yeniler: `syncNotificationsForResolvedCity("c9541")` tekrar çağrılır ama `lastCitySyncAttempt === "c9541"` olduğu için satır 700'de hemen erken döner.

**Önerilen düzeltme:**  
`lastCitySyncAttempt` kilidini yalnızca işlem sürerken (in-flight) veya kısa bir bekleme süresi (ör. 30–60 sn) için tutun; başarıyla tamamlandığında zaten `SCHED_DAY_KEY` yeni `cityKey` ile yazılacağı için `shouldRescheduleForCity()` doğal olarak `false` döner ve sonsuz döngü oluşmaz.

---

### Yeni Bulgu 4: Arka plan görevi bildirimler kapalı ve widget yokken de her ~12 saatte bir konum ve ağ çağrısı yapıyor

- **Önem:** DÜŞÜK
- **Platform:** Android | iOS (ikisi de)
- **Dosya:** `apps/mobile/src/lib/backgroundRefresh.ts:53-60`
- **Emin olma:** kesin

**Kullanıcı ne yaşar:**  
Hem namaz bildirimlerini hem günlük ayeti kapatmış — hatta ana ekranına hiç widget eklememiş — bir kullanıcının telefonunda uygulama ~12 saatte bir arka planda uyanıp 8 saniyeye kadar GPS denemesi ve vakit sunucusuna ağ isteği yapabilir. Hiç konum izni vermemiş ve şehir seçmemiş bir kullanıcıda bu istek gereksiz yere İstanbul vakitlerini indirir.

**Somut senaryo:**  
- **Android & iOS:** Kullanıcı ilk kurulumda bildirimleri reddetti (`pv = "0", dv = "0"`), konum izni vermedi, şehir seçmedi ve widget eklemedi.
- `registerBackgroundRefresh()` yine de 12 saatlik `namaz-bildirim-tazeleme` görevini kaydeder (`_layout.tsx:363`).
- Görev çalıştığında `pv !== "1" && dv !== "1"` dalına girer (`backgroundRefresh.ts:53`) → `getLocationSilent()` `ISTANBUL_FALLBACK` döndürür → `buildPrayerContext` ve `ensureDays` ağa çıkar → ardından `refreshPrayerWidgetsNow()` Android'de widget bulamadığı için hiçbir şey çizmeden çıkar.

**Önerilen düzeltme:**  
Android'de bu dal çalışmadan önce namaz widget'ı kurulu mu (`getWidgetInfo`) kontrol edin; widget yoksa ağa çıkmayın. iOS'ta widget kurulu olup olmadığı doğrudan bilinemediği için, en azından elle seçili şehir (`diyanetManualCityV1`), önbellekli Diyanet şehri (`diyanetCityV1`) veya kayıtlı son konum (`lastKnownCoords`) yoksa (kullanıcı hiç konum/şehir kurmamışsa) arka planda İstanbul indirmeyin.

---

### Yeni Bulgu 5: Kıble ekranında konum servisi kapalıyken kayıtlı konumla pusula açıldıysa, Ayarlar'dan konum açılınca otomatik yenilenmiyor

- **Önem:** DÜŞÜK
- **Platform:** Android | iOS (ikisi de)
- **Dosya:** `apps/mobile/app/kible.tsx:526-537, 641-643`
- **Emin olma:** kesin

**Kullanıcı ne yaşar:**  
Telefonun konum servisi kapalıyken Kıble'yi açan kullanıcı, daha önce kayıtlı konumu olduğu için pusulayı *"Konum servisi kapalı — son kayıtlı konum gösteriliyor"* notuyla görür (yeşil hizalama kapalıdır). Üst menüden veya Ayarlar'dan konum servisini açıp Kıble ekranına geri döndüğünde ekran kendiliğinden yenilenmez; hâlâ konum servisi kapalı uyarısı ve kilitli hizalamayla kalır, kullanıcının elle "Konumu Yenile"ye basması gerekir.

**Somut senaryo:**  
- `kible.tsx:526-537`: `servicesEnabled === false` ve `quick` varsa `setLocationServicesOff(true)` ve `setStep("compass")` yapılır.
- `kible.tsx:641-643`: `AppState` dinleyicisi yalnızca `stepRef.current === "error"` koşulunda `getLocation()` çağırır; `locationServicesOff` durumunu kontrol etmez.

**Önerilen düzeltme:**  
`locationServicesOff` durumunu bir ref ile de izleyip `AppState` tekrar `"active"` olduğunda `stepRef.current === "error" || locationServicesOffRef.current` ise `getLocation()` çağırın (veya önce `hasServicesEnabledAsync()` `true` döndüyse yenileyin).

---

### Yeni Bulgu 6: `geo:` damgasının diske düz metin koordinat olarak yazılması ve izin uyarı kartı metninin dar kapsamlı kalması

- **Önem:** DÜŞÜK
- **Platform:** Android | iOS (ikisi de)
- **Dosya:** `apps/mobile/src/lib/diyanetPrayer.ts:243`, `apps/mobile/src/lib/namazNotifications.ts:52, 61, 520-525, 680`, `apps/mobile/src/i18n/strings/personal.ts:87, 168`
- **Emin olma:** kesin

**Kullanıcı ne yaşar:**  
1. Yalnız "Günlük Ayet & Dua" bildirimini açmış (namaz bildirimlerini kapatmış) bir kullanıcı telefon ayarlarından bildirimleri kapattığında, uyarı kartında *"Namaz bildirimleri gelmez"* yazar; günlük ayet/dua bildirimlerinin de gelmeyeceği belirtilmez.  
2. `geo:` damgası kullanıcıya görünür bir hata üretmez; ancak `namazNotifications.ts:61`'deki *"geo city keys must stay in memory"* gizlilik ilkesinin aksine 2 ondalıklı koordinat (`geo:51.51,-0.13`) `SCHED_DAY_KEY` ve `PLAN_CACHE_KEY` içinde diske düz metin yazılır (bu koordinat zaten `diyanetCityV1`'de bulunduğu için ek bir sızıntı değildir, ancak tutarsızlık oluşturur).

**Önerilen düzeltme:**  
`personal.ts` içindeki `notifPermCardBody` metnini *"Bildirimler telefon ayarlarından kapalı. Açmadığın sürece bildirimler gelmez."* biçiminde her iki bildirim türünü kapsayacak şekilde genelleyin. İstenirse `geo:` damga parçası da `stampForDays`'te olduğu gibi kısa bir hash ile saklanabilir (mevcut 1.2.5 kayıtlarıyla geçiş zaten sorunsuzdur).

---

## 3. Özellikle Sorulan Risk Noktalarının Özeti

| Kontrol Noktası | Değerlendirme |
|---|---|
| **Sonsuz döngü / tekrar tekrar bildirim kurma (`syncNotificationsForResolvedCity` + `useDailyContent`)** | **Sorun yok.** `syncNotificationsForResolvedCity` hem `shouldRescheduleForCity(savedStamp, cityKey)` hem `lastCitySyncAttempt` ile korunuyor; `SerialQueue` işleri sıraya alıyor. `geo:` konumunda 15 km içi hareketlerde `DIYANET_CITY_KEY` değişmediği için `ensureNotificationsFresh` erken döner, döngü oluşmaz. (Tek sorun, hata durumunda `lastCitySyncAttempt`'in oturum boyu kilitli kalması — Yeni Bulgu 3.) |
| **`AppState` ile kıble sensörlerinin yeniden başlatılması (çift abonelik, sızıntı)** | **Sorun yok.** `useEffect` temizliği `active = false` yapar, tüm zamanlayıcıları (`noDataTimer`, `accuracyTimer`, `dmFallbackTimer`) ve `subsRef` aboneliklerini kaldırır. Havada kalan `watchHeadingAsync` promise'i sonradan çözülürse `if (active)` false olduğu için hemen `sub.remove()` çağırır. |
| **Konum servisi kapalıyken akış** | **Büyük ölçüde sağlam.** Kayıtlı konum yoksa beklemeden `services_off` ekranı açılır ve Ayarlar dönüşünde otomatik yenilenir. Kayıtlı konum varsa pusula uyarı notuyla ve hizalama kapalı açılır; ancak bu durumda konum açılıp dönülünce otomatik yenilenmemesi küçük bir eksikliktir (Yeni Bulgu 5). |
| **İmsak kutusu gece yarısı geçişi** | **Sorun yok.** Yatsıdan sonra 23:55'te İmsak kutusu `nextPrayer.time` (yarının İmsak'ı) gösterir; 00:00 sonrası 30 sn tik `displayedDate !== currentDate` tespit edip `load()` çağırır, `prayerDate` ve `gregorianToday` yeni güne geçer, 6 kutunun tamamı yeni günün vakitlerine oturur. |
| **Arka plan görevinde bildirimler kapalıyken ağ çağrısı** | **Küçük yan etki var** (Yeni Bulgu 4): Widget hiç kurulmamış veya konum/şehir hiç ayarlanmamış olsa bile ~12 saatte bir konum + ağ çağrısı yapılıyor. |
| **Sunucuda günlük tavan sayacının Diyanet'i yanlışlıkla kesmesi** | **Sorun yok.** Sayaç şehir ve gün bazlıdır (`diyanet:daily:${cityId}:${todayYmd}`), tavan 80'dir, Redis hatasında fail-open çalışır ve tarih anahtarı ertesi gün kendiliğinden sıfırlanır. |
| **`vakitService` eksik önbellekte `UpstreamUnavailableError` fırlatılmasının istemciye etkisi** | **Güvenli.** `vakit/route.ts` bunu `503` olarak döner; istemcide `getDiyanetDays` fırlatmadan boş `Map` döner, `prayerDayRepository` 10 dk backoff kurup Aladhan yedeğine geçer (hatta boş `200` dönmesinden daha iyidir çünkü istemcinin 1 saatlik kısmi önbelleğine boş ay yazılmaz). Yalnızca cooldown süresince sunucu `console.error` logunda `status=0` satırı biraz gürültü üretebilir. |
| **`geo:` damgasının eski kayıtlarla uyumu** | **Uyumlu.** Eski `"-"` damgalı kayıtlar `extractCityKeyFromStamp` tarafından `"-"` olarak okunur; `shouldRescheduleForCity` ve `fullSchedStamp` farkı görüp bir kez yeniden planlama yapar ve yeni `geo:` damgasına temiz biçimde geçer. |

---

## 4. iOS Özel Değerlendirmesi

iOS cihaz testi yapılamadığı için tüm iOS yolları tek tek kod üzerinden doğrulandı:

1. **İzin akışı ve `Info.plist` (`app.config.js`, `kible.tsx`, `bildirimler.tsx`):**
   - `expo-location` plugin'inde arka plan izinleri (`locationAlways*`) kapalı, `motionUsagePermission` kaldırılmış; `expo-sensors` `motionPermission` ile `NSMotionUsageDescription`'ı sağlıyor.
   - `kible.tsx` izin reddinde artık `Alert` + `router.back()` çakışması yaratmıyor; ekran içi hata ve `Linking.openSettings()` sonrası `AppState` dönüşü temiz.
   - `bildirimler.tsx` `Notifications.IosAuthorizationStatus.PROVISIONAL` durumunu izinli sayıyor; iOS'ta sessiz/provisional bildirim kullananlara yanlış "izin kapalı" kartı gösterilmez.
2. **Daha Fazla → Değerlendir satırı (`daha-fazla.tsx`, `useStoreReview.ts`, `app.config.js`):**
   - `app.config.js:33` içinde `ios.appStoreUrl: 'https://apps.apple.com/app/id6816732808'` tanımlı olduğundan `StoreReview.storeUrl()` geçerli URL döndürür ve `?action=write-review` ile doğrudan App Store değerlendirme sayfası açılır. Alt metin artık "App Store'da puan ve yorum bırak" / "Leave a rating and review on the App Store".
3. **Kıble sensörleri (`kible.tsx`):**
   - iOS'ta `Location.watchHeadingAsync` + `Accelerometer` (200 ms) + `accuracyTimer` (500 ms) kullanılıyor. `AppState` `"inactive"` (ör. Denetim Merkezi, bildirim çekmecesi) geçişinde temiz kapanıp `"active"` olunca sızıntısız yeniden başlıyor.
   - `modules/exact-alarm/index.ts` iOS'ta güvenli no-op (`native = null`), `hasExactAlarmRescheduleNeeded()` her zaman `false`.
4. **iOS Widget ve Arka Plan (`useDailyContent.ts`, `backgroundRefresh.ts`, `namazWidgetData.ts`):**
   - **Dikkat gerektiren nokta (Yeni Bulgu 2):** `useDailyContent.ts:219` sonraki ayı indiriyor ama indirme bitince `writeIosWidgetPayload()` yeniden çağrılmadığı için ayın 18–25'inde uygulamayı açıp kapatan iOS kullanıcısında yeni ay App Group'a hemen yansımıyor.
   - EN dilinde yurt dışı şehir adları (`cityNameEn`) artık iOS widget'ına da doğru gidiyor.
   - `backgroundRefresh.ts` bildirimler kapalıyken 14 gün sonrasını çekip `writeIosWidgetPayload()` çağırıyor; ancak widget kullanmayan ve konum/şehir kurmamış iOS kullanıcılarında da arka plan uyanışında ağa çıkması (Yeni Bulgu 4) sadeleştirilebilir.

---

## 5. Kontrol Ettim, Sorun Bulmadım

Aşağıdaki senaryo ve bileşenler değişen dosyalar üzerinden tek tek doğrulandı; mantık hatasına rastlanmadı:

1. **`locationCoords.ts` geri uyumluluğu:** Eski `at` alansız `lastKnownCoords` kayıtları `parseSavedCoordsWithAge` tarafından `ageMs: null` ile güvenle okunuyor; `NaN`/`Infinity` koordinatlar eleniyor; `withTimeout` hem başarıda hem fırlatmada zamanlayıcıyı temizliyor.
2. **Kıble yakın-Kâbe ve pusulasız cihaz etkileşimi:** `atKaaba` (< 50 m) ve `nearKaaba` (< 20 km) durumlarında `canAlignQibla` `false` dönüyor, `degreesNorm` `360°` üretmiyor, `isOldLocation` hem ref hem state ile senkron tutuluyor ve konum tazelenince hizalanma yeniden etkinleşiyor.
3. **Kıble `AppState` izin penceresi etkileşimi:** Sistem konum izin penceresi açıldığında `step` `"locating"` olduğu için pencere kapanıp `active` olduğunda `getLocation()` çift tetiklenmiyor; `error` ekranında `permission` durumunda `AppState` dönüşü iOS'ta sistem penceresi açmadığı için döngü oluşmuyor.
4. **Bildirimler ekranı odak ve ön plan güncellemeleri (`bildirimler.tsx`):** `useFocusEffect` ve `AppState` dinleyicisi `cancelled` bayrağıyla korunuyor; `sehir-sec` ekranından dönünce `manualCityLabel` anında güncelleniyor; EN/TR dil değişiminde `runCheck` bağımlılığı `[lang]` ile yeniden çalışıyor.
5. **Android `ExactAlarmModule.kt` ve `WidgetTickReceiver.kt`:** `SharedPreferences` anahtar adları (`exact_alarm_prefs` / `reschedule_needed`) iki sınıfta birebir eşleşiyor; `hasExactAlarmRescheduleNeeded` ve `clearExactAlarmRescheduleNeeded` JS tarafında `try/catch` ve opsiyonel zincirle (`?.`) korunduğu için eski native build'lerde ve iOS'ta güvenli.
6. **Ana Sayfa geri sayımı ve gece yarısı yenilemesi (`homePrayer.ts`, `useDailyContent.ts`, `(tabs)/index.tsx`):** `Math.floor` ile `< 1` ("1 dk'dan az") dalı erişilebilir hâle geldi; `nextPrayerFromInstants` ve `namazWidgetData.ts` aynı yuvarlama kuralını kullanıyor; 30 sn tik gece yarısında `load()`'ı tetikleyip `prayerDate` ve `gregorianToday`'i güncelliyor.
7. **Şehir seçimi ön-ısıtması (`sehir-sec.tsx`):** `createLatestCityPicker` hızlı ardışık şehir seçimlerinde yalnızca son seçimi işliyor; `[today, tomorrow, today+14]` ile sonraki ay da ön-indiriliyor ve ardından `refreshPrayerWidgetsNow()` + `rescheduleNotifications()` çağrılıyor.
8. **İstemci `prayerDayRepository.ts`:** `diyanetRetryAt` 10 dk beklemesi boş dönüşte ve fırlatmada devreye giriyor, kısmi/dolu dönüşte siliniyor; `geo:` bağlamında Diyanet çağrılmıyor; `hydrate()` budama yaparsa küçülmüş hâli yazıyor, boş ay dönüşünde gereksiz `persist()` yapılmıyor.
9. **Sunucu `diyanetVakit.ts`, `sehir/route.ts`, `vakitService.ts`, `diyanetSlot.ts`, `vakit/route.ts`:** `tzOffsetsNear` ±2 saat yaz/kış saati penceresini her iki yönde (ileri/geri) kapsıyor ve `offsetsCache` ile istek başına tek kez hesaplıyor; `vakitService` eşzamanlı istekleri `inflight` haritasında birleştiriyor; `diyanetSlot` kilit bırakma (`del`) ve günlük sayaç sınırlarını doğru uyguluyor.
