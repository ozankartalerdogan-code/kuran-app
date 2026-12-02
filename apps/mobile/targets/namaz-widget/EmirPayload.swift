import Foundation

struct EmirAyetItem: Codable, Equatable, Sendable {
    let key: String
    let surah: Int
    let ayah: Int
    let badge: String
    let arabic: String?
    let meal: String
    let a11y: String
}

struct EmirSlot: Codable, Equatable, Sendable {
    let startMs: Double
    let i: Int
}

struct EmirRefreshState: Codable, Equatable, Sendable {
    let extraIndex: Int
    let untilMs: Double
}

struct EmirWidgetPayload: Codable, Equatable, Sendable {
    let v: Int
    let lang: String
    let theme: String?
    let refreshA11y: String
    let emptyText: String
    let slots: [EmirSlot]
    let extras: [Int]
    let ayets: [EmirAyetItem]
    let writtenAtMs: Double?

    static let appGroupId = "group.com.kuranapp.mobile"
    static let defaultsKey = "emirWidgetV1"
    static let refreshKey = "emirRefreshV1"

    static func isPreferredTurkish() -> Bool {
        Locale.preferredLanguages.first?.hasPrefix("tr") == true
    }

    static func defaultEmptyText(isTurkish: Bool = isPreferredTurkish()) -> String {
        isTurkish ? "Ayet için uygulamayı açın" : "Open the app to load verses"
    }

    static func defaultRefreshA11y(isTurkish: Bool = isPreferredTurkish()) -> String {
        isTurkish ? "Başka bir emir ayeti göster" : "Show another command verse"
    }

    static func loadFromSharedDefaults() -> EmirWidgetPayload? {
        guard let defaults = UserDefaults(suiteName: appGroupId),
              let raw = defaults.string(forKey: defaultsKey),
              let data = raw.data(using: .utf8)
        else {
            return nil
        }
        guard let decoded = try? JSONDecoder().decode(EmirWidgetPayload.self, from: data),
              decoded.v == 1
        else {
            return nil
        }
        return decoded
    }

    static func loadRefreshState() -> EmirRefreshState? {
        guard let defaults = UserDefaults(suiteName: appGroupId),
              let raw = defaults.string(forKey: refreshKey),
              let data = raw.data(using: .utf8),
              let decoded = try? JSONDecoder().decode(EmirRefreshState.self, from: data)
        else {
            return nil
        }
        return decoded
    }

    static func saveRefreshState(_ state: EmirRefreshState) {
        guard let defaults = UserDefaults(suiteName: appGroupId),
              let data = try? JSONEncoder().encode(state),
              let raw = String(data: data, encoding: .utf8)
        else {
            return
        }
        defaults.set(raw, forKey: refreshKey)
    }

    static func sample(now: Date = Date()) -> EmirWidgetPayload {
        let isTr = isPreferredTurkish()
        let nowMs = now.timeIntervalSince1970 * 1000.0
        let badge = isTr ? "Kevser 108:2" : "Al-Kawthar 108:2"
        let meal = isTr
            ? "Öyleyse Rabb'in için namaz kıl ve kurban kes"
            : "So pray unto thy Lord, and sacrifice."
        let a11y = isTr
            ? "\(badge). \(meal). Ayeti uygulamada açmak için dokun."
            : "\(badge). \(meal). Tap to open the verse in the app."

        let sampleAyet = EmirAyetItem(
            key: "108:2",
            surah: 108,
            ayah: 2,
            badge: badge,
            arabic: "فَصَلِّ لِرَبِّكَ وَٱنْحَرْ",
            meal: meal,
            a11y: a11y
        )

        return EmirWidgetPayload(
            v: 1,
            lang: isTr ? "tr" : "en",
            theme: nil,
            refreshA11y: defaultRefreshA11y(isTurkish: isTr),
            emptyText: defaultEmptyText(isTurkish: isTr),
            slots: [EmirSlot(startMs: nowMs, i: 0)],
            extras: [0],
            ayets: [sampleAyet],
            writtenAtMs: nowMs
        )
    }
}

struct EmirViewState: Equatable, Sendable {
    let lang: String
    let theme: String?
    let emptyText: String
    let refreshA11y: String
    let ayet: EmirAyetItem?
}

enum EmirCalculator {
    static let slotDurationMs: Double = 4.0 * 3_600_000.0

    static func currentSlot(at nowMs: Double, in payload: EmirWidgetPayload) -> (slot: EmirSlot, endMs: Double)? {
        guard !payload.slots.isEmpty else { return nil }

        var activeIndex = 0
        for index in payload.slots.indices {
            if payload.slots[index].startMs <= nowMs {
                activeIndex = index
            } else {
                break
            }
        }

        let slot = payload.slots[activeIndex]
        let endMs = activeIndex + 1 < payload.slots.count
            ? payload.slots[activeIndex + 1].startMs
            : slot.startMs + slotDurationMs
        return (slot, endMs)
    }

    static func compute(now: Date, payload: EmirWidgetPayload?, refresh: EmirRefreshState?) -> EmirViewState {
        let fallbackTurkish = EmirWidgetPayload.isPreferredTurkish()
        let fallbackLang = fallbackTurkish ? "tr" : "en"

        guard let payload = payload else {
            return EmirViewState(
                lang: fallbackLang,
                theme: nil,
                emptyText: EmirWidgetPayload.defaultEmptyText(isTurkish: fallbackTurkish),
                refreshA11y: EmirWidgetPayload.defaultRefreshA11y(isTurkish: fallbackTurkish),
                ayet: nil
            )
        }

        let isTr = payload.lang == "tr"
        let resolvedEmpty = payload.emptyText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            ? EmirWidgetPayload.defaultEmptyText(isTurkish: isTr)
            : payload.emptyText
        let resolvedRefreshA11y = payload.refreshA11y.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            ? EmirWidgetPayload.defaultRefreshA11y(isTurkish: isTr)
            : payload.refreshA11y

        let nowMs = now.timeIntervalSince1970 * 1000.0

        // ↻ yenileme seçimi geçerli dilim bitene kadar önceliklidir.
        if let refresh = refresh,
           refresh.untilMs > nowMs,
           !payload.extras.isEmpty {
            let count = payload.extras.count
            let safePos = ((refresh.extraIndex % count) + count) % count
            let ayetIndex = payload.extras[safePos]
            if ayetIndex >= 0 && ayetIndex < payload.ayets.count {
                return EmirViewState(
                    lang: payload.lang,
                    theme: payload.theme,
                    emptyText: resolvedEmpty,
                    refreshA11y: resolvedRefreshA11y,
                    ayet: payload.ayets[ayetIndex]
                )
            }
        }

        if let current = currentSlot(at: nowMs, in: payload),
           current.slot.i >= 0 && current.slot.i < payload.ayets.count {
            return EmirViewState(
                lang: payload.lang,
                theme: payload.theme,
                emptyText: resolvedEmpty,
                refreshA11y: resolvedRefreshA11y,
                ayet: payload.ayets[current.slot.i]
            )
        }

        return EmirViewState(
            lang: payload.lang,
            theme: payload.theme,
            emptyText: resolvedEmpty,
            refreshA11y: resolvedRefreshA11y,
            ayet: nil
        )
    }
}
