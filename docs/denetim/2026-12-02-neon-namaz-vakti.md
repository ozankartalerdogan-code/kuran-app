# Namaz Vakitleri, Ayarlar, Bildirimler ve Widget Denetim Raporu

**Denetçi:** Neon (Kıdemli Kod Denetçisi — Salt-Okuma İnceleme)
**Tarih:** 2026-12-02
**Kapsam:** Mobil (`apps/mobile`) Android + iOS vakit hesabı, saat dilimi, önbellek/çevrimdışı, bildirim planlama & kurtarma, şehir seçimi, Android & iOS Swift widget, sunucu (`apps/web`) Diyanet API hattı.

---

## Yayından Önce Mutlaka Düzeltilmesi Gerekenler (5 Satırlık Özet)

1. **GPS gecikince/kesilince Ana Sayfa'nın İstanbul'a düşmesi (`YÜKSEK`):** Otomatik konumda GPS yanıt vermezse son bilinen kayıtlı konum yerine sessizce İstanbul yükleniyor ve bu durum widget/bildirim şehir önbelleğini de İstanbul (veya "şehir yok") ile ezebiliyor.
2. **Ay geçişinde iOS ve Android widget'larının boşalması (`YÜKSEK`):** Bildirimler kapalıysa (veya uygulama ayın son 6 gününde açılmadıysa) yeni ay hiç indirilmediği için ayın 1'inde her iki platformda da widget'lar boş kalıyor.
3. **Sistemden kapatılan bildirim izninin uygulamada "Açık" görünmesi (`YÜKSEK`):** Kullanıcı telefon ayarlarından bildirimleri kapattığında uygulama içi Bildirimler ekranı hâlâ yeşil/açık ve "planlandı" gösteriyor; hiçbir uyarı vermiyor.
4. **Seyahat / şehir değişiminde bildirimlerin eski şehirde kalması ve Android exact-alarm izni geri alınınca bildirimlerin silinmesi (`ORTA`):** Otomatik konumda şehir değiştiğinde aynı oturumda bildirimler yeniden kurulmuyor; Android 12+ cihazlarda tam-zamanlı alarm izni geri alınınca iptal edilen bildirimler uygulama açılana dek geri yüklenmiyor.
5. **Yaz saati geçişinde sunucu CDN 404 önbelleği ve Diyanet 10 dk bekleme kodunun çalışmaması (`ORTA`):** Yaz saati geçiş dakikasında tek bir saat-kaymalı istek aynı bölgedeki kullanıcıları 7 gün Diyanet'ten koparabilir; ayrıca istemcideki 10 dakikalık Diyanet geri-çekilme (backoff) koruması hiç devreye girmiyor.

---

## Bulgular

### 1. GPS geciktiğinde veya alınamadığında Ana Sayfa son konumu unutup İstanbul vakitlerini gösteriyor (ve önbelleği bozabiliyor)

- **Önem:** YÜKSEK
- **Platform:** Android | iOS (ikisi de)
- **Emin olma:** kesin
- **Dosya:satır:** `apps/mobile/src/lib/prayerContextDeps.ts:61-75`, `apps/mobile/src/hooks/useDailyContent.ts:259-265, 400-405`

**Kullanıcı ne yaşar:**
Ankara'da veya Berlin'de yaşayan ve "Otomatik — konumumu kullan" modunda olan bir kullanıcı, kapalı alanda ya da internetin/GPS'in zayıf olduğu bir anda uygulamayı açtığında önce "Namaz vakitleri yüklenemedi" yazısını görür, hemen ardından ekran kendi şehri yerine **İstanbul'un namaz vakitlerine** döner. Daha kötüsü, bu tek seferlik GPS gecikmesi Ankara'daki kullanıcının widget'ını ve bildirimlerini de İstanbul'a çevirebilir.

**Somut senaryo:**
- **Android & iOS, Otomatik (GPS) mod, Ankara veya Berlin:** Kullanıcı 10 dakikadan uzun süredir GPS kullanmadıysa `getLastKnownPositionAsync({ maxAge: 10 * 60 * 1000 })` boş (`null`) döner.
- `getHomeLocation()` canlı GPS için 15 saniye bekler, ancak `useDailyContent.ts:259-265`'teki güvenlik zamanlayıcısı 12. saniyede dolup `prayerLoading`'i kapatır (kullanıcı 3 saniye boyunca "yüklenemedi" görür).
- 15. saniyede GPS zaman aşımına uğrarsa `getHomeLocation()` — bildirimlerdeki `getLocationSilent()`'in aksine — depodaki `lastKnownCoords` kaydına bakmaz ve doğrudan `ISTANBUL_FALLBACK` döndürür.
- `buildPrayerContext()` bu İstanbul koordinatıyla `resolveDiyanetCity()` çağırır:
  - Ankara'daki kullanıcıda (`offMin = +180`) sunucu İstanbul'u döndürür ve `DIYANET_CITY_KEY` önbelleği İstanbul ile ezilir (widget ve sonraki bildirim planlaması da İstanbul'a kayar).
  - Berlin'deki kullanıcıda (`offMin = +60/+120`) İstanbul koordinatında bu saat diliminde şehir olmadığı için sunucu `404 no_city` döner ve istemci 7 günlüğüne "şehir yok" yazar; ardından Aladhan İstanbul koordinatıyla Berlin saat diliminde yanlış vakit üretip widget yedeğini ezer.
- Ayrıca `getHomeLocation()` başarılı GPS konumunu `rememberCoords()` ile kaydetmediği için, bildirim ekranına hiç girmemiş kullanıcılarda arka plan bildirim yenilemesi (`getLocationSilent`) de son konumu bulamayıp İstanbul'a düşer.

**Teknik ayrıntı:**
`getLocationSilent()` (`prayerContextDeps.ts:40-57`) `savedCoordsOrIstanbul()` ve `rememberCoords(c)` kullanırken, `getHomeLocation()` (`prayerContextDeps.ts:61-75`) ikisini de kullanmıyor.

**Önerilen düzeltme:**
`getHomeLocation()` başarılı her konumda `rememberCoords()` çağırmalı; canlı GPS başarısız/zaman aşımı olduğunda veya izin yoksa `ISTANBUL_FALLBACK` yerine önce `savedCoordsOrIstanbul()` (kayıtlı son konum) kullanılmalı. Güvenlik zamanlayıcısı GPS zaman aşımından kısa olmamalı (ör. GPS 8–10 sn, güvenlik zamanlayıcısı 12 sn).

---

### 2. Bildirimler kapalıysa (veya ayın son 6 gününde uygulama açılmadıysa) ay geçişinde hem iOS hem Android widget'ları boşalıyor

- **Önem:** YÜKSEK
- **Platform:** iOS (özellikle ağır — 16 günlük çevrimdışı hedefi çalışmıyor) | Android
- **Emin olma:** kesin
- **Dosya:satır:** `apps/mobile/src/hooks/useDailyContent.ts:188`, `apps/mobile/src/widgets/iosWidget.ts:13-14, 120-132`, `apps/mobile/src/lib/backgroundRefresh.ts:38-52`, `apps/mobile/src/widgets/widgetRefresh.ts:71-94, 102-112`

**Kullanıcı ne yaşar:**
Namaz bildirimlerini kullanmayan (veya örneğin ayın 20'sinde uygulamayı açıp 10 gün boyunca yalnızca ana ekran/kilit ekranı widget'ına bakan) bir kullanıcı, ayın 1'i sabahı uyandığında widget'ta vakitler yerine **"Vakitler için uygulamayı açın"** boş ekranıyla karşılaşır.

**Somut senaryo:**
- **iOS (Kilit/Ana Ekran Widget'ı):** `iosWidget.ts`, uygulama açılmasa bile 14 gün çalışabilmesi için App Group'a 16 günlük (`[-1 .. +14]`) veri yazmayı hedefler. Ancak Ana Sayfa (`useDailyContent.ts:188`) depodan yalnızca `[bugün, yarın]` ister. Ayın 20'sinde açıldığında yalnızca içinde bulunulan ay (ör. Mayıs) indirilir; Haziran hiç indirilmez.
- Bildirimler kapalıysa `backgroundRefresh.ts` içindeki `ensureNotificationsFresh({ interactive: false })` en başta erken döner ve ağdan yeni ay çekmez. Ardından çağrılan `refreshPrayerWidgetsNow()` -> `writeIosWidgetPayload()` -> `readPrayerWidgetSource()` yalnızca yerel önbelleği (`readCachedDays`) okur.
- **Android (`NamazSerit` / `NamazOdak`):** `emir-widget-tazeleme` arka plan görevi ve `widgetTaskHandler` da yalnızca `readCachedDays` okur; yeni ay çekmez. Bildirimler kapalıyken ay sonunu uygulama açmadan geçiren kullanıcıda 1'inde widget boşalır.
- Bildirimler açık olsa bile, uygulama 24 Mayıs'ta son kez açılıp arka plan görevi OS tarafından (pil/Doze/iOS BGTask kısıtı) çalıştırılmazsa iOS widget'ı 14 gün yerine 7 günde biter.

**Teknik ayrıntı:**
`prayerDayRepository.ensureDays()` ay bazlı indirme yaptığı için, Ana Sayfa veya şehir seçimi ayın son 14 gününde bir sonraki aydan tek bir tarih (ör. `addDaysYmd(today, 14)`) daha istemediği sürece ertesi ay önbelleğe hiç girmiyor; arka plan yenileme görevi de bildirimler kapalıyken depoyu tazelemiyor.

**Önerilen düzeltme:**
Ana Sayfa (`useDailyContent`) ve şehir seçimi (`sehir-sec`) ön-ısıtmasında (veya widget yenilemesinde), bugünden 14 gün sonrası bir sonraki aya taşıyorsa o ay da arka planda `ensureMonth` ile önceden indirilmeli; ayrıca `backgroundRefresh.ts` bildirimler kapalı olsa bile seçili/önbellekli şehir için mevcut ve sonraki ayın önbellekte olmasını sağlamalı.

---

### 3. Telefon ayarlarından kapatılan bildirim izni, uygulama içi "Bildirimler" ekranında hâlâ "Açık" görünüyor

- **Önem:** YÜKSEK
- **Platform:** Android | iOS (ikisi de)
- **Emin olma:** kesin
- **Dosya:satır:** `apps/mobile/app/bildirimler.tsx:107-123, 205-250`

**Kullanıcı ne yaşar:**
Kullanıcı daha önce uygulama içinden namaz bildirimlerini açmış, sonra telefonun sistem ayarlarından uygulamanın bildirimlerini kapatmıştır. Uygulamadaki "Bildirimler" ekranına girdiğinde anahtarların hâlâ **açık (yeşil)** olduğunu ve altında *"bildirim planlandı"* yazdığını görür; bildirimlerin aslında telefon tarafından engellendiğine dair hiçbir uyarı yoktur.

**Somut senaryo:**
- **iOS & Android:** `bildirimler.tsx` açılışta ve `AppState === "active"` olduğunda yalnızca yerel depodaki `NOTIF_KEY` ve `DAILY_VERSE_KEY` değerlerini okur; `Notifications.getPermissionsAsync()` ile gerçek sistem izin durumunu hiç sorgulamaz.
- Kullanıcı sistem ayarlarından izni geri aldığında, uygulama içi anahtarı kapatıp tekrar açmadıkça `ensurePermission()` çağrılmaz ve kullanıcı sessizce bildirimsiz kalır.

**Teknik ayrıntı:**
`bildirimler.tsx:93-102`'deki `AppState` dinleyicisi `needsExactAlarmPermission()` ve `checkLocationFallback()` kontrollerini yapıyor, ancak `Notifications.getPermissionsAsync()` kontrolü eksik.

**Önerilen düzeltme:**
`bildirimler.tsx` açılışta ve uygulama öne geldiğinde `Notifications.getPermissionsAsync()` sonucunu kontrol etmeli; kayıtlı tercih açık olduğu hâlde sistem izni kapalıysa kullanıcıya net bir uyarı kartı ve "Ayarları Aç" (`Linking.openSettings()`) düğmesi göstermeli.

---

### 4. Seyahat / otomatik şehir değişiminde bildirimler eski şehirde kalıyor; Diyanet dışı (`geo:`) konumlarda çevrimdışı önbellek hiç tutulmuyor

- **Önem:** ORTA
- **Platform:** Android | iOS (ikisi de)
- **Emin olma:** kesin
- **Dosya:satır:** `apps/mobile/src/lib/namazNotifications.ts:51-59, 478-492, 660-680`, `apps/mobile/src/lib/prayerDayRepository.ts:127, 142`

**Kullanıcı ne yaşar:**
1. **Şehirler arası seyahat (Diyanet şehri):** Otomatik konumda Ankara'dan İstanbul'a giden kullanıcı uygulamayı açtığında Ana Sayfa'da İstanbul vakitlerini görür ve her şeyin güncellendiğini düşünür; ama uygulamayı kapatıp çıkarsa namaz bildirimleri bir sonraki açılışa (veya ~12 saatlik arka plan görevine) kadar **Ankara saatinde** çalmaya devam eder.
2. **Diyanet şehri olmayan yurt dışı/kırsal bölge (`geo:`):** Aynı saat dilimi içinde başka bir yere gidildiğinde bildirimler ertesi güne kadar eski konumda kalır. Ayrıca bu kullanıcılar internet yokken uygulamayı açtıklarında Ana Sayfa'da hiçbir vakit göremez ("Namaz vakitleri yüklenemedi"), oysa widget yedeği diskte 16 gün tutabilmektedir.

**Somut senaryo:**
- **Senaryo A (Ankara → İstanbul, aynı gün, aynı saat dilimi):** Uygulama açılışında `_layout.tsx:360` hemen `ensureNotificationsFresh()` çağırır. Bu anda `DIYANET_CITY_KEY` hâlâ Ankara (`c9206`) olduğu için `savedStamp === stamp` eşleşir ve `coldStart` dalı Ankara'nın önbellekli bildirim planını geri yükler. Saniyeler sonra Ana Sayfa GPS ile İstanbul'u (`c9541`) bulup `DIYANET_CITY_KEY`'i günceller, ancak `useDailyContent` bildirimleri yeniden tetiklemez; `namazNotifications`'taki depo aboneliği de yalnızca `upgradedToDiyanet && event.cityKey === activeCityKey` koşulunda tetiklendiği için yeni şehri görmez.
- **Senaryo B (`geo:` kullanıcı):** `prayerCityStampPart()` bu konumlar için sabit `"-"` döndürür. Aynı gün ve aynı saat diliminde konum değişse bile damga değişmez, `coldStart` eski planı geri yükler. Ayrıca `prayerDayRepository.ts:142` `geo:` kayıtlarını diske hiç yazmadığı için her soğuk açılışta canlı Aladhan isteği gerekir.
- **Bilinen kısıt değerlendirmesi (uygulama açılmadan seyahat):** Uygulama hiç açılmazsa arka plan görevi yalnızca "uygulama kullanılırken" konum iznine sahip olduğu için yeni GPS alamaz ve eski şehirde kalır (bilinen mimari kısıt). Ancak yukarıdaki Senaryo A'da kullanıcı uygulamayı **açmış ve öne getirmiş** olmasına rağmen bildirimlerin güncellenmemesi gerçek bir senkronizasyon hatasıdır.

**Önerilen düzeltme:**
Ana Sayfa (`useDailyContent`) otomatik konum çözümünde önceki şehir/konumdan farklı bir `cityKey` (veya belirgin mesafe farkı) tespit ettiğinde `ensureNotificationsFresh()` (veya `geo:` değişiminde `rescheduleNotifications()`) çağırmalı. `geo:` kullanıcıları için de koordinat içermeyen bir önbellek (ör. widget fallback'ine benzer anonimleştirilmiş son konum kaydı) çevrimdışı Ana Sayfa okuması için değerlendirilebilir.

---

### 5. Android 12–14+ cihazlarda "Alarmlar ve hatırlatıcılar" izni geri alınırsa namaz bildirimleri sessizce siliniyor

- **Önem:** ORTA
- **Platform:** Android (12 / API 31 ve üzeri) — iOS etkilenmez
- **Emin olma:** kesin
- **Dosya:satır:** `apps/mobile/modules/exact-alarm/android/src/main/java/expo/modules/exactalarm/WidgetTickReceiver.kt:13-36`, `apps/mobile/modules/exact-alarm/android/src/main/AndroidManifest.xml:3-10`

**Kullanıcı ne yaşar:**
Android 12/13/14+ kullanan biri telefon ayarlarından Kuran Yolu'nun "Alarmlar ve hatırlatıcılar" iznini kapatırsa (veya sistem pil optimizasyonu bu izni geri alırsa), önceden kurulmuş tüm namaz bildirimleri Android tarafından silinir. Kullanıcı uygulamayı tekrar açana kadar (veya ~12 saatlik arka plan görevi çalışana kadar) **hiçbir namaz bildirimi gelmez**.

**Somut senaryo:**
- Android, `SCHEDULE_EXACT_ALARM` izni geri alındığında uygulamanın `AlarmManager` üzerindeki tüm tam-zamanlı alarmlarını iptal eder ve `ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED` yayınını gönderir.
- `WidgetTickReceiver` bu yayını yakalıyor, fakat yalnızca `NamazSerit` ve `NamazOdak` widget'larına güncelleme yayını gönderiyor; `ensureNotificationsFresh` veya bildirim kurtarma akışını tetiklemiyor.
- Uygulama içi uyarı metni (*"İzin vermesen de bildirimler gelmeye devam eder"*) kullanıcının izni sonradan kapatması hâlinde uygulama tekrar açılana kadar geçersiz kalıyor.

**Önerilen düzeltme:**
`ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED` alındığında yalnızca widget değil, arka plan bildirim yenilemesi (ör. tek seferlik WorkManager işi) de tetiklenmeli ki iptal edilen alarmlar hemen ertelenebilir (`inexact`) veya tam zamanlı (`exact`) olarak yeniden kurulsun.

---

### 6. İstemcideki 10 dakikalık Diyanet hata beklemesi (backoff) hiç çalışmıyor; kesintide sunucu gereksiz zorlanıyor

- **Önem:** ORTA
- **Platform:** Android | iOS (ikisi de)
- **Emin olma:** kesin
- **Dosya:satır:** `apps/mobile/src/lib/prayerDayRepository.ts:175-195, 204-215`, `apps/mobile/src/lib/prayerDayRepositoryAdapters.ts:41-51`, `apps/mobile/src/lib/diyanetPrayer.ts:483-586`

**Kullanıcı ne yaşar:**
Diyanet sunucusunda geçici bir kesinti (503 / zaman aşımı) yaşandığında, uygulama Aladhan yedeğiyle vakitleri göstermeye devam etse bile her ekran/bildirim yenilemesinde sunucuya tekrar tekrar 8 saniyelik zaman aşımına uğrayan istekler atarak gecikmeye ve pil/veri tüketimine yol açar.

**Somut senaryo:**
- `getDiyanetDays()` sözleşmesi gereği asla hata fırlatmaz; 503 veya ağ hatasında boş `Map` döner.
- `fetchDiyanetMonthInputs()` bunu doğrudan `[]` olarak döndürür.
- `prayerDayRepository.ts:183-188`'de `diyanetRetryAt` (10 dk bekleme) yalnızca `catch` bloğunda ayarlanıyor ve normal dönüşte `diyanetRetryAt.delete(key)` yapılıyor. Dolayısıyla 10 dakikalık geri çekilme koruması üretimde **hiç çalışmıyor**.
- Ek olarak Diyanet şehri olmayan (`geo:`) kullanıcılarda `dates.every(d => source === "diyanet")` her zaman `false` olduğundan, her `ensureDays` çağrısı boş dizi döndürdükten sonra `await persist()` çalıştırarak tüm `prayerDayRepoV1` JSON'unu gereksiz yere diske yeniden yazar.

**Önerilen düzeltme:**
`context.diyanetCity` boşsa `ensureMonth` Diyanet adımını hiç çağırmamalı. `context.diyanetCity` varken Diyanet isteği boş veya eksik dönerse (veya adaptör HTTP 5xx/ağ hatasını fırlatırsa) `diyanetRetryAt` 10 dakikalık bekleme süresini gerçekten devreye almalı; ayrıca `days` boşsa ve önbellek değişmediyse `persist()` atlanmalı.

---

### 7. Sunucu: Yaz saati geçiş anında `/api/vakit/sehir` CDN 404 önbelleği kullanıcıları 7 gün Diyanet'ten koparabilir; eksik ayda kota koruması zayıf

- **Önem:** ORTA
- **Platform:** Sunucu (Android | iOS etkilenir)
- **Emin olma:** kesin
- **Dosya:satır:** `apps/web/src/app/api/vakit/sehir/route.ts:19-21, 51-68`, `apps/mobile/src/lib/diyanetPrayer.ts:60, 355-364`, `apps/web/src/lib/vakitService.ts:226-237`, `apps/web/src/lib/diyanetSlot.ts:14-27`

**Kullanıcı ne yaşar:**
Avrupa veya ABD yaz/kış saati geçiş gecesinde (Mart/Ekim sonu) saati 1 dakika önde olan tek bir telefonun isteği yüzünden, o bölgedeki kullanıcılar 1 saat boyunca sunucudan "şehir bulunamadı" cevabı alabilir ve uygulamaları **7 gün boyunca** Diyanet yerine yaklaşık Aladhan vakitlerine düşebilir. Ayrıca Diyanet'in henüz tam yayınlamadığı bir gelecek ay istendiğinde sunucu kotası gereksiz harcanabilir.

**Somut senaryo:**
- **Senaryo A (Yaz saati + CDN 404):** Berlin'de 01:59:30'da saati 1 dk ileri bir cihaz yeni ofsetle `/api/vakit/sehir?lat=52.52&lon=13.41&off=120` ister. Sunucu saati henüz 01:59:30 olduğu için `offsetOf("Europe/Berlin") = 60 !== 120` çıkar ve `404 { error: "no_city" }` yanıtını `Cache-Control: public, s-maxage=3600` ile döner. Sonraki 1 saat boyunca aynı 2 ondalıklı koordinattaki tüm Berlin kullanıcıları CDN'den `404 no_city` alır ve istemci bunu `NO_CITY_TTL_MS = 7 gün` boyunca saklar.
- **Senaryo B (Eksik ay & Diyanet kotası):** `vakit/route.ts:107` bugünden 2 ay sonrasına (`current + 2`) kadar isteğe izin verir. Diyanet o ay için eksik gün veya boş dizi dönerse `isCompleteCache` `false` kalır; `vakitService.ts:228, 235` `staleRetryAfter` (5 dk bekleme) kuralını yalnızca `isCompleteCache === true` iken uygular. `diyanetSlot.ts` ise şehir başına günlük 100 istek sınırı yerine yalnız 15 sn kilit + global 30/dk hız sınırı tuttuğu için, eksik ayda birden fazla CDN noktasından gelen istekler aynı şehrin günlük kotasını tüketebilir.

**Önerilen düzeltme:**
1. `/api/vakit/sehir` `404 no_city` yanıtında `s-maxage` süresi çok kısa tutulmalı (veya `off` filtresi yaz saati geçiş ±1 saat aralığında her iki ofseti kabul etmeli).
2. `vakitService.ts` eksik/boş upstream yanıtında da `staleRetryAfter` beklemesi uygulamalı ve `diyanetSlot.ts` (Redis) şehir başına günlük istek sayacını (ör. günde 80 emniyet tavanı) izlemeli.

---

### 8. Yatsıdan sonra Ana Sayfa'da geri sayım ile kutucuktaki İmsak saati uyuşmuyor; gece yarısında Miladi tarih donuk kalıyor

- **Önem:** ORTA
- **Platform:** Android | iOS (ikisi de)
- **Emin olma:** kesin
- **Dosya:satır:** `apps/mobile/src/hooks/useDailyContent.ts:191-193, 478-484`, `apps/mobile/app/(tabs)/index.tsx:114-118, 377-398`

**Kullanıcı ne yaşar:**
1. Yatsı namazından sonra (ör. 22:00'de) Ana Sayfa'daki geri sayım yarının İmsak vaktine sayarken, seçili görünen "İmsak" kutucuğunda **bugünün (geçmiş) İmsak saati** yazar. Normal günlerde 1–2 dk, yaz/kış saati geçiş gecesinde ise **1 saat** çelişki oluşur (widget'lar doğru şekilde yarının vakitlerine geçer).
2. Uygulama gece yarısını arka planda geçirdikten sonra sabah tekrar açıldığında Hicri tarih ve namaz vakitleri yeni güne güncellenir ama üstteki **Miladi tarih dünün tarihinde donuk kalır**.

**Somut senaryo:**
- **İmsak tutarsızlığı:** `useDailyContent.ts:191` her zaman `today` kaydının 6 vaktini ekrana basarken, `nextPrayerFromInstants()` yatsıdan sonra yarının `Fajr` anını seçer. `(tabs)/index.tsx:378` `nextPrayer.key === "Fajr"` olduğu için bugünün İmsak kutucuğunu vurgular.
- **Miladi tarih donması:** `(tabs)/index.tsx:114-118`'de `gregorianToday` `useMemo(..., [hs])` ile hesaplanır; `hs` yalnızca dil değiştiğinde yenilendiği için uygulama gün değiştirdiğinde Miladi tarih güncellenmez.

**Önerilen düzeltme:**
Yatsıdan sonra Ana Sayfa ya widget ile tutarlı biçimde yarının vakitlerine geçmeli ya da en azından vurgulanan İmsak kutucuğunda `nextPrayer.time` (yarının İmsak saati) gösterilmeli. `gregorianToday` ise `useDailyContent`'ten dönen aktif gün tarihine (veya `hijriDate`/gün tikine) bağlanarak gece yarısı geçişinde güncellenmeli.

---

### 9. İngilizce arayüzde hem iOS hem Android widget'ları yurt dışı şehir adlarını Türkçe gösteriyor

- **Önem:** DÜŞÜK
- **Platform:** Android | iOS (ikisi de)
- **Emin olma:** kesin
- **Dosya:satır:** `apps/mobile/src/widgets/namazWidgetData.ts:135`

**Kullanıcı ne yaşar:**
Uygulamayı İngilizce kullanan bir kullanıcı Mekke, Londra, Kahire, Münih veya Viyana seçtiğinde Ana Sayfa'da "Makkah / London / Cairo / Munich / Vienna" görürken, telefon ana ekranındaki widget'ta **"Mekke / Londra / Kahire / Munchen / Viyana"** yazar.

**Somut senaryo:**
`namazWidgetData.ts:135` şehir adını doğrudan `titleCaseTr(city.name, isTurkeyCountry(city.country))` ile üretir; `lang === "en"` olduğunda `cityNameEn(city.id)` tablosuna bakmaz (Ana Sayfa ve Şehir Seç ekranı bu tabloyu kullanır).

**Önerilen düzeltme:**
`readPrayerWidgetSource()` içinde `lang === "en" && !isTurkeyCountry(city.country)` iken önce `cityNameEn(city.id)` denenmeli, yoksa `titleCaseTr` kullanılmalı.

---

### 10. Ana Sayfa ile widget geri sayımı arasında 1 dakika fark var ve elle seçili şehirde Bildirimler alt metni yanıltıcı

- **Önem:** DÜŞÜK
- **Platform:** Android | iOS (ikisi de)
- **Emin olma:** kesin
- **Dosya:satır:** `apps/mobile/src/lib/homePrayer.ts:32`, `apps/mobile/app/(tabs)/index.tsx:49-50`, `apps/mobile/src/widgets/namazWidgetData.ts:24`, `apps/mobile/targets/namaz-widget/NamazPayload.swift:362`, `apps/mobile/app/bildirimler.tsx:209-213`

**Kullanıcı ne yaşar:**
1. Ramazan'da iftara 40 saniye kala widget "şimdi" gösterirken Ana Sayfa "1 dk kaldı" gösterir; ayrıca gün boyu Ana Sayfa her zaman widget'tan 1 dakika fazla gösterir ve "1 dk'dan az" metni hiçbir zaman görünmez.
2. Kullanıcı elle farklı bir şehir (ör. Berlin) seçmiş olsa bile Bildirimler ekranında *"Bulunduğun konum için bildirim planlandı"* yazar; kullanıcı seçtiği şehrin bildirimlerde kullanılmadığını sanabilir.

**Teknik ayrıntı:**
- `homePrayer.ts:32` `Math.ceil((atMs - nowMs) / 60_000)` kullanır (`atMs > nowMs` olduğundan sonuç her zaman `>= 1`'dir; `(tabs)/index.tsx:50`'deki `min < 1` dalı ölü koddur). Android ve iOS widget'ları ise `Math.floor` kullanır.
- `bildirimler.tsx:34` elle seçili şehirde `usingFallback = false` döndürür, ancak UI'da yalnızca iki metin vardır (`prayerSubFallback` vs `prayerSubLoc`).

**Önerilen düzeltme:**
Ana Sayfa geri sayımı widget'larla aynı yuvarlama (`Math.floor` + `< 1` iken "1 dk'dan az" / "şimdi") kuralına çekilmeli; Bildirimler ekranında elle seçili şehir varsa alt satırda o şehrin adı gösterilmeli.

---

## Kontrol Ettim, Sorun Bulmadım

Aşağıdaki senaryo ve bileşenler tek tek kod üzerinden doğrulandı ve gerçek bir mantık hatasına rastlanmadı:

- **Saat dilimi mutlak an dönüşümü (`prayerInstant.ts`):** `zonedWallTimeToEpoch`, `instantsFromWallTimes` ve `instantsFromDiyanetIso` fonksiyonları cihaz diliminden bağımsız mutlak epoch ms üretiyor; gece yarısını geçen yatsı vakitleri (Isha <= Maghrib) ertesi güne doğru taşınıyor; yaz/kış saati geçişlerinde var olmayan saat ileri kaydırılıyor, iki kez yaşanan saatte ilk an seçiliyor.
- **Uzak saat dilimi bildirim taşıması (`futureCarry`):** Cihaz saat dilimi ≠ seçili şehir saat dilimi olduğunda önceki şehir gününden hâlâ gelecekte olan vakitler (`carry`) plana ekleniyor ve `notificationRecovery.ts` doğrulamasıyla tutarlı çalışıyor.
- **iOS 64 bildirim sınırı:** `SCHEDULE_DAYS = 7` ile en fazla `42` (namaz) + `6` (carry) + `14` (günlük ayet/dua) = **62** bildirim planlanıyor (`<= 64` sınırı güvenli).
- **iOS Time-Sensitive ve App Group yapılandırması:** `app.config.js`'de `com.apple.developer.usernotifications.time-sensitive: true` ve `group.com.kuranapp.mobile` hem ana uygulama hem `targets/namaz-widget/expo-target.config.js` içinde eşleşiyor; `interruptionLevel: "timeSensitive"` yalnızca namaz vakti bildirimlerine uygulanıyor ve kurtarma planında korunuyor.
- **iOS Swift widget (`NamazWidget.swift`, `NamazPayload.swift`, `NamazViews.swift`):** 180 dakikalık timeline + `.atEnd` politikası WidgetKit bütçesi içinde (günde ~8 yenileme); boş/süresi dolmuş veride `.never` kullanılarak bütçe israfı önleniyor; `approximate == true` iken `TimeZone.autoupdatingCurrent.identifier` ve 14 gün bayatlık sınırı doğru kontrol ediliyor; `"(~)"` etiketi Small, Medium ve Rectangular görünümlerinde yer alıyor.
- **Çift bildirim & yarış koşulları (`SerialQueue`):** `namazNotifications.ts` içindeki tüm aç/kapa, şehir değişimi, dil değişimi ve `AppState` yenilemeleri tek `SerialQueue` üzerinden sırayla çalışıyor; kısmi planlama hatasında `cancelAllScheduledNotificationsAsync` + son başarılı planın geri yüklenmesi (`rollback`) mevcut; tek bir bildirim türünü kapatınca yalnızca o tür iptal edilip diğeri korunuyor.
- **Bildirime dokunma yönlendirmesi (`notificationTarget.ts`, `_layout.tsx`):** Cold start ve warm start dahil `useLastNotificationResponse()` + `PendingNavigation` ile onboarding geçişinde bile hedef kaybolmadan ilgili ayete veya `/namaz` ekranına gidiliyor.
- **Android bildirim kanalları ve eski anahtar göçü:** `namaz-vakitleri` (HIGH) ve `gunun-ayeti-v2` (DEFAULT, eski `gunun-ayeti` kanalının sessizleştirme/önem tercihini koruyarak taşır) ayrımı doğru; `namazNotifPlanCacheV1` -> `V2` geri yükleme göçü güvenli.
- **Şehir arama ve seçim yarışı (`sehir-sec.tsx`, `cityNamesEn.ts`, `diyanetSearch.ts`):** TR/EN arama, aksan/Türkçe karakter normalizasyonu, takma ad (alias) eşleştirmesi ve hızlı ardışık dokunmalarda `createLatestCityPicker` sıralı yazımı sağlam.
- **Sunucu güvenliği ve ay aralığı (`apps/web/src/app/api/vakit/*`, `diyanetClient.ts`, `vakitStore.ts`):** Kimlik bilgileri (`DIYANET_API_USER`/`PASS`) ve upstream yanıt gövdeleri loglanmıyor/sızdırılmıyor; SQL sorguları parametreli; ay aralığı `[current-1, current+2]` olduğu için UTC vs Türkiye gün sınırı kayması sorun yaratmıyor; `diyanetClient` devre kesici (60 sn cooldown), kuyruk sınırı ve 401 token yenileme akışı düzgün çalışıyor.
- **Bilinçli tasarım sınırları (bulgu yazılmadı):** Vakit başına ayrı aç/kapa veya "X dk önce" ayarı bulunmuyor (tüm vakitler için sabit +2 dk sonrası); hesap yöntemi elle seçilmiyor (Diyanet + otomatik `prayerMethod.ts` yedeği); 44–60° enlemdeki Aladhan 6–10 dk sapması ve Android force-stop kurtarması için soğuk açılışta yeniden planlama bilinçli davranışlar olarak değerlendirildi.
