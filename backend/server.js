// server.js ✅ CrashGuard Backend (Stable + Better Debug + No Auto Delete + CIVILIAN RADIUS FIX + RECEIPTS STATUS)

// const jwt = require("jsonwebtoken");

const express = require("express");
const cors = require("cors");
const { z } = require("zod");
const { v4: uuid } = require("uuid");
const { Expo } = require("expo-server-sdk");
require("dotenv").config();
// const authRoutes = require("./routes/auth");

// app.use("/v1/auth", authRoutes);

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");

const connectDB = require("./config/db");
const User = require("./models/User");
const authRoutes = require("./routes/auth");

const app = express();

app.use(cors());
app.use(express.json());

// mount auth routes
app.use("/v1/auth", authRoutes);

const expo = new Expo();

//********************************************************************************************************************** */

// ===================== AUTH + USER SYSTEM (MONGODB) =====================

// -------------------- CONNECT MONGODB --------------------
connectDB();

// -------------------- USER SCHEMA --------------------
// const userSchema = new mongoose.Schema({
//   email: { type: String, required: true, unique: true },
//   password: { type: String, required: true },
//   verified: { type: Boolean, default: false },

//   // Profile Fields
//   name: String,
//   bloodGroup: String,
//   phone: String,
//   address: String,
//   parentPhone: String,

//   createdAt: { type: Date, default: Date.now },
// });

// // const User = mongoose.model("User", userSchema);

// // -------------------- EMAIL TRANSPORTER --------------------
// const transporter = nodemailer.createTransport({
//   service: "gmail",
//   auth: {
//     user: process.env.EMAIL_USER,
//     pass: process.env.EMAIL_PASS,
//   },
// });

// // -------------------- JWT MIDDLEWARE --------------------
// // function authMiddleware(req, res, next) {
// //   const token = req.headers.authorization;
// //   if (!token) return res.status(401).json({ error: "No token provided" });

// //   try {
// //     const decoded = jwt.verify(token, process.env.JWT_SECRET);
// //     req.user = decoded;
// //     next();
// //   } catch {
// //     res.status(401).json({ error: "Invalid token" });
// //   }
// // }

// // ===================== AUTH ROUTES =====================

// // -------- SIGNUP --------
// app.post("/v1/auth/signup", async (req, res) => {
//   try {

//     const { name, email, password } = req.body;

//     if (!email || !password) {
//       return res.status(400).json({ error: "Email and password required" });
//     }

//     const normalizedEmail = email.toLowerCase();

//     let user = await User.findOne({ email: normalizedEmail });

//     if (!user) {

//       const hashed = await bcrypt.hash(password, 10);

//       user = await User.create({
//         name: name || normalizedEmail.split("@")[0],
//         email: normalizedEmail,
//         password: hashed,
//         verified: password === "google-auth" ? true : false
//       });

//       if (password !== "google-auth") {

//         const token = jwt.sign(
//           { id: user._id },
//           process.env.JWT_SECRET,
//           { expiresIn: "1d" }
//         );

//         const verifyLink = `http://localhost:4000/v1/auth/verify/${token}`;

//         await transporter.sendMail({
//           from: process.env.EMAIL_USER,
//           to: normalizedEmail,
//           subject: "Verify your CrashGuard Account",
//           html: `
//             <h2>CrashGuard Email Verification</h2>
//             <p>Click below to verify your account:</p>
//             <a href="${verifyLink}">${verifyLink}</a>
//           `,
//         });

//         return res.json({
//           message: "Signup successful. Check your email to verify.",
//         });

//       }

//     }

//     const authToken = jwt.sign(
//       { id: user._id },
//       process.env.JWT_SECRET,
//       { expiresIn: "7d" }
//     );

//     res.json({
//       message: "Login successful",
//       token: authToken,
//       user
//     });

//   } catch (err) {

//     res.status(500).json({ error: err.message });

//   }
// });


// // -------- VERIFY EMAIL --------
// app.get("/v1/auth/verify/:token", async (req, res) => {
//   try {
//     const decoded = jwt.verify(req.params.token, process.env.JWT_SECRET);

//     await User.findByIdAndUpdate(decoded.id, {
//       verified: true,
//     });

//     res.send("✅ Email verified successfully. You can now login.");

//   } catch {
//     res.status(400).send("Invalid or expired verification link.");
//   }
// });


// // -------- LOGIN --------
// app.post("/v1/auth/login", async (req, res) => {
//   try {
//     const { email, password } = req.body;

//     const user = await User.findOne({
//       email: email.toLowerCase(),
//     });

//     if (!user)
//       return res.status(400).json({ error: "Invalid credentials" });

//     if (!user.verified)
//       return res.status(400).json({ error: "Email not verified" });

//     const match = await bcrypt.compare(password, user.password);

//     if (!match)
//       return res.status(400).json({ error: "Invalid credentials" });

//     const token = jwt.sign(
//       { id: user._id },
//       process.env.JWT_SECRET
//     );

//     res.json({
//       token,
//       message: "Login successful",
//     });

//   } catch (err) {
//     res.status(500).json({ error: err.message });
//   }
// });


// // -------- FORGOT PASSWORD --------
// app.post("/v1/auth/forgot", async (req, res) => {

//   const { email } = req.body;

//   const user = await User.findOne({ email });

//   if (!user)
//     return res.status(400).json({ error: "User not found" });

//   const token = jwt.sign(
//     { id: user._id },
//     process.env.JWT_SECRET,
//     { expiresIn: "15m" }
//   );

//   const link = `http://localhost:4000/reset/${token}`;

//   await transporter.sendMail({
//     to: email,
//     from: process.env.EMAIL_USER,
//     subject: "Reset Password",
//     html: `<a href="${link}">Reset Password</a>`,
//   });

//   res.json({ message: "Reset email sent" });
// });


// // -------- GET PROFILE --------
// app.get("/v1/auth/profile", async (req, res) => {

//   try {

//     const token = req.headers.authorization;

//     const decoded = jwt.verify(token, process.env.JWT_SECRET);

//     const user = await User.findById(decoded.id).select("-password");

//     res.json(user);

//   } catch (err) {

//     res.status(401).json({ error: "Unauthorized" });

//   }

// });


// // -------- UPDATE PROFILE --------
// app.put("/v1/auth/profile", async (req, res) => {

//   try {

//     const token = req.headers.authorization;

//     const decoded = jwt.verify(token, process.env.JWT_SECRET);

//     const {
//       name,
//       bloodGroup,
//       phone,
//       address,
//       parentPhone
//     } = req.body;

//     const user = await User.findByIdAndUpdate(

//       decoded.id,

//       {
//         name,
//         bloodGroup,
//         phone,
//         address,
//         parentPhone
//       },

//       { returnDocument: "after" }

//     ).select("-password");

//     res.json(user);

//   } catch (err) {

//     res.status(500).json({ error: "Profile update failed" });

//   }

// });

//**************************************************************************************************************** */

// In-memory stores
const events = new Map();
const helpers = new Map(); // user_id -> { user_id, push_token, location, updated_at }
const civilians = new Map(); // user_id -> { user_id, push_token, location, opt_in, updated_at }

// -------------------- Validation --------------------
const createEventSchema = z.object({
  type: z.enum(["CRASH", "VOICE_SOS", "MANUAL_SOS"]),
  source: z.enum(["MOBILE", "IOT"]).default("MOBILE"),
  phone: z.string().trim().min(1).optional(),
  victim_user_id: z.string().trim().min(1).optional(),
  victim_name: z.string().trim().min(1).optional(),
  victim_phone: z.string().trim().min(1).optional(),
  victim_blood_group: z.string().trim().min(1).optional(),
  location: z.object({ lat: z.number(), lng: z.number() }),
  signals: z
    .object({
      confidence: z.number().min(0).max(1).optional(),
      g_force_peak: z.number().optional(),
    })
    .optional(),
  countdown_sec: z.number().int().min(0).max(60).default(12),
});

// -------------------- Geo helpers --------------------
function toRad(v) {
  return (v * Math.PI) / 180;
}

function distanceMeters(a, b) {
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;

  return 2 * R * Math.asin(Math.sqrt(x));
}

function getDistanceInMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function formatDistance(d) {
  if (d < 1000) return `${Math.round(d)}m`;
  return `${(d / 1000).toFixed(1)} km`;
}

/**
 * ✅ OLD logic kept for fallback/testing, but NOT used by default anymore
 * Radius logic: first check 1km; if none, expand to 3km
 */
function pickRadiusForCivilians(center) {
  const r1 = 1000;
  const r2 = 3000;

  let countIn1 = 0;
  for (const c of civilians.values()) {
    if (c.opt_in === false) continue;
    if (!c.location) continue;
    const d = distanceMeters(center, c.location);
    if (d <= r1) countIn1++;
  }
  return countIn1 > 0 ? r1 : r2;
}

const PUSH_MAX_RETRIES = 2;
const PUSH_RETRY_DELAY_MS = 1200;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isValidExpoToken(token) {
  return (
    typeof token === "string" &&
    token.startsWith("ExponentPushToken") &&
    Expo.isExpoPushToken(token)
  );
}

function normalizePushMessage(raw) {
  const to = typeof raw?.to === "string" ? raw.to.trim() : "";
  const title = typeof raw?.title === "string" ? raw.title.trim() : "";
  const body = typeof raw?.body === "string" ? raw.body.trim() : "";

  if (!to) return { ok: false, reason: "missing-token", token: to || null };
  if (!isValidExpoToken(to)) return { ok: false, reason: "invalid-token", token: to };
  if (!title || !body) return { ok: false, reason: "empty-message", token: to };

  return {
    ok: true,
    message: {
      to,
      sound: "default",
      channelId: "default",
      title,
      body,
      data: raw?.data || {},
    },
  };
}

function getAuthUserIdFromRequest(req) {
  try {
    const authHeader = typeof req.headers?.authorization === "string" ? req.headers.authorization.trim() : "";
    if (!authHeader) return null;

    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : authHeader;
    if (!token) return null;

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    return decoded?.id || null;
  } catch {
    return null;
  }
}

function normalizePhone(phone) {
  if (typeof phone !== "string") return "";
  return phone.replace(/[^\d+]/g, "").trim();
}

// -------------------- Push sender (Expo) FULL DEBUG --------------------
async function sendExpoPush(messages) {
  console.log("====================================");
  console.log(`🚀 Sending ${messages.length} push notifications`);
  console.log("🚀 Sending to:", new Set(messages.map((m) => m?.to).filter(Boolean)).size, "users");

  const valid = [];
  const invalid = [];
  const seenTokens = new Set();

  for (const m of messages) {
    const normalized = normalizePushMessage(m);
    if (normalized.ok) {
      if (seenTokens.has(normalized.message.to)) {
        continue;
      }
      seenTokens.add(normalized.message.to);
      valid.push(normalized.message);
      console.log("Sending push to:", normalized.message.to);
      console.log("Push sent:", normalized.message.to);
    } else {
      invalid.push({ token: normalized.token, reason: normalized.reason });
    }
  }

  console.log(`✅ Valid tokens: ${valid.length}/${messages.length}`);
  console.log(`❌ Invalid tokens: ${invalid.length}`);

  if (valid.length === 0) {
    return {
      ok: true,
      sent: 0,
      invalid_count: invalid.length,
      invalid_samples: invalid.slice(0, 5),
      tickets: [],
      receipts: [],
      receipt_errors: [],
      error: "No valid Expo push tokens",
    };
  }

  const chunks = expo.chunkPushNotifications(valid);
  const tickets = [];
  const receipts = [];
  const receipt_errors = [];

  for (const chunk of chunks) {
    let pendingChunk = chunk;
    let attempt = 0;

    while (pendingChunk.length > 0 && attempt <= PUSH_MAX_RETRIES) {
      try {
        console.log("📤 Sending chunk to Expo servers...");
        const response = await fetch("https://exp.host/--/api/v2/push/send", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(pendingChunk),
        });

        const responseData = await response.json();
        console.log("Expo response:", JSON.stringify(responseData, null, 2));

        const ticketChunk = Array.isArray(responseData?.data)
          ? responseData.data
          : responseData?.data
          ? [responseData.data]
          : [];

        console.log(
          "🎫 Tickets:",
          ticketChunk.map((t) => `${t?.id || "no-id"}: ${t?.status || "error"}`)
        );

        tickets.push(...ticketChunk);

        const retryable = [];
        ticketChunk.forEach((ticket, index) => {
          if (!ticket?.id) {
            console.log("Ticket error:", ticket?.details || null);
            const ticketErr = ticket?.details?.error || ticket?.message || "unknown-ticket-error";
            console.log("❌ Expo Error:", ticketErr);
          }

          if (ticket?.status !== "ok" && attempt < PUSH_MAX_RETRIES) {
            retryable.push(pendingChunk[index]);
          }
        });

        pendingChunk = retryable;
        if (pendingChunk.length > 0 && attempt < PUSH_MAX_RETRIES) {
          await sleep(PUSH_RETRY_DELAY_MS * (attempt + 1));
        }
      } catch (e) {
        console.log("❌ Expo Error:", e?.message || e);
        if (attempt >= PUSH_MAX_RETRIES) {
          break;
        }
        await sleep(PUSH_RETRY_DELAY_MS * (attempt + 1));
      }

      attempt += 1;
    }
  }

  const successCount = tickets.filter((ticket) => ticket?.status === "ok").length;
  const failCount = tickets.length - successCount;
  console.log("✅ Success:", successCount);
  console.log("❌ Failed:", failCount);

  console.log("====================================");

  return {
    ok: true,
    sent: valid.length,
    invalid_count: invalid.length,
    invalid_samples: invalid.slice(0, 5),
    tickets,
    receipts,
    receipt_errors,
  };
}

// -------------------- Routes --------------------
app.get("/", (req, res) => res.send("CrashGuard API is running ✅"));

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    civilians: civilians.size,
    helpers: helpers.size,
    events: events.size,
  });
});

app.post("/v1/push/test", async (req, res) => {
  const schema = z.object({
    token: z.string().min(1),
    title: z.string().min(1).default("Test"),
    body: z.string().min(1).default("Push working"),
    data: z.record(z.any()).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: "Invalid payload",
      details: parsed.error.flatten(),
    });
  }

  const token = parsed.data.token.trim();
  if (!token.startsWith("ExponentPushToken") || !Expo.isExpoPushToken(token)) {
    return res.status(400).json({ error: "Invalid token format" });
  }

  const result = await sendExpoPush([
    {
      to: token,
      sound: "default",
      title: parsed.data.title,
      body: parsed.data.body,
      data: parsed.data.data || {},
    },
  ]);

  console.log("Expo response:", JSON.stringify(result));
  return res.json({ ok: true, result });
});

// ✅ Debug endpoint (SUPER useful)
app.get("/debug/state", (req, res) => {
  const civ = [];
  for (const c of civilians.values()) {
    civ.push({
      user_id: c.user_id,
      opt_in: c.opt_in,
      has_location: !!c.location,
      token_present: !!c.push_token,
      token_valid: !!c.push_token && Expo.isExpoPushToken(c.push_token),
      updated_at: c.updated_at,
    });
  }

  const hel = [];
  for (const h of helpers.values()) {
    hel.push({
      user_id: h.user_id,
      has_location: !!h.location,
      token_present: !!h.push_token,
      token_valid: !!h.push_token && Expo.isExpoPushToken(h.push_token),
      updated_at: h.updated_at,
    });
  }

  res.json({
    ok: true,
    counts: {
      civilians: civilians.size,
      helpers: helpers.size,
      events: events.size,
    },
    civilians: civ,
    helpers: hel,
    events: Array.from(events.values()).slice(-10),
  });
});

// -------------------- EVENTS --------------------

// Create event
app.post("/v1/events", async (req, res) => {

  const parsed = createEventSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: "Invalid payload",
      details: parsed.error.flatten(),
    });
  }

  const id = `e_${uuid().slice(0, 8)}`;
  const victimUserId = getAuthUserIdFromRequest(req) || parsed.data.victim_user_id || null;

  let victimUser = null;
  try {
    if (victimUserId) {
      victimUser = await User.findById(victimUserId).select("name phone bloodGroup");
    }

    if (!victimUser && parsed.data.phone) {
      const rawPhone = String(parsed.data.phone);
      const normalized = normalizePhone(rawPhone);
      victimUser = await User.findOne({ phone: rawPhone }).select("name phone bloodGroup");

      if (!victimUser && normalized) {
        victimUser = await User.findOne({ phone: normalized }).select("name phone bloodGroup");
      }

      if (!victimUser && normalized.length >= 7) {
        victimUser = await User.findOne({
          phone: { $regex: `${normalized}$` },
        }).select("name phone bloodGroup");
      }
    }
  } catch (err) {
    console.log("Create event victim lookup error", err.message);
  }

  const resolvedVictimName = victimUser?.name || parsed.data.victim_name || "Not Available";
  const resolvedVictimPhone =
    victimUser?.phone || parsed.data.phone || parsed.data.victim_phone || "Not Available";
  const resolvedVictimBlood = victimUser?.bloodGroup || parsed.data.victim_blood_group || "Not Available";

  const event = {

    // ======================
    // BASIC EVENT DATA
    // ======================

    id,
    status: parsed.data.countdown_sec > 0 ? "COUNTDOWN" : "DISPATCHED",
    created_at: new Date().toISOString(),
    victim_user_id: victimUserId,

    ...parsed.data,
    lat: parsed.data.location.lat,
    lng: parsed.data.location.lng,
    victim_user_id: victimUserId,
    name: resolvedVictimName,
    userName: resolvedVictimName,
    phone: resolvedVictimPhone,
    bloodGroup: resolvedVictimBlood,


    // ======================
    // RESCUE SYSTEM FIELDS
    // ======================

    rescued: false,              // person rescued or not
    transporting: false,         // ambulance transporting or not
    rescued_at: null,
    transport_started: null,


    // ======================
    // AMBULANCE INFO
    // ======================

    ambulance_id: null,
    hospital: null,


    // ======================
    // LIVE LOCATION TRACKING
    // ======================

    last_location_update: null,

    // ======================
    // HELPER ACK TRACKING
    // ======================

    victim_push_token: null,
    family_push_tokens: [],
    last_family_location_push_at: null,
    last_family_location: null,
    helpers_on_way: [],
    helpers_on_way_count: 0,
    last_helper_update_at: null,

  };

  events.set(id, event);

  console.log(`📍 New event ${id}: ${event.type}`);

  res.json({ event });

});

// Cancel event
app.post("/v1/events/:id/cancel", (req, res) => {
  const event = events.get(req.params.id);
  if (!event) return res.status(404).json({ error: "Not found" });

  event.status = "FALSE_ALARM";
  event.cancelled_at = new Date().toISOString();
  events.set(event.id, event);

  console.log(`❌ Cancelled event ${req.params.id}`);
  res.json({ ok: true, status: event.status, event });
});

// Dispatch event (push ON)
app.post("/v1/events/:id/dispatch", async (req, res) => {
  const event = events.get(req.params.id);
  if (!event) return res.status(404).json({ error: "Not found" });

  const authVictimUserId = getAuthUserIdFromRequest(req);

  event.status = "DISPATCHED";
  event.dispatched_at = new Date().toISOString();
  events.set(event.id, event);

  const helperRadius = Number(req.body?.radius_m ?? 1500);

  /**
   * ✅ MAIN FIX:
   * default civilian radius ALWAYS 3000 (so 2 phones miss na kare)
   * optional override: req.body.civilian_radius_m
   */
  const civilianRadiusChosen = Number(req.body?.civilian_radius_m ?? 3000);
  console.log("🚨 DISPATCH:", event.id);

  console.log(
    `🚨 DISPATCH ${event.id} | helperRadius=${helperRadius} | civilianRadius=${civilianRadiusChosen}`
  );

  // Collect helper targets
  const helperTargets = [];
  for (const h of helpers.values()) {
    if (!h.location) continue;

    const d = distanceMeters(event.location, h.location);
    const ok = d <= helperRadius;
    if (ok) helperTargets.push({ user: h, distance_m: d });

    console.log(
      `🧭 HelperCheck user=${h.user_id} d=${Math.round(d)}m inRadius=${ok} tokenValid=${
        !!h.push_token && Expo.isExpoPushToken(h.push_token)
      }`
    );
  }

  // Collect civilian targets
  const civilianTargets = [];

  // Include sender/self token when supplied by client so same device can receive nearby alerts.
  const selfPushToken =
    typeof req.body?.self_push_token === "string"
      ? req.body.self_push_token.trim()
      : "";

  const requestPushToken =
    typeof req.body?.token === "string" ? req.body.token.trim() : "";

  const requestVictimUserId =
    typeof req.body?.victim_user_id === "string" ? req.body.victim_user_id.trim() : "";

  const requestVictimPhone =
    typeof req.body?.victim_phone === "string" ? req.body.victim_phone.trim() : "";

  const requestVictimName =
    typeof req.body?.victim_name === "string" ? req.body.victim_name.trim() : "";

  const requestVictimBloodGroup =
    typeof req.body?.victim_blood_group === "string" ? req.body.victim_blood_group.trim() : "";

  if (!event.victim_user_id && authVictimUserId) {
    event.victim_user_id = authVictimUserId;
  }

  if (!event.victim_user_id && requestVictimUserId) {
    event.victim_user_id = requestVictimUserId;
  }

  if (!event.phone && requestVictimPhone) {
    event.phone = requestVictimPhone;
  }

  if ((!event.name || event.name === "Not Available") && requestVictimName) {
    event.name = requestVictimName;
  }

  if ((!event.userName || event.userName === "Not Available") && requestVictimName) {
    event.userName = requestVictimName;
  }

  if ((!event.bloodGroup || event.bloodGroup === "Not Available") && requestVictimBloodGroup) {
    event.bloodGroup = requestVictimBloodGroup;
  }

  const victimPushToken = [selfPushToken, requestPushToken].find((t) => isValidExpoToken(t)) || "";

  if (victimPushToken) {
    event.victim_push_token = victimPushToken;
    events.set(event.id, event);
  }

  const activeCivilians = Array.from(civilians.values()).filter((c) => {
    const isCivilian = c.isCivilian === true;
    const hasToken = typeof c.push_token === "string" && isValidExpoToken(c.push_token.trim());
    const hasCoords = Number.isFinite(Number(c?.location?.lat)) && Number.isFinite(Number(c?.location?.lng));
    return isCivilian && hasToken && hasCoords;
  });

  console.log("📊 Civilian active:", activeCivilians.length);

  if (activeCivilians.length === 0) {
    console.log("❌ No active civilians");
  }

  for (const c of activeCivilians) {

    const d = distanceMeters(event.location, c.location);
    const ok = d <= civilianRadiusChosen;
    if (ok) civilianTargets.push({ user: c, distance_m: d });

    console.log(
      `🧭 CivilianCheck user=${c.user_id} d=${Math.round(d)}m inRadius=${ok} tokenValid=${
        !!c.push_token && Expo.isExpoPushToken(c.push_token)
      }`
    );
  }

  console.log("📊 Targets:", civilianTargets.length);

  // Build messages
  const helperMsgs = helperTargets.map(({ user, distance_m }) => ({

    to: user.push_token,
    sound: "default",
    priority: "high",

    title: "🚨 CrashGuard Accident Alert",

    body:
    `Accident detected nearby

    Distance: ${Math.round(distance_m)} meters

    Tap to open location`,

      data: {
        type: "ACCIDENT_ALERT",
        eventId: event.id,
        lat: event.location.lat,
        lng: event.location.lng,
        mapLink: `https://maps.google.com/?q=${event.location.lat},${event.location.lng}`
      }
  }));


  const tokenDistanceMap = new Map();
  for (const { user, distance_m } of civilianTargets) {
    const token = typeof user?.push_token === "string" ? user.push_token.trim() : "";
    if (!isValidExpoToken(token)) continue;

    const lat = Number(user?.location?.lat);
    const lng = Number(user?.location?.lng);

    const computedDistance =
      Number.isFinite(lat) && Number.isFinite(lng)
        ? getDistanceInMeters(event.location.lat, event.location.lng, lat, lng)
        : Number(distance_m || 0);

    const prev = tokenDistanceMap.get(token);
    if (typeof prev !== "number" || computedDistance < prev) {
      tokenDistanceMap.set(token, computedDistance);
    }
  }

  const uniqueCivilianTokens = [...tokenDistanceMap.keys()];

  console.log("📊 Total nearby civilians:", civilianTargets.length);
  console.log("✅ Unique tokens:", uniqueCivilianTokens.length);

  let victimUser = null;
  try {
    if (!event.victim_user_id && authVictimUserId) {
      event.victim_user_id = authVictimUserId;
    }

    if (event.victim_user_id) {
      victimUser = await User.findById(event.victim_user_id);
    }

    const phoneForLookup = requestVictimPhone || event.phone;
    if (!victimUser && phoneForLookup) {
      const phoneRaw = String(phoneForLookup);
      const phoneNormalized = normalizePhone(phoneRaw);
      victimUser = await User.findOne({ phone: phoneRaw });

      if (!victimUser && phoneNormalized) {
        victimUser = await User.findOne({ phone: phoneNormalized });
      }

      if (!victimUser && phoneNormalized.length >= 7) {
        victimUser = await User.findOne({
          phone: { $regex: `${phoneNormalized}$` },
        });
      }
    }

    if (!victimUser && victimPushToken) {
      victimUser = await User.findOne({ push_token: victimPushToken });
    }

    if (!victimUser && requestPushToken) {
      victimUser = await User.findOne({ push_token: requestPushToken });
    }

    if (!victimUser && selfPushToken) {
      victimUser = await User.findOne({ push_token: selfPushToken });
    }
  } catch (err) {
    console.log("Victim profile lookup error", err.message);
  }

  const victimName =
    victimUser?.name || requestVictimName || event.name || event.userName || "Not Available";
  const victimBloodGroup =
    victimUser?.bloodGroup || requestVictimBloodGroup || event.bloodGroup || "Not Available";
  const victimPhone = victimUser?.phone || requestVictimPhone || event.phone || "Not Available";

  event.name = victimName;
  event.userName = victimName;
  event.phone = victimPhone;
  event.bloodGroup = victimBloodGroup;
  events.set(event.id, event);

  if (!event.name || !event.phone || event.name === "Not Available" || event.phone === "Not Available") {
    console.log("⚠️ Missing user data");
  }

  const civilianMsgs = uniqueCivilianTokens.map((token) => {
    const d = tokenDistanceMap.get(token) || 0;
    const distText = formatDistance(d);
    const mapLink = `https://maps.google.com/?q=${event.location.lat},${event.location.lng}`;

    console.log("📍 Distance:", distText);

    const message = {
      to: token,
      sound: "default",
      priority: "high",
      channelId: "default",
      title: "🚨 Crash Detected Nearby",
      body:
        `Someone may need help!\n\n` +
        `📍 Distance: ${distText}\n` +
        `👤 Name: ${victimName}\n` +
        `🩸 Blood: ${victimBloodGroup}\n` +
        `📞 Phone: ${victimPhone}\n` +
        `👉 Tap to view location`,
      data: {
        eventId: event.id,
        type: "CRASH",
        lat: event.lat,
        lng: event.lng,
        distance: Math.round(d),
        distance_m: Math.round(d),
        distance_label: distText,
        mapLink,
        name: event.name,
        phone: event.phone,
        blood: event.bloodGroup,
        victim_name: victimName,
        victim_blood_group: victimBloodGroup,
        victim_phone: victimPhone,
      },
    };

    console.log("📤 Sending notification data:", message.data);
    return message;
  });

  console.log("📤 Sending:", civilianMsgs.length);

    // -------------------- FAMILY ALERT --------------------

  let familyMsgs = [];

  try {

    if (victimUser && victimUser.parentPhone) {

      const parentUser = await User.findOne({
        phone: victimUser.parentPhone
      });

      if (parentUser && parentUser.push_token) {

        familyMsgs.push({
          to: parentUser.push_token,
          sound: "default",
          priority: "high",

          title: "🚨 CrashGuard Family Alert",

          body:
    `Your family member may be in an accident

    Name: ${victimUser.name}
    Blood: ${victimUser.bloodGroup}
    Phone: ${victimUser.phone}

    Tap to view location`,

            data: {
              type: "FAMILY_ALERT",
              lat: event.location.lat,
              lng: event.location.lng,
              eventId: event.id,
              name: victimName,
              phone: victimPhone,
              blood: victimBloodGroup,
              victim_name: victimName,
              victim_phone: victimPhone,
              victim_blood_group: victimBloodGroup
            }
          });

          event.family_push_tokens = [parentUser.push_token];
          events.set(event.id, event);

        }

      }

    } catch (err) {
      console.log("Family alert error", err.message);
    }

  console.log(
    `📊 Targets: helpers=${helperTargets.length}, civilians=${civilianTargets.length}`
  );

  const helperPush = await sendExpoPush(helperMsgs);
  const civilianPush = await sendExpoPush(civilianMsgs);
  const familyPush = await sendExpoPush(familyMsgs);

  const includeDebug = String(req.query?.debug || "") === "1";

  if (!includeDebug) {
    return res.json({
      ok: true,
      message: "SOS dispatched",
      eventId: event.id,
      push_sent_helpers: helperPush.sent,
      push_sent_civilians: civilianPush.sent,
    });
  }

  res.json({
    ok: true,
    event,

    helper_radius_m: helperRadius,
    civilian_radius_m: civilianRadiusChosen,

    helpers_in_radius: helperTargets.length,
    civilians_in_radius: civilianTargets.length,

    push_sent_helpers: helperPush.sent,
    push_sent_civilians: civilianPush.sent,

    helper_invalid_tokens: helperPush.invalid_count,
    civilian_invalid_tokens: civilianPush.invalid_count,
    helper_invalid_samples: helperPush.invalid_samples,
    civilian_invalid_samples: civilianPush.invalid_samples,

    // ✅ NEW: receipts errors summary (most important)
    helper_receipt_errors: helperPush.receipt_errors,
    civilian_receipt_errors: civilianPush.receipt_errors,

    // ✅ debug: distances sample
    helper_targets_sample: helperTargets.slice(0, 10).map((t) => ({
      user_id: t.user.user_id,
      distance_m: Math.round(t.distance_m),
      token_present: !!t.user.push_token,
      token_valid: !!t.user.push_token && Expo.isExpoPushToken(t.user.push_token),
    })),
    civilian_targets_sample: civilianTargets.slice(0, 10).map((t) => ({
      user_id: t.user.user_id,
      distance_m: Math.round(t.distance_m),
      token_present: !!t.user.push_token,
      token_valid: !!t.user.push_token && Expo.isExpoPushToken(t.user.push_token),
    })),
  });
});


// ================= RESCUE CONFIRM =================
app.post("/v1/events/:id/rescue", async (req, res) => {

  const event = events.get(req.params.id);

  if (!event) return res.status(404).json({ error: "Event not found" });

  event.status = "RESCUED";
  event.rescued = true;
  event.ambulance_id = req.body.ambulance_id || "AMB-101";
  event.rescued_at = new Date().toISOString();

  events.set(event.id, event);

  console.log(`🚑 Event rescued: ${event.id}`);

  // notification to civilians
  const civilianMsgs = [];

  for (const c of civilians.values()) {

    if (!c.push_token) continue;

    civilianMsgs.push({
      to: c.push_token,
      sound: "default",
      title: "✅ Person Rescued",
      body: "Thank you for your kindness. Emergency handled by ambulance.",
      data: {
        type: "RESCUE_CONFIRMED",
        eventId: event.id
      }
    });

  }

  await sendExpoPush(civilianMsgs);

  res.json({ ok: true, event });

});

// ================= TRANSPORT START =================
app.post("/v1/events/:id/transport", async (req, res) => {

  const event = events.get(req.params.id);

  if (!event) return res.status(404).json({ error: "Event not found" });

  event.status = "TRANSPORTING";
  event.transport_started = new Date().toISOString();

  events.set(event.id, event);

  res.json({ ok: true, event });

});

// ================= LIVE LOCATION UPDATE =================
app.post("/v1/events/:id/location", async (req, res) => {

  const event = events.get(req.params.id);

  if (!event) return res.status(404).json({ error: "Event not found" });

  const lat = Number(req.body?.lat);
  const lng = Number(req.body?.lng);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ error: "Invalid lat/lng" });
  }

  event.location = { lat, lng };
  event.updated_at = new Date().toISOString();

  let pushSentFamily = 0;
  const now = Date.now();
  const lastPushAt = event.last_family_location_push_at
    ? new Date(event.last_family_location_push_at).getTime()
    : 0;
  const cooldownMs = 8000;
  const canPushNow = !lastPushAt || now - lastPushAt >= cooldownMs;

  if (canPushNow) {
    try {
      let familyTokens = Array.isArray(event.family_push_tokens)
        ? event.family_push_tokens.filter((t) => isValidExpoToken(t))
        : [];

      if (familyTokens.length === 0) {
        let victimUser = null;

        if (event.victim_user_id) {
          victimUser = await User.findById(event.victim_user_id).select("parentPhone");
        }

        const fallbackPhone = event.phone;
        if (!victimUser && fallbackPhone) {
          victimUser = await User.findOne({ phone: fallbackPhone }).select("parentPhone");
        }

        if (victimUser?.parentPhone) {
          const parentUser = await User.findOne({ phone: victimUser.parentPhone }).select("push_token");
          if (isValidExpoToken(parentUser?.push_token || "")) {
            familyTokens = [parentUser.push_token];
            event.family_push_tokens = familyTokens;
          }
        }
      }

      if (familyTokens.length > 0) {
        const familyLocationMsgs = familyTokens.map((token) => ({
          to: token,
          sound: "default",
          priority: "high",
          title: "📍 Family Live Location Update",
          body:
            `${event.name || "Your family member"} location updated.` +
            `\nLat: ${lat.toFixed(5)}  Lng: ${lng.toFixed(5)}`,
          data: {
            type: "FAMILY_LOCATION_UPDATE",
            eventId: event.id,
            lat,
            lng,
            name: event.name || "Not Available",
            phone: event.phone || "Not Available",
            blood: event.bloodGroup || "Not Available",
            victim_name: event.name || "Not Available",
            victim_phone: event.phone || "Not Available",
            victim_blood_group: event.bloodGroup || "Not Available",
            updated_at: new Date().toISOString(),
          },
        }));

        const pushResult = await sendExpoPush(familyLocationMsgs);
        pushSentFamily = Number(pushResult?.sent || 0);
        event.last_family_location_push_at = new Date().toISOString();
        event.last_family_location = { lat, lng };
      }
    } catch (err) {
      console.log("Family live location push error", err?.message || err);
    }
  }

  events.set(event.id, event);

  res.json({ ok: true, push_sent_family: pushSentFamily });

});

// ================= HELPER MAP OPEN ACK =================
app.post("/v1/events/:id/helper-arrival", async (req, res) => {
  const event = events.get(req.params.id);
  if (!event) return res.status(404).json({ error: "Event not found" });

  const schema = z.object({
    helper_id: z.string().min(1),
    helper_name: z.string().min(1).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: "Invalid payload",
      details: parsed.error.flatten(),
    });
  }

  const helperId = parsed.data.helper_id.trim();
  const helperName = (parsed.data.helper_name || "").trim() || helperId;
  const nowIso = new Date().toISOString();

  const helpersOnWay = Array.isArray(event.helpers_on_way) ? [...event.helpers_on_way] : [];
  const previousSignature = JSON.stringify(
    helpersOnWay
      .map((h) => `${h.helper_id}:${h.helper_name || ""}`)
      .sort()
  );
  const idx = helpersOnWay.findIndex((h) => h.helper_id === helperId);

  if (idx >= 0) {
    helpersOnWay[idx] = {
      ...helpersOnWay[idx],
      helper_name: helperName,
      acknowledged_at: nowIso,
    };
  } else {
    helpersOnWay.push({
      helper_id: helperId,
      helper_name: helperName,
      acknowledged_at: nowIso,
    });
  }

  event.helpers_on_way = helpersOnWay;
  event.helpers_on_way_count = helpersOnWay.length;
  event.last_helper_update_at = nowIso;
  events.set(event.id, event);

  const helperNames = helpersOnWay.map((h) => h.helper_name).filter(Boolean);
  const helperCount = helperNames.length;
  const helperPreview = helperNames.slice(0, 3).join(", ");
  const moreSuffix = helperCount > 3 ? ` +${helperCount - 3} more` : "";
  const currentSignature = JSON.stringify(
    helpersOnWay
      .map((h) => `${h.helper_id}:${h.helper_name || ""}`)
      .sort()
  );
  const helperStateChanged = previousSignature !== currentSignature;

  console.log(
    `🗺️ Helper map opened | event=${event.id} | helper=${helperName} | totalComing=${helperCount}`
  );

  let victimPush = { sent: 0 };
  if (helperStateChanged && isValidExpoToken(event.victim_push_token || "")) {
    const body =
      helperCount === 1
        ? `${helperNames[0]} is coming to help you.`
        : `${helperCount} civilians are coming: ${helperPreview}${moreSuffix}`;

    victimPush = await sendExpoPush([
      {
        to: event.victim_push_token,
        title: "🟢 Civilian Help On The Way",
        body,
        data: {
          type: "HELPER_COMING",
          eventId: event.id,
          helpers_count: helperCount,
          helper_names: helperNames,
          updated_at: nowIso,
        },
      },
    ]);
  }

  return res.json({
    ok: true,
    eventId: event.id,
    helpers_on_way_count: helperCount,
    helpers_on_way: helpersOnWay,
    push_sent_victim: victimPush.sent || 0,
    skipped_duplicate: !helperStateChanged,
  });
});

// Get event
app.get("/v1/events/:id", (req, res) => {
  const event = events.get(req.params.id);
  if (!event) return res.status(404).json({ error: "Not found" });
  res.json({ event });
});

// -------------------- HELPERS --------------------
app.post("/v1/helpers/register", (req, res) => {
  const schema = z.object({
    user_id: z.string().min(1),
    push_token: z.string().nullable().optional(),
    location: z.object({ lat: z.number(), lng: z.number() }),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: "Invalid payload",
      details: parsed.error.flatten(),
    });
  }

  const helper = {
    ...parsed.data,
    updated_at: new Date().toISOString(),
  };

  helpers.set(helper.user_id, helper);
  console.log(`👨‍⚕️ Helper registered: ${helper.user_id} | token=${!!helper.push_token}`);
  res.json({ ok: true, helper });
});

app.get("/v1/helpers/nearby", (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  const radius_m = Number(req.query.radius_m || 1500);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ error: "lat/lng required" });
  }

  const center = { lat, lng };
  const list = [];

  for (const h of helpers.values()) {
    if (!h.location) continue;
    const d = distanceMeters(center, h.location);
    if (d <= radius_m) list.push({ ...h, distance_m: Math.round(d) });
  }

  list.sort((a, b) => a.distance_m - b.distance_m);
  res.json({ ok: true, radius_m, count: list.length, helpers: list });
});

// -------------------- CIVILIANS --------------------
app.post("/v1/civilians/register", (req, res) => {
  const schema = z.object({
    user_id: z.string().min(1),
    push_token: z.string().nullable().optional(),
    location: z.object({ lat: z.number(), lng: z.number() }).optional(),
    name: z.string().optional(),
    phone: z.string().optional(),
    bloodGroup: z.string().optional(),
    opt_in: z.boolean().default(true),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: "Invalid payload",
      details: parsed.error.flatten(),
    });
  }

  if (
    parsed.data.push_token &&
    !isValidExpoToken(parsed.data.push_token)
  ) {
    return res.status(400).json({
      error: "Invalid token format",
    });
  }

  if (parsed.data.opt_in && !parsed.data.location) {
    return res.status(400).json({
      error: "location is required when opt_in=true",
    });
  }

  // Keep one authoritative civilian record per push token.
  if (parsed.data.push_token) {
    for (const [id, existing] of civilians.entries()) {
      if (id === parsed.data.user_id) continue;
      if (existing?.push_token !== parsed.data.push_token) continue;

      civilians.set(id, {
        ...existing,
        opt_in: false,
        isCivilian: false,
        location: null,
        lat: null,
        lng: null,
        updated_at: new Date().toISOString(),
      });
    }
  }

  const prev = civilians.get(parsed.data.user_id);

  const civilian = {
    ...(prev || {}),
    ...parsed.data,
    isCivilian: parsed.data.opt_in === true,
    lat: parsed.data.opt_in ? parsed.data.location?.lat ?? null : null,
    lng: parsed.data.opt_in ? parsed.data.location?.lng ?? null : null,
    location: parsed.data.opt_in ? parsed.data.location : null,
    updated_at: new Date().toISOString(),
  };

  civilians.set(civilian.user_id, civilian);
  if (civilian.opt_in) {
    console.log("🧑 Civilian ON:", civilian.push_token || "no-token");
  } else {
    console.log("🧑 Civilian OFF");
  }
  res.json({ ok: true, civilian });
});

app.get("/v1/civilians/nearby", (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  const radius_m = Number(req.query.radius_m || 3000);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ error: "lat/lng required" });
  }

  const center = { lat, lng };
  const list = [];

  for (const c of civilians.values()) {
    if (!c.opt_in) continue;
    if (!c.location) continue;
    const d = distanceMeters(center, c.location);
    if (d <= radius_m) list.push({ ...c, distance_m: Math.round(d) });
  }

  list.sort((a, b) => a.distance_m - b.distance_m);
  res.json({ ok: true, radius_m, count: list.length, civilians: list });
});

// -------------------- Polling endpoint (fallback) --------------------
app.get("/v1/events/nearby", (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ error: "lat/lng required" });
  }

  const me = { lat, lng };

  const list = [];
  for (const e of events.values()) {
    if (e.status !== "DISPATCHED") continue;
    const d = distanceMeters(me, e.location);
    list.push({ event: e, distance_m: Math.round(d) });
  }
  list.sort((a, b) => a.distance_m - b.distance_m);

  const nearest = list[0];
  if (!nearest) return res.json({ ok: true, found: false });

  // ✅ keep radius 3000 default (consistent)
  const radius = Number(req.query.radius_m ?? 3000);

  if (nearest.distance_m <= radius) {
    return res.json({
      ok: true,
      found: true,
      radius_m: radius,
      distance_m: nearest.distance_m,
      event: nearest.event,
    });
  }

  return res.json({ ok: true, found: false, radius_m: radius });
});


// -------------------- Listen --------------------
app.listen(4000, "0.0.0.0", () => {
  console.log("🚀 CrashGuard API running: http://0.0.0.0:4000");
});