# Kuran Yolu (1.2.6) — Gerçek Veri Akışları Envanteri ve Gizlilik Denetimi

**Denetim tarihi:** 2 Aralık 2026  
**Kapsam:** `apps/mobile` (Android + iOS, sürüm `1.2.6`) ve mobil uygulamanın konuştuğu `apps/web` API rotaları  
**Amaç:** Google Play "Veri güvenliği" ve Apple App Store "Gizlilik etiketleri" beyanları için koddan çıkarılmış gerçek veri akışı envanteri ve gizlilik politikası uyum denetimi.  
**Not:** Bu rapor salt-okuma kaynak kod incelemesine dayanır; mağaza paneli ve Sentry/Firebase konsol ayarları (ör. Sentry sunucu tarafı IP saklama ayarı) ayrıca doğrulanmalıdır.

---

## 1. Özet Tablo: Mağaza Gizlilik Beyanı İçin Veri Akışları Envanteri

> **Tablo notu:** "Paylaşılıyor mu (3. taraf)" sütunu Play/Apple tanımlarına göre sınıflandırılmıştır: teknik altyapı sağlayıcıları (barındırma, veritabanı, bulut yedek, hata izleme) genellikle **hizmet sağlayıcı (service provider)** sayılır; ancak Aladhan.com ve Apple/Google ters coğrafi kodlama (reverse geocoding) gibi bağımsız 3. taraf servislere gönderilen konum verileri mağaza incelemesinde 3. tarafa aktarım olarak değerlendirilebilir.

| Veri türü | Play kategorisi | Apple kategorisi | Toplanıyor mu (cihazdan çıkıyor mu) | Paylaşılıyor mu (3. taraf) | Kimlikle bağlantılı | Amaç | Kaynak dosya:satır |
|---|---|---|---|---|---|---|---|
| **Yaklaşık konum (2 ondalık, ~1,1 km)** + **UTC saat dilimi ofseti (`off`)** | Konum → Yaklaşık konum | Konum → Kaba konum (Coarse Location) | **Evet** — Kendi sunucumuza (`/api/v1/vakit/sehir`) HTTPS ile gider | Hayır (sunucu içinde bellekten şehir bulur; Diyanet'e konum gitmez; Vercel edge log/CDN önbelleğinden geçer) | Hayır | Uygulama işlevselliği (en yakın Diyanet şehrini bulma) | `apps/mobile/src/lib/diyanetPrayer.ts:89-91, 312-338`, `apps/web/src/app/api/vakit/sehir/route.ts:31-88` |
| **Ham konum koordinatı (`lat`, `lon` — yuvarlanmamış)** + **IANA saat dilimi** | Konum → Yaklaşık konum (Android) / **Hassas konum riski (iOS Tam Konum açıksa)** | Konum → Kaba konum (varsayılan) / **Hassas konum (iOS Tam Konum açıksa)** | **Evet** — Yedek namaz vakti yolunda `api.aladhan.com`'a HTTPS ile gider | **Evet** — Aladhan.com (bağımsız 3. taraf API) | Hayır | Uygulama işlevselliği (Diyanet şehri/verisi yoksa yedek namaz vakitleri) | `apps/mobile/src/lib/prayerDayRepositoryAdapters.ts:53-68`, `apps/mobile/src/lib/prayerContextDeps.ts:55-65` |
| **Ham konum koordinatı (`latitude`, `longitude` — yuvarlanmamış)** | Konum → Yaklaşık konum (Android) / **Hassas konum riski (iOS Tam Konum açıksa)** | Konum → Kaba konum (varsayılan) / **Hassas konum (iOS Tam Konum açıksa)** | **Evet** — Elle şehir seçilmemişse her ana sayfa yüklemesinde OS ters coğrafi kodlama servisine gider | **Evet** — Apple `CLGeocoder` (iOS) / Google `Geocoder` (Android) | Hayır | Uygulama işlevselliği (şehir adını ekranda gösterme — Diyanet şehri bulunduğunda bile çağrılıyor) | `apps/mobile/src/hooks/useDailyContent.ts:171-186` |
| **Anonim Kullanıcı Kimliği (Firebase Anonymous UID)** | Kişisel bilgiler → Kullanıcı kimlikleri (User IDs) | Tanımlayıcılar → Kullanıcı Kimliği (User ID) | **Evet** — Firebase Authentication & Cloud Firestore (`backups/{uid}`) HTTPS | Hayır (Google Firebase hizmet sağlayıcı; reklam/profilleme yok) | **Evet** (anonim UID ile; ad/e-posta/telefon yok) | Uygulama işlevselliği (bulut yedekleme ve geri yükleme) | `apps/mobile/src/lib/cloudBackup.ts:69-96, 115`, `firestore.rules:6-8` |
| **Kullanıcı içeriği (Kişisel notlar)** | Uygulama etkinliği → Kullanıcı tarafından oluşturulan diğer içerikler | Kullanıcı İçeriği → Diğer Kullanıcı İçeriği | **Evet** — Cloud Firestore `backups/{uid}` içine HTTPS ile yedeklenir (silinip kapatılana dek) | Hayır (yalnız kullanıcının kendi `backups/{uid}` dokümanı) | **Evet** (anonim UID ile) | Uygulama işlevselliği (cihazlar arası / kaldır-kur bulut yedeği) | `apps/mobile/src/lib/cloudBackup.ts:40-55, 98-119`, `apps/mobile/src/hooks/useNotes.ts:58-90` |
| **Uygulama içi ilerleme ve tercihler** (favoriler, hatim, seri, mushaf yer imi/sayfası, elifba ilerleme/quiz/SRS, dersler, gece modu, tecvid, yazı boyutu, sure Arapça) | Uygulama etkinliği → Uygulama etkileşimleri / Diğer uygulama içi etkinlikler | Kullanıcı İçeriği / Ürün Etkileşimi | **Evet** — Cloud Firestore `backups/{uid}` içine HTTPS ile yedeklenir | Hayır (Google Firebase hizmet sağlayıcı) | **Evet** (anonim UID ile) | Uygulama işlevselliği (bulut yedekleme) | `apps/mobile/src/lib/cloudBackup.ts:40-55, 115` |
| **Favori ve not eklenmiş ayet anahtarları (`keys=1:1,2:255`)** | Uygulama etkinliği → Uygulama etkileşimleri | Kullanım Verileri → Ürün Etkileşimi | **Evet** — Kendi sunucumuza (`/api/v1/favorites-verses`) HTTPS ile gider (not metni GİTMEZ) | Hayır (sunucu + Turso + Vercel CDN 5 dk önbellek) | Hayır | Uygulama işlevselliği (favori/not ekranında sure adı ve meal gösterme) | `apps/mobile/src/lib/api.ts:542-558`, `apps/mobile/app/favoriler.tsx:144`, `apps/mobile/app/notlar.tsx:49`, `apps/web/src/app/api/favorites-verses/route.ts:23-85` |
| **Uygulama içi arama sorguları (`q`)** (Kur'an araması ve şehir araması) | Uygulama etkinliği → Uygulama içi arama geçmişi | Arama Geçmişi (Search History) | **Evet** — Kendi sunucumuza (`/api/v1/search?q=...`, `/api/v1/vakit/sehirler?q=...`) HTTPS ile gider (Firebase Analytics'e metin gönderilmez) | Hayır (sunucu + Turso + Vercel CDN önbellek; **risk:** Sentry breadcrumb sızıntısı bkz. Bulgu 3) | Hayır | Uygulama işlevselliği (arama sonuçları) | `apps/mobile/app/search.tsx:401-406`, `apps/mobile/src/lib/api.ts:435-444`, `apps/mobile/src/lib/diyanetPrayer.ts:208-211`, `apps/web/src/app/api/search/route.ts:198-288` |
| **Ekran görüntülemeleri ve özellik kullanımı** (`screen_view`, `ayet_oku`, `arama` vb.) + **Firebase App Instance ID** + **Cihaz modeli / OS / Uygulama sürümü** | Uygulama etkinliği → Uygulama etkileşimleri; Cihaz veya diğer kimlikler | Kullanım Verileri → Ürün Etkileşimi; Tanımlayıcılar → Aygıt Kimliği | **Evet** — Firebase Analytics (Google) HTTPS ile otomatik gönderilir | Hayır (Google Firebase Analytics hizmet sağlayıcı; reklam kimliği kapalı) | Hayır (anonim uygulama örneği kimliği) | Analitik | `apps/mobile/src/lib/analytics.ts:1-35`, `apps/mobile/app.config.js:230-233` |
| **Çökme kayıtları, hata yığınları (stack trace) ve performans/navigasyon izleri (%20)** | Uygulama bilgileri ve performansı → Kilitlenme günlükleri + Tanılama | Tanılama → Kilitlenme Verileri + Performans Verileri | **Evet** — Sentry (`sentry.io`) HTTPS ile gider (`tracesSampleRate: 0.2`, `navigationIntegration`) | Hayır (Sentry hizmet sağlayıcı; **risk:** `beforeSend`/`beforeBreadcrumb` yok) | Hayır (`Sentry.setUser` kullanılmıyor) | Hata tespiti ve performans izleme (Analitik / Uygulama işlevselliği) | `apps/mobile/app/_layout.tsx:61-89, 124, 347, 359`, `apps/mobile/src/components/ErrorBoundary.tsx:55` |
| **IP adresi** | (Ağ katmanında her istekte iletilir; Play'de ayrıca saklanıyorsa Tanılama/Güvenlik) | (Ağ katmanında iletilir; sunucuda rate limit için geçici işlenir) | **Evet** — Kendi sunucumuz (Vercel + **Upstash Redis** `ratelimit:{ip}` 60 sn) ve tüm 3. taraf uç noktalar (Firebase, Sentry, Aladhan, Apple/Google) | Hizmet sağlayıcılar: Vercel, **Upstash** (60 sn rate limit), Firebase, Sentry; 3. taraflar: Aladhan, Apple/Google | Hayır | Güvenlik / kötüye kullanım önleme (rate limit) ve standart ağ iletişimi | `apps/web/src/middleware.ts:85-111`, `apps/web/src/lib/apiRateLimit.ts:14-51` |
| **Şehir ID (`cityId`), ay, yerel tarih (`date`), seçilen tema/etiket, sure/ayet/sayfa no, Elif-Ba ses dosyası isteği (`harf_XX.mp3`)** | Beyan gerektirmez (anonim içerik istekleri) | Beyan gerektirmez (anonim içerik istekleri) | **Evet** — Kendi sunucumuza (`/api/v1/*` ve `/audio/elifba/harf_XX.mp3`) HTTPS | Yalnız `cityId` + tarih aralığı sunucu→Diyanet API'ye gider (kullanıcı IP/konumu gitmez) | Hayır | Uygulama işlevselliği (içerik ve ses sunumu) | `apps/mobile/src/lib/api.ts:424-667`, `apps/mobile/src/lib/elifbaAudio.ts:6-8`, `apps/web/src/lib/diyanetClient.ts:306-317` |

---

## 2. Tespit Edilen Bulgular (Önem Sırasına Göre)

### Bulgu 1 — YÜKSEK | Aladhan.com'a konum koordinatları yuvarlanmadan (ham) gönderiliyor (Android | iOS)

- **Kullanıcı ne yaşar / ne olur:** Kullanıcı, konumunun yaklaşık 1 km'ye yuvarlanarak gönderildiğini düşünerek izin verir; ancak Diyanet servisine ulaşılamadığında veya Diyanet'in kapsamadığı bir bölgede (ör. yurtdışı) cihazın gerçek koordinatları yuvarlanmadan 3. taraf Aladhan.com servisine gider. Özellikle iOS'ta kullanıcı "Tam Konum"u açtıysa, ev/sokak düzeyine (~100 m) yakın koordinat 3. tarafa iletilmiş olur.
- **Önem:** YÜKSEK
- **Emin olma derecesi:** Kesin
- **Dosya:satır:**
  - `apps/mobile/src/lib/prayerDayRepositoryAdapters.ts:53-68` (satır 61: `latitude=${context.lat}&longitude=${context.lon}`)
  - `apps/mobile/src/lib/diyanetPrayer.ts:89-91, 312-313, 336` (Diyanet yolunda `roundCoord2` kullanılıyor, Aladhan yolunda kullanılmıyor)
  - `apps/mobile/src/lib/prayerContextDeps.ts:55-65, 94-106` (`Location.Accuracy.Balanced` ham `latitude`/`longitude` değerleri `context.lat`/`context.lon` olarak taşınıyor)
  - Karşılaştırma (gizlilik beyanı): `apps/mobile/src/data/content/gizlilik.json:49`, `apps/web/src/app/privacy/page.tsx:43`
- **Somut senaryo:**
  - **iOS:** Kullanıcı ilk izin penceresinde varsayılan "Yaklaşık" seçeneğini elle "Tam Konum: Açık"a çevirirse (veya iOS Ayarlar'dan sonradan açarsa), `Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })` ~100 m doğruluklu koordinat döner. Kullanıcı Diyanet'in 50 km dışında bir yerdeyse (ör. ABD/Avrupa kırsalı) veya Diyanet API'si geçici olarak hata verirse, uygulama bu ham koordinatı hiç yuvarlamadan `https://api.aladhan.com/v1/calendar/...` adresine gönderir. Bu durum App Store'da "Yalnızca Kaba Konum" beyanıyla çelişme riski doğurur.
  - **Android:** `ACCESS_FINE_LOCATION` manifestte engelli (`app.config.js:110`) olduğu için işletim sistemi zaten kaba (COARSE) konum döndürür; ancak yine de 2 ondalığa yuvarlama uygulanmadığı için OS'in döndürdüğü tüm ondalıklar Aladhan.com'a gider.
- **Önerilen düzeltme:** `fetchAladhanMonthInputs` içinde Aladhan URL'sine yazmadan önce `roundCoord2(context.lat)` ve `roundCoord2(context.lon)` uygula (namaz vakti hesabı için 0,01° ≈ 1,1 km fark birkaç saniyeyi geçmez ve gizlilik politikasındaki "yaklaşık 1 km" beyanıyla tam tutarlı olur).

---

### Bulgu 2 — YÜKSEK | Apple/Google ters coğrafi kodlama (`reverseGeocodeAsync`) her ana sayfa yüklemesinde ham koordinat gönderiyor ve gizlilik politikasında beyan edilmemiş (Android | iOS)

- **Kullanıcı ne yaşar / ne olur:** Kullanıcının elle şehir seçmediği her ana sayfa açılışında, cihazın ham konum koordinatları şehir adını öğrenmek için iOS'ta Apple'a, Android'de Google'a gönderilir. Üstelik Diyanet şehri zaten bulunmuş olsa bile bu çağrı her seferinde yapılır ve gizlilik politikasında bu 3. taraf aktarımdan hiç söz edilmez.
- **Önem:** YÜKSEK
- **Emin olma derecesi:** Kesin
- **Dosya:satır:**
  - `apps/mobile/src/hooks/useDailyContent.ts:171-186` (`if (!context.cityKey.startsWith("m")) { Location.reverseGeocodeAsync({ latitude: coords.lat, longitude: coords.lng }) ... }`)
  - Karşılaştırma (gizlilik beyanı & iOS izin metni): `apps/mobile/src/data/content/gizlilik.json:49`, `apps/web/src/app/privacy/page.tsx:43`, `apps/mobile/app.config.js:5-6`, `apps/mobile/languages/tr.json:4`, `apps/mobile/languages/en.json:4`
- **Somut senaryo:**
  - **Android ve iOS:** Elle şehir seçmeyen (otomatik konumdaki) herhangi bir kullanıcı ana sayfayı açtığında, Diyanet şehri önbellekte zaten mevcut olsa (`context.cityKey` `"c9541"` gibi başlasa) bile `useDailyContent.ts:172` satırı çalışır ve ham `coords.lat`, `coords.lng` koordinatlarını Apple (`CLGeocoder`) veya Google (`Geocoder`) sunucularına gönderir; dönen sonuç Diyanet şehri olduğu için çoğu zaman çöpe atılır. iOS'ta Tam Konum açıksa yine hassas koordinat çıkar.
- **Önerilen düzeltme:**
  1. `reverseGeocodeAsync` çağrısını yalnızca Diyanet şehri bulunamadığında (`context.cityKey.startsWith("geo:")`) çalıştır.
  2. Çağrı öncesinde koordinatları `roundCoord2` ile yuvarla (şehir adı için ~1 km fazlasıyla yeterli).
  3. Yedek yolda cihazın işletim sistemi harita/konum servisi (Apple/Google) üzerinden şehir adı çözümleniyorsa bunu gizlilik politikasındaki konum paragrafına bir cümleyle ekle.

---

### Bulgu 3 — ORTA | Sentry'de `beforeSend` / `beforeBreadcrumb` filtresi yok; hata veya performans izinde arama sorgusu, konum koordinatı ve favori anahtarları URL üzerinden Sentry'ye gidebilir (Android | iOS)

- **Kullanıcı ne yaşar / ne olur:** Uygulamada bir hata/çökme oluştuğunda veya üretimde %20 oranında çalışan performans izlemesi tetiklendiğinde, kullanıcının son yaptığı HTTP isteklerinin tam adresleri (aradığı kelime, namaz vakti için gönderilen enlem/boylam veya favori ayet listesi) otomatik olarak hata raporuna eklenip Sentry'ye iletilebilir.
- **Önem:** ORTA
- **Emin olma derecesi:** Muhtemel (kodda `beforeSend` ve `beforeBreadcrumb` kesinlikle yok; `@sentry/react-native` v7 varsayılan `fetch`/XHR breadcrumb ve HTTP span entegrasyonu tam URL + query string yakalar; gerçek payload'ın cihazda veya testte doğrulanması gerekir)
- **Dosya:satır:**
  - `apps/mobile/app/_layout.tsx:63-89` (`Sentry.init` içinde `beforeSend`, `beforeBreadcrumb` ve `sendDefaultPii` tanımlı değil; `tracesSampleRate: __DEV__ ? 0 : 0.2`)
  - Query parametresi taşıyan istekler: `apps/mobile/src/lib/api.ts:439` (`/search?q=...`), `apps/mobile/src/lib/api.ts:552` (`/favorites-verses?keys=...`), `apps/mobile/src/lib/diyanetPrayer.ts:336` (`/vakit/sehir?lat=...&lon=...`), `apps/mobile/src/lib/prayerDayRepositoryAdapters.ts:61` (`api.aladhan.com/...?latitude=...&longitude=...`)
  - Karşılaştırma (gizlilik beyanı): `apps/mobile/src/data/content/gizlilik.json:56, 92`, `apps/web/src/app/privacy/page.tsx:44, 63`
- **Somut senaryo:**
  - **Android ve iOS:** Kullanıcı arama ekranında bir kelime arar (`/api/v1/search?q=...`), ardından herhangi bir ekranda beklenmedik bir JS hatası alır (veya `%20` örnekleme ile bir performans trace'i gönderilir). Sentry'nin otomatik `http` breadcrumb'ı, o oturumda atılan `fetch` URL'lerini query parametreleriyle birlikte Sentry sunucusuna gönderebilir.
  - Ayrıca `sendDefaultPii` açıkça `false` olarak yazılmamış (v7 varsayılanı `false` olsa da, Sentry web panelindeki "Prevent Storing of IP Addresses" ayarı kapalıysa Sentry sunucusu gelen HTTP bağlantısındaki IP adresini yine saklayabilir — panelden doğrulanmalı).
  - Ek uyumsuzluk: Gizlilik politikası Sentry'yi yalnızca "Hata raporlama" olarak anıyor; oysa üretimde `tracesSampleRate: 0.2` ile performans/ekran geçişi verileri de gönderiliyor.
- **Önerilen düzeltme:**
  1. `Sentry.init` içine açıkça `sendDefaultPii: false` ekle ve Sentry proje panelinde "Prevent Storing of IP Addresses" / PII scrubbing ayarının açık olduğunu doğrula.
  2. `beforeBreadcrumb` ve `beforeSend` ekleyerek `http`/`fetch` breadcrumb ve span URL'lerindeki query parametrelerini (`?q=...`, `?lat=...`, `?latitude=...`, `?keys=...`) maskele veya soy.
  3. Gizlilik politikasında Sentry açıklamasına "hata raporlama ve performans izleme" ifadesini ekle.

---

### Bulgu 4 — ORTA | Upstash Redis (hız sınırı / IP işleme) gizlilik politikasındaki "Üçüncü Taraf Hizmetler" listesinde eksik (Android | iOS)

- **Kullanıcı ne yaşar / ne olur:** Uygulamanın sunucuya yaptığı her API isteğinde kullanıcının IP adresi kötüye kullanımı engellemek için Upstash Redis servisinde 60 saniye boyunca geçici olarak işlenir; ancak gizlilik politikasında Upstash hiç listelenmediği için şeffaflık beyanı eksik kalır.
- **Önem:** ORTA
- **Emin olma derecesi:** Kesin
- **Dosya:satır:**
  - `apps/web/src/middleware.ts:79-93, 105-111` (her `/api/:path*` isteğinde `x-forwarded-for` / `x-real-ip` okunup Upstash Redis'te `ratelimit:{ip}` anahtarıyla 60 sn sliding-window tutulur)
  - `apps/web/src/app/api/vakit/route.ts:40-47` ve `apps/web/src/lib/diyanetSlot.ts:20-48` (`diyanet:lock:{cityId}:{startYmd}` 15 sn TTL, `diyanet:daily:{cityId}:{todayYmd}` 26 saat TTL, `diyanet:rl:global` — kişisel veri içermez, sadece şehir bazlı sayaç/kilit)
  - Karşılaştırma (gizlilik beyanı): `apps/mobile/src/data/content/gizlilik.json:86-97`, `apps/web/src/app/privacy/page.tsx:57-68` (Upstash yok)
- **Somut senaryo:**
  - **Android ve iOS:** Uygulama herhangi bir API isteği yaptığında (ör. Günün Ayeti, Sureler, Arama, Namaz Vakitleri), istek önce Vercel üzerindeki `middleware.ts`'den geçer ve IP adresi Upstash Redis'e gönderilir.
- **Önerilen düzeltme:** Hem uygulama içi (`gizlilik.json` + `gizlilik.en.json`) hem web (`apps/web/src/app/privacy/page.tsx` + `en/page.tsx`) "3. Üçüncü Taraf Hizmetler" listesine **Upstash**'ı (örn. "API hız sınırı ve güvenlik — IP adresi yalnızca 60 saniye süreyle geçici olarak işlenir") ekle.

---

### Bulgu 5 — ORTA | iOS `privacyManifests` içinde `NSPrivacyCollectedDataTypes` beyanı boş bırakılmış (Yalnız iOS)

- **Kullanıcı ne yaşar / ne olur:** Son kullanıcı doğrudan bir hata görmez; ancak Apple'ın Privacy Manifest denetiminde uygulamanın kendi topladığı veriler (`PrivacyInfo.xcprivacy` içindeki `NSPrivacyCollectedDataTypes`) ile App Store Connect'te beyan edilecek gizlilik etiketleri arasında eksik beyan uyarısı veya inceleme sorusu çıkabilir.
- **Önem:** ORTA
- **Emin olma derecesi:** Kesin (manifestte bulunmadığı kesin; Apple'ın mevcut zorunluluk kapsamının App Store Connect beyanıyla uyumu inceleme sırasında belirlenir)
- **Dosya:satır:** `apps/mobile/app.config.js:67-75` (`NSPrivacyTracking: false` ve 4 `NSPrivacyAccessedAPITypes` tanımlı, `NSPrivacyCollectedDataTypes` alanı yok)
- **Somut senaryo:**
  - **iOS:** EAS build sırasında üretilen uygulama `PrivacyInfo.xcprivacy` dosyası yalnızca `NSPrivacyTracking` ve `NSPrivacyAccessedAPITypes` içerir. Firebase SDK'ları ve Sentry kendi gömülü manifestlerini getirse de, uygulamanın kendi koduyla topladığı yaklaşık konum (`/vakit/sehir`, Aladhan, `reverseGeocodeAsync`), arama sorguları (`/search`), favori ayet anahtarları (`/favorites-verses`) ve Firestore bulut yedeği (`backups/{uid}`) uygulama manifestinde listelenmemiştir.
  - **Android:** Geçerli değil (Android'de `PrivacyInfo.xcprivacy` yok).
- **Önerilen düzeltme:** `app.config.js` içindeki `ios.privacyManifests` bloğuna, App Store Connect "Gizlilik etiketleri" ile birebir örtüşecek şekilde `NSPrivacyCollectedDataTypes` dizisini ekle (kaba konum, kullanıcı kimliği, diğer kullanıcı içeriği, arama geçmişi, ürün etkileşimi, kilitlenme/performans verileri).

---

### Bulgu 6 — DÜŞÜK | Küçük gizlilik metni ayrıntı eksiklikleri (Android | iOS)

- **Kullanıcı ne yaşar / ne olur:** Kullanıcının gizliliğini tehlikeye atmaz; ancak gizlilik politikası metni ile uygulama davranışı arasında küçük ifade eksikleri vardır.
- **Önem:** DÜŞÜK
- **Emin olma derecesi:** Kesin
- **Dosya:satır:**
  - `apps/mobile/src/lib/cloudBackup.ts:40-55` vs `apps/mobile/src/data/content/gizlilik.json:20-26` (Bulut yedeğine `surahArabic` tercihi ve `quizScores`/`elifbaSrs` de dahil; metin "Bazı uygulama tercihleri (gece modu, yazı boyutu, tecvid)" ve "Ders ve elifba ilerlemesi" diyor — yanlış değil ama sure Arapça tercihi parantezde yok.)
  - `apps/mobile/src/lib/elifbaAudio.ts:6-8` (Elif-Ba ses dosyaları `AUDIO_BASE_URL/audio/elifba/harf_XX.mp3` üzerinden kendi Vercel sunucumuzdan indiriliyor; gizlilik metninde ayrıca anılmamış, 3. taraf CDN değil kendi sunucumuz olduğu için riski düşük.)
  - `apps/web/next.config.mjs:57` (Web sitesinin kendi kıble sayfası `nominatim.openstreetmap.org` kullanıyor; mobil uygulama Nominatim KULLANMIYOR. Ancak web'deki `/privacy` sayfası mobil ile aynı metni taşıdığından web kullanıcıları açısından Nominatim eksik kalıyor.)
- **Önerilen düzeltme:** Gizlilik politikasını güncellerken bulut yedeği tercih örneğine Arapça görünüm tercihini eklemek ve web `/privacy` sayfasına gerekiyorsa web kıble notu düşmek metni tamamen kusursuz kılar.

---

## 3. Görev Başlıklarına Göre Detaylı Teknik Envanter

### 3.1. Sentry Yapılandırması (`apps/mobile/app/_layout.tsx:61-89`, `src/components/ErrorBoundary.tsx:55`)

| Ayar | Kodda Gerçek Değer | Not |
|---|---|---|
| `dsn` | `process.env.EXPO_PUBLIC_SENTRY_DSN` | Org: `ozan-kartal`, Project: `react-native`, URL: `https://sentry.io/` (`app.config.js:242`) |
| `enabled` | `!!process.env.EXPO_PUBLIC_SENTRY_DSN` | DSN yoksa kapalı |
| `sendDefaultPii` | **Tanımlı değil** (SDK v7 varsayılanı `false`) | Sunucu panelindeki IP saklama ayarı ayrıca doğrulanmalı |
| `beforeSend` | **Yok** | Olay/breadcrumb temizleme filtresi yok (bkz. Bulgu 3) |
| `beforeBreadcrumb` | **Yok** | `fetch` URL query parametreleri breadcrumb'a düşebilir |
| `tracesSampleRate` | `__DEV__ ? 0 : 0.2` | Production'da %20 performans & navigasyon izleme **AÇIK** |
| `integrations` | `[navigationIntegration]` | Ekran geçiş breadcrumb ve performans izleri |
| `enableNativeFramesTracking` / `enableStallTracking` / `enableAppStartTracking` | `false` / `false` / `false` | Kapalı |
| Session Replay (`replaysSessionSampleRate` / `replaysOnErrorSampleRate`) | **Yok** | Kapalı |
| Kullanıcı kimliği (`Sentry.setUser`) | **Yok** | Kullanıcı kimliği veya Firebase UID Sentry'ye bağlanmıyor |
| Manuel çağrılar | `ErrorBoundary` (kök + bileşen), `initCloudBackup`, `ensureNotificationsFresh`, `registerBackgroundRefresh`, `registerWidgetRefresh` | Yalnız beklenmedik hatalar (`_layout.tsx:124, 347, 359`, `ErrorBoundary.tsx:55`) |

---

### 3.2. Analitik, Reklam, İzinler ve Platform Manifestleri (Android | iOS)

- **Analitik SDK:** `@react-native-firebase/analytics` (`package.json:16`, `src/lib/analytics.ts:1-35`).
  - Özel olaylar: `screen_view`, `ayet_oku`, `dua_oku`, `hadis_oku`, `elif_ba_ders`, `namaz_rehberi`, `streak_devam`, `paylasim`, `favori_ekle`, `arama`, `home_search`, `quick_action`.
  - Arama metni, not içeriği, konum koordinatı Firebase Analytics'e **gönderilmiyor** (`app/search.tsx:404-406` doğrulandı).
- **Diğer Analitik / Reklam / İzleme SDK'ları:** **YOK.** (Expo Insights, Amplitude, Mixpanel, PostHog, AdMob, Facebook SDK, AppsFlyer, `expo-tracking-transparency` / ATT, `expo-updates` yok.)
- **Android İzinleri (`apps/mobile/app.config.js:88-116, 229`):**
  - İstenenler: `ACCESS_COARSE_LOCATION`, `POST_NOTIFICATIONS`, `SCHEDULE_EXACT_ALARM`.
  - Engellenenler (`blockedPermissions`): `ACCESS_FINE_LOCATION`, `com.google.android.gms.permission.AD_ID`, `ACTIVITY_RECOGNITION`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `SYSTEM_ALERT_WINDOW`.
  - Mikrofon: `expo-audio` eklentisinde `recordAudioAndroid: false` → `RECORD_AUDIO` yok.
  - Yedekleme: `allowBackup: true` → Android Auto Backup (Google Drive).
- **iOS İzinleri ve Manifest (`apps/mobile/app.config.js:27-76, 154-162, 228-238`):**
  - Konum: Yalnız `NSLocationWhenInUseUsageDescription` + `NSLocationDefaultAccuracyReduced: true`. Arka plan ("Always") konum izni **KAPALI** (`locationAlwaysPermission: false`).
  - Hareket sensörü: `NSMotionUsageDescription` (kıble pusulası — veri cihazda kalır).
  - Mikrofon / Arka plan ses: `microphonePermission: false` + `with-ios-no-background-audio` (UIBackgroundModes içinden `audio` silinir).
  - Reklam kimliği / ATT: `@react-native-firebase/analytics` → `withoutAdIdSupport: true`; `NSUserTrackingUsageDescription` yok; `NSPrivacyTracking: false`.
  - Şifreleme: `usesNonExemptEncryption: false` (yalnız standart HTTPS/TLS).
  - Arka plan görevi: `expo-background-task` (`BGTaskScheduler` — bildirim/widget tazeleme).
  - App Group: `group.com.kuranapp.mobile` (yalnız iOS widget ile cihaz içi veri paylaşımı).
  - Privacy Manifest: `NSPrivacyAccessedAPITypes` (UserDefaults `CA92.1`/`1C8F.1`, FileTimestamp `C617.1`, DiskSpace `E174.1`, SystemBootTime `35F9.1`) tanımlı; `NSPrivacyCollectedDataTypes` eksik (bkz. Bulgu 5).

---

### 3.3. Hesap/Giriş, Satın Alma, Kişiler, Fotoğraflar, Bildirimler

- **Hesap / Giriş:** Kullanıcıdan ad, e-posta, telefon veya şifre **istenmez**. Yalnızca bulut yedekleme için arka planda **Firebase Anonymous Authentication** (`signInAnonymously`) oluşturulur (`src/lib/cloudBackup.ts:87-96`) ve uygulama içinden (`/gizlilik` → "Bulut yedeğimi sil") tek dokunuşla kalıcı olarak silinebilir (`app/gizlilik.tsx:96-171`, `cloudBackup.ts:220-251`).
- **Uygulama içi satın alma / Ödeme / Bağış:** **YOK.**
- **Kişi listesi / Rehber:** **YOK.**
- **Kamera / Fotoğraf galerisi / Medya kütüphanesi:** **YOK.** (`react-native-view-shot` + `expo-sharing` yalnızca uygulamanın kendi çizdiği ayet kartını kullanıcının seçtiği paylaşım menüsüne verir; galeri okuma/yazma izni yok.)
- **Mikrofon / Ses kaydı:** **YOK.**
- **Push Bildirim Token'ı:** **YOK.** `expo-notifications` yalnızca cihaz içi zamanlanmış yerel bildirimler (local notifications) için kullanılır (`src/lib/namazNotifications.ts`); FCM/APNs/Expo push token alınmaz ve sunucuya gönderilmez.

---

### 3.4. Sunucu Tarafı (`apps/web`) Depolama, Redis ve Loglama

- **Turso (SQLite/libSQL) Veritabanı (`apps/web/src/lib/dbUtils.ts`, `vakitStore.ts`):**
  - Kullanıcı verisi, IP veya arama geçmişi **yazılmaz**.
  - Yazılan tek tablolar: `diyanet_prayer_times` (şehir bazlı namaz vakitleri önbelleği) ve `diyanet_auth_state` (uygulamanın kendi Diyanet API token'ı).
- **Upstash Redis (`apps/web/src/middleware.ts`, `apps/web/src/app/api/vakit/route.ts`, `apps/web/src/lib/diyanetSlot.ts`):**
  - `ratelimit:{ip}` — 60 sn sliding-window (200 istek/dk/IP) — **kullanıcı IP adresi 60 sn geçici tutulur**.
  - `diyanet:rl:global` — 60 sn sliding-window (30 istek/dk global).
  - `diyanet:lock:{cityId}:{startYmd}` — 15 sn TTL (aynı şehir/ay için eşzamanlı Diyanet çağrısı kilidi).
  - `diyanet:daily:{cityId}:{todayYmd}` — 26 saat TTL (şehir başı günlük Diyanet çağrı sayacı).
- **Sunucu Logları (`console.error` / `console.warn`):**
  - `api/vakit/route.ts:143`: Hata anında yalnızca `[api/vakit] {name} status={status} cityId={city.id}` (koordinat/IP yok).
  - `api/search/route.ts:285`, `api/favorites-verses/route.ts:83`, `api/mood/random/route.ts:135`, `api/notifications/namaz-verse/route.ts:126`, `api/tags/filter/route.ts:210`, `api/ayah/route.ts:233`, `api/mushaf/route.ts:162`: Yalnızca beklenmedik DB/sunucu istisnalarında `console.error("[route] hata:", err)` — sorgu metni veya IP açıkça loglanmıyor (ancak standart Vercel HTTP erişim logları istek URL'sini ve IP'yi kısa süreli tutar; bu zaten gizlilik politikasında belirtilmiş).
- **Şifreleme:** Tüm mobil ↔ sunucu (`https://kuran-app-web-ozan-s-projects8.vercel.app`), mobil ↔ Aladhan (`https://api.aladhan.com`), mobil ↔ Firebase, mobil ↔ Sentry ve sunucu ↔ Diyanet (`https://awqatsalah.diyanet.gov.tr`) iletişimleri **HTTPS** üzerinden yapılır. Şifresiz `http://` uç noktası yok.

---

### 3.5. Yalnızca Cihazda Kalan Veriler (Mağaza Beyanı Gerektirmez)

*(Not: Android Auto Backup / iOS iCloud cihaz sistem yedeği açıksa AsyncStorage verileri işletim sistemi tarafından kullanıcının kendi Google Drive / iCloud hesabına yedeklenebilir.)*

1. **AsyncStorage (`apps/mobile/src/lib/storage.ts` ve modül anahtarları) — Buluta GİTMEYEN yerel anahtarlar:**
   - Son bilinen konum koordinatları (`lastKnownCoords` — `prayerContextDeps.ts:24`)
   - Diyanet şehir önbelleği (`diyanetCityV1`), aylık vakit önbelleği (`diyanetMonthsV1`), elle seçili şehir (`diyanetManualCityV1`), vakit deposu (`prayerDayRepoV1`), widget yedek vakitleri (`prayerWidgetFallbackV1`)
   - Bildirim tercihleri ve yerel plan önbelleği (`namazNotifEnabled`, `dailyVerseNotifEnabled`, `namazNotifSchedDay`, `namazNotifPlanV2`)
   - Son aramalar (`recentSearches`, en fazla 5 kayıt — `app/search.tsx:46, 136`)
   - Arayüz dil tercihi (`uiLanguage` — `src/i18n/index.ts:27`)
   - Onboarding/tur/ipucu/değerlendirme sayaçları (`onboarding_completed`, `onboarding_started`, `app_tour_completed`, `app_guide_state`, `start_preference`, `contextual_hints_seen`, `store_review_asked`, `store_review_last_asked`, `store_review_rated`, `app_open_count`)
   - Bulut yedek kontrol bayrakları (`cloud_restore_done_v1`, `cloud_backup_disabled_v1`)
   - API çevrimdışı içerik önbellekleri (`v4_cache_*` — sureler, ayetler, mushaf, tefsir, kökler, günlük ayet, elifba)
2. **iOS App Group `UserDefaults` (`group.com.kuranapp.mobile`):**
   - `namazWidgetV1` (16 günlük vakitler, şehir adı, saat dilimi, dil, tema — `src/widgets/iosWidget.ts:10-11`) ve `emirWidgetV1` (emir ayetleri). Swift widget (`targets/namaz-widget/NamazWidget.swift`) yalnızca bunu okur; dış ağa çıkmaz.
3. **Kıble Sensör Verileri (`app/kible.tsx`):**
   - Manyetometre, ivmeölçer, `DeviceMotion` ve iOS `CLLocationManager` pusula yönü (`watchHeadingAsync`) yalnızca bellekte anlık işlenir; diske yazılmaz ve cihazdan dışarı çıkmaz.

---

## 4. Kontrol Ettim, Sorun Bulmadım

- **HTTPS zorunluluğu:** Mobil ve web API'de şifresiz `http://` ağ çağrısı bulunmadı; tüm uç noktalar `https://` kullanıyor (`runtimeConfig.ts`, `prayerDayRepositoryAdapters.ts`, `diyanetClient.ts`, `app.config.js`).
- **Reklam kimliği ve izleme (IDFA / AAID / ATT):** Android'de `AD_ID` `blockedPermissions` ile engelli, iOS'ta Firebase Analytics `withoutAdIdSupport: true` ve `NSPrivacyTracking: false`, ATT veya reklam SDK'sı yok (`app.config.js:68, 111, 233`, `package.json`).
- **Mikrofon ve arka plan ses:** Android'de `recordAudioAndroid: false`, iOS'ta `microphonePermission: false` ve `with-ios-no-background-audio` eklentisi ile arka plan ses modu kaldırılmış (`app.config.js:228-229`, `plugins/with-ios-no-background-audio.js`).
- **Diyanet'e konum/IP sızıntısı:** Mobil uygulama Diyanet'e doğrudan gitmiyor; sunucu Diyanet'e yalnızca `cityId` ve tarih aralığı gönderiyor, kullanıcı konumu veya IP'si iletilmiyor (`diyanetClient.ts:306-317`).
- **Firebase Analytics'e hassas içerik sızıntısı:** Arama metni (`search.tsx:404-406`), not metni (`useNotes.ts`) ve konum koordinatı Firebase Analytics olaylarına gönderilmiyor.
- **Bulut yedekleme güvenlik kuralı ve uygulama içi silme:** `firestore.rules:6-8` erişimi yalnızca `request.auth.uid == uid` ile sınırlıyor; `app/gizlilik.tsx:96-171` ve `cloudBackup.ts:220-251` hem Firestore dokümanını hem anonim Firebase hesabını uygulama içinden kalıcı olarak silip yedeklemeyi kapatabiliyor.
- **iOS Swift Widget (`targets/namaz-widget/NamazWidget.swift`):** Ağ çağrısı, konum okuma, analitik veya harici SDK yok; yalnızca App Group `UserDefaults` üzerinden yerel veri okuyor.
- **Push bildirim token'ı:** Uygulama push token almıyor/göndermiyor; tüm bildirimler cihaz içi yerel zamanlama (`expo-notifications`).
- **EAS Update / OTA:** `expo-updates` bağımlılığı yok; arka planda OTA güncelleme sunucusuna istek atılmıyor.
- **Kıble yönü hesabı (`app/kible.tsx`):** Kıble açısı, manyetik sapma (`geomagnetism`) ve pusula sensör füzyonu tamamen cihaz içinde çalışıyor, ağa veri göndermiyor.
- **TR/EN Gizlilik Politikası senkronu:** Uygulama içi (`gizlilik.json` / `gizlilik.en.json`) ile web (`apps/web/src/app/privacy/page.tsx` / `en/page.tsx`) metinleri birbirleriyle uyumlu ve aynı güncelleme tarihini (`14 Kasım 2026`) taşıyor.
