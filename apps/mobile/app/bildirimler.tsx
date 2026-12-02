import { overlayAlert } from "../src/tour/overlayAlert";
import { withOverlayBusy } from "../src/tour/overlayBusy";
import {
  View, Text, ScrollView, ActivityIndicator, StyleSheet, Switch, Linking,
  AppState,
} from "react-native";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import { useState, useEffect, useCallback } from "react";
import { Stack, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { READING_MAX_WIDTH } from "../src/lib/layout";
import { Button } from "../src/components/ui";
import {
  requestNotificationPermission,
  changeNotificationPreference,
  rememberCoords,
  getSavedCoords,
  NOTIF_KEY,
  DAILY_VERSE_KEY,
} from "../src/lib/namazNotifications";
import { storage } from "../src/lib/storage";
import { useColors } from "../src/hooks/useColors";
import { useStrings, getStrings, fmt, useLang } from "../src/i18n";
import personalStrings from "../src/i18n/strings/personal";
import { needsExactAlarmPermission, maybePromptExactAlarm } from "../src/lib/exactAlarmPrompt";
import { openExactAlarmSettings } from "../modules/exact-alarm";
import { getManualCity, isTurkeyCountry, titleCaseTr } from "../src/lib/diyanetPrayer";
import { cityNameEn } from "../src/lib/cityNamesEn";
import { diyanetDeps } from "../src/lib/diyanetPrayerDeps";
import { ISTANBUL_FALLBACK, withTimeout } from "../src/lib/prayerContextDeps";

function hasNotificationPermission(perm: Notifications.NotificationPermissionsStatus): boolean {
  if (perm.status === "granted" || perm.granted) return true;
  if (perm.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL) return true;
  return false;
}

async function checkLocationFallback(): Promise<boolean> {
  try {
    if (await getManualCity(diyanetDeps()) !== null) return false;
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status === "granted") return false;
    if (await getSavedCoords() !== null) return false;
    return true;
  } catch {
    return false;
  }
}

async function getUserLocation(): Promise<{ lat: number; lng: number; isFallback: boolean }> {
  // Elle seçilmiş şehir varsa izin isteme/GPS yok; Diyanet ve Aladhan yedek
  // yolu aynı koordinatı kullanır.
  const manual = await getManualCity(diyanetDeps());
  if (manual !== null) {
    return { lat: manual.lat, lng: manual.lon, isFallback: false };
  }
  const fallbackOrSaved = async () => {
    const saved = await getSavedCoords();
    return saved ? { ...saved, isFallback: false } : { ...ISTANBUL_FALLBACK, isFallback: true };
  };
  try {
    const { status } = await withOverlayBusy(() => Location.requestForegroundPermissionsAsync());
    if (status !== "granted") {
      const t = getStrings(personalStrings);
      await new Promise<void>(resolve => overlayAlert(t.locTitle, t.locDenied, [{ text: t.ok, onPress: () => resolve() }], { cancelable: true, onDismiss: resolve }));
      return fallbackOrSaved();
    }
    const lastKnown = await Location.getLastKnownPositionAsync({ maxAge: 10 * 60 * 1000 }).catch(() => null);
    const pos = lastKnown ?? await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      8000,
    );
    if (!pos || !("coords" in pos)) {
      return fallbackOrSaved();
    }
    const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    rememberCoords(coords);
    return { ...coords, isFallback: false };
  } catch {
    return fallbackOrSaved();
  }
}

export default function BildirimlerScreen() {
  const insets = useSafeAreaInsets();
  const c = useColors();
  const t = useStrings(personalStrings);
  const lang = useLang();

  const [notifEnabled, setNotifEnabled] = useState(false);
  const [notifLoading, setNotifLoading] = useState(false);
  const [dailyVerseEnabled, setDailyVerseEnabled] = useState(false);
  const [dailyVerseLoading, setDailyVerseLoading] = useState(false);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [usingFallback, setUsingFallback] = useState(false);
  const [exactMissing, setExactMissing] = useState(false);
  const [notifPermMissing, setNotifPermMissing] = useState(false);
  const [manualCityLabel, setManualCityLabel] = useState<string | null>(null);

  // "Alarmlar ve hatırlatıcılar" izni, sistem bildirim izni, elle seçili şehir ve konum
  // fallback durumunu açılışta, odaklanmada ve ön plana gelişte oku.
  const runCheck = useCallback((isCancelled: () => boolean) => {
    void needsExactAlarmPermission().then((missing) => { if (!isCancelled()) setExactMissing(missing); }).catch(() => {});
    void checkLocationFallback().then((fallback) => { if (!isCancelled()) setUsingFallback(fallback); }).catch(() => {});
    void Notifications.getPermissionsAsync()
      .then((perm) => { if (!isCancelled()) setNotifPermMissing(!hasNotificationPermission(perm)); })
      .catch(() => {});
    void getManualCity(diyanetDeps())
      .then((manual) => {
        if (isCancelled()) return;
        if (!manual) {
          setManualCityLabel(null);
          return;
        }
        const isTurkey = isTurkeyCountry(manual.country);
        setManualCityLabel((lang === "en" && !isTurkey ? cityNameEn(manual.id) : null) ?? titleCaseTr(manual.name, isTurkey));
      })
      .catch(() => {});
  }, [lang]);

  useEffect(() => {
    let cancelled = false;
    const check = () => runCheck(() => cancelled);
    check();
    const sub = AppState.addEventListener("change", (st) => { if (st === "active") check(); });
    return () => { cancelled = true; sub.remove(); };
  }, [notifEnabled, dailyVerseEnabled, runCheck]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      runCheck(() => cancelled);
      return () => { cancelled = true; };
    }, [runCheck]),
  );

  // Güncel tercih durumunu oku ve göster. Otomatik-planla/tazele artık burada DEĞİL —
  // _layout.tsx her açılışta/ön plana gelişte ensureNotificationsFresh() ile app-wide
  // hallediyor (bu ekran hiç açılmasa bile çalışır). Burası yalnız o sonucu yansıtır.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [pv, dv] = await Promise.all([
          storage.getString(NOTIF_KEY),
          storage.getString(DAILY_VERSE_KEY),
        ]);
        if (cancelled) return;
        setNotifEnabled(pv === "1");
        setDailyVerseEnabled(dv === "1");
      } finally {
        if (!cancelled) setPrefsLoaded(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Bildirim izni iste; reddedilirse ayarlara yönlendiren uyarı göster.
  async function ensurePermission(): Promise<boolean> {
    // Sistem izin penceresi açıkken rehber/değerlendirme/exact-alarm istemi çıkmaz.
    const granted = await withOverlayBusy(requestNotificationPermission);
    if (!granted) {
      overlayAlert(
        t.permTitle,
        t.permBody,
        [
          { text: t.giveUp, style: "cancel" },
          { text: t.openSettings, onPress: () => { void Linking.openSettings(); } },
        ],
      );
    }
    return granted;
  }

  async function toggleNotif(val: boolean) {
    setNotifLoading(true);
    try {
      const { granted, isFallback } = await changeNotificationPreference(NOTIF_KEY, val, ensurePermission, getUserLocation);
      if (!granted) return;
      setNotifEnabled(val);
      if (val) {
        setUsingFallback(isFallback);
        const locationMsg = isFallback
          ? t.locFallbackMsg
          : t.locOkMsg;
        overlayAlert(t.notifOnTitle, fmt(t.notifOnBody, { loc: locationMsg }), [
          { text: t.ok, onPress: () => { void maybePromptExactAlarm(); } },
        ]);
      } else if (!dailyVerseEnabled) {
        setUsingFallback(false);
      }
    } catch {
      const [pv, dv] = await Promise.all([storage.getString(NOTIF_KEY), storage.getString(DAILY_VERSE_KEY)]);
      setNotifEnabled(pv === "1"); setDailyVerseEnabled(dv === "1");
      overlayAlert(t.errorTitle, t.actionFailed);
    } finally {
      setNotifLoading(false);
    }
  }

  async function toggleDailyVerse(val: boolean) {
    setDailyVerseLoading(true);
    try {
      const { granted, isFallback } = await changeNotificationPreference(DAILY_VERSE_KEY, val, ensurePermission, getUserLocation);
      if (!granted) return;
      setDailyVerseEnabled(val);
      if (val) {
        setUsingFallback(isFallback);
        overlayAlert(t.dailyOnTitle, t.dailyOnBody, [
          { text: t.ok, onPress: () => { void maybePromptExactAlarm(); } },
        ]);
      } else if (!notifEnabled) {
        setUsingFallback(false);
      }
    } catch {
      const [pv, dv] = await Promise.all([storage.getString(NOTIF_KEY), storage.getString(DAILY_VERSE_KEY)]);
      setNotifEnabled(pv === "1"); setDailyVerseEnabled(dv === "1");
      overlayAlert(t.errorTitle, t.actionFailed);
    } finally {
      setDailyVerseLoading(false);
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: t.screenTitle }} />
      <ScrollView style={[styles.container, { backgroundColor: c.bg }]} contentContainerStyle={{ paddingBottom: 32 + insets.bottom, maxWidth: READING_MAX_WIDTH, width: "100%", alignSelf: "center" }}>
        {/* Bildirimler kullanıcı açıp izin verdiğinde etkinleşir; metin kayıtlı tercihleri yansıtır. */}
        {prefsLoaded && (
          <Text style={[styles.intro, { color: c.textMuted }]}>
            {notifEnabled || dailyVerseEnabled
              ? t.introOn
              : t.introOff}
          </Text>
        )}

        {/* Namaz Vakti Bildirimleri */}
        <View style={[styles.notifCard, { backgroundColor: c.card, borderColor: c.accentLight }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.notifTitle, { color: c.text }]}>{t.prayerNotifTitle}</Text>
            <Text style={[styles.notifSub, { color: c.textMuted }]}>
              {notifEnabled
                ? manualCityLabel
                  ? fmt(t.prayerSubManual, { city: manualCityLabel })
                  : usingFallback
                    ? t.prayerSubFallback
                    : t.prayerSubLoc
                : t.prayerSubOff}
            </Text>
          </View>
          {notifLoading || !prefsLoaded
            ? <ActivityIndicator color={c.accent} />
            : <Switch
                value={notifEnabled}
                onValueChange={toggleNotif}
                disabled={dailyVerseLoading}
                trackColor={{ false: c.border, true: c.accentLight }}
                thumbColor={notifEnabled ? c.accent : c.cardAlt}
                accessibilityLabel={t.prayerSwitchA11y}
              />
          }
        </View>

        {/* Günlük Ayet & Dua Bildirimi (bağımsız toggle) */}
        <View style={[styles.notifCard, { backgroundColor: c.card, borderColor: c.accentLight }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.notifTitle, { color: c.text }]}>{t.dailyTitle}</Text>
            <Text style={[styles.notifSub, { color: c.textMuted }]}>
              {dailyVerseEnabled
                ? t.dailySubOn
                : t.dailySubOff}
            </Text>
          </View>
          {dailyVerseLoading || !prefsLoaded
            ? <ActivityIndicator color={c.accent} />
            : <Switch
                value={dailyVerseEnabled}
                onValueChange={toggleDailyVerse}
                disabled={notifLoading}
                trackColor={{ false: c.border, true: c.accentLight }}
                thumbColor={dailyVerseEnabled ? c.accent : c.cardAlt}
                accessibilityLabel={t.dailySwitchA11y}
              />
          }
        </View>

        {prefsLoaded && (notifEnabled || dailyVerseEnabled) && notifPermMissing && (
          <View style={[styles.exactCard, { backgroundColor: c.card, borderColor: c.border }]}>
            <Text style={[styles.notifTitle, { color: c.text }]}>{t.notifPermCardTitle}</Text>
            <Text style={[styles.notifSub, { color: c.textMuted }]}>{t.notifPermCardBody}</Text>
            <Button
              variant="primary"
              label={t.openSettings}
              onPress={() => { void Linking.openSettings(); }}
              style={{ alignSelf: "flex-start", marginTop: 4 }}
            />
          </View>
        )}

        {exactMissing && (
          <View style={[styles.exactCard, { backgroundColor: c.card, borderColor: c.border }]}>
            <Text style={[styles.notifTitle, { color: c.text }]}>{t.exactCardTitle}</Text>
            <Text style={[styles.notifSub, { color: c.textMuted }]}>{t.exactCardBody}</Text>
            <Button
              variant="primary"
              label={t.exactCardBtn}
              onPress={() => { openExactAlarmSettings(); }}
              style={{ alignSelf: "flex-start", marginTop: 4 }}
            />
          </View>
        )}

        <Text style={[styles.note, { color: c.textMuted }]}>
          {t.privacyNote}
        </Text>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  intro: { fontSize: 13, paddingHorizontal: 16, paddingTop: 14, lineHeight: 19 },
  notifCard: {
    flexDirection: "row", alignItems: "center", gap: 12,
    margin: 12, padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  notifTitle: { fontSize: 14, fontWeight: "600", marginBottom: 2 },
  notifSub:   { fontSize: 12, lineHeight: 17 },
  exactCard: { marginHorizontal: 12, marginBottom: 12, padding: 14, borderRadius: 12, borderWidth: 1, gap: 6 },
  note: { fontSize: 11, paddingHorizontal: 16, paddingTop: 4, lineHeight: 16 },
});
