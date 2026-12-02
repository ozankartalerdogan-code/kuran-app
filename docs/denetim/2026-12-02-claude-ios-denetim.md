# iOS 1.2.6 salt-okuma denetimi (Claude, TestFlight yerine)

- **Tarih:** 2 Aralık 2026 · dal `fix/kible-vakit-denetim`
- **Neden:** TestFlight yapılamıyor; Carbon/Neon agy kotasına takıldı. Kod okuyarak 10 madde.
- **Sınır:** Swift derlenmedi, cihazda çalıştırılmadı. Apple davranışına dayanan maddeler "Şüphe" ile işaretli.

## Bulgular

| # | Önem | Emin | Yer | Bulgu | Durum |
|---|---|---|---|---|---|
| 1 | ORTA | Muhtemel | `src/widgets/iosEmirWidget.ts:87`, `src/widgets/EmirAyetWidget.tsx:146` | Ayet verisinde vakıf işaretinden (U+06D6–06DC) önce sıradan boşluk var. Widget satırı tam o boşlukta kırarsa işaret yeni satırın başında tabansız kalır, kesikli daireyle çizilir. Mushaf ekranı bunu NBSP ile önlüyordu, widget'lar (iOS + Android) ham metni kullanıyordu. | **Düzeltildi:** `vakifBosluguKoru` (yalnız NBSP; KFGQPC uyum tablosu fonta özel olduğu için widget'ta uygulanmaz) + test |
| 2 | DÜŞÜK | Kesin | `app/(tabs)/daha-fazla.tsx` | Uygulama iOS 16.4'ü destekliyor (expo-build-properties varsayılanı), widget uzantısı 17.0. iOS 16'da widget galeride yok ama Daha Fazla > Ana Ekran Widget'ları adımları gösteriyordu. Uygulama kurulumu/açılışı etkilenmez. | **Düzeltildi:** menü öğesi iOS < 17'de gizli |
| 3 | DÜŞÜK | Kesin | `targets/namaz-widget/NamazViews.swift:251,316` | Yaklaşık vakit "(~)" işareti küçük/orta/dikdörtgen kilit ekranında var; satır içi (inline) ve yuvarlak kilit ekranı türlerinde yok. Yer çok dar. | Bırakıldı (Swift derlenemeden dokunulmadı) |
| 4 | DÜŞÜK | Kesin | `src/lib/namazNotifications.ts:134` | Yorum 44 bildirim diyordu, gerçek 56 (42 vakit + 14 ayet/dua). 64 sınırının altında. | **Düzeltildi** (yorum) |
| 5 | DÜŞÜK | Şüphe | `targets/namaz-widget/EmirWidget.swift:192` | Widget sistem fontuyla çiziliyor, Osmanlı/Kur'an işaretleri yoğun (U+0671 ×1984, U+0670 ×1169, U+06DF ×716, U+06D6 ×241, U+06E5/06E6 …). Apple'ın Arapça sistem fontu bu bloğu kapsıyor olmalı, ama işaret konumlanması cihazda görülmeden kesin değil. | Cihazda bakılmalı (ilk fırsatta bir iPhone) |
| 6 | DÜŞÜK | Şüphe | `app/kible.tsx:526-543` | iOS'ta konum servisleri tamamen kapalıyken kayıtlı konumla pusulaya geçiliyor. CLLocationManager heading servis kapalıyken veri vermeyebilir; 3 sn sonra "pusula yok" yedeğine düşer (ibre kuzeye göre sabit). Kırılma yok, davranış makul. | Bırakıldı |

## Kontrol ettim, sorun bulmadım

1. **Widget derlemesi:** Tek `@main` (`KuranYoluWidgets` WidgetBundle), `Button(intent:)`, `containerBackground`, `AppIntent` iOS 17 API'leri deploymentTarget 17.0 ile uyumlu; importlar tam; `systemExtraLarge`/`@unknown default` dalları derlenir. Codable/Equatable/Sendable uyumları tutarlı.
2. **JS → Swift sözleşmesi:** `namazWidgetV1`, `emirWidgetV1`, `emirRefreshV1` anahtarları ve tüm alan adları/tipleri birebir; `theme: null` → `String?`, `approximate` opsiyonel, süreler her iki tarafta ms. App Group `group.com.kuranapp.mobile` app.config.js, expo-target.config.js ve iki Swift dosyasında aynı.
3. **Emir widget'ı:** 84 dilim (14 gün × 6) + 24 yedek; ↻ dilim sonunda da çalışır (`endMs <= now` → +4 sa); yenileme bitişinde ayrı zaman çizelgesi girdisi; yedekler gün tohumuyla sabit; boş veri metni ve galeri önizlemesi (`isPreview` → örnek) var.
4. **Arapça hizalama:** `layoutDirection .rightToLeft` + `.leading` → sağa yaslı, 2/4 satır sınırı.
5. **Derin bağlantılar:** `kuranyolu://surah/S/ayah/A` → `app/surah/[surahId]/ayah/[ayahNumber].tsx` var; namaz widget'ı `kuranyolu://` (Ana Sayfa); scheme `kuranyolu`.
6. **Namaz widget'ı:** 16 günlük pencere, bitince `.never` + "Vakitler için uygulamayı açın"; yaklaşık yedek saat dilimi değişince/14 günden eskiyse gizleniyor; tema tercihi + sistem açık/koyu.
7. **İzinler:** NSLocationWhenInUseUsageDescription ve NSMotionUsageDescription TR (infoPlist + plugin) ve EN (`languages/en.json`) mevcut; "her zaman" konum istenmiyor; `NSLocationDefaultAccuracyReduced`. Kıble iOS'ta `watchHeadingAsync` (konum izni) + ivmeölçer (eğim uyarısı).
8. **Privacy manifest:** `NSPrivacyCollectedDataTypes` anahtar ve değer adlarının hepsi Apple'ın geçerli sabitleri; required-reason API kodları geçerli.
9. **iPad kapalı** (`supportsTablet: false`); widget-ekle iOS adımları iOS 17 ("+") ve 18 ("Düzenle → Widget Ekle") arayüzüyle uyumlu; kilit ekranı adımları doğru.
10. **Bildirim/arka plan:** 56 planlı bildirim < 64; planlamadan önce `cancelAll`; `timeSensitive` + entitlement; `expo-background-task` görevi global tanımlı, iOS'ta widget verisini de yazıyor; Android'e özgü widget görevi iOS'ta bilerek kapalı.

Denetim tamamlandı.

## Carbon ikinci görüşü (19:03–19:22) — Claude doğrulaması

Rapor: `2026-12-02-carbon-ios-denetim.md`. Kodla tek tek karşılaştırıldı.

**Düzeltildi:**
- Ayet hata ekranı "Geri" `router.back()` → `handleBack` (widget'tan soğuk açılış + çevrimdışı: yığın boş, düğme çalışmıyordu; Android'de de geçerli).
- Paylaşım modalı "Metin olarak paylaş": iOS'ta Share sayfası Modal kapanışından sonra (`onDismiss` + 600 ms yedek) açılır.
- Kıble: iOS'ta Konum Servisleri kapalıyken heading gelmezse "manyetometre yok" yerine Konum Servislerini açma metni (`noCompassLocOff` TR/EN). Kendi raporumdaki 6. maddenin mesaj kısmı Carbon'la doğrulandı.
- Karşılama ekranında dil değişince widget'lar yeniden yazılır.
- Kilit ekranı satır içi widget'ta "(~)" (3. madde artık düzeltildi; yuvarlak tür hâlâ yok, yer yok).
- Namaz widget'ı zaman çizelgesi `.atEnd` → `.after(+2 sa)` (3 sa'lik girdilerle 1 sa tampon).
- Emir ↻ dokunma alanı 44×32, alta taşma 6 pt (Arapça satırına binmesin); ↻ bitiş anı tam saniyeye yuvarlanır.
- TR widget adımları: "Araç Takımı Ekle" (Widget Ekle) — Apple'ın Türkçe arayüz terimi.

**Bırakıldı / sonraya:**
- iOS 18 Renkli (Tinted) mod ve StandBy'da orta Namaz widget'ının aktif vakit kutusu: muhtemel, cihazda görülmeden Swift tasarımına dokunulmadı.
- 7 gün sonunda bildirimler dursa "uygulamayı aç" hatırlatması: yeni özellik, sonraki sürüm.
- Widget galerisi cihaz dilini kullanıyor: düşük.
- `CFBundleVersion` uzantı eşitliği: EAS remote autoIncrement yönetiyor; ilk TestFlight yüklemesinde kontrol.
- `TARGETED_DEVICE_FAMILY "1,2"`, `GOOGLE_SERVICES_PLIST`: etkisiz (1.2.5 EAS iOS derlemesi bu ayarlarla geçti).
- Sistem fontu Uthmani işaretleri: iki rapor aynı şüphede; ilk iPhone fırsatında bakılacak.

Swift değişiklikleri derlenmedi; yalnız mevcut API'ler (`.after`, `.rounded(.up)`, `frame`) kullanıldı. tsc temiz, 710 test geçti.

## Carbon dar diff kontrolü (19:50–20:03) — Claude doğrulaması

Rapor: `2026-12-02-carbon-diff-kontrol.md`. Swift değişiklikleri (tipler, `.after`, `.rounded(.up)`, ↻ yerleşimi) sorunsuz bulundu. Üç bulgu doğrulandı ve düzeltildi:
- 4.1 ORTA: metin paylaşımı yedek zamanlayıcısı unmount'ta temizlenmiyordu (hızlı Geri/ayet değişiminde eski ayet paylaşımı açılabilirdi) → unmount'ta iptal, flush'ta clearTimeout.
- 4.2 DÜŞÜK: 600 ms yedek kapanış animasyonuyla yarışabiliyordu → 1500 ms (asıl yol `onDismiss`).
- 5.1 DÜŞÜK: karşılamada dil değişince planlı bildirimler de yeni dile (`rescheduleNotificationsForLanguageChange`; onboarding öncesi yan etkisiz).
tsc temiz, 710 test geçti.
