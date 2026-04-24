// app/(tabs)/index.tsx  ✅ FULL UPDATED (UI SAME + LOGIC OPTIMIZED + TOKEN DEBUG ADDED + STABLE USER ID + IN-APP DANGER POPUP)
// ✅ ADDED NOW:
// 5) ✅ Stable civilian user_id per device using Expo push token (no random civ_ on reload)
// 6) ✅ Foreground animated in-app danger popup on notification receive (⚠️ + buttons)

import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Alert,
  Linking,
  StatusBar,
  Platform,
  Animated,
  Easing,
  AppState,
  Vibration,
  Modal,
  TextInput,
} from "react-native";
import axios from "axios";
import { Accelerometer } from "expo-sensors";
import * as Location from "expo-location";
import * as Speech from "expo-speech";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import Constants from "expo-constants";
import { router } from "expo-router";
import { API_BASE_URL } from "@/constants/api";
import { detectCrashPattern } from "@/hooks/useCrashAI";
import { useCrashML } from "@/hooks/useCrashML";
import { useVoiceInteraction } from "@/hooks/useVoiceInteraction";
import { AuthContext } from "@/context/AuthContext";

const API = API_BASE_URL;

function nowStamp() {
  return new Date().toLocaleTimeString();
}

/**
 * ✅ Foreground notification popup (safe)
 */
try {
  Notifications.setNotificationHandler({
    handleNotification: async () =>
      ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      } as any),
  });
} catch {}

// --------------------- Helpers ---------------------
function callNumber(phone: string) {
  Linking.openURL(`tel:${phone}`);
}

function openMaps(lat: number, lng: number) {
  const url =
    Platform.OS === "ios"
      ? `http://maps.apple.com/?ll=${lat},${lng}`
      : `https://www.google.com/maps?q=${lat},${lng}`;
  Linking.openURL(url);
}

/**
 * ✅ Location permission only once + safe fetch
 */
let hasLocationPerm = false;

async function ensureLocationPerm() {
  if (hasLocationPerm) return true;
  const perm = await Location.requestForegroundPermissionsAsync();
  hasLocationPerm = perm.status === "granted";
  return hasLocationPerm;
}

async function getLiveLocationOnce() {
  const ok = await ensureLocationPerm();
  if (!ok) throw new Error("Location permission denied");

  const fetchHighAccuracy = async () =>
    Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Highest,
    });

  const first = await fetchHighAccuracy();
  const firstAcc = Number(first?.coords?.accuracy ?? 9999);
  console.log("📍 Accuracy:", firstAcc);

  if (firstAcc <= 10 && first?.coords?.latitude && first?.coords?.longitude) {
    return { lat: first.coords.latitude, lng: first.coords.longitude };
  }

  const second = await fetchHighAccuracy();
  const secondAcc = Number(second?.coords?.accuracy ?? 9999);
  console.log("📍 Accuracy:", secondAcc);

  if (secondAcc <= 10 && second?.coords?.latitude && second?.coords?.longitude) {
    return { lat: second.coords.latitude, lng: second.coords.longitude };
  }

  const avgLat = (Number(first.coords.latitude) + Number(second.coords.latitude)) / 2;
  const avgLng = (Number(first.coords.longitude) + Number(second.coords.longitude)) / 2;
  return { lat: avgLat, lng: avgLng };
}

// --------------------- UI: Background ---------------------
function FancyBackground() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={styles.bgBase} />
      <View style={[styles.blob, styles.blobA]} />
      <View style={[styles.blob, styles.blobB]} />
      <View style={[styles.blob, styles.blobC]} />
      <View style={[styles.blob, styles.blobD]} />
      <View style={styles.bgVignette} />
    </View>
  );
}

/** Reusable press animation wrapper (bounce) */
function BouncePressable({
  onPress,
  disabled,
  style,
  children,
}: {
  onPress?: () => void;
  disabled?: boolean;
  style?: any;
  children: React.ReactNode;
}) {
  const s = useRef(new Animated.Value(1)).current;

  const down = () => {
    if (disabled) return;
    Animated.spring(s, {
      toValue: 0.97,
      useNativeDriver: true,
      speed: 28,
      bounciness: 8,
    }).start();
  };

  const up = () => {
    Animated.spring(s, {
      toValue: 1,
      useNativeDriver: true,
      speed: 18,
      bounciness: 10,
    }).start();
  };

  return (
    <Animated.View style={{ transform: [{ scale: s }] }}>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        onPressIn={down}
        onPressOut={up}
        style={style}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

/** Shimmer background for buttons (no libs) */
function Shimmer({ variant = "dark" }: { variant?: "dark" | "light" }) {
  const x = useRef(new Animated.Value(-140)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(x, {
          toValue: 420,
          duration: 1700,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(x, {
          toValue: -140,
          duration: 0,
          useNativeDriver: true,
        }),
        Animated.delay(600),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [x]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.shimmer,
        variant === "dark" ? styles.shimmerDark : styles.shimmerLight,
        { transform: [{ translateX: x }, { rotate: "18deg" }] },
      ]}
    />
  );
}

export default function HomeScreen() {
  const { user, userToken } = useContext(AuthContext);
  const [loading, setLoading] = useState(false);
  const [eventId, setEventId] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number>(0);
  const [sosSent, setSosSent] = useState(false);
  const [cancelQuestionVisible, setCancelQuestionVisible] = useState(false);
  const [cancelQuestionPrompt, setCancelQuestionPrompt] = useState("");
  const [cancelQuestionAnswer, setCancelQuestionAnswer] = useState<number | null>(null);
  const [cancelQuestionInput, setCancelQuestionInput] = useState("");

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isMonitoring, setIsMonitoring] = useState(false);
  const [aiMode, setAiMode] = useState(true);
  const [aiMonitoring, setAiMonitoring] = useState(true);
  const [mlMode, setMlMode] = useState(false);
  const [voiceSOSMode, setVoiceSOSMode] = useState(false);
  const [aiVoiceEnabled, setAiVoiceEnabled] = useState(true);
  const accelSubscription = useRef<any>(null);
  const lastTriggerMsRef = useRef<number>(0);
  const accelHistoryRef = useRef<{ g: number; t: number }[]>([]);
  const accelBufferRef = useRef<{ x: number; y: number; z: number; g: number; t: number }[]>([]);
  const aiProcessTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const aiTriggerLockRef = useRef(false);
  const mlPredictLockRef = useRef(false);
  const lastSpokenCountdownRef = useRef<number | null>(null);
  const voiceFallbackLoggedRef = useRef(false);
  const mlFallbackLoggedRef = useRef(false);
  const speechQueueRef = useRef<string[]>([]);
  const speechRunningRef = useRef(false);
  const startSOSRef = useRef<(
    type: "MANUAL_SOS" | "VOICE_SOS" | "CRASH",
    signals?: { confidence?: number; g_force_peak?: number }
  ) => Promise<void>>(async () => {});
  const cancelSOSRef = useRef<() => Promise<void>>(async () => {});

  // ✅ Civilian Alerts Mode
  const [civilianOn, setCivilianOn] = useState(false);

  // ✅ STABLE: will be derived from push token (so reload won't create new civilian)
  const civilUserIdRef = useRef<string>("");

  const lastSeenEventRef = useRef<string | null>(null);

  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const locationIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ✅ Debug states
  const [pushToken, setPushToken] = useState<string>("");
  const [apiOk, setApiOk] = useState<boolean | null>(null);
  const [myLoc, setMyLoc] = useState<{ lat: number; lng: number } | null>(null);
  const [lastRegisterAt, setLastRegisterAt] = useState<string>("");
  const [civilianErr, setCivilianErr] = useState<string>("");

  // ✅ prevent setState after unmount
  const mountedRef = useRef(true);

  // ✅ cache token (avoid repeated getExpoPushTokenAsync)
  const tokenRef = useRef<string>("");
  const tokenBootstrappedRef = useRef(false);
  const lastSyncedTokenRef = useRef<string>("");
  const channelConfiguredRef = useRef(false);
  const eventDispatchLocRef = useRef<{ lat: number; lng: number } | null>(null);
  const recentTriggeredEventIdRef = useRef<string | null>(null);
  const sosTriggerTypeRef = useRef<"MANUAL_SOS" | "VOICE_SOS" | "CRASH" | null>(null);
  const [voiceSOSActivated, setVoiceSOSActivated] = useState(false);

  // ✅ show token alert only once (so it doesn't spam)
  const tokenAlertShownRef = useRef(false);

  // ✅ cache location (avoid heavy GPS on timers)
  const lastLocRef = useRef<{ lat: number; lng: number; t: number } | null>(null);

  async function getCachedLocation(maxAgeMs = 15000) {
    const now = Date.now();
    if (lastLocRef.current && now - lastLocRef.current.t < maxAgeMs) {
      return { lat: lastLocRef.current.lat, lng: lastLocRef.current.lng };
    }
    const loc = await getLiveLocationOnce();
    lastLocRef.current = { ...loc, t: now };
    return loc;
  }

  // ✅ In-app animated danger popup (foreground)
  const [inAppAlert, setInAppAlert] = useState<{
    title: string;
    body: string;
    lat?: number;
    lng?: number;
    eventId?: string;
    victimName?: string;
    victimBloodGroup?: string;
    victimPhone?: string;
  } | null>(null);
  const [topBannerAlert, setTopBannerAlert] = useState<{
    title: string;
    body: string;
    lat?: number;
    lng?: number;
    eventId?: string;
    distance?: string;
    helperCount?: number;
    helperNames?: string;
    victimName?: string;
    victimBloodGroup?: string;
    victimPhone?: string;
  } | null>(null);

  const alertScale = useRef(new Animated.Value(0.6)).current;
  const alertOpacity = useRef(new Animated.Value(0)).current;
  const alertBorderPulse = useRef(new Animated.Value(0)).current;
  const topBannerY = useRef(new Animated.Value(-120)).current;
  const topBannerOpacity = useRef(new Animated.Value(0)).current;
  const topBannerGlow = useRef(new Animated.Value(0)).current;
  const aiTitlePulse = useRef(new Animated.Value(0)).current;
  const [isAISpeaking, setIsAISpeaking] = useState(false);
  const waveBarsRef = useRef([
    new Animated.Value(0.22),
    new Animated.Value(0.38),
    new Animated.Value(0.22),
  ]);

  const { predictCrashML, mlRuntime } = useCrashML();

  const showInAppAlert = useCallback((data: {
    title: string;
    body: string;
    lat?: number;
    lng?: number;
    eventId?: string;
    victimName?: string;
    victimBloodGroup?: string;
    victimPhone?: string;
  }) => {
    setInAppAlert(data);
    alertScale.setValue(0.8);
    alertOpacity.setValue(0);
    alertBorderPulse.setValue(0);

    Animated.parallel([
      Animated.timing(alertOpacity, { toValue: 1, duration: 200, useNativeDriver: true }),
      Animated.sequence([
        Animated.timing(alertScale, { toValue: 1, duration: 170, useNativeDriver: true }),
        Animated.timing(alertScale, { toValue: 0.95, duration: 120, useNativeDriver: true }),
        Animated.timing(alertScale, { toValue: 1, duration: 120, useNativeDriver: true }),
      ]),
    ]).start();
  }, [alertBorderPulse, alertOpacity, alertScale]);

  const hideInAppAlert = useCallback(() => {
    Animated.parallel([
      Animated.timing(alertOpacity, { toValue: 0, duration: 120, useNativeDriver: true }),
      Animated.timing(alertScale, { toValue: 0.9, duration: 120, useNativeDriver: true }),
    ]).start(() => setInAppAlert(null));
  }, [alertOpacity, alertScale]);

  const hideTopBannerAlert = useCallback(() => {
    Animated.parallel([
      Animated.timing(topBannerY, {
        toValue: -120,
        duration: 220,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(topBannerOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => setTopBannerAlert(null));
  }, [topBannerOpacity, topBannerY]);

  const helperArrivalSentRef = useRef<Set<string>>(new Set());

  const notifyVictimHelperOnWay = useCallback(
    async (eventId?: string) => {
      if (!eventId || helperArrivalSentRef.current.has(eventId)) return;

      const helperId = civilUserIdRef.current || tokenRef.current || pushToken || "civilian_local";
      const helperName = helperId.startsWith("ExponentPushToken")
        ? `Civilian ${helperId.slice(-6)}`
        : helperId;

      try {
        await axios.post(`${API}/v1/events/${eventId}/helper-arrival`, {
          helper_id: helperId,
          helper_name: helperName,
        });

        helperArrivalSentRef.current.add(eventId);
        console.log(`[${nowStamp()}] 🟢 Helper arrival sent | event=${eventId} | helper=${helperName}`);
      } catch (err: any) {
        console.log(
          `[${nowStamp()}] ⚠️ Helper arrival send failed | event=${eventId} | ${
            err?.response?.data?.error || err?.message || err
          }`
        );
      }
    },
    [pushToken]
  );

  const showTopBannerAlert = useCallback(
    (data: {
      title: string;
      body: string;
      lat?: number;
      lng?: number;
      eventId?: string;
      distance?: string;
      helperCount?: number;
      helperNames?: string;
      victimName?: string;
      victimBloodGroup?: string;
      victimPhone?: string;
    }) => {
      setTopBannerAlert(data);
      topBannerY.setValue(-120);
      topBannerOpacity.setValue(0);

      Animated.parallel([
        Animated.timing(topBannerY, {
          toValue: 0,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(topBannerOpacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    },
    [topBannerOpacity, topBannerY]
  );

  useEffect(() => {
    if (!inAppAlert) return;

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(alertBorderPulse, { toValue: 1, duration: 520, useNativeDriver: false }),
        Animated.timing(alertBorderPulse, { toValue: 0, duration: 520, useNativeDriver: false }),
      ])
    );

    loop.start();
    return () => loop.stop();
  }, [alertBorderPulse, inAppAlert]);

  useEffect(() => {
    if (!topBannerAlert) return;

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(topBannerGlow, {
          toValue: 1,
          duration: 560,
          useNativeDriver: false,
        }),
        Animated.timing(topBannerGlow, {
          toValue: 0,
          duration: 560,
          useNativeDriver: false,
        }),
      ])
    );

    loop.start();
    return () => loop.stop();
  }, [topBannerAlert, topBannerGlow]);

  const speakImmediate = useCallback((line: string) => {
    const text = (line || "").trim();
    if (!text) return;
    try {
      if (aiVoiceEnabled) {
        Speech.stop();
        setIsAISpeaking(true);
        Speech.speak(text, {
          rate: 0.9,
          pitch: 1.0,
          onDone: () => setIsAISpeaking(false),
          onStopped: () => setIsAISpeaking(false),
          onError: () => setIsAISpeaking(false),
        });
      }
    } catch {
      setIsAISpeaking(false);
      // Best-effort voice acknowledgement.
    }
  }, [aiVoiceEnabled]);

  const onVoiceUserOkay = useCallback(() => {
    if (eventId && countdown > 0) {
      void cancelSOSRef.current();
      return;
    }

    if (voiceSOSActivated) {
      speakImmediate("SOS stopped by victim order.");
    }
  }, [countdown, eventId, speakImmediate, voiceSOSActivated]);

  const onVoiceUserNeedsHelp = useCallback(() => {
    if (!voiceSOSActivated) {
      speakImmediate("Please say Crash Guard for active first.");
      return;
    }

    if (!eventId || countdown <= 0) {
      void startSOSRef.current("VOICE_SOS", { confidence: 0.95 });
      return;
    }

    setCountdown((current) => (current > 5 ? 5 : current));
    speakImmediate("Emergency confirmed. Countdown 5 seconds.");
    console.log("Voice command detected: Help");
    console.log("Distress voice detected. Fast countdown engaged.");
  }, [countdown, eventId, speakImmediate, voiceSOSActivated]);

  const onVoiceCommandDetected = useCallback((command: string) => {
    console.log(`Voice command detected: ${command}`);

    if (command === "ACTIVATE_VOICE_SOS") {
      setVoiceSOSActivated(true);
      const displayName =
        typeof user?.name === "string" && user.name.trim().length > 0 ? user.name.trim() : "user";
      speakImmediate(`Yes ${displayName}. Voice SOS is active.`);
    }

  }, [speakImmediate, user?.name]);

  const {
    startListening,
    stopListening,
    voiceRuntime,
    isListening,
    isUserSpeaking,
    processVoiceCommand,
    triggerVoiceActivation,
    triggerUserOkay,
    triggerUserNeedsHelp,
  } = useVoiceInteraction({
    onUserOkay: onVoiceUserOkay,
    onUserNeedsHelp: onVoiceUserNeedsHelp,
    onCommandDetected: onVoiceCommandDetected,
  });

  const speakQueue = useCallback(async (textArray: string[], opts?: { replaceQueue?: boolean }) => {
    if (!Array.isArray(textArray) || textArray.length === 0) return;

    if (!aiVoiceEnabled) {
      speechQueueRef.current = [];
      speechRunningRef.current = false;
      setIsAISpeaking(false);
      return;
    }

    const next = textArray
      .map((text) => (typeof text === "string" ? text.trim() : ""))
      .filter(Boolean);

    if (next.length === 0) return;

    if (opts?.replaceQueue) {
      speechQueueRef.current = [];
      Speech.stop();
    }

    speechQueueRef.current.push(...next);
    if (speechRunningRef.current) return;

    speechRunningRef.current = true;
    setIsAISpeaking(true);

    while (speechQueueRef.current.length > 0) {
      if (!aiVoiceEnabled) {
        Speech.stop();
        speechQueueRef.current = [];
        break;
      }

      const text = speechQueueRef.current.shift();
      if (!text) continue;

      if (!/^\d+$/.test(text)) {
        console.log("🎤 Speaking:", text);
      }

      await new Promise<void>((resolve) => {
        Speech.speak(text, {
          rate: text === "Are you okay?" ? 1.0 : 0.7,
          pitch: 1.0,
          onDone: () => resolve(),
          onStopped: () => resolve(),
          onError: () => resolve(),
        });
      });
    }

    speechRunningRef.current = false;
    setIsAISpeaking(false);
  }, [aiVoiceEnabled]);

  const speakAI = useCallback(
    (text: string, _type: "female" | "male", mode: "append" | "replace" = "append") => {
      void speakQueue([text], { replaceQueue: mode === "replace" });
    },
    [speakQueue]
  );

  useEffect(() => {
    return () => {
      speechQueueRef.current = [];
      speechRunningRef.current = false;
      Speech.stop();
    };
  }, []);

  useEffect(() => {
    if (aiVoiceEnabled) return;
    speechQueueRef.current = [];
    speechRunningRef.current = false;
    setIsAISpeaking(false);
    Speech.stop();
  }, [aiVoiceEnabled]);

  useEffect(() => {
    if (voiceRuntime.fallbackMode && !voiceFallbackLoggedRef.current) {
      voiceFallbackLoggedRef.current = true;
      console.log(
        `Voice fallback mode enabled (${voiceRuntime.reason || "unsupported-runtime"}). Voice prompts/listening will run in no-op mode.`
      );
    }

    if (!voiceRuntime.fallbackMode) {
      voiceFallbackLoggedRef.current = false;
    }
  }, [voiceRuntime.fallbackMode, voiceRuntime.reason]);

  useEffect(() => {
    if (mlRuntime.fallbackMode && !mlFallbackLoggedRef.current) {
      mlFallbackLoggedRef.current = true;
      console.log(
        `ML fallback mode enabled (${mlRuntime.reason || "ml-runtime-unavailable"}). Using non-ML crash logic.`
      );
    }

    if (!mlRuntime.fallbackMode) {
      mlFallbackLoggedRef.current = false;
    }
  }, [mlRuntime.fallbackMode, mlRuntime.reason]);

  const showAIVoiceOrb = isAISpeaking && aiVoiceEnabled;
  const showVoiceWave = isAISpeaking || isUserSpeaking;

  useEffect(() => {
    if (showAIVoiceOrb) {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(aiTitlePulse, {
            toValue: 1,
            duration: 500,
            useNativeDriver: true,
            easing: Easing.inOut(Easing.quad),
          }),
          Animated.timing(aiTitlePulse, {
            toValue: 0,
            duration: 500,
            useNativeDriver: true,
            easing: Easing.inOut(Easing.quad),
          }),
        ])
      );
      loop.start();
      return () => loop.stop();
    }

    aiTitlePulse.stopAnimation();
    aiTitlePulse.setValue(0);
  }, [aiTitlePulse, showAIVoiceOrb]);

  useEffect(() => {
    if (!showVoiceWave) {
      waveBarsRef.current.forEach((bar, index) => {
        bar.stopAnimation();
        bar.setValue(index % 2 === 0 ? 0.22 : 0.38);
      });
      return;
    }

    const loops = waveBarsRef.current.map((bar, index) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(index * 70),
          Animated.timing(bar, {
            toValue: 1,
            duration: 180,
            useNativeDriver: true,
            easing: Easing.out(Easing.quad),
          }),
          Animated.timing(bar, {
            toValue: 0.2,
            duration: 210,
            useNativeDriver: true,
            easing: Easing.in(Easing.quad),
          }),
        ])
      )
    );

    loops.forEach((loop) => loop.start());
    return () => loops.forEach((loop) => loop.stop());
  }, [showVoiceWave]);

  // --- Entrance animations (SAME)
  const headerY = useRef(new Animated.Value(16)).current;
  const headerO = useRef(new Animated.Value(0)).current;

  const chipsY = useRef(new Animated.Value(18)).current;
  const chipsO = useRef(new Animated.Value(0)).current;

  const cardY = useRef(new Animated.Value(22)).current;
  const cardO = useRef(new Animated.Value(0)).current;

  // Chip pulse when monitoring ON (SAME)
  const chipPulse = useRef(new Animated.Value(1)).current;
  const chipPulseLoop = useRef<Animated.CompositeAnimation | null>(null);
  const listenerDotPulse = useRef(new Animated.Value(0)).current;

  // ✅ API health check
  async function checkApiHealth() {
    try {
      const r = await axios.get(`${API}/health`, { timeout: 2500 });
      if (mountedRef.current) setApiOk(!!r.data?.ok);
    } catch {
      if (mountedRef.current) setApiOk(false);
    }
  }

  /**
   * ✅ Push token (cached) + Android channel + DEBUG
   * ✅ ALSO sets stable user_id from token
   */
  async function syncPushTokenWithBackend(token: string) {
    if (!token || !token.startsWith("ExponentPushToken")) {
      console.log("Invalid token format");
      return;
    }

    if (!civilianOn) {
      return;
    }

    if (lastSyncedTokenRef.current === token) {
      return;
    }

    try {
      const loc = await getCachedLocation();
      if (mountedRef.current) setMyLoc(loc);

      const syncUserId = civilUserIdRef.current || token;
      await axios.post(`${API}/v1/civilians/register`, {
        user_id: syncUserId,
        location: loc,
        opt_in: civilianOn,
        push_token: token,
        name: typeof user?.name === "string" ? user.name : "",
        phone: typeof user?.phone === "string" ? user.phone : "",
        bloodGroup: typeof user?.bloodGroup === "string" ? user.bloodGroup : "",
      });

      lastSyncedTokenRef.current = token;
      console.log("Push token:", token);
    } catch (e: any) {
      console.log("Push token sync failed:", e?.message || e);
    }
  }

  async function sendCivilianLocationUpdate() {
    if (!civilianOn) return;

    const loc = await getLiveLocationOnce();
    if (mountedRef.current) setMyLoc(loc);

    const token = tokenRef.current || pushToken || null;
    const safeUserId = civilUserIdRef.current || (token ? token : `civ_fallback_${Date.now()}`);

    await axios.post(`${API}/v1/civilians/register`, {
      user_id: safeUserId,
      location: loc,
      opt_in: true,
      push_token: token,
      name: typeof user?.name === "string" ? user.name : "",
      phone: typeof user?.phone === "string" ? user.phone : "",
      bloodGroup: typeof user?.bloodGroup === "string" ? user.bloodGroup : "",
    });

    if (mountedRef.current) {
      setLastRegisterAt(new Date().toLocaleTimeString());
      setCivilianErr("");
    }

    console.log(`[${nowStamp()}] 📍 Civilian location sent (5s): ${loc.lat}, ${loc.lng}`);
  }

  function stopCivilianLocationInterval() {
    if (locationIntervalRef.current) {
      clearInterval(locationIntervalRef.current);
      locationIntervalRef.current = null;
      console.log(`[${nowStamp()}] 🛑 Civilian 5s location sync stopped`);
    }
  }

  function startCivilianLocationInterval() {
    // Prevent duplicate intervals when called from repeated lifecycle events.
    if (locationIntervalRef.current) {
      console.log(`[${nowStamp()}] ⚠️ Civilian 5s location sync already running`);
      return;
    }

    console.log(`[${nowStamp()}] 📡 Civilian 5s location sync started`);

    locationIntervalRef.current = setInterval(() => {
      sendCivilianLocationUpdate().catch((e: any) => {
        if (mountedRef.current) {
          setCivilianErr(e?.response?.data?.error || e?.message || "Location update failed");
        }
      });
    }, 5000);

    console.log(`[${nowStamp()}] ✅ Civilian availability active (1 civilian available now)`);
  }

  async function ensurePushTokenOnce(opts?: { showAlert?: boolean; forceRefresh?: boolean }) {
    const showAlert = opts?.showAlert ?? false;
    const forceRefresh = opts?.forceRefresh ?? false;

    try {
      if (tokenRef.current && !forceRefresh) {
        if (mountedRef.current) setPushToken(tokenRef.current);

        // ✅ ensure stable id exists
        if (!civilUserIdRef.current) civilUserIdRef.current = tokenRef.current;

        return tokenRef.current;
      }

      if (!Device.isDevice) {
        if (mountedRef.current) setPushToken("");
        if (showAlert && !tokenAlertShownRef.current) {
          tokenAlertShownRef.current = true;
          Alert.alert(
            "Push Token Missing",
            "Emulator/Simulator me Expo push token reliable nahi hota.\nReal phone + Dev Build/APK use karo."
          );
        }
        return "";
      }

      // ✅ Android channel (important)
      if (Platform.OS === "android" && !channelConfiguredRef.current) {
        await Notifications.setNotificationChannelAsync("default", {
          name: "default",
          importance: Notifications.AndroidImportance.MAX,
          sound: "default",
          vibrationPattern: [0, 250, 250, 250],
          lightColor: "#FF231F7C",
        });
        channelConfiguredRef.current = true;
      }

      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;

      if (finalStatus !== "granted") {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      if (finalStatus !== "granted") {
        if (mountedRef.current) setPushToken("");
        if (showAlert && !tokenAlertShownRef.current) {
          tokenAlertShownRef.current = true;
          Alert.alert(
            "Notifications Permission Denied",
            "Phone settings me CrashGuard Notifications ON karo.\n(Allow Notifications)"
          );
        }
        return "";
      }

      const projectId =
        Constants.expoConfig?.extra?.eas?.projectId ||
        Constants.easConfig?.projectId ||
        undefined;

      const token = (
        await Notifications.getExpoPushTokenAsync(
          projectId ? { projectId } : undefined
        )
      ).data;

      if (!token.startsWith("ExponentPushToken")) {
        console.log("Invalid token format");
        return "";
      }

      tokenRef.current = token;

      // ✅ STABLE user_id per device
      civilUserIdRef.current = token; // (optional short: token.slice(-10))

      if (mountedRef.current) setPushToken(token);

      // ✅ DEBUG: log + (optional) alert once
      console.log("NEW PUSH TOKEN:", token);
      console.log("Push token:", token);
      console.log("✅ EXPO PUSH TOKEN =>", token);

      await syncPushTokenWithBackend(token);

      if (showAlert && !tokenAlertShownRef.current) {
        tokenAlertShownRef.current = true;
        Alert.alert("Push Token ✅", token);
      }

      return token;
    } catch (e: any) {
      if (mountedRef.current) setPushToken("");

      console.log("❌ PUSH TOKEN ERROR =>", e?.message || e);

      if (showAlert && !tokenAlertShownRef.current) {
        tokenAlertShownRef.current = true;
        Alert.alert(
          "Push Token Error",
          "Token generate nahi ho pa raha.\nCommon reason: Expo Go / Dev build missing expo-notifications config.\nDev Build/APK use karo."
        );
      }
      return "";
    }
  }

  /**
   * ✅ Listen notifications when app open
   * - Foreground: animated in-app popup
   * - Tap: open map
   */
  useEffect(() => {
    mountedRef.current = true;

    const sub = Notifications.addNotificationReceivedListener((notif) => {
      const content = notif.request.content;
      const data: any = content.data || {};
      const incomingType = typeof data?.type === "string" ? data.type : "";

      if (incomingType === "HELPER_COMING") {
        const helperCount = Number(data?.helpers_count || 0);
        const helperNames = Array.isArray(data?.helper_names)
          ? data.helper_names.join(", ")
          : typeof data?.helper_names === "string"
          ? data.helper_names
          : "";

        console.log(
          `[${nowStamp()}] 🟢 Help update: ${
            helperCount > 0 ? `${helperCount} civilian(s) coming` : "civilian coming"
          }${helperNames ? ` | ${helperNames}` : ""}`
        );

        showTopBannerAlert({
          title: content.title || "🟢 Civilian Help On The Way",
          body: content.body || "Civilian is coming to help you.",
          eventId: typeof data?.eventId === "string" ? data.eventId : undefined,
          helperCount: helperCount > 0 ? helperCount : undefined,
          helperNames: helperNames || undefined,
        });
        return;
      }

      if (incomingType && incomingType !== "CRASH") {
        return;
      }

      if (!civilianOn) {
        console.log("🚫 CRASH notification ignored because Civilian mode is OFF");
        return;
      }

      console.log("🚨 Nearby alert triggered");
      console.log("🔔 Notification received");
      console.log("📥 Received data:", data);
      Vibration.vibrate(500);

      const victimNameRaw =
        typeof data?.name === "string"
          ? data.name
          : typeof data?.victim_name === "string"
          ? data.victim_name
          : null;
      const victimBloodRaw =
        typeof data?.blood === "string"
          ? data.blood
          : typeof data?.victim_blood_group === "string"
          ? data.victim_blood_group
          : null;
      const victimPhoneRaw =
        typeof data?.phone === "string"
          ? data.phone
          : typeof data?.victim_phone === "string"
          ? data.victim_phone
          : null;

      const normalizeValue = (value: string | null) => {
        const raw = value?.trim();
        if (!raw) return "Not Available";
        if (raw.toLowerCase() === "unknown") return "Not Available";
        return raw;
      };

      const victimName = normalizeValue(victimNameRaw);
      const victimBlood = normalizeValue(victimBloodRaw);
      const victimPhone = normalizeValue(victimPhoneRaw);

      const distanceMetersValue =
        typeof data?.distance === "number"
          ? Math.round(data.distance)
          : typeof data?.distance_m === "number"
          ? Math.round(data.distance_m)
          : null;
      const distanceText =
        distanceMetersValue !== null
          ? `${distanceMetersValue} m`
          : typeof data?.distance_label === "string" && data.distance_label.trim().length > 0
          ? data.distance_label.trim()
          : "";
      const baseBody = content.body || "Someone may need help!";
      const hasDistanceInBody = /distance\s*:/i.test(baseBody);
      const hasVictimDetailsInBody = /name\s*:|blood\s*:|phone\s*:/i.test(baseBody);
      const victimDetailsBlock = `\n\n👤 Name: ${victimName}\n🩸 Blood: ${victimBlood}\n📞 Phone: ${victimPhone}`;
      const popupBody = distanceText
        ? hasDistanceInBody
          ? baseBody
          : `${baseBody}\n📍 Distance: ${distanceText}`
        : baseBody;
      const fullBody = hasVictimDetailsInBody ? popupBody : `${popupBody}${victimDetailsBlock}`;

      // ✅ Foreground me animated popup
      showInAppAlert({
        title: content.title || "🚨 ACCIDENT NEARBY",
        body: fullBody,
        lat: data?.lat ? Number(data.lat) : undefined,
        lng: data?.lng ? Number(data.lng) : undefined,
        eventId: typeof data?.eventId === "string" ? data.eventId : undefined,
        victimName,
        victimBloodGroup: victimBlood,
        victimPhone,
      });

      showTopBannerAlert({
        title: content.title || "🚨 ACCIDENT NEARBY",
        body: fullBody,
        lat: data?.lat ? Number(data.lat) : undefined,
        lng: data?.lng ? Number(data.lng) : undefined,
        eventId: typeof data?.eventId === "string" ? data.eventId : undefined,
        distance: distanceText || undefined,
        victimName,
        victimBloodGroup: victimBlood,
        victimPhone,
      });
    });

    const sub2 = Notifications.addNotificationResponseReceivedListener((resp) => {

      const data:any = resp.notification.request.content.data;
      const incomingType = typeof data?.type === "string" ? data.type : "";

      if (!civilianOn && (!incomingType || incomingType === "CRASH" || incomingType === "CIVILIAN_ALERT")) {
        console.log("🚫 Notification tap ignored because Civilian mode is OFF");
        return;
      }

      if(data?.lat && data?.lng){

        router.push({
          pathname: "/nearby-alert",
          params: {
            eventId: data.eventId,
            lat: String(data.lat),
            lng: String(data.lng),
            distance:
              typeof data?.distance === "number"
                ? String(Math.round(data.distance))
                : typeof data?.distance_m === "number"
                ? String(Math.round(data.distance_m))
                : typeof data?.distance_label === "string"
                ? data.distance_label
                : "",
            title: typeof resp.notification.request.content.title === "string"
              ? resp.notification.request.content.title
              : "🚨 ACCIDENT NEARBY",
            body: typeof resp.notification.request.content.body === "string"
              ? resp.notification.request.content.body
              : "Someone may need help!",
            name:
              typeof data?.name === "string"
                ? data.name
                : typeof data?.victim_name === "string"
                ? data.victim_name
                : "",
            blood:
              typeof data?.blood === "string"
                ? data.blood
                : typeof data?.victim_blood_group === "string"
                ? data.victim_blood_group
                : "",
            phone:
              typeof data?.phone === "string"
                ? data.phone
                : typeof data?.victim_phone === "string"
                ? data.victim_phone
                : "",
            victim_name:
              typeof data?.name === "string"
                ? data.name
                : typeof data?.victim_name === "string"
                ? data.victim_name
                : "",
            victim_blood_group:
              typeof data?.blood === "string"
                ? data.blood
                : typeof data?.victim_blood_group === "string"
                ? data.victim_blood_group
                : "",
            victim_phone:
              typeof data?.phone === "string"
                ? data.phone
                : typeof data?.victim_phone === "string"
                ? data.victim_phone
                : "",
            helper_id: civilUserIdRef.current || tokenRef.current || pushToken || "civilian_local",
            helper_name:
              (civilUserIdRef.current || tokenRef.current || pushToken || "civilian_local").startsWith(
                "ExponentPushToken"
              )
                ? `Civilian ${(civilUserIdRef.current || tokenRef.current || pushToken || "").slice(-6)}`
                : civilUserIdRef.current || tokenRef.current || pushToken || "Civilian",
          }
        });

      }

    });

    return () => {
      mountedRef.current = false;
      sub.remove();
      sub2.remove();
    };
  }, [civilianOn, pushToken, showInAppAlert, showTopBannerAlert]);

  // Entrance + boot (SAME UI)
  useEffect(() => {
    Animated.parallel([
      Animated.timing(headerO, { toValue: 1, duration: 420, useNativeDriver: true }),
      Animated.timing(headerY, {
        toValue: 0,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),

      Animated.timing(chipsO, { toValue: 1, duration: 520, delay: 80, useNativeDriver: true }),
      Animated.timing(chipsY, {
        toValue: 0,
        duration: 520,
        delay: 80,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),

      Animated.timing(cardO, { toValue: 1, duration: 620, delay: 120, useNativeDriver: true }),
      Animated.timing(cardY, {
        toValue: 0,
        duration: 620,
        delay: 120,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    checkApiHealth();

    if (!tokenBootstrappedRef.current) {
      tokenBootstrappedRef.current = true;
      ensurePushTokenOnce({ showAlert: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardO, cardY, chipsO, chipsY, headerO, headerY]);

  function startMonitoring() {
    if (isMonitoring || !aiMonitoring) return;
    setIsMonitoring(true);
    aiTriggerLockRef.current = false;
    accelHistoryRef.current = [];
    accelBufferRef.current = [];

    Accelerometer.setUpdateInterval(250);

    accelSubscription.current = Accelerometer.addListener((data) => {
      const { x = 0, y = 0, z = 0 } = data;
      const gForce = Math.sqrt(x * x + y * y + z * z);
      const now = Date.now();

      accelHistoryRef.current.push({ g: gForce, t: now });
      if (accelHistoryRef.current.length > 12) {
        accelHistoryRef.current.shift();
      }

      accelBufferRef.current.push({ x, y, z, g: gForce, t: now });
      if (accelBufferRef.current.length > 10) {
        accelBufferRef.current.shift();
      }

      const cooldownMs = 5000;

      if (
        (!mlMode || mlRuntime.fallbackMode) &&
        gForce > 2.5 &&
        !eventId &&
        countdown === 0 &&
        now - lastTriggerMsRef.current > cooldownMs
      ) {
        lastTriggerMsRef.current = now;
        startSOS("CRASH", { g_force_peak: Number(gForce.toFixed(2)), confidence: 0.85 });
      }
    });
  }

  function stopMonitoring() {
    accelSubscription.current?.remove?.();
    accelSubscription.current = null;
    accelHistoryRef.current = [];
    accelBufferRef.current = [];
    aiTriggerLockRef.current = false;
    mlPredictLockRef.current = false;

    if (aiProcessTimerRef.current) {
      clearInterval(aiProcessTimerRef.current);
      aiProcessTimerRef.current = null;
    }

    setIsMonitoring(false);
  }

  // AI mode can be toggled in development without changing current UI.
  useEffect(() => {
    (globalThis as any).__setCrashGuardAiMode = setAiMode;

    return () => {
      delete (globalThis as any).__setCrashGuardAiMode;
    };
  }, []);

  useEffect(() => {
    if (aiMonitoring && !isMonitoring) {
      startMonitoring();
      return;
    }

    if (!aiMonitoring && isMonitoring) {
      stopMonitoring();
    }

    return () => {
      if (isMonitoring) {
        stopMonitoring();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiMonitoring, isMonitoring]);

  // Process accelerometer history off the listener path for smoother UI.
  useEffect(() => {
    if (!isMonitoring || !aiMonitoring) {
      if (aiProcessTimerRef.current) {
        clearInterval(aiProcessTimerRef.current);
        aiProcessTimerRef.current = null;
      }
      return;
    }

    aiProcessTimerRef.current = setInterval(() => {
      const now = Date.now();
      const cooldownMs = 5000;

      const recent = accelHistoryRef.current.filter((entry) => now - entry.t <= 2200);
      accelHistoryRef.current = recent;

      if (recent.length < 5) return;
      if (eventId || countdown > 0 || aiTriggerLockRef.current) return;
      if (now - lastTriggerMsRef.current <= cooldownMs) return;

      const readings = recent.map((entry) => entry.g);

      if (mlMode && !mlRuntime.fallbackMode && !mlPredictLockRef.current) {
        const buffer = accelBufferRef.current.slice(-10).map((entry) => ({
          x: entry.x,
          y: entry.y,
          z: entry.z,
        }));

        if (buffer.length >= 6) {
          mlPredictLockRef.current = true;
          predictCrashML(buffer)
            .then((probability) => {
              console.log(`ML Probability: ${probability.toFixed(2)}`);
              console.log("🧠 ML Confidence:", Number(probability.toFixed(2)));
              console.log("🤖 AI Result:", probability > 0.8 ? "CRASH" : "NO_CRASH");

              if (probability > 0.8) {
                console.log("AI Triggered Crash");
                const peak = Math.max(...readings);
                aiTriggerLockRef.current = true;
                lastTriggerMsRef.current = Date.now();

                startSOSRef.current("CRASH", {
                  g_force_peak: Number(peak.toFixed(2)),
                  confidence: Number(probability.toFixed(2)),
                }).finally(() => {
                  setTimeout(() => {
                    aiTriggerLockRef.current = false;
                  }, 1200);
                });
              } else {
                console.log("False detection ignored");
              }
            })
            .catch(() => {
              const result = detectCrashPattern(readings);
              console.log("🤖 AI Result:", result);
              console.log("🧠 ML Confidence:", Number(result.confidence.toFixed(2)));

              if (result.confidence >= 0.45) {
                console.log(`AI Confidence: ${result.confidence.toFixed(2)}`);
              }

              if (result.isCrash && result.confidence > 0.75) {
                console.log("AI Triggered Crash");
                const peak = Math.max(...readings);
                aiTriggerLockRef.current = true;
                lastTriggerMsRef.current = Date.now();

                startSOSRef.current("CRASH", {
                  g_force_peak: Number(peak.toFixed(2)),
                  confidence: Number(result.confidence.toFixed(2)),
                }).finally(() => {
                  setTimeout(() => {
                    aiTriggerLockRef.current = false;
                  }, 1200);
                });
              } else if (result.confidence >= 0.45) {
                console.log("False detection ignored");
              }
            })
            .finally(() => {
              mlPredictLockRef.current = false;
            });
        }
        return;
      }

      if (!mlMode || mlRuntime.fallbackMode) {
        return;
      }

      const result = detectCrashPattern(readings);
      console.log("🤖 AI Result:", result);
      console.log("🧠 ML Confidence:", Number(result.confidence.toFixed(2)));

      if (result.confidence >= 0.45) {
        console.log(`AI Confidence: ${result.confidence.toFixed(2)}`);
      }

      if (result.isCrash && result.confidence > 0.75) {
        console.log("AI Triggered Crash");
        const peak = Math.max(...readings);
        aiTriggerLockRef.current = true;
        lastTriggerMsRef.current = now;

        startSOSRef.current("CRASH", {
          g_force_peak: Number(peak.toFixed(2)),
          confidence: Number(result.confidence.toFixed(2)),
        }).finally(() => {
          setTimeout(() => {
            aiTriggerLockRef.current = false;
          }, 1200);
        });
      } else if (result.confidence >= 0.45) {
        console.log("False detection ignored");
      }
    }, 300);

    return () => {
      if (aiProcessTimerRef.current) {
        clearInterval(aiProcessTimerRef.current);
        aiProcessTimerRef.current = null;
      }
    };
  }, [aiMonitoring, aiMode, countdown, eventId, isMonitoring, mlMode, mlRuntime.fallbackMode, predictCrashML]);

  // Chip pulse (SAME)
  useEffect(() => {
    if (isMonitoring) {
      chipPulseLoop.current?.stop?.();
      chipPulse.setValue(1);
      chipPulseLoop.current = Animated.loop(
        Animated.sequence([
          Animated.timing(chipPulse, {
            toValue: 1.05,
            duration: 900,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(chipPulse, {
            toValue: 1.0,
            duration: 900,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
        ])
      );
      chipPulseLoop.current.start();
    } else {
      chipPulseLoop.current?.stop?.();
      chipPulse.setValue(1);
    }
  }, [isMonitoring, chipPulse]);

  // Countdown tick
  useEffect(() => {
    if (countdown <= 0) return;
    timerRef.current = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [countdown]);

  useEffect(() => {
    if (!eventId || countdown <= 0) {
      lastSpokenCountdownRef.current = null;
      return;
    }

    if (lastSpokenCountdownRef.current === null) {
      if (countdown >= 10) {
        void speakQueue(["Are you okay?", String(countdown)], { replaceQueue: true });
      } else {
        void speakQueue(["Emergency countdown started", String(countdown)], { replaceQueue: true });
      }
      lastSpokenCountdownRef.current = countdown;
      return;
    }

    if (lastSpokenCountdownRef.current !== countdown) {
      speakAI(String(countdown), "male", "replace");
      lastSpokenCountdownRef.current = countdown;
    }
  }, [countdown, eventId, speakAI, speakQueue]);

  useEffect(() => {
    const shouldListen = voiceSOSMode;

    if (shouldListen) {
      startListening();
    } else {
      stopListening();
    }
  }, [aiMonitoring, countdown, eventId, startListening, stopListening, voiceSOSMode]);

  useEffect(() => {
    const shouldPulse = isAISpeaking || (voiceSOSMode && !voiceRuntime.fallbackMode && isListening);
    if (!shouldPulse) {
      listenerDotPulse.stopAnimation();
      listenerDotPulse.setValue(0);
      return;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(listenerDotPulse, {
          toValue: 1,
          duration: 520,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(listenerDotPulse, {
          toValue: 0,
          duration: 520,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );

    loop.start();
    return () => loop.stop();
  }, [isAISpeaking, isListening, listenerDotPulse, voiceRuntime.fallbackMode, voiceSOSMode]);

  async function triggerSOS() {
    if (!eventId || sosSent) return;

    setSosSent(true);
    const triggerType = sosTriggerTypeRef.current || "CRASH";
    console.log(`[${nowStamp()}] 🚨 SOS triggered | type=${triggerType}`);

    try {
      const loc =
        myLoc ||
        eventDispatchLocRef.current ||
        (lastLocRef.current ? { lat: lastLocRef.current.lat, lng: lastLocRef.current.lng } : null) ||
        (await getCachedLocation());

      eventDispatchLocRef.current = loc;
      console.log("📡 Calling backend API for SOS");

      const response = await fetch(`${API}/v1/events/${eventId}/dispatch`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(userToken ? { Authorization: userToken } : {}),
        },
        body: JSON.stringify({
          token: tokenRef.current || pushToken || null,
          lat: loc.lat,
          lng: loc.lng,
          type: "CRASH",
          radius_m: 1500,
          self_push_token: tokenRef.current || pushToken || null,
          victim_user_id: typeof user?._id === "string" ? user._id : "",
          victim_name: typeof user?.name === "string" ? user.name : "",
          victim_phone: typeof user?.phone === "string" ? user.phone.trim() : "",
          victim_blood_group: typeof user?.bloodGroup === "string" ? user.bloodGroup : "",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.error || "Dispatch failed");
      }

      console.log(`[${nowStamp()}] ✅ SOS dispatched`);
      console.log(
        `[${nowStamp()}] 📣 Nearby civilian notifications sent: ${Number(data?.push_sent_civilians || 0)}`
      );
      console.log(
        `[${nowStamp()}] 📍 Crash location used: ${loc.lat}, ${loc.lng}`
      );

      Alert.alert("SOS Dispatched", "Emergency dispatched", [
        { text: "Call Ambulance (102)", onPress: () => callNumber("102") },
        { text: "Call Police (112)", onPress: () => callNumber("112") },
        { text: "OK" },
      ]);

      setEventId(null);
    } catch (err: any) {
      setSosSent(false);
      console.log("❌ SOS Error:", err?.message || err);
      Alert.alert("Dispatch Error", err?.message || "Failed to trigger SOS");
    }
  }

  // Auto dispatch after countdown completion
  useEffect(() => {
    if (countdown <= 1 && eventId && !sosSent) {
      void triggerSOS();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdown, eventId, sosSent]);

  async function startSOS(
    type: "MANUAL_SOS" | "VOICE_SOS" | "CRASH",
    signals?: { confidence?: number; g_force_peak?: number }
  ) {
    if (loading || eventId || countdown > 0) return;

    setLoading(true);
    try {
      await checkApiHealth();

      const loc = await getCachedLocation();
      if (mountedRef.current) setMyLoc(loc);
      const countdownSeconds = type === "VOICE_SOS" ? 5 : 12;

      const res = await axios.post(
        `${API}/v1/events`,
        {
          type,
          source: "MOBILE",
          location: loc,
          victim_user_id: typeof user?._id === "string" ? user._id : "",
          victim_name: typeof user?.name === "string" ? user.name : "",
          phone: typeof user?.phone === "string" ? user.phone.trim() : "",
          victim_phone: typeof user?.phone === "string" ? user.phone.trim() : "",
          victim_blood_group: typeof user?.bloodGroup === "string" ? user.bloodGroup : "",
          device: Device.modelName,
          timestamp: new Date().toISOString(),
          signals: signals ?? { confidence: 1.0 },
          countdown_sec: countdownSeconds,
        },
        userToken
          ? {
              headers: {
                Authorization: userToken,
              },
            }
          : undefined
      );

      const id = res.data.event.id as string;
      sosTriggerTypeRef.current = type;
      console.log(
        `[${nowStamp()}] ⏱️ Countdown started (${countdownSeconds}s) | type=${type} | location=${loc.lat}, ${loc.lng}`
      );
      setSosSent(false);
      setEventId(id);
      recentTriggeredEventIdRef.current = id;
      eventDispatchLocRef.current = loc;
      setCountdown(countdownSeconds);
    } catch (e: any) {
      Alert.alert("Error", e?.response?.data?.error || e.message);
    } finally {
      setLoading(false);
    }
  }

  function buildCancelChallenge() {
    const ops = ["+", "-", "*"] as const;
    const op = ops[Math.floor(Math.random() * ops.length)];

    let a = Math.floor(Math.random() * 10) + 1;
    let b = Math.floor(Math.random() * 10) + 1;

    if (op === "-") {
      if (b > a) {
        const tmp = a;
        a = b;
        b = tmp;
      }
      return { prompt: `${a} - ${b} = ?`, answer: a - b };
    }

    if (op === "*") {
      a = Math.floor(Math.random() * 8) + 2;
      b = Math.floor(Math.random() * 7) + 2;
      return { prompt: `${a} * ${b} = ?`, answer: a * b };
    }

    return { prompt: `${a} + ${b} = ?`, answer: a + b };
  }

  async function cancelSOS(options?: { reason?: string; voiceLine?: string; showAlert?: boolean }) {
    if (!eventId) return;
    const reason = options?.reason || "user_ok";
    const shouldShowAlert = options?.showAlert ?? true;

    try {
      await axios.post(`${API}/v1/events/${eventId}/cancel`, { reason });
      if (shouldShowAlert) {
        Alert.alert("Cancelled ✅", "Marked as false alarm");
      }
      if (options?.voiceLine) {
        speakImmediate(options.voiceLine);
      }
    } catch (e: any) {
      Alert.alert("Cancel Error", e?.response?.data?.error || e.message);
    } finally {
      setSosSent(false);
      sosTriggerTypeRef.current = null;
      eventDispatchLocRef.current = null;
      setEventId(null);
      setCountdown(0);
      setCancelQuestionVisible(false);
      setCancelQuestionPrompt("");
      setCancelQuestionAnswer(null);
      setCancelQuestionInput("");
    }
  }

  function requestCancelSOS() {
    if (!eventId) return;

    const triggerType = sosTriggerTypeRef.current;
    const needsConsciousnessCheck = triggerType === "CRASH" || triggerType === "MANUAL_SOS";

    if (!needsConsciousnessCheck) {
      void cancelSOS({ reason: "user_ok", showAlert: true });
      return;
    }

    const challenge = buildCancelChallenge();
    setCancelQuestionPrompt(challenge.prompt);
    setCancelQuestionAnswer(challenge.answer);
    setCancelQuestionInput("");
    setCancelQuestionVisible(true);
  }

  function submitCancelChallenge() {
    if (cancelQuestionAnswer === null) return;

    const typed = Number(cancelQuestionInput.trim());
    if (!Number.isFinite(typed)) {
      Alert.alert("Try again", "Please enter a valid number.");
      return;
    }

    if (typed !== cancelQuestionAnswer) {
      Alert.alert("Wrong answer", "Incorrect answer. SOS countdown continues.");
      return;
    }

    void cancelSOS({
      reason: "victim_conscious_cancel",
      voiceLine: "SOS stopped due to victim order and consciousness confirmed.",
      showAlert: true,
    });
  }

  useEffect(() => {
    startSOSRef.current = startSOS;
    cancelSOSRef.current = async () => {
      await cancelSOS({
        reason: "voice_user_ok",
        voiceLine: "SOS stopped by victim order.",
        showAlert: false,
      });
    };
  });

  // ✅ Civilian register (token cached + location cached) + ✅ stable user_id safeguard
  async function registerCivilian(opt_in: boolean) {
    await checkApiHealth();

    // Ensure token exists when toggling civilian status so backend can update same device record.
    let token = tokenRef.current || pushToken || "";

    if (!token) {
      token = await ensurePushTokenOnce({ showAlert: true, forceRefresh: true });
    }

    if (token) {
      tokenRef.current = token;
    }

    // ✅ ensure stable user id is always set
    if (!civilUserIdRef.current && token) {
      civilUserIdRef.current = token;
    }

    const safeUserId = civilUserIdRef.current || (token ? token : `civ_fallback_${Date.now()}`);

    if (!opt_in) {
      await axios.post(`${API}/v1/civilians/register`, {
        user_id: safeUserId,
        opt_in: false,
        push_token: token || null,
        name: typeof user?.name === "string" ? user.name : "",
        phone: typeof user?.phone === "string" ? user.phone : "",
        bloodGroup: typeof user?.bloodGroup === "string" ? user.bloodGroup : "",
      });

      stopCivilianLocationInterval();
      if (mountedRef.current) {
        setMyLoc(null);
        setCivilianErr("");
      }
      return;
    }

    await sendCivilianLocationUpdate();

    if (mountedRef.current) {
      setLastRegisterAt(new Date().toLocaleTimeString());
      setCivilianErr("");
    }

    // ✅ Extra warning if token still empty
    if (opt_in && !token) {
      Alert.alert(
        "Push Token Missing ❌",
        "Backend me token_present:false aa raha hoga.\nFix: Dev Build/APK use karo + Notifications ON karo."
      );
    }
  }

  async function enableCivilianAlerts() {
    try {
      await registerCivilian(true);
      setCivilianOn(true);
      Alert.alert("Civilian Alerts ✅", "Now you will get notifications on dispatch.");
    } catch (e: any) {
      if (mountedRef.current)
        setCivilianErr(e?.response?.data?.error || e.message || "Register failed");
      Alert.alert("Civilian Mode Error", e?.response?.data?.error || e.message);
    }
  }

  async function disableCivilianAlerts() {
    try {
      await registerCivilian(false);
      stopCivilianLocationInterval();
      setCivilianOn(false);
      lastSeenEventRef.current = null;
      if (mountedRef.current) {
        setCivilianErr("");
        setMyLoc(null);
      }
    } catch (e: any) {
      if (mountedRef.current) {
        setCivilianErr(e?.response?.data?.error || e?.message || "Disable failed");
      }
      Alert.alert("Civilian Mode Error", e?.response?.data?.error || e?.message || "Disable failed");
    }
  }

  // ✅ Polling fallback (location cached)
  async function pollNearbyEventsOnce() {
    try {
      const loc = await getCachedLocation();
      if (mountedRef.current) setMyLoc(loc);

      const r = await axios.get(`${API}/v1/events/nearby`, {
        params: { lat: loc.lat, lng: loc.lng },
        timeout: 2500,
      });

      if (!r.data?.found) return;

      const ev = r.data.event;
      if (!ev?.id) return;

      if (lastSeenEventRef.current === ev.id) return;
      lastSeenEventRef.current = ev.id;

      // ✅ In-app alert (foreground)
      showInAppAlert({
        title: "Accident Nearby 🚨",
        body: `Someone may need help.\nDistance: ~${r.data.distance_m}m\nAlert radius: ${r.data.radius_m}m`,
        eventId: ev.id,
        lat: ev.location?.lat,
        lng: ev.location?.lng,
      });
    } catch {}
  }

  /**
   * ✅ Timers optimized (not too aggressive)
   * Poll: 8s, Register: 25s  (stable + still responsive)
   */
  useEffect(() => {
    if (civilianOn) {
      pollNearbyEventsOnce();
      pollTimerRef.current = setInterval(() => pollNearbyEventsOnce(), 8000);
      startCivilianLocationInterval();
    } else {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;

      stopCivilianLocationInterval();
      if (mountedRef.current) setMyLoc(null);
    }

    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;

      stopCivilianLocationInterval();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [civilianOn]);

  useEffect(() => {
    if (civilianOn) {
      console.log(`[${nowStamp()}] 🧑 Civilian ON: ${tokenRef.current || pushToken || "no-token"}`);
    } else {
      console.log(`[${nowStamp()}] 🧑 Civilian OFF`);
    }
  }, [civilianOn]);

  // Foreground refresh
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") {
        checkApiHealth();
        if (civilianOn) {
          registerCivilian(true).catch(() => {});
          pollNearbyEventsOnce();
        }
      }
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [civilianOn]);

  const isCounting = countdown > 0 && !!eventId;
  const listenerReady = voiceSOSMode && !voiceRuntime.fallbackMode;
  const listenerDotMode = isAISpeaking ? "ai" : listenerReady ? "listening" : "idle";
  const voiceSOSChipLabel = !voiceSOSMode
    ? "Voice SOS: OFF"
    : voiceRuntime.fallbackMode
    ? "Voice SOS: MIC ISSUE"
    : "Voice SOS: ON";
  const listenerLabel = isAISpeaking
    ? "AI speaking..."
    : !voiceSOSMode
    ? "Idle"
    : voiceRuntime.fallbackMode
    ? "Mic unavailable"
    : isListening
    ? "Listening..."
    : "Starting...";

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <FancyBackground />

      {/* Header entrance */}
      <Animated.View style={{ opacity: headerO, transform: [{ translateY: headerY }] }}>
        <View style={styles.header}>
          <View style={styles.titleRow}>
            {showAIVoiceOrb && (
              <View pointerEvents="none" style={styles.aiOrbAnchor}>
                <Animated.View
                  style={[
                    styles.aiOrbHalo,
                    {
                      opacity: aiTitlePulse.interpolate({ inputRange: [0, 1], outputRange: [0.1, 0.5] }),
                      transform: [
                        {
                          scale: aiTitlePulse.interpolate({ inputRange: [0, 1], outputRange: [0.62, 1.32] }),
                        },
                      ],
                    },
                  ]}
                />
                <Animated.View
                  style={[
                    styles.aiOrbOuter,
                    {
                      opacity: aiTitlePulse.interpolate({ inputRange: [0, 1], outputRange: [0.34, 0.92] }),
                      transform: [
                        {
                          scale: aiTitlePulse.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1.2] }),
                        },
                      ],
                    },
                  ]}
                />
                <Animated.View
                  style={[
                    styles.aiOrbCore,
                    {
                      opacity: aiTitlePulse.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }),
                      transform: [
                        {
                          scale: aiTitlePulse.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1.16] }),
                        },
                      ],
                    },
                  ]}
                />
              </View>
            )}
            <Text style={styles.brand}>CrashGuard</Text>
            <Text style={styles.emoji}>🚑</Text>
          </View>
          <Text style={styles.tagline}>AI Accident Detection System</Text>
        </View>
      </Animated.View>

      {/* Chips entrance */}
      <Animated.View style={{ opacity: chipsO, transform: [{ translateY: chipsY }] }}>
        <View style={styles.chipsRow}>
          <Animated.View style={{ transform: [{ scale: chipPulse }] }}>
            <View style={[styles.chip, isMonitoring ? styles.chipOn : styles.chipOff]}>
              <Text style={styles.chipText}>
                {isMonitoring ? "AI Monitoring: ON" : "AI Monitoring: OFF"}
              </Text>
            </View>
          </Animated.View>

          <View style={[styles.chip, styles.chipInfo]}>
            <Text style={styles.chipText}>API: {API.replace("http://", "")}</Text>
          </View>

          <BouncePressable
            style={[styles.pillBtn, mlMode && styles.pillBtnOn]}
            onPress={() => setMlMode((prev) => !prev)}
          >
            <Text style={[styles.pillText, mlMode && styles.pillTextOn]}>
              {mlMode ? "ML: ON" : "ML: OFF"}
            </Text>
          </BouncePressable>

          <BouncePressable
            style={[
              styles.pillBtn,
              voiceSOSMode && styles.pillBtnOn,
              voiceSOSMode && voiceRuntime.fallbackMode && styles.pillBtnWarn,
            ]}
            onPress={() => setVoiceSOSMode((prev) => !prev)}
          >
            <Text
              style={[
                styles.pillText,
                voiceSOSMode && styles.pillTextOn,
                voiceSOSMode && voiceRuntime.fallbackMode && styles.pillTextWarn,
              ]}
            >
              {voiceSOSChipLabel}
            </Text>
          </BouncePressable>

          <BouncePressable
            style={[
              styles.pillBtn,
              aiVoiceEnabled && styles.pillBtnOn,
            ]}
            onPress={() => setAiVoiceEnabled((prev) => !prev)}
          >
            <Text
              style={[
                styles.pillText,
                aiVoiceEnabled && styles.pillTextOn,
              ]}
            >
              {aiVoiceEnabled ? "AI Voice: ON" : "AI Voice: OFF"}
            </Text>
          </BouncePressable>
        </View>
      </Animated.View>

      {/* Card entrance */}
      <Animated.View style={{ opacity: cardO, transform: [{ translateY: cardY }] }}>
        <View style={styles.card}>
          <View pointerEvents="none" style={styles.cardGlowTop} />
          <View pointerEvents="none" style={styles.cardGlowBottom} />

          {/* Civilian Mode */}
          <View style={styles.rowBetweenTop}>
            <Text style={styles.miniLabel}>Civilian alerts</Text>

            <BouncePressable
              style={[styles.pillBtn, civilianOn && styles.pillBtnOn]}
              onPress={civilianOn ? disableCivilianAlerts : enableCivilianAlerts}
            >
              <Text style={[styles.pillText, civilianOn && styles.pillTextOn]}>
                {civilianOn ? "ON" : "OFF"}
              </Text>
            </BouncePressable>
          </View>

          {/* Debug line */}
          <View style={styles.debugRow}>
            <Text style={styles.debugText}>
              API: {apiOk === null ? "…" : apiOk ? "OK" : "DOWN"} • ID:{" "}
              {civilUserIdRef.current ? "token-based" : "…"}
            </Text>
            <Text style={styles.debugText}>
              {civilianOn && myLoc ? `${myLoc.lat.toFixed(4)}, ${myLoc.lng.toFixed(4)}` : "Loc: off"}
            </Text>
          </View>

          {!!pushToken && <Text style={styles.debugTextMuted}>Push: ✅ token ready</Text>}
          {!pushToken && (
            <Text style={styles.debugTextError}>
              Push: ❌ token missing (Expo Go / permission / dev build issue)
            </Text>
          )}

          {!!lastRegisterAt && (
            <Text style={styles.debugTextMuted}>Last register: {lastRegisterAt}</Text>
          )}
          {!!civilianErr && <Text style={styles.debugTextError}>Civilian error: {civilianErr}</Text>}

          <View style={styles.dividerSoft} />

          {!isCounting ? (
            <>
              <Text style={styles.cardTitle}>Stay protected</Text>
              <Text style={styles.cardSub}>
                Crash detection is running in the background. Use SOS if you need help.
              </Text>

              <BouncePressable
                style={[styles.primaryBtn, loading && styles.disabled]}
                onPress={() => startSOS("MANUAL_SOS")}
                disabled={loading}
              >
                <Shimmer variant="dark" />
                <Text style={styles.primaryBtnText}>
                  {loading ? "Starting..." : "SOS (Start Countdown)"}
                </Text>
                <Text style={styles.btnHint}>Auto-dispatch after 12s</Text>
              </BouncePressable>

              <BouncePressable
                style={styles.secondaryBtn}
                onPress={() => {
                  if (voiceSOSActivated) {
                    processVoiceCommand("Need help dispatch SOS");
                  } else {
                    triggerVoiceActivation();
                  }
                }}
              >
                <Shimmer variant="light" />
                <Text style={styles.secondaryBtnText}>
                  {voiceSOSActivated ? "Voice SOS (Demo: Need Help)" : "Voice SOS (Demo: Say Crash Guard)"}
                </Text>
              </BouncePressable>

              {showVoiceWave && (
                <View style={styles.voiceInlineWrap}>
                  <Text style={styles.voiceInlineText}>
                    {isUserSpeaking ? "Listening command..." : "AI responding..."}
                  </Text>
                  <View style={styles.voiceWaveInlineWrap}>
                    {waveBarsRef.current.map((bar, idx) => (
                      <Animated.View
                        key={`inline-wave-${idx}`}
                        style={[
                          styles.voiceWaveBar,
                          {
                            transform: [{ scaleY: bar }],
                            opacity: 0.92,
                          },
                        ]}
                      />
                    ))}
                  </View>
                </View>
              )}

              <View style={styles.divider} />

              <View style={styles.rowBetween}>
                <Text style={styles.miniLabel}>Crash detection</Text>

                <BouncePressable
                  style={styles.pillBtn}
                  onPress={() => setAiMonitoring((prev) => !prev)}
                >
                  <Text style={styles.pillText}>{aiMonitoring ? "Stop" : "Start"}</Text>
                </BouncePressable>
              </View>

              <View style={styles.rowBetween}>
                <Text style={styles.miniLabel}>Voice listener</Text>
                <View
                  style={[
                    styles.chip,
                    listenerReady ? styles.chipOn : styles.chipInfo,
                  ]}
                >
                  <View style={styles.listenerChipContent}>
                    <Animated.View
                      style={[
                        styles.listenerDot,
                        listenerDotMode === "ai"
                          ? styles.listenerDotAI
                          : listenerDotMode === "listening"
                          ? styles.listenerDotOn
                          : styles.listenerDotOff,
                        {
                          opacity: listenerDotPulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }),
                          transform: [
                            {
                              scale: listenerDotPulse.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1.22] }),
                            },
                          ],
                        },
                      ]}
                    />
                    <Text style={styles.chipText}>{listenerLabel}</Text>
                  </View>
                </View>
              </View>
            </>
          ) : (
            <>
              <Text style={styles.cardTitle}>Emergency Countdown</Text>
              <Text style={styles.cardSub}>If you’re OK, cancel before it dispatches.</Text>

              <View style={styles.timerWrap}>
                <Text style={styles.timerNum}>{countdown}</Text>
                <Text style={styles.timerUnit}>seconds</Text>
              </View>

              <BouncePressable style={styles.dangerBtn} onPress={requestCancelSOS}>
                <Text style={styles.dangerBtnText}>I’m OK (Cancel)</Text>
              </BouncePressable>

              <View style={styles.rowBetweenVoiceSim}>
                <BouncePressable style={styles.voiceSimBtn} onPress={triggerUserOkay}>
                  <Text style={styles.voiceSimBtnText}>I&apos;m OK</Text>
                </BouncePressable>

                <BouncePressable style={[styles.voiceSimBtn, styles.voiceSimBtnHelp]} onPress={triggerUserNeedsHelp}>
                  <Text style={styles.voiceSimBtnText}>Help</Text>
                </BouncePressable>
              </View>

              <Text style={styles.eventHint}>Event: {eventId}</Text>
            </>
          )}
        </View>
      </Animated.View>

      <Text style={styles.footer}>
        Tip: Shake your phone hard to simulate crash detection (threshold 2.5g).
      </Text>

      {/* ✅ In-app animated danger popup */}
      {inAppAlert && (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: "rgba(0,0,0,0.35)",
              justifyContent: "center",
              alignItems: "center",
              opacity: alertOpacity,
            },
          ]}
        >
          <Animated.View
            style={{
              width: "86%",
              borderRadius: 22,
              padding: 16,
              backgroundColor: "white",
              transform: [{ scale: alertScale }],
              borderWidth: 2,
              borderColor: "rgba(220,38,38,0.35)",
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Text style={{ fontSize: 28 }}>⚠️</Text>
              <Text style={{ fontSize: 18, fontWeight: "900", color: "#DC2626" }}>
                {inAppAlert.title}
              </Text>
              <Pressable onPress={hideInAppAlert}>
                <Text style={{ color: "#991B1B", fontSize: 18, fontWeight: "900" }}>X</Text>
              </Pressable>
            </View>

            <Text style={{ marginTop: 8, color: "#0F172A", fontWeight: "700" }}>
              {inAppAlert.body}
            </Text>

            <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
              <Pressable
                onPress={async () => {
                  await notifyVictimHelperOnWay(inAppAlert.eventId);
                  if (inAppAlert.lat && inAppAlert.lng) openMaps(inAppAlert.lat, inAppAlert.lng);
                  hideInAppAlert();
                }}
                style={{
                  flex: 1,
                  backgroundColor: "#DC2626",
                  paddingVertical: 12,
                  borderRadius: 14,
                }}
              >
                <Text style={{ color: "white", fontWeight: "900", textAlign: "center" }}>
                  Open Location
                </Text>
              </Pressable>

              <Pressable
                onPress={hideInAppAlert}
                style={{
                  flex: 1,
                  backgroundColor: "#0F172A",
                  paddingVertical: 12,
                  borderRadius: 14,
                }}
              >
                <Text style={{ color: "white", fontWeight: "900", textAlign: "center" }}>
                  OK
                </Text>
              </Pressable>
            </View>
          </Animated.View>
        </Animated.View>
      )}

      {topBannerAlert && (
        <Animated.View
          style={[
            styles.topAlertWrap,
            {
              opacity: topBannerOpacity,
              transform: [{ translateY: topBannerY }],
            },
          ]}
        >
          <View style={styles.topAlertCard}>
            <Animated.View
              pointerEvents="none"
              style={[
                styles.topAlertGlow,
                {
                  opacity: topBannerGlow.interpolate({ inputRange: [0, 1], outputRange: [0.15, 0.45] }),
                },
              ]}
            />
            <Pressable onPress={hideTopBannerAlert} style={styles.topAlertCloseBtn}>
              <Text style={styles.topAlertCloseTxt}>X</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                if (topBannerAlert.lat && topBannerAlert.lng) {
                  router.push({
                    pathname: "/nearby-alert",
                    params: {
                      eventId: topBannerAlert.eventId || "",
                      lat: String(topBannerAlert.lat),
                      lng: String(topBannerAlert.lng),
                      distance: topBannerAlert.distance || "",
                      title: topBannerAlert.title,
                      body: topBannerAlert.body,
                      victim_name: topBannerAlert.victimName || "",
                      victim_blood_group: topBannerAlert.victimBloodGroup || "",
                      victim_phone: topBannerAlert.victimPhone || "",
                      name: topBannerAlert.victimName || "",
                      blood: topBannerAlert.victimBloodGroup || "",
                      phone: topBannerAlert.victimPhone || "",
                      helper_id: civilUserIdRef.current || tokenRef.current || pushToken || "civilian_local",
                      helper_name:
                        (civilUserIdRef.current || tokenRef.current || pushToken || "civilian_local").startsWith(
                          "ExponentPushToken"
                        )
                          ? `Civilian ${(civilUserIdRef.current || tokenRef.current || pushToken || "").slice(-6)}`
                          : civilUserIdRef.current || tokenRef.current || pushToken || "Civilian",
                    },
                  });
                }
                hideTopBannerAlert();
              }}
              style={styles.topAlertOpenArea}
            >
              <Text style={styles.topAlertTitle}>{topBannerAlert.title}</Text>
              <Text style={styles.topAlertBody} numberOfLines={6}>
                {topBannerAlert.body}
              </Text>
            </Pressable>
          </View>
        </Animated.View>
      )}

      <Modal
        visible={cancelQuestionVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCancelQuestionVisible(false)}
      >
        <View style={styles.challengeOverlay}>
          <View style={styles.challengeCard}>
            <Text style={styles.challengeTitle}>Consciousness Check</Text>
            <Text style={styles.challengeSub}>Solve this to cancel SOS:</Text>
            <Text style={styles.challengePrompt}>{cancelQuestionPrompt}</Text>

            <TextInput
              value={cancelQuestionInput}
              onChangeText={setCancelQuestionInput}
              style={styles.challengeInput}
              keyboardType="number-pad"
              placeholder="Type your answer"
              placeholderTextColor="#94A3B8"
            />

            <View style={styles.challengeActions}>
              <Pressable
                style={[styles.challengeBtn, styles.challengeBtnSecondary]}
                onPress={() => setCancelQuestionVisible(false)}
              >
                <Text style={styles.challengeBtnSecondaryText}>Keep SOS</Text>
              </Pressable>
              <Pressable style={[styles.challengeBtn, styles.challengeBtnPrimary]} onPress={submitCancelChallenge}>
                <Text style={styles.challengeBtnPrimaryText}>Verify & Stop</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// --------------------- Styles (SAME) ---------------------
const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: Platform.OS === "android" ? 18 : 22,
    paddingHorizontal: 18,
    justifyContent: "center",
  },

  bgBase: { ...StyleSheet.absoluteFillObject, backgroundColor: "#F7F8FF" },
  blob: { position: "absolute", borderRadius: 9999, opacity: 0.65 },
  blobA: { width: 260, height: 260, backgroundColor: "#A7F3D0", top: -80, left: -80 },
  blobB: { width: 320, height: 320, backgroundColor: "#C7D2FE", top: 60, right: -140 },
  blobC: {
    width: 340,
    height: 340,
    backgroundColor: "#BAE6FD",
    bottom: 120,
    right: -160,
    opacity: 0.55,
  },
  blobD: { width: 260, height: 260, backgroundColor: "#FDE68A", bottom: -120, left: -100, opacity: 0.35 },
  bgVignette: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(15, 23, 42, 0.03)" },

  header: { alignItems: "center" },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "center",
    gap: 8,
    position: "relative",
  },
  aiOrbAnchor: {
    position: "absolute",
    top: -38,
    alignItems: "center",
    justifyContent: "center",
  },
  aiOrbHalo: {
    position: "absolute",
    width: 62,
    height: 62,
    borderRadius: 999,
    backgroundColor: "rgba(59, 130, 246, 0.18)",
  },
  aiOrbOuter: {
    width: 44,
    height: 44,
    borderRadius: 999,
    backgroundColor: "rgba(37, 99, 235, 0.28)",
    borderWidth: 1.5,
    borderColor: "rgba(96, 165, 250, 0.78)",
  },
  aiOrbCore: {
    position: "absolute",
    width: 20,
    height: 20,
    borderRadius: 999,
    backgroundColor: "#7DD3FC",
    shadowColor: "#2563EB",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 10,
    elevation: 8,
  },
  brand: { fontSize: 44, fontWeight: "900", color: "#0F172A", letterSpacing: 0.4 },
  emoji: { fontSize: 34 },
  tagline: { marginTop: 8, fontSize: 13, fontWeight: "700", color: "#475569" },
  chipsRow: {
    marginTop: 14,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.35)",
    maxWidth: "100%",
  },
  chipOn: { backgroundColor: "rgba(167, 243, 208, 0.55)" },
  chipOff: { backgroundColor: "rgba(254, 226, 226, 0.60)" },
  chipInfo: { backgroundColor: "rgba(226, 232, 240, 0.70)" },
  chipText: { fontSize: 12, fontWeight: "800", color: "#0F172A" },
  listenerChipContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  listenerDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  listenerDotOn: {
    backgroundColor: "#16A34A",
  },
  listenerDotAI: {
    backgroundColor: "#2563EB",
  },
  listenerDotOff: {
    backgroundColor: "#94A3B8",
  },

  card: {
    marginTop: 16,
    borderRadius: 22,
    padding: 16,
    backgroundColor: "rgba(255,255,255,0.78)",
    borderWidth: 1,
    borderColor: "rgba(148, 163, 184, 0.32)",
    shadowColor: "#0F172A",
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 12 },
    elevation: 5,
  },
  cardGlowTop: {
    position: "absolute",
    top: -60,
    left: -60,
    right: -60,
    height: 200,
    borderRadius: 999,
    backgroundColor: "rgba(199,210,254,0.55)",
  },
  cardGlowBottom: {
    position: "absolute",
    bottom: -80,
    left: -60,
    right: -60,
    height: 220,
    borderRadius: 999,
    backgroundColor: "rgba(253,230,138,0.32)",
  },

  rowBetweenTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },

  debugRow: { marginTop: 8, flexDirection: "row", justifyContent: "space-between", gap: 10 },
  debugText: { fontSize: 11, fontWeight: "800", color: "rgba(71, 85, 105, 0.95)" },
  debugTextMuted: { marginTop: 4, fontSize: 11, fontWeight: "700", color: "rgba(71, 85, 105, 0.75)" },
  debugTextError: { marginTop: 4, fontSize: 11, fontWeight: "900", color: "rgba(220, 38, 38, 0.9)" },

  dividerSoft: { marginTop: 10, height: 1, backgroundColor: "rgba(226,232,240,0.65)" },

  cardTitle: { fontSize: 18, fontWeight: "900", color: "#0F172A", marginTop: 12 },
  cardSub: { marginTop: 6, fontSize: 13, color: "#64748B", lineHeight: 18 },

  primaryBtn: {
    marginTop: 14,
    backgroundColor: "#0F172A",
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 14,
    overflow: "hidden",
    shadowColor: "#0F172A",
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  primaryBtnText: { color: "#fff", fontWeight: "900", fontSize: 16, textAlign: "center" },
  btnHint: { marginTop: 6, color: "rgba(226,232,240,0.9)", fontSize: 12, textAlign: "center" },

  secondaryBtn: {
    marginTop: 10,
    backgroundColor: "#334155",
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    overflow: "hidden",
    shadowColor: "#0F172A",
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  secondaryBtnText: { color: "#fff", fontWeight: "800", fontSize: 14, textAlign: "center" },

  dangerBtn: {
    marginTop: 12,
    backgroundColor: "#DC2626",
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    overflow: "hidden",
    shadowColor: "#7F1D1D",
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 0 },
    elevation: 3,
  },
  dangerBtnText: { color: "#fff", fontWeight: "900", fontSize: 15, textAlign: "center" },

  rowBetweenVoiceSim: {
    marginTop: 10,
    flexDirection: "row",
    gap: 10,
  },
  voiceSimBtn: {
    flex: 1,
    backgroundColor: "#0F172A",
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  voiceSimBtnHelp: {
    backgroundColor: "#7F1D1D",
  },
  voiceSimBtnText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 13,
    textAlign: "center",
  },

  shimmer: { position: "absolute", top: -30, bottom: -30, width: 90, borderRadius: 24, opacity: 0.35 },
  shimmerDark: { backgroundColor: "rgba(255,255,255,0.22)" },
  shimmerLight: { backgroundColor: "rgba(255,255,255,0.16)" },

  timerWrap: {
    marginTop: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: "rgba(241,245,249,0.85)",
    borderWidth: 1,
    borderColor: "rgba(226,232,240,0.9)",
  },
  timerNum: { fontSize: 46, fontWeight: "900", color: "#0F172A" },
  timerUnit: { marginTop: -2, fontSize: 12, fontWeight: "800", color: "#64748B" },
  eventHint: { marginTop: 10, fontSize: 12, color: "#64748B" },

  divider: { marginTop: 14, height: 1, backgroundColor: "rgba(226,232,240,0.9)" },
  rowBetween: { marginTop: 10, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  miniLabel: { fontSize: 12, fontWeight: "800", color: "#64748B" },

  pillBtn: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "rgba(238,242,255,0.95)",
    borderWidth: 1,
    borderColor: "rgba(99,102,241,0.15)",
    maxWidth: "100%",
  },
  pillText: { fontSize: 12, fontWeight: "900", color: "#3730A3" },

  pillBtnOn: { backgroundColor: "rgba(16,185,129,0.16)", borderColor: "rgba(16,185,129,0.22)" },
  pillTextOn: { color: "#065F46" },
  pillBtnWarn: { backgroundColor: "rgba(251,191,36,0.2)", borderColor: "rgba(245,158,11,0.35)" },
  pillTextWarn: { color: "#92400E" },

  disabled: { opacity: 0.6 },
  footer: { marginTop: 14, textAlign: "center", fontSize: 12, color: "#64748B" },

  voiceInlineWrap: {
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(125,211,252,0.32)",
    backgroundColor: "rgba(125,211,252,0.12)",
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  voiceInlineText: {
    color: "#0F172A",
    fontSize: 12,
    fontWeight: "800",
    marginBottom: 6,
  },
  voiceWaveInlineWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(15, 23, 42, 0.18)",
  },
  voiceWaveBar: {
    width: 6,
    height: 36,
    borderRadius: 999,
    backgroundColor: "#7DD3FC",
  },

  challengeOverlay: {
    flex: 1,
    backgroundColor: "rgba(2,6,23,0.45)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  challengeCard: {
    width: "100%",
    maxWidth: 360,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.35)",
    padding: 16,
    shadowColor: "#0F172A",
    shadowOpacity: 0.2,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 10 },
    elevation: 5,
  },
  challengeTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#0F172A",
  },
  challengeSub: {
    marginTop: 6,
    fontSize: 13,
    fontWeight: "700",
    color: "#475569",
  },
  challengePrompt: {
    marginTop: 12,
    fontSize: 24,
    fontWeight: "900",
    color: "#DC2626",
    textAlign: "center",
  },
  challengeInput: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
    textAlign: "center",
  },
  challengeActions: {
    marginTop: 14,
    flexDirection: "row",
    gap: 10,
  },
  challengeBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  challengeBtnPrimary: {
    backgroundColor: "#DC2626",
  },
  challengeBtnPrimaryText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "900",
  },
  challengeBtnSecondary: {
    backgroundColor: "#E2E8F0",
  },
  challengeBtnSecondaryText: {
    color: "#0F172A",
    fontSize: 13,
    fontWeight: "800",
  },

  topAlertWrap: {
    position: "absolute",
    top: Platform.OS === "android" ? 36 : 54,
    left: 12,
    right: 12,
    zIndex: 30,
  },
  topAlertCard: {
    overflow: "hidden",
    borderRadius: 14,
    borderWidth: 2,
    backgroundColor: "rgba(15,23,42,0.96)",
    paddingVertical: 12,
    paddingHorizontal: 14,
    shadowColor: "#EF4444",
    shadowOpacity: 0.32,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  topAlertOpenArea: {
    paddingRight: 24,
  },
  topAlertCloseBtn: {
    position: "absolute",
    top: 6,
    right: 8,
    zIndex: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  topAlertCloseTxt: {
    color: "#F8FAFC",
    fontSize: 14,
    fontWeight: "900",
  },
  topAlertGlow: {
    position: "absolute",
    top: -40,
    bottom: -40,
    left: -40,
    right: -40,
    backgroundColor: "#EF4444",
    borderRadius: 999,
  },
  topAlertTitle: {
    color: "#FEE2E2",
    fontWeight: "900",
    fontSize: 13,
    letterSpacing: 0.2,
  },
  topAlertBody: {
    marginTop: 4,
    color: "#F8FAFC",
    fontWeight: "700",
    fontSize: 12,
    lineHeight: 16,
  },
});