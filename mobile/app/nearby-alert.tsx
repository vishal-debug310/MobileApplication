import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Easing,
  Linking,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import axios from "axios";
import * as Location from "expo-location";
import { WebView } from "react-native-webview";
import { API_BASE_URL } from "@/constants/api";

const API = API_BASE_URL;

type NearbyAlertParams = {
  title?: string;
  lat?: string;
  lng?: string;
  distance?: string;
  body?: string;
  alertType?: string;
  eventId?: string;
  helper_id?: string;
  helper_name?: string;
  name?: string;
  phone?: string;
  blood?: string;
  victim_name?: string;
  victim_blood_group?: string;
  victim_phone?: string;
};

type Coord = { lat: number; lng: number };

type MapStyle = "street" | "satellite";

type RouteStep = {
  text: string;
  point: Coord | null;
};

function extractBodyField(body: string, field: "name" | "blood" | "phone") {
  const map = {
    name: /name\s*:\s*([^\n\r]+)/i,
    blood: /blood\s*:\s*([^\n\r]+)/i,
    phone: /phone\s*:\s*([^\n\r]+)/i,
  } as const;

  const match = body.match(map[field]);
  const value = match?.[1]?.trim();
  return value && value.length > 0 ? value : "";
}

function distanceMeters(a: Coord, b: Coord) {
  const R = 6371000;
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;

  return 2 * R * Math.asin(Math.sqrt(x));
}

function formatDistance(meters: number) {
  if (!Number.isFinite(meters) || meters <= 0) return "Not available";
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

function formatEta(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "Not available";
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

function formatOsrmStep(step: any) {
  const type = String(step?.maneuver?.type || "continue");
  const modifier = String(step?.maneuver?.modifier || "").trim();
  const road = String(step?.name || "").trim();
  const direction = modifier ? `${type} ${modifier}` : type;
  if (road) return `${direction} on ${road}`;
  return direction;
}

function buildMapHtml(opts: {
  destination: Coord;
  receiver: Coord | null;
  route: Coord[];
  style: MapStyle;
  nonce: number;
  activeStepIndex: number;
  stepPoints: Array<Coord | null>;
}) {
  const payload = JSON.stringify(opts)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #0f172a; }
    .leaflet-control-zoom { margin-top: 14px !important; margin-left: 12px !important; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    const data = ${payload};

    const map = L.map('map', {
      zoomControl: true,
      dragging: true,
      tap: true,
      doubleClickZoom: true,
      scrollWheelZoom: true,
      touchZoom: true,
      boxZoom: true
    });

    const streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 20,
      attribution: '&copy; OpenStreetMap contributors'
    });

    const satelliteLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 20,
      attribution: 'Tiles &copy; Esri'
    });

    satelliteLayer.on('tileerror', () => {
      if (!map.hasLayer(streetLayer)) {
        if (map.hasLayer(satelliteLayer)) {
          map.removeLayer(satelliteLayer);
        }
        streetLayer.addTo(map);
      }
    });

    const activeLayer = data.style === 'satellite' ? satelliteLayer : streetLayer;
    activeLayer.addTo(map);

    const dest = [data.destination.lat, data.destination.lng];
    map.setView(dest, 15);

    L.circleMarker(dest, {
      radius: 8,
      color: '#ef4444',
      fillColor: '#ef4444',
      fillOpacity: 0.95
    }).addTo(map).bindPopup('Accident location');

    if (data.receiver) {
      const me = [data.receiver.lat, data.receiver.lng];
      L.circleMarker(me, {
        radius: 7,
        color: '#2563eb',
        fillColor: '#60a5fa',
        fillOpacity: 0.95
      }).addTo(map).bindPopup('Your location');
    }

    if (Array.isArray(data.route) && data.route.length > 1) {
      const line = data.route.map((p) => [p.lat, p.lng]);
      const polyline = L.polyline(line, { color: '#22c55e', weight: 5 }).addTo(map);
      map.fitBounds(polyline.getBounds(), { padding: [36, 36] });
    }

    if (Array.isArray(data.stepPoints)) {
      data.stepPoints.forEach((step, idx) => {
        if (!step) return;
        L.circleMarker([step.lat, step.lng], {
          radius: idx === data.activeStepIndex ? 6 : 4,
          color: idx === data.activeStepIndex ? '#f59e0b' : '#94a3b8',
          fillColor: idx === data.activeStepIndex ? '#f59e0b' : '#94a3b8',
          fillOpacity: 0.95,
        }).addTo(map);
      });
    }

    if (data.receiver && (!Array.isArray(data.route) || data.route.length <= 1)) {
      map.setView([data.receiver.lat, data.receiver.lng], 17);
    }
  </script>
</body>
</html>`;
}

export default function NearbyAlertScreen() {
  const params = useLocalSearchParams<NearbyAlertParams>();

  const bodyText = typeof params.body === "string" ? params.body : "";
  const fallbackNameFromBody = extractBodyField(bodyText, "name");
  const fallbackBloodFromBody = extractBodyField(bodyText, "blood");
  const fallbackPhoneFromBody = extractBodyField(bodyText, "phone");

  const lat = useMemo(() => Number(params.lat || "0"), [params.lat]);
  const lng = useMemo(() => Number(params.lng || "0"), [params.lng]);
  const destination = useMemo<Coord>(() => ({ lat, lng }), [lat, lng]);

  const distance =
    typeof params.distance === "string" && params.distance.trim()
      ? params.distance
      : "Not available";

  const victimName =
    typeof params.name === "string" && params.name.trim().length > 0
      ? params.name.trim()
      : typeof params.victim_name === "string" && params.victim_name.trim().length > 0
      ? params.victim_name.trim()
      : fallbackNameFromBody || "Not available";

  const victimBlood =
    typeof params.blood === "string" && params.blood.trim().length > 0
      ? params.blood.trim()
      : typeof params.victim_blood_group === "string" && params.victim_blood_group.trim().length > 0
      ? params.victim_blood_group.trim()
      : fallbackBloodFromBody || "Not available";

  const victimPhone =
    typeof params.phone === "string" && params.phone.trim().length > 0
      ? params.phone.trim()
      : typeof params.victim_phone === "string" && params.victim_phone.trim().length > 0
      ? params.victim_phone.trim()
      : fallbackPhoneFromBody || "Not available";

  const helperId =
    typeof params.helper_id === "string" && params.helper_id.trim().length > 0
      ? params.helper_id.trim()
      : "civilian_local";

  const helperName =
    typeof params.helper_name === "string" && params.helper_name.trim().length > 0
      ? params.helper_name.trim()
      : "Civilian";

  const hasCallablePhone = /\d/.test(victimPhone);

  const isFamilyAlert = useMemo(() => {
    const explicitType = typeof params.alertType === "string" ? params.alertType.toUpperCase() : "";
    if (explicitType === "FAMILY_ALERT") return true;

    const titleText = typeof params.title === "string" ? params.title : "";
    const combined = `${titleText} ${bodyText}`.toLowerCase();
    return /family/.test(combined);
  }, [bodyText, params.alertType, params.title]);

  const fade = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.8)).current;
  const glow = useRef(new Animated.Value(0)).current;

  const helperAckSentRef = useRef(false);

  const [receiverLocation, setReceiverLocation] = useState<Coord | null>(null);
  const [exactDistance, setExactDistance] = useState<string>(distance);
  const [routeCoords, setRouteCoords] = useState<Coord[]>([]);
  const [routeDistance, setRouteDistance] = useState<string>("Not available");
  const [routeEta, setRouteEta] = useState<string>("Not available");
  const [routeSteps, setRouteSteps] = useState<RouteStep[]>([]);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [nextStepDistance, setNextStepDistance] = useState("Not available");
  const [routeLoading, setRouteLoading] = useState(false);
  const [isMapMode, setIsMapMode] = useState(false);
  const [mapStyle, setMapStyle] = useState<MapStyle>("street");
  const [mapNonce, setMapNonce] = useState(0);

  const SHEET_COLLAPSED = 160;
  const SHEET_EXPANDED = 0;
  const sheetY = useRef(new Animated.Value(SHEET_COLLAPSED)).current;
  const sheetCurrentY = useRef(SHEET_COLLAPSED);

  const mapHtml = useMemo(
    () =>
      buildMapHtml({
        destination,
        receiver: receiverLocation,
        route: routeCoords,
        style: mapStyle,
        nonce: mapNonce,
        activeStepIndex,
        stepPoints: routeSteps.map((s) => s.point),
      }),
    [destination, receiverLocation, routeCoords, mapStyle, mapNonce, activeStepIndex, routeSteps]
  );

  const updateActiveStep = (current: Coord, steps: RouteStep[]) => {
    if (!steps.length) return;

    let closestIndex = 0;
    let best = Number.POSITIVE_INFINITY;

    for (let i = 0; i < steps.length; i += 1) {
      const point = steps[i].point;
      if (!point) continue;
      const d = distanceMeters(current, point);
      if (d < best) {
        best = d;
        closestIndex = i;
      }
    }

    setActiveStepIndex(closestIndex);
    setNextStepDistance(formatDistance(best));
  };

  useEffect(() => {
    const enter = Animated.parallel([
      Animated.timing(fade, {
        toValue: 1,
        duration: 260,
        useNativeDriver: false,
      }),
      Animated.sequence([
        Animated.timing(scale, {
          toValue: 1,
          duration: 200,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(scale, {
          toValue: 0.95,
          duration: 120,
          useNativeDriver: false,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration: 120,
          useNativeDriver: false,
        }),
      ]),
    ]);

    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, {
          toValue: 1,
          duration: 600,
          useNativeDriver: false,
        }),
        Animated.timing(glow, {
          toValue: 0,
          duration: 600,
          useNativeDriver: false,
        }),
      ])
    );

    enter.start();
    glowLoop.start();

    return () => glowLoop.stop();
  }, [fade, glow, scale]);

  useEffect(() => {
    let active = true;

    const loadReceiverLocation = async () => {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status !== "granted") return;

        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });

        if (!active) return;

        const receiver = {
          lat: Number(pos.coords.latitude),
          lng: Number(pos.coords.longitude),
        };

        setReceiverLocation(receiver);

        if (Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0)) {
          const computed = distanceMeters(receiver, destination);
          setExactDistance(formatDistance(computed));
        }
      } catch {
        // Keep fallback values if location is unavailable.
      }
    };

    if (Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0)) {
      void loadReceiverLocation();
    }

    return () => {
      active = false;
    };
  }, [destination, lat, lng]);

  const fetchRoute = async (origin: Coord) => {
    setRouteLoading(true);

    try {
      const directionsUrl =
        `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${lng},${lat}` +
        `?overview=full&geometries=geojson&alternatives=false&steps=true`;
      const response = await fetch(directionsUrl);
      const json = await response.json();

      const route = json?.routes?.[0];
      const coords = route?.geometry?.coordinates;
      const stepsRaw = route?.legs?.[0]?.steps;

      if (!route || !Array.isArray(coords) || coords.length < 2) {
        const roughDistance = distanceMeters(origin, destination);
        setRouteCoords([origin, destination]);
        setRouteDistance(formatDistance(roughDistance));
        setRouteEta(formatEta((roughDistance / 1000 / 30) * 3600));
        const fallbackSteps: RouteStep[] = [
          { text: "Head toward accident location", point: destination },
          { text: "Follow nearest main road", point: destination },
          { text: "Arrive at accident point", point: destination },
        ];
        setRouteSteps(fallbackSteps);
        updateActiveStep(origin, fallbackSteps);
        return;
      }

      const decoded: Coord[] = coords
        .filter((pair: any) => Array.isArray(pair) && pair.length >= 2)
        .map((pair: number[]) => ({ lat: Number(pair[1]), lng: Number(pair[0]) }))
        .filter((point: Coord) => Number.isFinite(point.lat) && Number.isFinite(point.lng));

      const steps = Array.isArray(stepsRaw)
        ? stepsRaw
            .map((step: any) => {
              const text = formatOsrmStep(step);
              const loc = Array.isArray(step?.maneuver?.location) ? step.maneuver.location : null;
              return {
                text,
                point:
                  loc && loc.length >= 2
                    ? ({ lat: Number(loc[1]), lng: Number(loc[0]) } as Coord)
                    : null,
              };
            })
            .filter((value: RouteStep) => value.text.length > 0)
            .slice(0, 8)
        : [];

      setRouteCoords(decoded.length > 1 ? decoded : [origin, destination]);
      setRouteDistance(formatDistance(Number(route.distance || 0)));
      setRouteEta(formatEta(Number(route.duration || 0)));
      const finalSteps =
        steps.length > 0
          ? steps
          : [{ text: "Head toward accident location", point: destination }];
      setRouteSteps(finalSteps);
      updateActiveStep(origin, finalSteps);
    } catch {
      const roughDistance = distanceMeters(origin, destination);
      setRouteCoords([origin, destination]);
      setRouteDistance(formatDistance(roughDistance));
      setRouteEta(formatEta((roughDistance / 1000 / 30) * 3600));
      const fallbackSteps: RouteStep[] = [
        { text: "Head toward accident location", point: destination },
        { text: "Follow nearest main road", point: destination },
        { text: "Arrive at accident point", point: destination },
      ];
      setRouteSteps(fallbackSteps);
      updateActiveStep(origin, fallbackSteps);
    } finally {
      setRouteLoading(false);
    }
  };

  const openMapMode = async () => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
      Alert.alert("Location missing", "Accident coordinates are not available in this alert.");
      return;
    }

    const eventId = typeof params.eventId === "string" ? params.eventId.trim() : "";
    if (eventId && !helperAckSentRef.current) {
      try {
        helperAckSentRef.current = true;
        await axios.post(`${API}/v1/events/${eventId}/helper-arrival`, {
          helper_id: helperId,
          helper_name: helperName,
        });
      } catch {
        helperAckSentRef.current = false;
      }
    }

    setIsMapMode(true);
    sheetY.setValue(SHEET_COLLAPSED);
    sheetCurrentY.current = SHEET_COLLAPSED;

    let origin = receiverLocation;
    if (!origin) {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status !== "granted") {
          Alert.alert("Location permission", "Enable location for better directions.");
          return;
        }

        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        origin = { lat: Number(pos.coords.latitude), lng: Number(pos.coords.longitude) };
        setReceiverLocation(origin);
      } catch {
        Alert.alert("Location unavailable", "Using straight path fallback.");
      }
    }

    if (origin) {
      await fetchRoute(origin);
    } else {
      setRouteCoords([destination]);
      setRouteDistance("Not available");
      setRouteEta("Not available");
      setRouteSteps([{ text: "Enable location for turn-by-turn directions", point: destination }]);
    }
  };

  const startNavigation = async () => {
    if (!isMapMode) {
      await openMapMode();
    }

    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== "granted") {
        Alert.alert("Location required", "Enable location to start turn-by-turn directions.");
        return;
      }

      const initial = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const current = { lat: Number(initial.coords.latitude), lng: Number(initial.coords.longitude) };
      setReceiverLocation(current);
      setExactDistance(formatDistance(distanceMeters(current, destination)));
      await fetchRoute(current);
    } catch {
      Alert.alert("Directions", "Could not start live navigation right now.");
    }
  };

  const callVictim = async () => {
    const raw = victimPhone.trim();
    const digits = raw.replace(/[^\d+]/g, "");
    if (!digits) {
      Alert.alert("Phone unavailable", "Victim phone number is not available yet.");
      return;
    }

    const candidates = [`tel:${digits}`, `tel:${raw}`];

    for (const uri of candidates) {
      try {
        await Linking.openURL(uri);
        return;
      } catch {
        // Try next fallback URI.
      }
    }

    Alert.alert("Call failed", "This device cannot place phone calls right now.");
  };

  const openInGoogleMaps = async () => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
      Alert.alert("Location missing", "Accident coordinates are not available in this alert.");
      return;
    }

    const destinationParam = `${lat},${lng}`;
    const originParam = receiverLocation ? `${receiverLocation.lat},${receiverLocation.lng}` : "";

    const url = originParam
      ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(originParam)}&destination=${encodeURIComponent(destinationParam)}&travelmode=driving`
      : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destinationParam)}&travelmode=driving`;

    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert("Google Maps", "Could not open Google Maps right now.");
    }
  };

  const toggleMapStyle = () => {
    setMapStyle((prev) => (prev === "street" ? "satellite" : "street"));
  };

  const centerMap = () => {
    setMapNonce((prev) => prev + 1);
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) => Math.abs(gestureState.dy) > 4,
        onPanResponderGrant: () => {
          sheetY.stopAnimation((value: number) => {
            sheetCurrentY.current = value;
          });
        },
        onPanResponderMove: (_, gestureState) => {
          const next = Math.min(
            SHEET_COLLAPSED,
            Math.max(SHEET_EXPANDED, sheetCurrentY.current + gestureState.dy)
          );
          sheetY.setValue(next);
        },
        onPanResponderRelease: () => {
          sheetY.stopAnimation((value: number) => {
            const mid = (SHEET_COLLAPSED - SHEET_EXPANDED) / 2;
            const toValue = value > mid ? SHEET_COLLAPSED : SHEET_EXPANDED;
            sheetCurrentY.current = toValue;
            Animated.spring(sheetY, {
              toValue,
              useNativeDriver: true,
              bounciness: 0,
              speed: 20,
            }).start();
          });
        },
      }),
    [sheetY]
  );

  return (
    <View style={styles.root}>
      <WebView
        originWhitelist={["*"]}
        source={{ html: mapHtml }}
        style={StyleSheet.absoluteFill}
        javaScriptEnabled
        domStorageEnabled
        mixedContentMode="always"
        setSupportMultipleWindows={false}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
      />

      {!isMapMode && (
        <Animated.View style={[styles.overlay, { opacity: fade }]}>
          <Animated.View
            style={[
              styles.card,
              {
                transform: [{ scale }],
                borderColor: glow.interpolate({
                  inputRange: [0, 1],
                  outputRange: ["rgba(239,68,68,0.55)", "rgba(239,68,68,1)"],
                }),
                shadowOpacity: glow.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.2, 0.45],
                }),
              },
            ]}
          >
            <Text style={styles.title}>{isFamilyAlert ? "🚨 ACCIDENT IN FAMILY" : "🚨 ACCIDENT NEARBY"}</Text>
            <Text style={styles.body}>
              {isFamilyAlert ? "Someone from your family need help" : "Someone may need help!"}
            </Text>
            <Text style={styles.distance}>📍 Distance: {distance}</Text>
            <Text style={styles.distanceExact}>🧭 Exact distance now: {exactDistance}</Text>
            <Text style={styles.victimInfo}>👤 Name: {victimName}</Text>
            <Text style={styles.victimInfo}>🩸 Blood: {victimBlood}</Text>
            <Text style={styles.victimInfo}>📞 Phone: {victimPhone}</Text>

            <View style={styles.actions}>
              <Pressable style={styles.mapBtn} onPress={openMapMode}>
                <Text style={styles.mapBtnText}>View on Map</Text>
              </Pressable>
              <Pressable
                style={[styles.callBtn, !hasCallablePhone && styles.callBtnDisabled]}
                onPress={callVictim}
                disabled={!hasCallablePhone}
              >
                <Text style={styles.callBtnText}>Call</Text>
              </Pressable>
              <Pressable style={styles.dismissBtn} onPress={() => router.back()}>
                <Text style={styles.dismissBtnText}>Dismiss</Text>
              </Pressable>
            </View>

            <Pressable style={styles.googleMapBtn} onPress={openInGoogleMaps}>
              <Text style={styles.googleMapBtnText}>View on Google Map</Text>
            </Pressable>
          </Animated.View>
        </Animated.View>
      )}

      {isMapMode && (
        <>
          <View style={styles.mapTopBar}>
            <Pressable style={styles.topBarBtn} onPress={() => setIsMapMode(false)}>
              <Text style={styles.topBarBtnText}>Back</Text>
            </Pressable>
            <Pressable style={styles.topBarBtn} onPress={centerMap}>
              <Text style={styles.topBarBtnText}>Center</Text>
            </Pressable>
            <Pressable style={styles.topBarBtn} onPress={toggleMapStyle}>
              <Text style={styles.topBarBtnText}>
                {mapStyle === "street" ? "Satellite" : "Street"}
              </Text>
            </Pressable>
          </View>

          <Animated.View style={[styles.bottomSheet, { transform: [{ translateY: sheetY }] }]}>
            <View style={styles.dragHandleWrap} {...panResponder.panHandlers}>
              <View style={styles.dragHandle} />
              <Text style={styles.dragText}>Drag to adjust</Text>
            </View>

            <Text style={styles.sheetTitle}>Directions</Text>
            <Text style={styles.sheetMeta}>Distance: {routeDistance}</Text>
            <Text style={styles.sheetMeta}>ETA: {routeEta}</Text>
            <Text style={styles.sheetNextStepLabel}>
              Next: {routeSteps[activeStepIndex]?.text || "Starting route..."}
            </Text>
            <Text style={styles.sheetNextStepDistance}>Next turn in: {nextStepDistance}</Text>
            {routeLoading && <Text style={styles.sheetLoading}>Loading route...</Text>}

            <View style={styles.sheetSteps}>
              {routeSteps.slice(0, 5).map((step, index) => (
                <Text
                  key={`step-${index}-${step.text}`}
                  style={[styles.sheetStepText, index === activeStepIndex && styles.sheetStepActive]}
                >
                  {index + 1}. {step.text}
                </Text>
              ))}
            </View>

            <View style={styles.sheetActions}>
              <Pressable
                style={styles.sheetActionBtn}
                onPress={startNavigation}
              >
                <Text style={styles.sheetActionText}>Directions</Text>
              </Pressable>

              <Pressable
                style={[styles.sheetActionBtn, styles.sheetCallBtn, !hasCallablePhone && styles.callBtnDisabled]}
                onPress={callVictim}
                disabled={!hasCallablePhone}
              >
                <Text style={styles.sheetActionText}>Call Victim</Text>
              </Pressable>

              <Pressable
                style={[styles.sheetActionBtn, styles.sheetDismissBtn]}
                onPress={() => router.back()}
              >
                <Text style={styles.sheetActionText}>Dismiss</Text>
              </Pressable>
            </View>
          </Animated.View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#020617",
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 18,
    backgroundColor: "rgba(2,6,23,0.35)",
  },
  card: {
    width: "100%",
    borderRadius: 20,
    padding: 18,
    backgroundColor: "rgba(15,23,42,0.95)",
    borderWidth: 2,
    shadowColor: "#EF4444",
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  title: {
    color: "#FEE2E2",
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: 0.2,
  },
  body: {
    marginTop: 8,
    color: "#F8FAFC",
    fontWeight: "700",
    fontSize: 15,
  },
  distance: {
    marginTop: 8,
    color: "#FECACA",
    fontWeight: "900",
    fontSize: 15,
  },
  distanceExact: {
    marginTop: 6,
    color: "#FDE68A",
    fontWeight: "900",
    fontSize: 14,
  },
  victimInfo: {
    marginTop: 4,
    color: "#E2E8F0",
    fontWeight: "800",
    fontSize: 13,
  },
  actions: {
    marginTop: 16,
    flexDirection: "row",
    gap: 10,
  },
  googleMapBtn: {
    marginTop: 10,
    width: "100%",
    backgroundColor: "#2563EB",
    borderRadius: 12,
    paddingVertical: 12,
  },
  googleMapBtnText: {
    textAlign: "center",
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 14,
  },
  mapBtn: {
    flex: 1,
    backgroundColor: "#DC2626",
    borderRadius: 12,
    paddingVertical: 12,
  },
  mapBtnText: {
    textAlign: "center",
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 14,
  },
  callBtn: {
    flex: 1,
    backgroundColor: "#16A34A",
    borderRadius: 12,
    paddingVertical: 12,
  },
  callBtnDisabled: {
    opacity: 0.5,
  },
  callBtnText: {
    textAlign: "center",
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 14,
  },
  dismissBtn: {
    flex: 1,
    backgroundColor: "#111827",
    borderRadius: 12,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.4)",
  },
  dismissBtnText: {
    textAlign: "center",
    color: "#E2E8F0",
    fontWeight: "900",
    fontSize: 14,
  },
  mapTopBar: {
    position: "absolute",
    top: 52,
    left: 12,
    right: 12,
    zIndex: 15,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  topBarBtn: {
    backgroundColor: "rgba(15,23,42,0.88)",
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.45)",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  topBarBtnText: {
    color: "#F8FAFC",
    fontWeight: "900",
    fontSize: 12,
  },
  bottomSheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 20,
    minHeight: 240,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 20,
    backgroundColor: "rgba(2,6,23,0.94)",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.35)",
  },
  dragHandleWrap: {
    alignItems: "center",
    paddingTop: 4,
    paddingBottom: 8,
  },
  dragHandle: {
    width: 56,
    height: 5,
    borderRadius: 999,
    backgroundColor: "rgba(203,213,225,0.65)",
  },
  dragText: {
    marginTop: 5,
    color: "#94A3B8",
    fontSize: 11,
    fontWeight: "700",
  },
  sheetTitle: {
    color: "#F8FAFC",
    fontSize: 16,
    fontWeight: "900",
  },
  sheetMeta: {
    marginTop: 4,
    color: "#CBD5E1",
    fontSize: 13,
    fontWeight: "700",
  },
  sheetLoading: {
    marginTop: 6,
    color: "#93C5FD",
    fontSize: 12,
    fontWeight: "800",
  },
  sheetNextStepLabel: {
    marginTop: 6,
    color: "#FCD34D",
    fontSize: 12,
    fontWeight: "900",
  },
  sheetNextStepDistance: {
    marginTop: 2,
    color: "#E2E8F0",
    fontSize: 12,
    fontWeight: "700",
  },
  sheetSteps: {
    marginTop: 8,
    backgroundColor: "rgba(15,23,42,0.72)",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.3)",
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  sheetStepText: {
    color: "#E2E8F0",
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 17,
    marginTop: 2,
  },
  sheetStepActive: {
    color: "#FDE68A",
    fontWeight: "900",
  },
  sheetActions: {
    marginTop: 10,
    flexDirection: "row",
    gap: 10,
  },
  sheetActionBtn: {
    flex: 1,
    backgroundColor: "#2563EB",
    borderRadius: 10,
    paddingVertical: 12,
  },
  sheetCallBtn: {
    backgroundColor: "#16A34A",
  },
  sheetDismissBtn: {
    backgroundColor: "#111827",
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.45)",
  },
  sheetActionText: {
    textAlign: "center",
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "900",
  },
});
