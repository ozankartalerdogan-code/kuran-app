# iPhone "Emir Ayetleri" Widget'ı Denetim Raporu

- **Denetçi:** Neon (Salt-okuma kod denetimi)
- **Tarih:** 2026-12-02
- **Kapsam:** iOS `EmirWidget` + `EmirPayload` + `NamazWidget` (WidgetBundle) + `expo-target.config.js` + `iosEmirWidget.ts` + `iosWidget.ts` (Android eşlenikleriyle karşılaştırmalı)
- **Platform Özeti:**
  - **iOS:** 2 Yüksek, 3 Orta, 2 Düşük bulgu tespit edildi. Xcode 26 / iOS 26 SDK derlemesini durduracak kesin bir sözdizimi/tip hatası görülmedi; ancak çalışma zamanı (3 gün sonrası `↻` kilidi ve Arapça metnin sola yaslanması) için 2 yüksek öncelikli düzeltme önerilir.
  - **Android:** Bu değişikliklerden etkilenen bir sorun bulunmadı; Android `EmirAyetWidget.tsx`, `emirRotation.ts` ve `widget-task-handler.tsx` izole ve tutarlı çalışmaya devam ediyor.

---

## Sorulara Kısa Yanıtlar

1. **Derleme (Xcode 26 / iOS 26 SDK, Swift 5 / 6):** Derlenmesi beklenir (`kesin`). `@bacons/apple-targets` 5.0.0, widget hedefini `SWIFT_VERSION = 5.0` ve `PBXFileSystemSynchronizedRootGroup` ile oluşturduğu için `targets/namaz-widget/` altındaki tüm `.swift` dosyaları otomatik olarak aynı modülde derlenir (`Color(hex:)` erişilebilir, `@main` yalnız `KuranYoluWidgets`'ta tekildir). Swift 6 dil kipinde de yeni yazılan tipler (`Sendable`, `static let title`) uyumludur.
2. **Davranış:** 4 saatlik yerel dilim eşleşmesi (DST dahil), tema ve derin bağlantı (`kuranyolu://surah/S/ayah/A`) doğru kurgulanmıştır; ancak 3 günlük ufuk dolunca `↻` tuşunun çalışmaması, çok satırlı Arapça ayetlerin sola yaslanması ve uygulama açılınca seçili `↻` ayetinin değişmesi gibi gerçek çalışma zamanı hataları vardır (aşağıda listelendi).
3. **App Review:** Doğrudan ret sebebi olacak bir ihlal görülmedi. Ancak `EmirRefreshIntent`'in Kestirmeler (Shortcuts) uygulamasında İngilizce başlıkla (`"Show Another Verse"`) görünür kalması kalite/yerelleştirme riski oluşturur (Bulgu 4).
4. **Namaz Widget'ına Etki:** Mevcut Namaz Vakitleri widget'ını bozacak bir değişiklik bulunmadı (detaylar rapor sonundaki kontrol listesinde).

---

## Bulgular

### Bulgu 1 — 3 günlük veri ufku dolunca `↻` (yenile) tuşu tamamen çalışmaz hale geliyor
- **Önem:** YÜKSEK
- **Platform:** iOS
- **Dosya:Satır:** `apps/mobile/targets/namaz-widget/EmirPayload.swift:132-149`, `EmirPayload.swift:176-178`, `apps/mobile/targets/namaz-widget/EmirWidget.swift:17-33`, `apps/mobile/src/widgets/iosEmirWidget.ts:12-13`
- **Emin olma derecesi:** kesin

**Kullanıcı ne yaşar:** Kullanıcı uygulamayı 3 gün boyunca açmazsa (ve iOS arka plan görevini çalıştırmazsa) widget son ayette donup kalır; üstelik kullanıcı yeni bir ayet görmek için sağ üstteki `↻` tuşuna ne kadar dokunursa dokunsun ayet hiç değişmez, tuş bozukmuş gibi davranır.

**Teknik ayrıntı ve somut senaryo:**
- **Senaryo:** Herhangi bir iPhone'da kullanıcı uygulamayı Pazartesi 10:00'da açar (18 dilim = Perşembe 08:00'e kadar yazılır). Kullanıcı Perşembe 10:00'a kadar uygulamayı tekrar açmaz (Düşük Güç Modu veya iOS BGTaskScheduler kısıtıyla arka plan yenilemesi de çalışmamıştır).
- `EmirCalculator.currentSlot(at: nowMs, in: payload)` son dilimi (18. dilim: Perşembe 04:00) bulur ve `endMs` değerini `slot.startMs + 4 saat` (Perşembe 08:00) olarak döndürür. Bu zaman artık geçmiştedir (`endMs < nowMs`).
- Kullanıcı `↻` tuşuna dokunduğunda `EmirRefreshIntent.perform()` bu geçmişteki `current.endMs` değerini `EmirRefreshState.untilMs` olarak kaydeder.
- WidgetKit zaman çizelgesini yeniden yüklediğinde `EmirCalculator.compute()` içindeki `refresh.untilMs > nowMs` koşulu `false` döner; kaydedilen yenileme durumu yok sayılır ve widget aynı son ayeti göstermeye devam eder (havuzda 24 yedek ayet hazır beklediği halde).

**Önerilen düzeltme:**
- `EmirRefreshIntent.perform()` içinde `current.endMs` şu andan küçük veya eşitse, `untilMs` değerini geçmiş bir tarih yerine şu andan itibaren bir dilim süresi sonrasına (ör. `nowMs + slotDurationMs`) sabitleyin.
- Ek olarak, `iosEmirWidget.ts` içindeki `HORIZON_DAYS` değerini 3 gün (18 dilim) yerine 7–14 gün (42–84 dilim) yapmak, kullanıcı uygulamayı birkaç gün açmadığında bile otomatik rotasyonun kesilmemesini sağlar (JSON boyutu UserDefaults sınırının çok altında kalır).

---

### Bulgu 2 — Çok satırlı Arapça ayetler sağa değil sola yaslı görünüyor
- **Önem:** YÜKSEK
- **Platform:** iOS
- **Dosya:Satır:** `apps/mobile/targets/namaz-widget/EmirWidget.swift:174-182`
- **Emin olma derecesi:** kesin

**Kullanıcı ne yaşar:** Widget galerisindeki tek satırlık önizleme ayeti (`Kevser 108:2`) düzgün sağa yaslı görünse de, ana ekrana eklendiğinde birden fazla satıra sığan gerçek Arapça ayetlerin satırları sağdan değil soldan hizalanmış (bozuk) görünür.

**Teknik ayrıntı ve somut senaryo:**
- **Senaryo:** Türkçe veya İngilizce (soldan sağa) sistem diline sahip herhangi bir iPhone'da, 2 veya daha fazla satıra yayılan herhangi bir emir ayeti (ör. `Yûnus 10:101`, `Hûd 11:114` — havuzdaki ayetlerin büyük çoğunluğu).
- `EmirWidget.swift:177-178` satırlarında `Text(arabic)` üzerine önce `.multilineTextAlignment(.trailing)`, hemen dışına `.environment(\.layoutDirection, .rightToLeft)` uygulanmış.
- SwiftUI'da `.environment(\.layoutDirection, .rightToLeft)` kendisinden önceki (içindeki) görünüme etki eder. Sağdan sola (RTL) düzende `.leading` **sağ**, `.trailing` ise **sol** kenar anlamına gelir.
- Bu nedenle `.multilineTextAlignment(.trailing)` çok satırlı Arapça metni **sola** yaslar. Dışarıdaki `.frame(maxWidth: .infinity, alignment: .trailing)` ise ortamın dışında kaldığı için tek satırlık önizleme metnini sağa iter ve hatayı önizlemede gizler (Arapça/İbranice iPhone'da dış frame de sola yaslar).

**Önerilen düzeltme:**
- `.environment(\.layoutDirection, .rightToLeft)` kullanılıyorsa çok satırlı hizalamayı `.multilineTextAlignment(.leading)` yapın ve `.frame(maxWidth: .infinity, alignment: .leading)` değiştiricisini de RTL ortamının içine alın (böylece hem LTR hem RTL sistem dillerinde Arapça metin her zaman sağa yaslı olur).

---

### Bulgu 3 — `↻` ile seçilen ayet, kullanıcı uygulamayı açınca bambaşka bir ayete atlıyor
- **Önem:** ORTA
- **Platform:** iOS
- **Dosya:Satır:** `apps/mobile/src/widgets/iosWidget.ts:141-148`, `apps/mobile/src/widgets/iosEmirWidget.ts:123-131`, `apps/mobile/targets/namaz-widget/EmirPayload.swift:36`, `EmirPayload.swift:176-191`, `apps/mobile/app/_layout.tsx:366-371`
- **Emin olma derecesi:** kesin

**Kullanıcı ne yaşar:** Kullanıcı widget üzerinde `↻` tuşuna basıp beğendiği bir ayete gelir, ardından o ayetin tefsirini/detayını okumak için widget'a dokunup uygulamayı açar; ana ekrana döndüğünde az önce dokunduğu ayetin kaybolup yerine bambaşka rastgele bir ayetin geldiğini görür.

**Teknik ayrıntı ve somut senaryo:**
- **Senaryo:** Herhangi bir iPhone'da kullanıcı saat 09:00'da widget'ta `↻` tuşuna basar (`emirRefreshV1` içinde `extraIndex: 0, untilMs: 12:00` saklanır) ve ardından widget'a dokunarak uygulamayı açar (veya uygulamayı arka plandan öne getirir).
- `app/_layout.tsx:367-370` her `AppState === "active"` geçişinde `refreshPrayerWidgetsNow()` → `writeIosWidgetPayload()` çağırır.
- `writeIosWidgetPayload()` her seferinde `buildIosEmirPayload()` ile 24 adet **yeni rastgele** `extras` dizisi üretip `emirWidgetV1`'i ezer ve `reloadWidget()` çağırır; fakat `emirRefreshV1` anahtarına dokunmaz.
- Widget yeniden çizildiğinde `emirRefreshV1` hâlâ geçerli (`untilMs > nowMs`) olduğu için yeni rastgele `extras` dizisinin `extraIndex`'inci elemanını gösterir — yani kullanıcının seçtiği ayet sessizce başka bir rastgele ayetle değişir.

**Önerilen düzeltme:**
- İki yaklaşımdan biri seçilmeli: (a) `extras` listesi her uygulama açılışında `Math.random()` ile yeniden üretilmek yerine gün/dilim tabanlı deterministik bir tohumla üretilsin (böylece `extraIndex` aynı dilimde her zaman aynı ayete karşılık gelir), veya (b) `emirRefreshV1` içinde indeks yerine seçilen ayetin `verse_key` değeri (veya doğrudan `EmirAyetItem` özeti) saklansın ve uygulama yeniden yazarken dil değişmediyse mevcut seçimi korusun.

---

### Bulgu 4 — `EmirRefreshIntent` Kestirmeler (Shortcuts) uygulamasında gizlenmemiş ve başlığı İngilizce
- **Önem:** ORTA
- **Platform:** iOS
- **Dosya:Satır:** `apps/mobile/targets/namaz-widget/EmirWidget.swift:5-7`
- **Emin olma derecesi:** kesin

**Kullanıcı ne yaşar:** Türkçe dil kullanan bir iPhone kullanıcısı Kestirmeler (Shortcuts) uygulamasında veya Siri aramasında Kuran Yolu altında İngilizce **"Show Another Verse"** adında bir eylem görebilir; bunu çalıştırdığında ekranda hiçbir geri bildirim almaz (widget kurulu değilse tamamen işlevsiz kalır).

**Teknik ayrıntı ve somut senaryo:**
- **Senaryo:** iOS 17+ cihazda Kestirmeler uygulamasını açıp "Kuran Yolu" arayan veya App Store inceleme ekibinin Siri/Kestirmeler entegrasyonunu kontrol ettiği senaryo.
- `AppIntent` protokolünde `isDiscoverable` varsayılan olarak `true` gelir. `EmirRefreshIntent` yalnızca widget içi `↻` düğmesi için yazılmıştır; `static let isDiscoverable: Bool = false` tanımlanmadığı için sistem tarafından genel bir Kestirme eylemi olarak dizinlenebilir.
- Ayrıca `static let title: LocalizedStringResource = "Show Another Verse"` metni için `targets/namaz-widget/` içinde Türkçe yerelleştirme kataloğu (`Localizable.xcstrings` / `tr.lproj`) bulunmadığından Türkçe cihazlarda da İngilizce görünür.

**Önerilen düzeltme:**
- `EmirRefreshIntent` içine `static let isDiscoverable: Bool = false` (Swift 6 eşzamanlılık uyumlu) eklenerek bu dahili widget eyleminin Kestirmeler/Siri listesinde görünmesi engellenmelidir.

---

### Bulgu 5 — Orta boy (`.systemMedium`) widget'ta uzun ayetlerin sıkışması ve `↻` dokunma alanının darlığı
- **Önem:** ORTA
- **Platform:** iOS
- **Dosya:Satır:** `apps/mobile/targets/namaz-widget/EmirWidget.swift:150-196`
- **Emin olma derecesi:** muhtemel

**Kullanıcı ne yaşar:** Orta boy widget'ta uzun bir emir ayeti geldiğinde meal yazısı iyice küçülüp 2–3 satırda "…" ile kesilebilir. Ayrıca sağ üstteki `↻` simgesine dokunmak isteyen kullanıcı biraz kenara dokunursa ayet yenilenmek yerine yanlışlıkla uygulama açılabilir.

**Teknik ayrıntı ve somut senaryo:**
- **Senaryo:** Özellikle iPhone SE / mini ve 6.1" ekranlı iPhone'larda `.systemMedium` boyutu (~141–158 pt toplam yükseklik; iOS 17+ varsayılan widget kenar boşlukları düşüldüğünde ~110–126 pt kullanılabilir yükseklik).
- Üst satırdaki `HStack`, `32×32` pt `↻` düğmesi yüzünden 32 pt yer kaplar. 2 satır harekeli Arapça (~48–52 pt) + boşluklar (8 pt) düşüldüğünde meal için yalnızca ~25–38 pt kalır; oysa `lineLimit(4)` + `12 pt` font ~60 pt ister. SwiftUI `minimumScaleFactor(0.8)` ile meali ~9.6 pt'ye kadar küçültür ve kalanı keser.
- `↻` düğmesinin dokunma alanı `32×32` pt olarak verilmiştir (`EmirWidget.swift:165`); Apple İnsan Arayüzü İlkeleri (HIG) en az `44×44` pt dokunma hedefi önerir (Android'de bile `36×36` dp kullanılmıştır). Kenardan kaçan dokunuş doğrudan dışarıdaki `.widgetURL(targetURL)` bağlantısını tetikleyip uygulamayı açar.

**Önerilen düzeltme:**
- Orta boyda (`.systemMedium`) meal satır sınırını ve üst satır boşluğunu gerçek 6.1" ve SE boyutlarına göre optimize edin (ör. başlık satırını dikeyde sıkılaştırıp `↻` düğmesinin dokunma hedefini negatif dikey dolgu veya üst-sağ hizalama ile ~40–44 pt'ye yaklaştırın; orta boyda `minimumScaleFactor` alt sınırını okunabilirlik için 0.85 civarında tutun).

---

### Bulgu 6 — 18. (son) dilimde `↻` basıldığında dilim bitişinde zaman çizelgesi girdisi üretilmiyor
- **Önem:** DÜŞÜK
- **Platform:** iOS
- **Dosya:Satır:** `apps/mobile/targets/namaz-widget/EmirWidget.swift:109-116`
- **Emin olma derecesi:** kesin

**Kullanıcı ne yaşar:** Kullanıcı uygulamayı açmadan 3. günün son 4 saatlik dilimine ulaşıp `↻` tuşuna bastığında, o dilim bitse bile widget yenilenen ayetten otomatik çıkış yapmaz (Bulgu 1 ile birleşince aynı ayette sabit kalır).

**Teknik ayrıntı ve somut senaryo:**
- **Senaryo:** Son dilim (18. dilim) aktifken `validPayload.slots.filter { $0.startMs > nowMs }` boş dizi döner; `getTimeline` yalnızca `now` anı için tek bir girdi üretir ve `policy: .never` verir.
- Bu nedenle `refresh.untilMs` zamanı geldiğinde WidgetKit'in ekranı yeniden çizeceği bir zaman çizelgesi girdisi yoktur.

**Önerilen düzeltme:**
- `refresh` aktifse ve `refresh.untilMs > nowMs` olmasına rağmen `futureSlots` içinde `refresh.untilMs` zamanına karşılık gelen bir girdi yoksa, `refresh.untilMs` zamanı için ek bir zaman çizelgesi girdisi ekleyin (Bulgu 1'deki ufuk uzatmasıyla birlikte bu kenar durum neredeyse hiç yaşanmaz).

---

### Bulgu 7 — Osmani imlâlı Arapça metnin iOS sistem fontunda (`.system`) görünümü doğrulanmalı
- **Önem:** DÜŞÜK
- **Platform:** iOS
- **Dosya:Satır:** `apps/mobile/targets/namaz-widget/EmirWidget.swift:174-175`
- **Emin olma derecesi:** şüphe

**Kullanıcı ne yaşar:** `emirAyetleri.json` içindeki Osmani imlâ işaretleri (ör. küçük yuvarlak sükûn `۟`, dik üstün `ـٰ`, secavend durakları `ۖ` `ۚ`, hizb işareti `۞`) iOS'un varsayılan sistem Arapça fontunda bazı harflerle hafif kayık veya noktalı daire şeklinde görünebilir.

**Teknik ayrıntı ve somut senaryo:**
- **Senaryo:** Gerçek iPhone cihazında (iOS 17/18/26) farklı ayetlerle `EmirWidget` önizlemesi.
- Uygulama içinde `UthmanicHafs.ttf` / `Amiri` fontları kullanılırken (`app/_layout.tsx:282-288`), widget hedefi yalnızca sistem fontunu (`.system`) kullanır (Android widget'ı da aynı şekilde sistem fontu kullanır).
- **Doğrulanması gereken:** İlk TestFlight kurulumunda uzun ve bol harekeli birkaç ayetin (ör. `10:53`, `11:41`, `12:87`) iOS sistem fontunda bozulmadan çizildiği gözle kontrol edilmelidir.

**Önerilen düzeltme:**
- TestFlight cihaz testinde görsel bozulma saptanırsa, `UthmanicHafs` veya `Amiri` fontu widget hedefine eklenebilir (widget bellek sınırını etkilemez); sorun yoksa mevcut sistem fontu korunabilir.

---

## Kontrol Ettim, Sorun Bulmadım

Aşağıdaki alanlar kod üzerinden satır satır incelendi ve hata tespit edilmedi:

- **Xcode hedef yapılandırması ve `.swift` dosyalarının derlenmesi (`@bacons/apple-targets` 5.0.0):** `with-xcode-changes.js` widget hedefi için `PBXFileSystemSynchronizedRootGroup` oluşturuyor; `Info.plist` ve `expo-target.config.js` dışındaki tüm `.swift` dosyaları (`EmirPayload.swift`, `EmirWidget.swift`, `NamazPayload.swift`, `NamazViews.swift`, `NamazWidget.swift`) aynı hedefe ve aynı Swift modülüne otomatik dahil ediliyor.
- **`Color(hex:)` erişimi ve sembol çakışması:** `NamazViews.swift`'teki `Color(hex:)` uzantısı `internal` erişime sahip olduğu için `EmirWidget.swift` tarafından doğrudan kullanılabilir. İki widget arasında tip, sabit veya UserDefaults anahtarı çakışması yok (`namazWidgetV1` vs `emirWidgetV1` / `emirRefreshV1`).
- **`@main` ve `WidgetBundle` geçişi:** `@main` yalnızca `NamazWidget.swift`'teki `KuranYoluWidgets: WidgetBundle` üzerinde tanımlı. `NamazWidget`'ın `kind` değeri (`"NamazWidget"`) ve uzantı bundle kimliği (`.namazwidget`) değişmediği için mevcut kullanıcıların ana ekran ve kilit ekranındaki Namaz widget'ları güncellemede bozulmaz.
- **Swift 5 / Swift 6 derleme ve `Sendable` uyumu:** `@bacons/apple-targets` widget hedefini `SWIFT_VERSION = 5.0` ile kurar. Tüm yeni veri modelleri (`EmirAyetItem`, `EmirSlot`, `EmirRefreshState`, `EmirWidgetPayload`, `EmirViewState`) `Sendable` uyumludur; `EmirRefreshIntent` depolanan özellik içermez ve `static let title` kullanır. `deploymentTarget: "17.0"` ayarı `Button(intent:)` ve `.containerBackground(for: .widget)` API'leriyle uyumludur.
- **`AppIntents` framework bağlantısı:** Hem `expo-target.config.js` hem `@bacons/apple-targets` widget varsayılanları `AppIntents` framework'ünü hedefe ekliyor.
- **4 saatlik yerel dilim zamanlaması ve DST geçişi:** `iosEmirWidget.ts` yerel saat kurucusu (`new Date(y, m, d, hour, 0, 0, 0)`) kullandığı için yaz/kış saati geçişlerinde saat kayması oluşmaz; `currentEmirAyet(slotDate)` Android ile birebir aynı ayeti üretir. Normal dilimlerde (1.–17. dilim) `refresh.untilMs` tam sonraki dilimin `startMs` değerine eşit olduğundan dilim bitişinde yenileme durumu temizlenir ve sıradaki planlı ayete geçilir.
- **WidgetKit `↻` etkileşimli yenileme akışı:** iOS 17+ WidgetKit, `Button(intent:)` ile tetiklenen `AppIntent.perform()` tamamlandığında ilgili widget'ın zaman çizelgesini otomatik yeniden yükler ve bu yenilemeler günlük bütçeden düşmez.
- **Namaz widget'ının izolasyonu:** `iosWidget.ts`'teki `writeIosWidgetPayload`, namaz ve emir payload yazımlarını ayrı `try/catch` bloklarına almıştır; birindeki hata diğerini engellemez. `ExtensionStorage.reloadWidget()` parametresiz çağrıldığından `WidgetCenter.shared.reloadAllTimelines()` her iki widget'ı da günceller.
- **Derin bağlantı (`kuranyolu://surah/S/ayah/A`):** `app.config.js`'te `scheme: 'kuranyolu'` tanımlı; `app/surah/[surahId]/ayah/[ayahNumber].tsx` rotası `app/_layout.tsx`'te kayıtlı ve `/ayah/${surahId}/${ayahNumber}` ekranına yönlendiriyor; ilk kurulum (onboarding) tamamlanmadıysa `NavigationGate` derin bağlantıyı saklayıp sonrasında açıyor.
- **Tema (açık / koyu / sistem):** `useColors.ts` tema değişiminde `refreshPrayerWidgetsNow()` → `writeIosWidgetPayload()` çağırarak yeni temayı her iki iOS widget'ına yazıyor; `EmirPalette.resolve` `light` / `dark` / `nil` (sistem) değerlerini doğru işliyor.
- **Erişilebilirlik (VoiceOver):** `EmirWidgetEntryView` içinde rozet metni `accessibilityHidden(true)` ile gizlenip gövdede tek bir `ayet.a11y` etiketi verilmiş; `↻` düğmesi kendi yerelleştirilmiş `refreshA11y` etiketini taşıyor.
- **Uygulama içi yardım ekranı (`widget-ekle.tsx` / `misc1.ts`):** iOS ekleme adımları hem Namaz Vakitleri hem Emir Ayetleri'ni, kilit ekranı bölümü ise yalnızca desteklenen Namaz Vakitleri'ni doğru biçimde anlatıyor.
- **İlk kurulum / boş veri durumu ve önizleme:** Payload yokken widget boş durum metnini gösterip dokununca `kuranyolu://` ile uygulamayı açıyor; galeri önizlemesinde (`placeholder` / `isPreview`) gerçekçi `Kevser 108:2` örneği gösteriliyor.
