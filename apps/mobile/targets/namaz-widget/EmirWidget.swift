import AppIntents
import SwiftUI
import WidgetKit

struct EmirRefreshIntent: AppIntent {
    static let title: LocalizedStringResource = "Show Another Verse"
    static let isDiscoverable: Bool = false

    init() {}

    func perform() async throws -> some IntentResult {
        guard let payload = EmirWidgetPayload.loadFromSharedDefaults(),
              !payload.extras.isEmpty
        else {
            return .result()
        }

        let nowMs = Date().timeIntervalSince1970 * 1000.0
        guard let current = EmirCalculator.currentSlot(at: nowMs, in: payload) else {
            return .result()
        }

        let prev = EmirWidgetPayload.loadRefreshState()
        let nextIndex: Int
        if let prev = prev, prev.untilMs > nowMs {
            nextIndex = (prev.extraIndex + 1) % payload.extras.count
        } else {
            nextIndex = 0
        }

        // Tam saniyeye yuvarla: Date(ms/1000) → ms gidiş-dönüşünde kayan nokta kayması olmasın.
        let untilMs = (current.endMs <= nowMs
            ? (nowMs + EmirCalculator.slotDurationMs) / 1000.0
            : current.endMs / 1000.0).rounded(.up) * 1000.0

        EmirWidgetPayload.saveRefreshState(
            EmirRefreshState(extraIndex: nextIndex, untilMs: untilMs)
        )
        return .result()
    }
}

private struct EmirPalette {
    let bg: Color
    let text: Color
    let textSecondary: Color
    let textMuted: Color
    let accent: Color

    static let light = EmirPalette(
        bg: Color(hex: 0xfffdf6),
        text: Color(hex: 0x1c1917),
        textSecondary: Color(hex: 0x44403c),
        textMuted: Color(hex: 0x78716c),
        accent: Color(hex: 0x059669)
    )

    static let dark = EmirPalette(
        bg: Color(hex: 0x1c1917),
        text: Color(hex: 0xfafaf9),
        textSecondary: Color(hex: 0xd6d3d1),
        textMuted: Color(hex: 0xa8a29e),
        accent: Color(hex: 0x10b981)
    )

    static func resolve(theme: String?, colorScheme: ColorScheme) -> EmirPalette {
        if theme == "light" { return .light }
        if theme == "dark" { return .dark }
        return colorScheme == .dark ? .dark : .light
    }
}

struct EmirTimelineEntry: TimelineEntry {
    let date: Date
    let payload: EmirWidgetPayload?
    let refresh: EmirRefreshState?
}

struct EmirTimelineProvider: TimelineProvider {
    func placeholder(in context: Context) -> EmirTimelineEntry {
        let now = Date()
        return EmirTimelineEntry(date: now, payload: EmirWidgetPayload.sample(now: now), refresh: nil)
    }

    func getSnapshot(in context: Context, completion: @escaping (EmirTimelineEntry) -> Void) {
        let now = Date()
        if context.isPreview {
            completion(EmirTimelineEntry(date: now, payload: EmirWidgetPayload.sample(now: now), refresh: nil))
            return
        }
        let payload = EmirWidgetPayload.loadFromSharedDefaults() ?? EmirWidgetPayload.sample(now: now)
        let refresh = EmirWidgetPayload.loadRefreshState()
        completion(EmirTimelineEntry(date: now, payload: payload, refresh: refresh))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<EmirTimelineEntry>) -> Void) {
        let now = Date()
        let nowMs = now.timeIntervalSince1970 * 1000.0
        let payload = EmirWidgetPayload.loadFromSharedDefaults()
        let refresh = EmirWidgetPayload.loadRefreshState()

        guard let validPayload = payload,
              !validPayload.ayets.isEmpty,
              !validPayload.slots.isEmpty
        else {
            let entry = EmirTimelineEntry(date: now, payload: payload, refresh: refresh)
            completion(Timeline(entries: [entry], policy: .never))
            return
        }

        var entries: [EmirTimelineEntry] = [
            EmirTimelineEntry(date: now, payload: validPayload, refresh: refresh)
        ]

        let futureSlots = validPayload.slots.filter { $0.startMs > nowMs }
        for slot in futureSlots {
            let slotDate = Date(timeIntervalSince1970: slot.startMs / 1000.0)
            entries.append(EmirTimelineEntry(date: slotDate, payload: validPayload, refresh: refresh))
        }

        // Aktif ↻ yenilemesi gelecek dilim başlangıçlarıyla örtüşmüyorsa bitiş anında da girdi üret.
        if let refresh = refresh,
           refresh.untilMs > nowMs,
           !futureSlots.contains(where: { $0.startMs == refresh.untilMs }) {
            let untilDate = Date(timeIntervalSince1970: refresh.untilMs / 1000.0)
            entries.append(EmirTimelineEntry(date: untilDate, payload: validPayload, refresh: refresh))
            entries.sort { $0.date < $1.date }
        }

        let hasFutureEntry = entries.contains { $0.date > now }
        let policy: TimelineReloadPolicy = hasFutureEntry ? .atEnd : .never
        completion(Timeline(entries: entries, policy: policy))
    }
}

struct EmirWidgetEntryView: View {
    let entry: EmirTimelineEntry

    @Environment(\.widgetFamily) private var family
    @Environment(\.colorScheme) private var colorScheme

    private static let appURL = URL(string: "kuranyolu://")

    var body: some View {
        let state = EmirCalculator.compute(now: entry.date, payload: entry.payload, refresh: entry.refresh)
        let palette = EmirPalette.resolve(theme: state.theme, colorScheme: colorScheme)
        let targetURL: URL? = {
            if let ayet = state.ayet {
                return URL(string: "kuranyolu://surah/\(ayet.surah)/ayah/\(ayet.ayah)") ?? Self.appURL
            }
            return Self.appURL
        }()

        content(state: state, palette: palette)
            .widgetURL(targetURL)
            .containerBackground(for: .widget) {
                palette.bg
            }
    }

    @ViewBuilder
    private func content(state: EmirViewState, palette: EmirPalette) -> some View {
        if let ayet = state.ayet {
            let isLarge = family == .systemLarge

            VStack(alignment: .leading, spacing: isLarge ? 4 : 2) {
                HStack(alignment: .center, spacing: 6) {
                    Text(ayet.badge)
                        .font(.system(size: 11, weight: .bold))
                        .foregroundStyle(palette.accent)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                        .accessibilityHidden(true)

                    Spacer(minLength: 4)

                    Button(intent: EmirRefreshIntent()) {
                        Text("↻")
                            .font(.system(size: 16))
                            .foregroundStyle(palette.textMuted)
                            .frame(width: 44, height: 32)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    // Satırı büyütmeden geniş dokunma hedefi; alta taşma ≤6 pt (Arapça satırına binmesin).
                    .padding(.vertical, -6)
                    .padding(.trailing, -10)
                    .accessibilityLabel(state.refreshA11y)
                }

                VStack(alignment: .leading, spacing: isLarge ? 4 : 2) {
                    if let arabic = ayet.arabic, !arabic.isEmpty {
                        Text(arabic)
                            .font(.system(size: isLarge ? 18 : 15))
                            .foregroundStyle(palette.text)
                            .multilineTextAlignment(.leading)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .lineLimit(isLarge ? 4 : 2)
                            .minimumScaleFactor(0.85)
                            .environment(\.layoutDirection, .rightToLeft)
                    }

                    Text(ayet.meal)
                        .font(.system(size: isLarge ? 14 : 12))
                        .foregroundStyle(palette.textSecondary)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .lineLimit(isLarge ? 12 : 4)
                        .minimumScaleFactor(isLarge ? 0.8 : 0.85)

                    Spacer(minLength: 0)
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(ayet.a11y)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        } else {
            Text(state.emptyText)
                .font(.system(size: 12))
                .foregroundStyle(palette.textMuted)
                .multilineTextAlignment(.center)
                .lineLimit(3)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(state.emptyText)
        }
    }
}

private enum EmirWidgetStrings {
    static var isTurkish: Bool {
        EmirWidgetPayload.isPreferredTurkish()
    }

    static var displayName: String {
        isTurkish ? "Emir Ayetleri" : "Verses of Command"
    }

    static var description: String {
        isTurkish
            ? "Kur'an'dan emir ayetleri, günde 6 kez değişir"
            : "Verses of command from the Quran, changing 6 times a day"
    }
}

struct EmirWidget: Widget {
    let kind: String = "EmirWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: EmirTimelineProvider()) { entry in
            EmirWidgetEntryView(entry: entry)
        }
        .configurationDisplayName(EmirWidgetStrings.displayName)
        .description(EmirWidgetStrings.description)
        .supportedFamilies([
            .systemMedium,
            .systemLarge,
        ])
    }
}
