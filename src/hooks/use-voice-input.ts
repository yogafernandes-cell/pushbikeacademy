"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

interface SpeechAlternative {
  transcript: string;
}

interface SpeechResult extends ArrayLike<SpeechAlternative> {
  isFinal: boolean;
}

interface SpeechResultEvent extends Event {
  resultIndex: number;
  results: ArrayLike<SpeechResult>;
}

interface SpeechErrorEvent extends Event {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;
type SpeechWindow = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
};

function hasSpeechRecognition() {
  if (typeof window === "undefined") return false;
  const speechWindow = window as SpeechWindow;
  return Boolean(speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition);
}

export function useVoiceInput(onFinalTranscript: (transcript: string) => void) {
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const onFinalTranscriptRef = useRef(onFinalTranscript);
  const recognitionActiveRef = useRef(false);
  const shouldContinueRef = useRef(false);
  const discardResultsRef = useRef(false);
  const interimTranscriptRef = useRef("");
  const finalizedResultIndexesRef = useRef(new Set<number>());
  const restartTimerRef = useRef<number | null>(null);
  const isSupported = useSyncExternalStore(
    useCallback(() => () => {}, []),
    hasSpeechRecognition,
    () => false,
  );
  const [isListening, setIsListening] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    onFinalTranscriptRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  useEffect(() => {
    const speechWindow = window as SpeechWindow;
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) return;

    const recognition = new Recognition();
    recognition.lang = "id-ID";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onstart = () => {
      recognitionActiveRef.current = true;
      finalizedResultIndexesRef.current.clear();
      setIsListening(true);
      setIsStopping(false);
    };
    recognition.onresult = (event) => {
      if (discardResultsRef.current) return;

      let finalText = "";
      let interimText = "";
      for (let index = 0; index < event.results.length; index += 1) {
        const result = event.results[index];
        const text = result[0]?.transcript ?? "";
        if (result.isFinal) {
          if (!finalizedResultIndexesRef.current.has(index)) {
            finalizedResultIndexesRef.current.add(index);
            finalText += text;
          }
        } else {
          interimText += text;
        }
      }

      if (finalText.trim()) onFinalTranscriptRef.current(finalText);
      interimTranscriptRef.current = interimText;
      setInterimTranscript(interimText);
    };
    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        shouldContinueRef.current = false;
        discardResultsRef.current = true;
        interimTranscriptRef.current = "";
        setInterimTranscript("");
        setIsListening(false);
        setIsStopping(false);
        setError("Izin mikrofon ditolak. Izinkan mikrofon untuk situs ini di Chrome, lalu coba lagi.");
      } else if (event.error === "audio-capture") {
        shouldContinueRef.current = false;
        discardResultsRef.current = true;
        interimTranscriptRef.current = "";
        setInterimTranscript("");
        setIsListening(false);
        setIsStopping(false);
        setError("Mikrofon tidak ditemukan atau sedang digunakan aplikasi lain.");
      } else if (event.error === "network") {
        setError("Koneksi internet terganggu. Pengenalan suara akan mencoba kembali.");
      } else if (event.error !== "no-speech" && event.error !== "aborted") {
        setError("Pengenalan suara terganggu. Coba mulai lagi.");
      }
    };
    recognition.onend = () => {
      recognitionActiveRef.current = false;
      if (restartTimerRef.current !== null) {
        window.clearTimeout(restartTimerRef.current);
        restartTimerRef.current = null;
      }

      const remainingText = interimTranscriptRef.current.trim();
      if (!discardResultsRef.current && remainingText) {
        onFinalTranscriptRef.current(remainingText);
      }
      interimTranscriptRef.current = "";
      setInterimTranscript("");

      if (!shouldContinueRef.current) {
        setIsListening(false);
        setIsStopping(false);
        discardResultsRef.current = false;
        return;
      }

      restartTimerRef.current = window.setTimeout(() => {
        restartTimerRef.current = null;
        if (!shouldContinueRef.current || recognitionRef.current !== recognition) return;
        try {
          recognitionActiveRef.current = true;
          recognition.start();
        } catch {
          recognitionActiveRef.current = false;
          shouldContinueRef.current = false;
          setIsListening(false);
          setIsStopping(false);
          setError("Mikrofon berhenti. Tekan tombol mikrofon untuk mulai lagi.");
        }
      }, 250);
    };

    recognitionRef.current = recognition;
    return () => {
      shouldContinueRef.current = false;
      if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
      recognition.onstart = null;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      if (recognitionActiveRef.current) recognition.abort();
      recognitionActiveRef.current = false;
      recognitionRef.current = null;
    };
  }, []);

  const start = useCallback(() => {
    const recognition = recognitionRef.current;
    if (!recognition || recognitionActiveRef.current) return;

    shouldContinueRef.current = true;
    discardResultsRef.current = false;
    finalizedResultIndexesRef.current.clear();
    interimTranscriptRef.current = "";
    setInterimTranscript("");
    setError("");
    setIsStopping(false);
    try {
      recognitionActiveRef.current = true;
      recognition.start();
    } catch {
      recognitionActiveRef.current = false;
      shouldContinueRef.current = false;
      setIsListening(false);
      setIsStopping(false);
      setError("Mikrofon belum dapat dimulai. Periksa izin mikrofon, lalu coba lagi.");
    }
  }, []);

  const stop = useCallback(() => {
    const recognition = recognitionRef.current;
    shouldContinueRef.current = false;
    if (!recognition || !recognitionActiveRef.current) return;

    setIsStopping(true);
    try {
      recognition.stop();
    } catch {
      setIsListening(false);
      setIsStopping(false);
      setError("Mikrofon tidak dapat dihentikan. Tutup form lalu coba lagi.");
    }
  }, []);

  const cancel = useCallback(() => {
    shouldContinueRef.current = false;
    discardResultsRef.current = true;
    interimTranscriptRef.current = "";
    setInterimTranscript("");
    setIsListening(false);
    setIsStopping(false);
    if (recognitionActiveRef.current) {
      try {
        recognitionRef.current?.abort();
      } catch {
        setError("Mikrofon belum dapat dihentikan. Tutup form lalu coba lagi.");
      }
    }
  }, []);

  return {
    isSupported,
    isListening,
    isStopping,
    interimTranscript,
    error,
    start,
    stop,
    cancel,
  };
}
