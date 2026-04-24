import { useCallback, useEffect, useRef, useState } from "react";
import { PermissionsAndroid, Platform } from "react-native";

type VoiceType = "female" | "male";

type UseVoiceInteractionOptions = {
  onUserOkay: () => void;
  onUserNeedsHelp: () => void;
  onCommandDetected?: (command: string) => void;
};

type VoiceRuntime = {
  ttsAvailable: boolean;
  speechRecognitionAvailable: boolean;
  fallbackMode: boolean;
  reason: string;
};

type SpeechModuleLike = {
  speak: (text: string, options?: Record<string, unknown>) => void;
  stop: () => void;
};

type VoiceResultEvent = {
  value?: string[];
};

type VoiceErrorEvent = {
  error?: { message?: string };
};

type VoiceModuleLike = {
  start: (locale?: string) => Promise<void>;
  stop?: () => Promise<void>;
  cancel?: () => Promise<void>;
  destroy?: () => Promise<void>;
  removeAllListeners?: () => void;
  onSpeechStart?: ((e?: unknown) => void) | undefined;
  onSpeechEnd?: ((e?: unknown) => void) | undefined;
  onSpeechError?: ((e?: VoiceErrorEvent) => void) | undefined;
  onSpeechResults?: ((e?: VoiceResultEvent) => void) | undefined;
  onSpeechPartialResults?: ((e?: VoiceResultEvent) => void) | undefined;
};

export function useVoiceInteraction(options: UseVoiceInteractionOptions) {
  const { onUserOkay, onUserNeedsHelp, onCommandDetected } = options;

  const speechRef = useRef<SpeechModuleLike | null>(null);
  const voiceRef = useRef<VoiceModuleLike | null>(null);
  const voiceHandlersBoundRef = useRef(false);
  const listeningWantedRef = useRef(false);
  const isStartingRef = useRef(false);
  const lastTranscriptRef = useRef<{ text: string; ts: number }>({ text: "", ts: 0 });
  const userSpeakingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isListening, setIsListening] = useState(false);
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);
  const [voiceRuntime, setVoiceRuntime] = useState<VoiceRuntime>({
    ttsAvailable: true,
    speechRecognitionAvailable: false,
    fallbackMode: false,
    reason: "",
  });

  const ensureSpeech = useCallback(async () => {
    if (speechRef.current) return speechRef.current;

    try {
      const module = await import("expo-speech");
      const speech = (module.default ?? module) as unknown as SpeechModuleLike;

      if (typeof speech?.speak !== "function") {
        throw new Error("expo-speech-unavailable");
      }

      speechRef.current = speech;
      setVoiceRuntime((prev) => ({ ...prev, ttsAvailable: true, fallbackMode: false, reason: "" }));
      return speech;
    } catch {
      setVoiceRuntime((prev) => ({
        ...prev,
        ttsAvailable: false,
        fallbackMode: true,
        reason: "tts-module-unavailable",
      }));
      return null;
    }
  }, []);

  const speak = useCallback(
    async (text: string, voiceType: VoiceType) => {
      const speech = await ensureSpeech();
      if (!speech) return;

      const isFemale = voiceType === "female";
      try {
        speech.speak(text, {
          language: "en-US",
          rate: isFemale ? 1.0 : 0.7,
          pitch: isFemale ? 1.08 : 0.92,
          volume: isFemale ? 1.0 : 0.9,
        });
      } catch {
        setVoiceRuntime((prev) => ({
          ...prev,
          ttsAvailable: false,
          fallbackMode: true,
          reason: "tts-runtime-failed",
        }));
      }
    },
    [ensureSpeech]
  );

  const pulseUserSpeaking = useCallback(() => {
    setIsUserSpeaking(true);
    if (userSpeakingTimerRef.current) {
      clearTimeout(userSpeakingTimerRef.current);
    }
    userSpeakingTimerRef.current = setTimeout(() => {
      setIsUserSpeaking(false);
    }, 900);
  }, []);

  const processVoiceCommand = useCallback(
    (rawText: string) => {
      const text = (rawText || "").trim();
      if (!text) return;

      const normalized = text.toLowerCase();
      pulseUserSpeaking();

      const isActivation =
        /crash\s*guard/.test(normalized) && /(active|activate|for active)/.test(normalized);

      if (isActivation) {
        onCommandDetected?.("ACTIVATE_VOICE_SOS");
        return;
      }

      const isStopSOS =
        /(stop\s*s\s*o\s*s|stop\s*sos|i\s*am\s*okay|i\s*'?m\s*okay)/.test(normalized);
      if (isStopSOS) {
        onCommandDetected?.("STOP_SOS");
        onUserOkay();
        return;
      }

      const isDispatchSOS =
        /(help\s*me\s*dispatch\s*s\s*o\s*s|help\s*me\s*dispatch\s*sos|dispatch\s*s\s*o\s*s|dispatch\s*sos|need\s*help|help)/.test(
          normalized
        );
      if (isDispatchSOS) {
        onCommandDetected?.("DISPATCH_SOS");
        onUserNeedsHelp();
        return;
      }

      onCommandDetected?.(`UNRECOGNIZED:${text}`);
    },
    [onCommandDetected, onUserNeedsHelp, onUserOkay, pulseUserSpeaking]
  );

  const handleTranscript = useCallback(
    (phrase: string) => {
      const text = (phrase || "").trim();
      if (!text) return;

      const normalized = text.toLowerCase();
      const now = Date.now();

      if (
        lastTranscriptRef.current.text === normalized &&
        now - lastTranscriptRef.current.ts < 1400
      ) {
        return;
      }

      lastTranscriptRef.current = { text: normalized, ts: now };
      processVoiceCommand(text);
    },
    [processVoiceCommand]
  );

  const ensureMicPermission = useCallback(async () => {
    if (Platform.OS !== "android") return true;

    try {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.RECORD_AUDIO
      );
      return granted === PermissionsAndroid.RESULTS.GRANTED;
    } catch {
      return false;
    }
  }, []);

  const isNonFatalRecognitionError = useCallback((message: string) => {
    const msg = (message || "").toLowerCase();
    if (!msg) return false;

    return (
      msg.includes("already") ||
      msg.includes("busy") ||
      msg.includes("no match") ||
      msg.includes("aborted") ||
      msg.includes("timeout") ||
      msg.includes("client") ||
      msg.includes("network") ||
      msg.includes("speech-recognition-start-failed")
    );
  }, []);

  const ensureRecognizer = useCallback(async () => {
    if (voiceRef.current) return voiceRef.current;

    try {
      const module = await import("@react-native-voice/voice");
      const voice = (module.default ?? module) as unknown as VoiceModuleLike;

      if (typeof voice?.start !== "function") {
        throw new Error("voice-module-unavailable");
      }

      if (!voiceHandlersBoundRef.current) {
        voice.onSpeechStart = () => {
          setIsListening(true);
        };

        voice.onSpeechEnd = () => {
          setIsListening(false);
          setIsUserSpeaking(false);

          if (listeningWantedRef.current) {
            setTimeout(() => {
              const recognizer = voiceRef.current;
              if (!recognizer || !listeningWantedRef.current) return;
              void recognizer.start("en-US").catch(() => {
                // Retry on next cycle.
              });
            }, 180);
          }
        };

        voice.onSpeechError = (event) => {
          const msg = event?.error?.message || "voice-recognition-error";

          if (isNonFatalRecognitionError(msg)) {
            setVoiceRuntime((prev) => ({
              ...prev,
              speechRecognitionAvailable: true,
              fallbackMode: false,
              reason: "",
            }));
            setIsListening(false);
            setIsUserSpeaking(false);

            if (listeningWantedRef.current) {
              setTimeout(() => {
                const recognizer = voiceRef.current;
                if (!recognizer || !listeningWantedRef.current || isStartingRef.current) return;
                isStartingRef.current = true;
                void recognizer
                  .start("en-US")
                  .catch(() => {})
                  .finally(() => {
                    isStartingRef.current = false;
                  });
              }, 220);
            }
            return;
          }

          setVoiceRuntime((prev) => ({
            ...prev,
            speechRecognitionAvailable: false,
            fallbackMode: true,
            reason: msg,
          }));
          setIsListening(false);
          setIsUserSpeaking(false);
        };

        voice.onSpeechPartialResults = (event) => {
          const values = Array.isArray(event?.value) ? event?.value : [];
          values.forEach((value) => handleTranscript(value));
        };

        voice.onSpeechResults = (event) => {
          const values = Array.isArray(event?.value) ? event?.value : [];
          values.forEach((value) => handleTranscript(value));
        };

        voiceHandlersBoundRef.current = true;
      }

      voiceRef.current = voice;
      setVoiceRuntime((prev) => ({
        ...prev,
        speechRecognitionAvailable: true,
        fallbackMode: false,
        reason: "",
      }));

      return voice;
    } catch {
      setVoiceRuntime((prev) => ({
        ...prev,
        speechRecognitionAvailable: false,
        fallbackMode: true,
        reason: "speech-recognition-module-unavailable",
      }));
      return null;
    }
  }, [handleTranscript, isNonFatalRecognitionError]);

  const startListening = useCallback(async () => {
    listeningWantedRef.current = true;

    if (isListening || isStartingRef.current) {
      setVoiceRuntime((prev) => ({
        ...prev,
        speechRecognitionAvailable: true,
        fallbackMode: false,
        reason: "",
      }));
      return;
    }

    isStartingRef.current = true;

    const micGranted = await ensureMicPermission();
    if (!micGranted) {
      setVoiceRuntime((prev) => ({
        ...prev,
        speechRecognitionAvailable: false,
        fallbackMode: true,
        reason: "microphone-permission-denied",
      }));
      setIsListening(false);
      isStartingRef.current = false;
      return;
    }

    const recognizer = await ensureRecognizer();
    if (!recognizer) {
      setIsListening(false);
      isStartingRef.current = false;
      return;
    }

    try {
      await recognizer.start("en-US");
      setIsListening(true);
      setVoiceRuntime((prev) => ({
        ...prev,
        speechRecognitionAvailable: true,
        fallbackMode: false,
        reason: "",
      }));
    } catch (error: any) {
      const msg = String(error?.message || "speech-recognition-start-failed");

      if (isNonFatalRecognitionError(msg)) {
        setVoiceRuntime((prev) => ({
          ...prev,
          speechRecognitionAvailable: true,
          fallbackMode: false,
          reason: "",
        }));
        setIsListening(true);
      } else {
        setVoiceRuntime((prev) => ({
          ...prev,
          speechRecognitionAvailable: true,
          fallbackMode: true,
          reason: "speech-recognition-start-failed",
        }));
        setIsListening(false);
      }
    } finally {
      isStartingRef.current = false;
    }
  }, [ensureMicPermission, ensureRecognizer, isListening, isNonFatalRecognitionError]);

  const stopListening = useCallback(async () => {
    listeningWantedRef.current = false;

    const recognizer = voiceRef.current;
    if (recognizer) {
      try {
        await recognizer.stop?.();
      } catch {
        // Ignore stop errors.
      }

      try {
        await recognizer.cancel?.();
      } catch {
        // Ignore cancel errors.
      }
    }

    setIsListening(false);
    setIsUserSpeaking(false);
  }, []);

  const triggerUserOkay = useCallback(() => {
    processVoiceCommand("Stop SOS, I am okay");
  }, [processVoiceCommand]);

  const triggerUserNeedsHelp = useCallback(() => {
    processVoiceCommand("Help me dispatch SOS");
  }, [processVoiceCommand]);

  const triggerVoiceActivation = useCallback(() => {
    processVoiceCommand("Crash Guard for active");
  }, [processVoiceCommand]);

  useEffect(() => {
    return () => {
      if (userSpeakingTimerRef.current) {
        clearTimeout(userSpeakingTimerRef.current);
      }
      const recognizer = voiceRef.current;
      if (recognizer) {
        try {
          recognizer.onSpeechStart = undefined;
          recognizer.onSpeechEnd = undefined;
          recognizer.onSpeechError = undefined;
          recognizer.onSpeechResults = undefined;
          recognizer.onSpeechPartialResults = undefined;
          recognizer.removeAllListeners?.();
          void recognizer.destroy?.();
        } catch {
          // Ignore recognizer cleanup errors.
        }
      }
      try {
        speechRef.current?.stop?.();
      } catch {
        // Ignore cleanup errors.
      }
    };
  }, []);

  return {
    speak,
    startListening,
    stopListening,
    voiceRuntime,
    isListening,
    isUserSpeaking,
    processVoiceCommand,
    triggerUserOkay,
    triggerUserNeedsHelp,
    triggerVoiceActivation,
  };
}
