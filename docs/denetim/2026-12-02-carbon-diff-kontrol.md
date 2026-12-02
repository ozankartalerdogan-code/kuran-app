# Dar iOS Diff Kontrolü (`fix/kible-vakit-denetim`)

Tarih: 2026-12-02
Kapsam: İki commit farkındaki iOS ve ilgili ortak katman değişikliklerinin dar kapsamlı incelemesi.

## 1. Swift Derleme ve Tip Kontrolü (`EmirWidget.swift`, `NamazWidget.swift`, `NamazViews.swift`)

**Sonuç:** Sorun yok.

- **Derleme hedefi ve API uyumu:** `apps/mobile/targets/namaz-widget/expo-target.config.js:6` üzerinde `deploymentTarget: "17.0"` tanımlıdır. `Button(intent:)` (`AppIntents` + `WidgetKit`), `.containerBackground(for: .widget)` ve `TimelineReloadPolicy.after(_:)` iOS 17 / Swift 5.9+ ile tam uyumludur.
- **`EmirWidget.swift:32-34` (`Double` ve `.rounded(.up)`):** `nowMs`, `current.endMs` (`EmirPayload.swift:132`) ve `EmirCalculator.slotDurationMs` (`EmirPayload.swift:130`) `Double` tipindedir. Ternary ifadesinin her iki kolu `Double` üretir; `FloatingPoint.rounded(.up)` ve `* 1000.0` sonucunda elde edilen `Double`, `EmirRefreshState(extraIndex: Int, untilMs: Double)` (`EmirPayload.swift:18-21`) imzasıyla birebir eşleşir.
- **`NamazWidget.swift:49` (`TimelineReloadPolicy.after` ve `TimeInterval`):** `now.addingTimeInterval(120 * 60)` çağrısında `120 * 60` tamsayı sabiti `TimeInterval` (`Double`, `7200.0`) olarak çıkarımlanır ve `Date` döndürür. `Timeline(entries:policy:)` bağlamında `.after(Date)` geçerlidir; 180 dakikalık girdi dizisinin 120. dakikasında yenileme istemesi yorum ve zaman çizelgesiyle tutarlıdır.
- **`NamazViews.swift:251` (`Bool` ve ternary içinde string interpolasyonu):** `NamazWidgetPayload.approximate` `Bool?` olsa da görünüm modelindeki `ComputedPrayerState.approximate` (`NamazPayload.swift:163, 280`) `payload.approximate == true` ile `Bool` tipine indirgenmiştir. `Text(prayer.approximate ? "\(prayer.name) \(prayer.time) (~)" : "\(prayer.name) \(prayer.time)")` ifadesinde `Text.init<S: StringProtocol>(_ content: S)` `@_disfavoredOverload` olduğundan derleyici belirsizliğe düşmeden `Text.init(_: LocalizedStringKey, ...)` overload'unu seçer ve her iki kol `LocalizedStringKey` olarak sorunsuz derlenir.

## 2. `EmirWidget` `untilMs` Yuvarlaması ve Karşılaştırmalar

**Sonuç:** Sorun yok.

- **JS tarafında `startMs` / `endMs` (`apps/mobile/src/widgets/iosEmirWidget.ts:122-136`):** Dilim başlangıçları `new Date(year, month, day, currentBlockHour + k * 4, 0, 0, 0).getTime()` ile dakika, saniye ve milisaniye `0` olacak şekilde üretilir; dolayısıyla tüm `slot.startMs` değerleri ve `slotDurationMs` (`14_400_000.0`) zaten `1000`'in tam katıdır (`current.endMs` tam saniyedir).
- **`futureSlots.contains { $0.startMs == refresh.untilMs }` (`EmirWidget.swift:124`):** Günümüz epoch milisaniyesi (~`1.8 × 10^12`, ~41 bit) ve saniyesi (~`1.8 × 10^9`, ~31 bit) IEEE 754 `Double` (53 bit significand) içinde kayıpsız tam sayı olarak temsil edilir. `current.endMs > nowMs` iken `(current.endMs / 1000.0).rounded(.up) * 1000.0` işlemi bit düzeyinde tam olarak `current.endMs` değerini korur; `futureSlots` içindeki bir sonraki dilimin `startMs` değeriyle `==` karşılaştırması kesindir ve çift girdi oluşmaz. Tüm dilimler geçmişte kaldığında (`current.endMs <= nowMs`) ise `futureSlots` zaten boştur ve `untilDate` için tekil bitiş girdisi eklenir.
- **Görünümde `refresh.untilMs > nowMs` (`EmirPayload.swift:173, 177`):** `Foundation.Date` içsel olarak `timeIntervalSinceReferenceDate` (`1970` farkı tam sayı `978_307_200.0`) saklar. `untilMs` tam saniye × `1000.0` olduğundan `Date(timeIntervalSince1970: refresh.untilMs / 1000.0)` → `entry.date.timeIntervalSince1970 * 1000.0` gidiş-dönüşü sıfır ULP hatasıyla tam `refresh.untilMs` değerini verir. Böylece bitiş girdisinde `refresh.untilMs > nowMs` kesin olarak `false` döner ve eski koddaki kayan nokta kaynaklı "yenileme ayetinde takılı kalma" riski ortadan kalkar.

## 3. `EmirWidget` `↻` Düğmesi Boyutu (`44×32`) ve Negatif Padding (`-6`)

**Sonuç:** Sorun yok.

- **Üst satır yüksekliği değişmez:** Önceki `frame(width: 44, height: 44)` + `.padding(.vertical, -12)` kombinasyonunun `HStack`'e bildirdiği layout yüksekliği `44 - 2 × 12 = 20 pt` idi. Yeni `frame(width: 44, height: 32)` + `.padding(.vertical, -6)` kombinasyonu da `32 - 2 × 6 = 20 pt` layout yüksekliği üretir. Dolayısıyla üst satır yüksekliği, `Text(ayet.badge)` ile dikey merkez hizası ve alttaki Arapça/meal bloklarının Y konumu değişmez.
- **Taşma ve dokunma alanı:** Dikey taşma üstte ve altta `12 pt`'den `6 pt`'ye inmiştir. Üstteki `6 pt` taşma iOS 17 standart widget kenar boşluğu (`16 pt`) içinde güvenle kalır; alttaki taşma ise `VStack` aralığı (`2 pt` medium / `4 pt` large) düşüldüğünde Arapça satırının üzerine en fazla `4 pt` / `2 pt` sarkar (önceden `10 pt` biniyor ve `widgetURL` dokunma alanını daraltıyordu). Dikey dokunma hedefi HIG'in `44 pt` tavsiyesinin altına (`32 pt`) inse de dar widget alanında satır çakışmasını önleyen bilinçli ve yerleşimi bozmayan bir tercihtir.

## 4. `AyahShareModal.tsx` iOS `Modal` `onDismiss` ve `flushText` Akışı

**Mimari doğrulama (RN 0.85.3 Fabric):**
- **`onDismiss` çağrılıyor mu?** Evet. `Modal.js:279-280` iOS'ta `this.state.isRendered === true` iken `visible={false}` olsa da `RCTModalHostView`'u ağaçta tutar; `RCTModalHostViewComponentView.mm:184-205, 300-301` ise `dismissViewControllerAnimated:YES` tamamlandığında C++ `eventEmitter->onDismiss` olayını gönderir ve `Modal.js:314-323` üzerinden `flushText` çağrılır.
- **Share sayfası iki kez açılabilir mi?** Hayır. `pendingText` bir `useRef(false)` nesnesidir; tek iş parçacıklı JS akışında ilk çalışan `flushText` çağrısı senkron olarak `pendingText.current = false` yaptığından ikinci tetikleyici (`600 ms` zamanlayıcı veya `onDismiss`) ilk satırdan döner.

Buna karşın "hiç açılmama" ve "unmount" sorularında iki bulgu vardır:

### Bulgu 4.1 — Bileşen unmount olduğunda temizlenmeyen zamanlayıcı başka ekranda Share sayfası açar
- **Önem:** ORTA
- **Emin:** Kesin
- **Konum:** `apps/mobile/src/components/AyahShareModal.tsx:68-79`
- **Somut senaryo:** Kullanıcı Ayet Detay ekranında Paylaş → "Metin Olarak Paylaş"a dokunur (`pendingText.current = true`, `onClose()` → `shareOpen = false`, `setTimeout(flushText, 600)` kurulur). Modalın `fade` kapanış animasyonu (~350 ms) bitmeden kullanıcı üst çubuktan Geri (`handleBack`) yapar ya da alt çubuktan Önceki/Sonraki ayete geçer (`[ayahNumber].tsx:516, 711` `setLoading(true)` erken dönüşü `<AyahShareModal>` bileşenini unmount eder). Unmount sırasında `onDismiss` çalışmaz; ancak zamanlayıcı `clearTimeout` ile temizlenmediği ve `pendingText.current` sıfırlanmadığı için 600 ms sonra unmount olmuş bileşenin eski closure'ından `onShareText()` çalışır ve kullanıcı başka ekrandayken veya yeni ayetteyken önceki ayetin paylaşım sayfası açılır.
- **Önerilen düzeltme:** Zamanlayıcıyı `timerRef` içinde saklayın; `flushText` çalıştığında `clearTimeout(timerRef.current)` çağırın ve `useEffect(() => () => { pendingText.current = false; if (timerRef.current) clearTimeout(timerRef.current); }, [])` ile unmount anında hem `pendingText`'i hem zamanlayıcıyı temizleyin (`onShareText` için de güncel ref tutun).

### Bulgu 4.2 — Kapanış animasyonu 600 ms'yi aşarsa Share sayfası hiç açılmaz ve `overlayBusy` kilidi açık kalır
- **Önem:** DÜŞÜK
- **Emin:** Kesin
- **Konum:** `apps/mobile/src/components/AyahShareModal.tsx:69-78` (etkilenen çağrı: `apps/mobile/app/ayah/[surahId]/[ayahNumber].tsx:632`)
- **Somut senaryo:** Ana iş parçacığı / React commit gecikmesi veya yavaşlatılmış animasyon nedeniyle UIKit `CrossDissolve` kapanışı 600 ms içinde bitmezse `setTimeout(flushText, 600)` `onDismiss`'ten önce çalışır, `pendingText.current = false` yapar ve `Share.share` çağırır. `RCTPresentedViewController()` (`RCTUtils.mm:670-677`) `isBeingDismissed == YES` olan modalı atlayıp `rootViewController` döndürse de `rootViewController` hâlâ dismissal geçişinde olduğundan UIKit `presentViewController` çağrısını (`RCTActionSheetManager.mm:76, 308`) sessizce düşürür. Birkaç milisaniye sonra gerçek `onDismiss` geldiğinde `pendingText.current` artık `false` olduğundan Share sayfası **hiç açılmaz**; ayrıca `completionWithItemsHandler` (`RCTActionSheetManager.mm:289`) çağrılmadığı için `[ayahNumber].tsx:632`'deki `withOverlayBusy(() => Share.share(...))` Promise'i çözülmez ve `overlayBusy` kilidi açık kalır.
- **Önerilen düzeltme:** RN 0.85 Fabric'te `onDismiss` güvenilir biçimde ateşlendiğinden yedek zamanlayıcıyı kaldırın veya yalnızca gerçek takılmalara karşı `1500 ms` gibi normal kapanış animasyonuyla yarışmayacak bir süreye çıkarın.

## 5. Diğer Değişikliklerin Kontrolü

- **`kible.tsx` (`noCompassLocOff`, `apps/mobile/app/kible.tsx:862`, `apps/mobile/src/i18n/strings/kible.ts:55, 111`):** Sorun yok. Kayıtlı konum varken sistem Konum Servisleri kapalıysa (`!servicesEnabled`, `kible.tsx:528-538`) `locationServicesOff = true` ile pusula adımına geçilir; `compassOk === false` olduğunda iOS'ta yanıltıcı "manyetometre yok" mesajı yerine Konum Servisleri uyarısı gösterilir (`app.config.js:31` `supportsTablet: false` olduğundan iOS için `*Tablet` anahtarı gerekmez).
- **`[ayahNumber].tsx` (`handleBack`, `apps/mobile/app/ayah/[surahId]/[ayahNumber].tsx:566-569, 751`):** Sorun yok. Widget veya derin bağlantıyla soğuk açılışta hata ekranına düşüldüğünde `router.canGoBack() === false` iken tepkisiz kalan `router.back()` yerine `router.replace("/(tabs)")` yedeğine sahip `handleBack` kullanılması üst çubukla tutarlıdır.
- **`daha-fazla.tsx` (`WIDGETS_SUPPORTED`, `apps/mobile/app/(tabs)/daha-fazla.tsx:19, 53`):** Sorun yok. iOS'ta `Platform.Version` `"16.4"`, `"17.2"` gibi `string` döner; `parseInt(String(Platform.Version), 10)` noktada durup ana sürümü doğru okur (`16 < 17`, `17 >= 17`). Tur hedefleri (`more.appSection`, `item.action === "restartTour"`) öğe indeksine bağlı olmadığından iOS 16'da satırın gizlenmesi turu etkilemez.
- **`mushafText.ts` (`vakifBosluguKoru`, `apps/mobile/src/lib/mushafText.ts:63-65`, `EmirAyetWidget.tsx:146`, `iosEmirWidget.ts:87`):** Sorun yok. Sistem fontuyla çizilen widget'larda KFGQPC'ye özgü kod noktası eşlemesini (`TANZIL_KFGQPC_UYUM`) uygulamadan yalnız `U+06D6–U+06DC` vakıf işaretleri öncesindeki boşluğu `U+00A0` (NBSP) yapmak, işaretin satır başında tabansız kalıp `U+25CC` kesikli daireyle çizilmesini önler; izleyen normal boşluk korunduğundan satır kırma vakıf işaretinden sonra doğal olarak sürer.
- **`onboarding.tsx` (dil → widget yenileme, `apps/mobile/app/onboarding.tsx:16, 110`):** Widget yenileme akışında sorun yok (`setLangPreference(l)` sonrası iOS'ta `refreshPrayerWidgetsNow()` → `writeIosWidgetPayload()` hem `namazWidgetV1` hem `emirWidgetV1` verisini yeni dilde yazar ve `ExtensionStorage.reloadWidget()` çağırır). Yalnız bildirim eşitlemesiyle ilgili düşük önemli bir uç durum vardır:

### Bulgu 5.1 — Onboarding `slow` durumunda dil değiştirilirse arka planda kurulan bildirimler eski dilde kalabilir
- **Önem:** DÜŞÜK
- **Emin:** Kesin
- **Konum:** `apps/mobile/app/onboarding.tsx:82-88, 110`
- **Somut senaryo:** Kullanıcı 2. adımda "Bildirimleri Aç"a dokunduğunda izinler verilir, ancak GPS/ağ 12 saniyeyi aşarsa `outcome === "slow"` döner (`busy = false`, `locked.current = false`), arka planda ise `enablePrayerNotificationsFirstRun` (`namazNotifications.ts:594-624`) tamamlanıp bildirimleri ilk dilde planlar. Kullanıcı `result === "slow"` ekranında etkin durumda olan sağ üst dil seçiciden dili değiştirip "Devam"a basarsa widget'lar yeni dile geçer; ancak `daha-fazla.tsx:127`'nin aksine `rescheduleNotificationsForLanguageChange()` çağrılmadığından planlı bildirimler bir sonraki uygulama açılışı/ön plana geliş kontrolüne kadar eski dilde kalır.
- **Önerilen düzeltme:** `onboarding.tsx:110` satırındaki `Promise.all` içine `rescheduleNotificationsForLanguageChange()` ekleyin (bildirim henüz etkinleştirilmemişken `namazNotifications.ts:656-660` `interactive === false` ile yan etkisiz biçimde hemen döner; `slow` sonrası kurulmuşsa kuyruk sırasıyla yeni dilde yeniden planlar).

Kontrol tamamlandı.
