# Kıble ve Konum Kapsamlı Kod Denetimi (Neon)

**Tarih:** 2026-12-02  
**Kapsam:** Kıble pusulası (`kible.tsx`, `qiblaMath.ts`, `qiblaLocation.ts`, `qiblaScreenRotation.ts`, `qiblaWarnings.ts`, `geomagnetism.ts`, `kible.ts`), izin/yapılandırma (`app.config.js`, `languages/*.json`) ve konum kullanan tüm diğer akışlar (`prayerContextDeps.ts`, `namazNotifications.ts`, `bildirimler.tsx`, `useDailyContent.ts`).  
**Yöntem:** Salt-okuma kaynak kod ve test incelemesi (kabuk/test çalıştırılmadan).

---

## Yönetici Özeti

Kıble matematiği (büyük daire yönü, mesafe, NOAA WMM2025 manyetik sapma), açı sarması (`0°/360°` geçişi), Android ekran dönüş telafisi, uyarı makinesi ve bileşen kapanış temizliği genel olarak **sağlam ve özenli** kurulmuş. **KRİTİK** veya **YÜKSEK** düzeyde bir yön hatası ya da çökme bulunmadı.

Buna karşılık günlük kullanımda kullanıcıyı şaşırtabilecek veya pil/doğruluk kaybına yol açabilecek **6 ORTA** ve **3 DÜŞÜK** bulgu tespit edildi.

| Önem | Adet | Özet |
|---|---:|---|
| KRİTİK | 0 | — |
| YÜKSEK | 0 | — |
| ORTA | 6 | Mekke yakınında yaklaşık konum hatası; pusulasız cihazda ibrenin 0°'de kalması; arka planda durmayan sensörler; konum servisi kapalı/Ayarlar dönüşünde yenileme eksikliği; eski konumda yaş sınırı olmadan yeşil hizalama; Ana Sayfa ve ilk kurulumda GPS gecikince İstanbul'a düşme |
| DÜŞÜK | 3 | 359,5°+ açıda "360°" gösterimi; `Promise.race` zamanlayıcı temizliği; iOS plugin anahtarı ve iOS 18+ ayar yolu metni |

---

## Bulgular

### 1. Mekke ve Kâbe yakınında yaklaşık konum kıbleyi ciddi biçimde yanlış gösterebilir

- **Önem:** ORTA
- **Platform:** Android | iOS (ikisinde de geçerli; iOS'ta etki yarıçapı daha geniş)
- **Dosya:** `apps/mobile/app/kible.tsx:481-496`, `apps/mobile/app.config.js:56,89,110`, `apps/mobile/src/lib/qiblaMath.ts:7-14`
- **Emin olma:** kesin

**Kullanıcı ne yaşar:**  
Hac veya Umre için Mekke'de (örneğin Kâbe'ye 1–10 km mesafedeki bir otelde ya da Harem çevresinde) uygulamayı açan kullanıcı, pusulanın Kâbe'yi tamamen yanlış (30° ile 180° arasında sapmış) bir yönde gösterdiğini görebilir ve ekran bu konuda hiçbir uyarı vermez.

**Somut senaryo:**  
- **Android:** `app.config.js` içinde `ACCESS_FINE_LOCATION` engellenmiş, yalnız `ACCESS_COARSE_LOCATION` isteniyor (genellikle ~1–3 km sapma). Kâbe'ye 2 km uzaklıktaki bir kullanıcıda 2 km'lik konum sapması yönü 90°–180° ters çevirebilir.
- **iOS:** `NSLocationDefaultAccuracyReduced: true` nedeniyle izin penceresi varsayılan olarak "Yaklaşık Konum" (~5–10 km yarıçap) açılır. Kâbe'ye 10 km mesafede bile 5 km'lik konum hatası ~30° yön sapmasına yol açar.
- Kâbe merkezine çok yakınken (`< 1 km`, özellikle tam koordinatta) `atan2(0, 0) = 0°` döner ve ibre keyfi biçimde Kuzey'i gösterir.
- Türkiye gibi uzak noktalarda (~2.400 km) 5 km konum hatası yalnız `0,12°` fark yarattığı için sorun olmaz; risk yalnızca Mekke çevresinde ortaya çıkar.

**Teknik ayrıntı:**  
`kible.tsx` içindeki `apply()` fonksiyonu `calcDist()` sonucunu yalnızca ekranda km olarak gösterir; Kâbe'ye yakınlık veya `coords.accuracy` denetimi yapmaz.

**Önerilen düzeltme:**  
Hesaplanan mesafe belirli bir eşiğin (örneğin 15–20 km; ya da `coords.accuracy` varsa mesafe doğruluk yarıçapının 5–10 katından küçükse) altındayken kullanıcıya "Kâbe'ye çok yakınsınız; yaklaşık konum bu mesafede doğru yön veremez" biçiminde açık bir uyarı şeridi gösterin ve bu durumda yeşil hizalanma/titreşim onayını duraklatın.

---

### 2. Pusulasız cihazda "İbre kıble derecesinde sabit kalır" yazıyor ama ibre 0°'de (Kuzey) kalıyor

- **Önem:** ORTA
- **Platform:** Android | iOS (pratikte manyetometresi olmayan Android cihazlarda)
- **Dosya:** `apps/mobile/app/kible.tsx:179,426-428,494`, `apps/mobile/src/i18n/strings/kible.ts:46,94`
- **Emin olma:** kesin

**Kullanıcı ne yaşar:**  
Manyetometresi olmayan veya pusula sensörü kapalı bir telefonda 3 saniye sonra "Pusula verisi alınamıyor… İbre kıble derecesinde sabit kalır." uyarısı çıkar; ancak ekrandaki Kâbe ibresi kıble açısına (örneğin İstanbul'da 152°'ye) dönmek yerine dimdik yukarıda (0° / Kuzey) takılı kalır.

**Somut senaryo:**  
Manyetometre donanımı bulunmayan giriş seviyesi bir Android telefonda İstanbul'dan Kıble ekranı açılır. Konum alınır, derece kutusunda `152°` yazar, 3 saniye sonra hata kutusu ibrenin kıble derecesinde sabit kalacağını söyler; fakat ibre `K (0°)` noktasını gösterir.

**Teknik ayrıntı:**  
`needleAnim` başlangıçta `0` değerindedir (`kible.tsx:179`). Konum geldiğinde `apply()` içinde `updateNeedle(...)` yalnızca `if (gotData.current)` koşuluyla çağrılır (`kible.tsx:494`). Sensörden hiç veri gelmediği için `gotData.current` `false` kalır ve `needleAnim` hiçbir zaman `q` (kıble açısı) değerine taşınmaz.

**Önerilen düzeltme:**  
`apply()` içinde henüz pusula verisi gelmediyse (`!gotData.current`) veya `noDataTimer` pusula yok (`compassOk = false`) kararına vardığında, başlangıç yönünü `0°` kabul ederek ibreyi `qiblaRef.current` açısına (hizalama/titreşim tetiklemeden) döndürün.

---

### 3. Uygulama arka plana alınınca Kıble ekranındaki sensörler ve animasyonlar durmuyor

- **Önem:** ORTA
- **Platform:** Android | iOS
- **Dosya:** `apps/mobile/app/kible.tsx:227-440`
- **Emin olma:** kesin

**Kullanıcı ne yaşar:**  
Kullanıcı Kıble ekranındayken başka bir uygulamaya geçerse veya ekranı kapatmadan arka plana atarsa, telefon arka planda gereksiz yere sensör okuyup pil tüketmeye devam eder.

**Somut senaryo:**  
- **Android:** Kıble ekranı yığında (stack) açıkken kullanıcı Ana Ekran tuşuna basıp başka bir uygulamaya geçer. Bileşen unmount olmadığı için `DeviceMotion` (50 ms / 20 Hz) ve `Magnetometer` (500 ms) — veya yedek yolda `Accelerometer` + `Magnetometer` (50 ms) — dinleyicileri ve her 50 ms'de tetiklenen `Animated.timing` çağrıları süreç yaşadığı sürece çalışmaya devam eder.
- **iOS:** Aynı senaryoda `Location.watchHeadingAsync`, `Accelerometer` (200 ms) ve `accuracyTimer` (`setInterval` 500 ms) uygulama askıya alınana kadar aboneliklerini açık tutar.

**Teknik ayrıntı:**  
`kible.tsx` içinde `AppState` dinleyicisi yok; sensör abonelikleri yalnızca `step !== "compass"` olduğunda veya ekran tamamen kapatıldığında (`unmount`) temizleniyor.

**Önerilen düzeltme:**  
`kible.tsx` içinde `AppState` durumunu (veya `useIsFocused`) takip ederek uygulama `active` dışına çıktığında sensör aboneliklerini ve zamanlayıcıları durdurun, tekrar `active` olunca yeniden başlatın.

---

### 4. Konum servisi (GPS) kapalıyken erken tespit yok ve Ayarlar'dan dönünce otomatik yenileme yapılmıyor

- **Önem:** ORTA
- **Platform:** Android | iOS
- **Dosya:** `apps/mobile/app/kible.tsx:450-478,512-564,616-628`
- **Emin olma:** kesin

**Kullanıcı ne yaşar:**  
1. Telefonun konum servisi (GPS) kapalıysa ve kayıtlı konum yoksa kullanıcı uzun süre (cihaza göre 40 saniyeye kadar) "Konumun alınıyor…" ekranında bekleyip hata görür; "Ayarlara Git" deyip konumu açıp geri döndüğünde ekran kendiliğinden yenilenmez, hâlâ hata ekranında kalır.  
2. Konum izni reddedilmişse uyarı penceresiyle aynı anda Kıble ekranı kapatılır; kullanıcı "Ayarlara Git" ile izni açıp uygulamaya döndüğünde Kıble ekranına değil Ana Sayfa'ya döner ve Kıble'ye tekrar girmek zorunda kalır.

**Somut senaryo:**  
- **Android & iOS (Konum servisi kapalı):** İzin daha önce verilmiş ama sistem Konum anahtarı kapalı. `kible.tsx`, `Location.hasServicesEnabledAsync()` çağırmadığı için doğrudan `getCurrentPositionAsync` dener (15 sn + 25 sn). Kayıtlı eski konum varsa konum servisinin kapalı olduğu hiç söylenmez, 20 sn sonra yalnızca genel "Konum güncellenemedi" şeridi çıkar.
- **iOS (İzin reddi):** `kible.tsx:467-475` satırlarında `Alert.alert(...)` çağrısının hemen ardından `goHome()` (`router.back()`) çalışır. iOS'ta kapanmakta olan bir ekran üzerinden eşzamanlı `UIAlertController` açmak hem geçiş çakışması riski taşır hem de Ayarlar'dan dönen kullanıcıyı Kıble ekranından koparır.

**Teknik ayrıntı:**  
`kible.tsx` içinde `Location.hasServicesEnabledAsync()` kontrolü ve `AppState` "active" dönüş dinleyicisi bulunmuyor. İzin reddinde ekran içi hata durumu yerine anında `goHome()` + `Alert.alert` kullanılıyor.

**Önerilen düzeltme:**  
- Konum alımının başında `Location.hasServicesEnabledAsync()` ile sistem konum servisinin açık olduğunu doğrulayın; kapalıysa beklemeden kullanıcıya konumu açması için "Ayarlara Git" düğmeli net bir durum gösterin.
- İzin reddedildiğinde anında `goHome()` yapmak yerine `step === "error"` benzeri ekran içi izin durumunu gösterin (Ayarlara Git + Tekrar Dene).
- Ekran hata/izin durumundayken `AppState` `active` olduğunda `getLocation()` çağrısını otomatik tetikleyin.

---

### 5. Önbellekteki eski konumun yaş sınırı yok; başka şehirden kalma konumla "Kabe'ye dönüksün" onayı veriyor

- **Önem:** ORTA
- **Platform:** Android | iOS
- **Dosya:** `apps/mobile/src/lib/prayerContextDeps.ts:14-29`, `apps/mobile/src/lib/qiblaLocation.ts:16-31`, `apps/mobile/src/lib/qiblaWarnings.ts:133-146`, `apps/mobile/app/kible.tsx:512-537`
- **Emin olma:** kesin

**Kullanıcı ne yaşar:**  
Örneğin İstanbul'da uygulamayı kullandıktan haftalar sonra yurt dışına (ör. New York'a) giden ve uçak modunda ya da kapalı alanda Kıble'yi açan kullanıcıya, İstanbul'un kıble açısıyla (152°; gerçekte 58° olmalı — **94° yanlış**) pusula açılır. Güncelleme başarısız olsa bile pusula o eski açıya dönülünce **yeşil yanıp titreşimle "Kabe'ye dönüksün"** onayı verir; üstelik eğim/manyetik uyarı çıkarsa "eski konum" uyarısı tamamen gizlenir.

**Somut senaryo:**  
- **Android & iOS:** `lastKnownCoords` depolamasında zaman damgası tutulmaz (`{ lat, lng }`). Kullanıcı başka bir ülkeye gidip internet/GPS kapalıyken Kıble'yi açar. `chooseQuickFix` yaş sınırı olmadan kayıtlı konumu döndürür. 20 sn boyunca küçük gri "Son konumunla gösteriliyor, güncelleniyor…" yazısı çıkar; 20 sn sonra GPS alınamayınca `stale_location` uyarısı açılır. Ancak `isSensorUnreliable("stale_location")` `false` döndüğü için yeşil hizalanma ve başarı titreşimi çalışmaya devam eder.

**Teknik ayrıntı:**  
- `rememberCoords` zaman damgası kaydetmiyor; `chooseQuickFix` ne `lastKnown.timestamp` ne de `saved` için bir üst yaş sınırı (ör. 24 saat / 7 gün) uygulamıyor.
- `selectActiveWarning` öncelik sırası (`tilted > magnetic > accuracy > stale_location`) gereği, sensör uyarısı varken konumun bayat olduğu görünmüyor; `isSensorUnreliable` ise `stale_location` için `false`.

**Önerilen düzeltme:**  
`lastKnownCoords` kaydına zaman damgası ekleyin. Çok eski konumlarda (örneğin 24 saat veya birkaç günden eskiyse) konum yaşını kullanıcıya açıkça belirtin; konum güncellenemediyse (`stale_location`) ya hizalama onayını duraklatın ya da kullanıcıya eski konumla hizalandığını belirgin biçimde gösterin.

---

### 6. Ana Sayfa ve ilk kurulum/bildirim konum akışları GPS gecikince İstanbul'a düşüyor

- **Önem:** ORTA
- **Platform:** Android | iOS
- **Dosya:** `apps/mobile/src/lib/prayerContextDeps.ts:61-75`, `apps/mobile/src/lib/namazNotifications.ts:78-100`, `apps/mobile/app/bildirimler.tsx:44-75`
- **Emin olma:** kesin

**Kullanıcı ne yaşar:**  
- **Ana Sayfa:** İstanbul dışında (ör. Ankara, İzmir, Berlin) yaşayan bir kullanıcı kapalı alanda veya uçak modunda uygulamayı açtığında, daha önce kayıtlı konumu olmasına rağmen namaz vakitleri bir anda **İstanbul** vakitlerine dönebilir.
- **İlk kurulum (Onboarding) ve Bildirim ayarları:** Kullanıcı konum iznini verse bile kapalı alanda GPS 8 saniye içinde yanıt vermezse, sistemdeki hazır son konum (`getLastKnownPositionAsync`) hiç sorulmadan **İstanbul** vakitlerine göre 7 günlük bildirim planlanır.

**Somut senaryo:**  
- **Android & iOS:**
  1. `getHomeLocation()` (`prayerContextDeps.ts:61-75`): `lastKnown` 10 dakikadan eskiyse ve `getCurrentPositionAsync` 15 sn içinde dönmezse, hemen üstündeki `getLocationSilent()` gibi `savedCoordsOrIstanbul()` kullanmak yerine doğrudan `ISTANBUL_FALLBACK` döndürür. Ayrıca başarılı konum aldığında `rememberCoords()` çağırmadığı için Ana Sayfa konumu önbelleği beslemez.
  2. `getLocationRequesting()` (`namazNotifications.ts:78-100`) ve `getUserLocation()` (`bildirimler.tsx:44-75`): `getLastKnownPositionAsync()` hiç denenmeden doğrudan 8 sn'lik `getCurrentPositionAsync` çağrılır. Özellikle soğuk GPS başlangıcında veya kapalı alanda 8 sn dolunca `getLocationRequesting` doğrudan İstanbul'a düşer.

**Teknik ayrıntı:**  
Aynı projede dört ayrı konum alma fonksiyonu (`kible.tsx`, `getHomeLocation`, `getLocationSilent`, `getLocationRequesting`/`bildirimler.tsx`) farklı fallback politikaları izliyor; `getHomeLocation` kayıtlı konumu kullanmıyor ve güncellemiyor, bildirim kurulumları ise OS'un son bilinen konum önbelleğini atlıyor.

**Önerilen düzeltme:**  
- `getHomeLocation()` içinde başarılı konumda `rememberCoords(c)` çağırın ve zaman aşımı/hata durumunda `ISTANBUL_FALLBACK` yerine `savedCoordsOrIstanbul()` kullanın.
- `getLocationRequesting()` ve `bildirimler.tsx` içindeki `getUserLocation()` fonksiyonlarında, `getCurrentPositionAsync` öncesinde (veya zaman aşımında) `getLastKnownPositionAsync()` ve `getSavedCoords()` yedeklerini devreye alın.

---

### 7. Kıble açısı 359,5°–359,99° iken ekranda ve ekran okuyucuda "360°" yazıyor

- **Önem:** DÜŞÜK
- **Platform:** Android | iOS
- **Dosya:** `apps/mobile/app/kible.tsx:595,734`
- **Emin olma:** kesin

**Kullanıcı ne yaşar:**  
Kâbe'nin tam güneyine yakın bölgelerde (örneğin Yemen'in batısı, Cibuti, Doğu Afrika'da kıble açısının 359,5°–359,99° olduğu yerlerde) derece kutusunda ve ekran okuyucuda `0°` yerine `360°` görünür/okunur.

**Somut senaryo:**  
`calcQibla` `[0, 360)` aralığında `359.7` döndürdüğünde `Math.round(359.7)` sonucu `360` olur.

**Teknik ayrıntı:**  
`kible.tsx:595` (`compassSummary`) ve `kible.tsx:734` (`badgeNum`) satırlarında `Math.round(qibla ?? 0)` kullanılıyor, `% 360` yapılmıyor.

**Önerilen düzeltme:**  
Yuvarlanan dereceyi `(Math.round(qibla ?? 0) % 360)` biçiminde normalize edin.

---

### 8. Konum zaman aşımı sayaçları (`setTimeout`) erken başarıda temizlenmiyor

- **Önem:** DÜŞÜK
- **Platform:** Android | iOS
- **Dosya:** `apps/mobile/src/lib/prayerContextDeps.ts:48,70`, `apps/mobile/src/lib/namazNotifications.ts:91`, `apps/mobile/app/bildirimler.tsx:64`
- **Emin olma:** kesin

**Kullanıcı ne yaşar:**  
Doğrudan görünür bir hata yaşanmaz; ancak konum hızlı alındığında bile 8–15 saniyelik gereksiz zamanlayıcılar bellekte asılı kalır (özellikle arka plan görevlerinde sürecin erken kapanmasını geciktirebilir).

**Teknik ayrıntı:**  
`kible.tsx:498-508` içindeki `currentPosition` yardımcısı `finally { clearTimeout(timer); }` ile zamanlayıcıyı doğru biçimde temizlerken, diğer üç dosyadaki `Promise.race([getCurrentPositionAsync(...), new Promise(r => setTimeout(...))])` çağrıları `clearTimeout` yapmıyor.

**Önerilen düzeltme:**  
Tüm konum zaman aşımı yarışlarında `kible.tsx` içindeki gibi `finally` bloğunda `clearTimeout` çağırın (tercihen ortak bir `withTimeout` yardımcısına taşıyın).

---

### 9. iOS `app.config.js` içindeki `motionUsagePermission` anahtarı ve iOS 18+ ayar yolu metni

- **Önem:** DÜŞÜK
- **Platform:** iOS
- **Dosya:** `apps/mobile/app.config.js:155-163`, `apps/mobile/src/i18n/strings/kible.ts:24,74`
- **Emin olma:** muhtemel (üretilen `Info.plist` çıktısında doğrulanmalı)

**Kullanıcı ne yaşar:**  
İzin metinleri eksiksiz görünür (çünkü `NSMotionUsageDescription` değerini `expo-sensors` eklentisi yazıyor); ancak iOS 18 ve sonraki sürümlerde kullanıcı "Ayarlar → Kuran Yolu → Konum" yolunu elle ararsa uygulamaların "Uygulamalar" (Apps) alt menüsüne taşındığını görür ("Ayarlara Git" düğmesi doğrudan ilgili sayfayı açtığı için etki düşüktür).

**Teknik ayrıntı:**  
- `app.config.js:160` satırında `expo-location` eklentisine `motionUsagePermission` verilmiş; bu anahtar `expo-location` yerine `expo-sensors` eklentisinin (`motionPermission`, satır 163) sorumluluğundadır. `expo-sensors` zaten doğru anahtarı yazdığı için `Info.plist` eksik kalmaz, ancak `expo-location` tarafındaki anahtar gereksiz/yanıltıcıdır.
- `kible.ts:24,74` (`permBodyIos`): iOS 18+ ile birlikte sistem ayar yolu `Ayarlar → Uygulamalar → Kuran Yolu → Konum` (`Settings → Apps → Kuran Yolu → Location`) biçimine geçti.

**Önerilen düzeltme:**  
`expo prebuild` çıktısındaki `Info.plist` içinde `NSLocationWhenInUseUsageDescription`, `NSLocationDefaultAccuracyReduced` ve `NSMotionUsageDescription` anahtarlarının TR/EN karşılıklarıyla üretildiğini doğrulayın; `expo-location` içindeki `motionUsagePermission` anahtarı gereksizse kaldırın. `permBodyIos` metnini iOS 18+ yolunu da kapsayacak şekilde (veya doğrudan "Ayarlara Git" düğmesine yönlendirecek biçimde) sadeleştirin.

---

## Kontrol Ettim, Sorun Bulmadım

Aşağıdaki senaryo ve bileşenler tek tek incelendi; mantık hatası bulunmadı:

1. **Büyük daire kıble ve mesafe matematiği (`qiblaMath.ts` + testleri):**
   - Kâbe koordinatı (`21.422487, 39.826206`), başlangıç azimutu ve Haversine mesafe formülü doğru.
   - Tarih çizgisi (`180°` / `-180°`, Honolulu, Suva/Fiji), güney yarımküre (Sidney, Cape Town, Jakarta), kutup noktaları (`±90°`), antipot ve `NaN`/`Infinity` girdileri güvenli biçimde işleniyor ve testlerle kapsanmış.
2. **Manyetik sapma / NOAA WMM2025 (`geomagnetism.ts` + testleri):**
   - Katsayılar ve küresel harmonik hesabı 100 resmi NOAA WMM2025 test noktasıyla `±0,01°` içinde doğrulanmış.
   - Geçerlilik dışı tarihler (`< 2025` veya `> 2030`) `[2025.0, 2030.0]` aralığına, kutuplar `±89,999°` sınırına kırpılıyor (sıfıra bölünme yok).
   - Deklinasyon işareti (doğu `+`, batı `−`) hem `onDeviceMotion`, hem `onMag`, hem de iOS `magHeading` yedeğinde doğru işaretle ekleniyor.
3. **Açı yumuşatma ve `359° → 0°` sarması (`kible.tsx`):**
   - `avgAngles` (sin/cos vektör ortalaması) ve `unwrap` (`-180..180` en kısa yol) 0°/360° sınırında zıplama veya tam tur atma yapmıyor; `Animated` interpolasyonları `extrapolate: "extend"` ile kesintisiz çalışıyor.
4. **Android ekran dönüşü telafisi (`qiblaScreenRotation.ts` + testleri):**
   - Android `DeviceMotion` `orientation` (`0, 90, 180, -90`) işaretleri `Surface.ROTATION_*` ile uyumlu; yatay sol/sağ ve ters dikey konumlarda üst kenar (kırmızı ▼) yönü doğru hesaplanıyor.
   - iOS'ta uygulama dikey kilitli (`orientation: 'portrait'`, `supportsTablet: false`) olduğu için `effectiveScreenRotation("ios", ...)` her zaman `0` döndürüyor — tutarlı.
5. **iOS `watchHeadingAsync` ve geçersiz heading (`-1`) yönetimi (`kible.tsx`):**
   - `trueHeading < 0` durumunda WMM2025 deklinasyonlu `magHeading` yedeğine düşülüyor; ikisi de `< 0` ise `NaN` elenip ibre bozulmuyor.
   - `accuracy <= 0` iken hizalanma hemen durduruluyor ve 500 ms'lik `accuracyTimer` sayesinde telefon sabit dururken bile `low_accuracy` uyarısı 1,2 sn sonra devreye giriyor.
6. **Uyarı durum makinesi ve metinler (`qiblaWarnings.ts`, `kible.ts`):**
   - Eğim (`55°/75°` giriş, `45°` çıkış), manyetik alan (`20–75 µT` giriş, `24–70 µT` çıkış) ve doğruluk (`0/1` giriş, `2/3` çıkış) eşikleri, histerezis süreleri ve saat geri sarma (`clock rollback`) koruması tutarlı ve kapsamlı test edilmiş.
   - TR + EN uyarı metinleri, telefon/tablet ayrımları ve ekran okuyucu (`A11y`) duyuruları (iOS'ta `announceForAccessibility`, Android'de `accessibilityLiveRegion="polite"`) eksiksiz ve anlaşılır.
7. **Ekrandan çıkış (unmount) temizliği ve eşzamanlı konum yarışları (`kible.tsx`):**
   - Kıble ekranından çıkıldığında tüm sensör abonelikleri (`subsRef`), zamanlayıcılar (`noDataTimer`, `accuracyTimer`, `dmFallbackTimer`) ve `useKeepAwakeSafe` temizleniyor; `watchHeadingAsync` unmount sonrası çözülürse `sub.remove()` çağrılıyor.
   - `refineRun` sayacı ve `isMountedRef` kontrolü sayesinde "Konumu Yenile"ye art arda basılması veya konum beklerken ekrandan çıkılması durumunda eski isteğin state'i ezmesi engellenmiş.
8. **iOS App Store gizlilik ve izin metinleri (`app.config.js`, `languages/tr.json`, `languages/en.json`):**
   - Arka plan konum izni (`locationAlways*`) kapalı; yalnızca `NSLocationWhenInUseUsageDescription` isteniyor.
   - TR ve EN metinler konumun neden istendiğini ve nereye gönderildiğini (Diyanet şehri / Aladhan / cihaz içi Kıble) açıkça belirtiyor; Apple 5.1.1 kurallarıyla uyumlu.
9. **Erişilebilirlik ve büyük yazı (`kible.tsx`):**
   - Ekran `ScrollView` içinde; kadran harfleri sabit geometri için `allowFontScaling={false}`, temel derece ve hizalanma metinleri `maxFontSizeMultiplier={1.3}` ile taşmadan okunabilir kalıyor.
   - Ekran okuyucu için dekoratif kadran gizlenmiş, derece kutusunda özet (`compassSummary`) ve hizalanma geçişlerinde sesli duyuru sağlanmış.
