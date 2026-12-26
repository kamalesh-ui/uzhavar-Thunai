import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Bot,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Send,
  Square,
  Volume2,
} from 'lucide-react';
import { API_BASE_URL, apiRequest } from '../lib/api';
import { useLanguage } from '../contexts/LanguageContext';

interface AgentResponse {
  selected_agent: string;
  response_text: string;
  data: Record<string, unknown>;
}

const EXAMPLE_PROMPTS_TA = [
  'தக்காளிக்கு இப்போது என்ன விலை?',
  'எனக்கு தக்காளி வாங்கும் வியாபாரிகளை காட்டு.',
  'எந்த சந்தையில் அதிக லாபம் கிடைக்கும்?',
  'எனக்கு ஒரு டிராக்டர் வாடகைக்கு வேண்டும்.',
  'டிராக்டர் வாங்க கடன் அல்லது மானியம் உள்ளதா?',
  'நான் விற்ற விலையை பதிவு செய்ய வேண்டும்.',
];

const EXAMPLE_PROMPTS_EN = [
  'What is the current tomato price?',
  'Show me buyers for tomato.',
  'Which market gives the highest profit?',
  'I need a tractor for rent.',
  'What loan or subsidy is available for a tractor?',
  'I want to record my actual selling price.',
];

export function VoiceAssistantPage() {
  const { language } = useLanguage();
  const isTa = language === 'ta';

  const [queryText, setQueryText] = useState('');
  const [micLang, setMicLang] = useState<'ta' | 'en'>('ta');
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [sending, setSending] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AgentResponse | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<any>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const stopPlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsPlaying(false);
    setIsPaused(false);
  };

  const pausePlayback = () => {
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
      setIsPlaying(false);
      setIsPaused(true);
      return;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.speaking) {
      window.speechSynthesis.pause();
      setIsPlaying(false);
      setIsPaused(true);
    }
  };

  const restartPlayback = () => {
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().then(() => {
        setIsPlaying(true);
        setIsPaused(false);
      }).catch(() => {});
      return;
    }
    if (result?.response_text) {
      stopPlayback();
      playTTS(result.response_text, true);
    }
  };

  const startRecording = async () => {
    setError(null);

    // 1. Prefer instant, zero-quota Browser Web Speech API (works on Android Chrome, Desktop Chrome, Edge)
    const SpeechRecognitionAPI =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRecognitionAPI) {
      try {
        const recognition = new SpeechRecognitionAPI();
        recognition.lang = micLang === 'ta' ? 'ta-IN' : 'en-IN';
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;
        recognition.continuous = false;

        recognition.onresult = (event: any) => {
          let finalText = '';
          let interimText = '';
          for (let i = 0; i < event.results.length; i++) {
            const transcript = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              finalText += transcript;
            } else {
              interimText += transcript;
            }
          }
          setQueryText((finalText || interimText).trim());
        };

        recognition.onerror = (event: any) => {
          setRecording(false);
          if (event.error === 'not-allowed') {
            setError(
              isTa
                ? 'மைக்ரோஃபோன் அனுமதி கிடைக்கவில்லை. கீழே உரையாக தட்டச்சு செய்யலாம்.'
                : 'Microphone permission denied. You can type your question below.'
            );
          } else if (event.error === 'no-speech') {
            setError(
              isTa
                ? 'குரல் கேட்கவில்லை. மீண்டும் பேசவும்.'
                : 'No speech detected. Please speak again.'
            );
          } else {
            // Fall back to Whisper backend if browser speech service errors
            startWhisperRecording();
          }
        };

        recognition.onend = () => {
          setRecording(false);
        };

        recognitionRef.current = recognition;
        recognition.start();
        setRecording(true);
        return;
      } catch {
        // Fall through to Whisper fallback
      }
    }

    // 2. Fallback: record audio and send to backend faster-whisper (for Firefox / unsupported browsers)
    await startWhisperRecording();
  };

  const startWhisperRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        await transcribeAudio(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError(
        isTa
          ? 'மைக்ரோஃபோன் அனுமதி கிடைக்கவில்லை. கீழே உரையாக தட்டச்சு செய்யலாம்.'
          : 'Microphone permission denied or unavailable. You can type your question below.'
      );
    }
  };

  const stopRecording = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
      setRecording(false);
      return;
    }
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
      setRecording(false);
    }
  };

  const transcribeAudio = async (blob: Blob) => {
    setTranscribing(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', blob, 'recording.webm');
      const res = await fetch(`${API_BASE_URL}/api/voice/transcribe?language=${micLang}`, {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'Transcription failed.');
      }
      const data = await res.json();
      if (data.unclear || !data.text) {
        setError(
          isTa
            ? 'குரல் தெளிவாக இல்லை. மீண்டும் பேசவும் அல்லது தட்டச்சு செய்யவும்.'
            : data.message || 'Speech was unclear. Please repeat or type below.'
        );
      } else {
        setQueryText(data.text);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to transcribe audio.');
    } finally {
      setTranscribing(false);
    }
  };

  const playTTS = async (text: string, forceRestart = false) => {
    // Pause in place when currently playing
    if (!forceRestart && isPlaying) {
      pausePlayback();
      return;
    }

    // Resume from where left off when paused
    if (!forceRestart && isPaused) {
      if (audioRef.current) {
        audioRef.current.play().then(() => {
          setIsPlaying(true);
          setIsPaused(false);
        }).catch(() => {});
        return;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
        setIsPlaying(true);
        setIsPaused(false);
        return;
      }
    }

    stopPlayback();

    // Reuse already-fetched audio URL for the same reply if available
    if (audioUrl && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().then(() => {
        setIsPlaying(true);
        setIsPaused(false);
      }).catch(() => {});
      return;
    }

    setSpeaking(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/voice/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, language: /[\u0B80-\u0BFF]/.test(text) ? 'ta' : language }),
      });
      if (!res.ok) throw new Error('Audio response unavailable.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      setAudioUrl(url);
      if (audioRef.current) {
        audioRef.current.pause();
      }
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => {
        setIsPlaying(false);
        setIsPaused(false);
      };
      audio.onplay = () => {
        setIsPlaying(true);
        setIsPaused(false);
      };
      await audio.play().catch(() => {
        setIsPlaying(false);
        setIsPaused(false);
      });
    } catch {
      // Automatic zero-cost fallback: browser built-in speechSynthesis (works on mobile & desktop)
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = /[\u0B80-\u0BFF]/.test(text) ? 'ta-IN' : language === 'ta' ? 'ta-IN' : 'en-IN';
        utter.rate = 0.95;
        utter.onstart = () => {
          setIsPlaying(true);
          setIsPaused(false);
        };
        utter.onend = () => {
          setIsPlaying(false);
          setIsPaused(false);
        };
        utter.onerror = () => {
          setIsPlaying(false);
          setIsPaused(false);
          setError(
            isTa ? 'குரல் பதில் தற்போது கிடைக்கவில்லை.' : 'Audio response unavailable.'
          );
        };
        window.speechSynthesis.speak(utter);
      } else {
        setError(
          isTa ? 'குரல் பதில் தற்போது கிடைக்கவில்லை.' : 'Audio response unavailable.'
        );
      }
    } finally {
      setSpeaking(false);
    }
  };

  const handleSubmit = async (e?: React.FormEvent, preset?: string) => {
    if (e) e.preventDefault();
    const text = (preset ?? queryText).trim();
    if (!text) return;
    if (preset) setQueryText(preset);

    stopPlayback();
    setSending(true);
    setError(null);
    setResult(null);
    setAudioUrl(null);
    audioRef.current = null;
    try {
      const data = await apiRequest<AgentResponse>('/api/agents/query', {
        method: 'POST',
        body: JSON.stringify({ query: text, language }),
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process request.');
    } finally {
      setSending(false);
    }
  };

  const examples = isTa ? EXAMPLE_PROMPTS_TA : EXAMPLE_PROMPTS_EN;

  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
      <Link
        to="/"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 hover:text-emerald-900"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{isTa ? 'முகப்பு' : 'Dashboard'}</span>
      </Link>

      <h1 className="text-2xl font-bold text-slate-900">
        {isTa ? 'தமிழ் குரல் உதவியாளர்' : 'Tamil Voice Assistant'}
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        {isTa
          ? 'தமிழில் பேசுங்கள் அல்லது தட்டச்சு செய்யுங்கள். அனுப்புவதற்கு முன் உரையைச் சரிபார்க்கலாம்.'
          : 'Speak in Tamil or type your question. Review recognized text before sending.'}
      </p>

      <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <div className="mb-4 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setMicLang('ta')}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
              micLang === 'ta'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            தமிழ் Mic
          </button>
          <button
            type="button"
            onClick={() => setMicLang('en')}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
              micLang === 'en'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            English Mic
          </button>
        </div>

        <button
          type="button"
          onClick={recording ? stopRecording : startRecording}
          disabled={transcribing}
          className={`mx-auto flex h-20 w-20 items-center justify-center rounded-full text-white shadow-lg transition ${
            recording
              ? 'animate-pulse bg-red-600 hover:bg-red-700'
              : 'bg-emerald-700 hover:bg-emerald-800'
          } disabled:opacity-60`}
          aria-label={recording ? 'Stop recording' : 'Start recording'}
        >
          {recording ? <Square className="h-8 w-8" /> : <Mic className="h-9 w-9" />}
        </button>
        <p className="mt-3 text-sm font-medium text-slate-700">
          {recording
            ? isTa ? 'பதிவு செய்கிறது... நிறுத்த அழுத்தவும்' : 'Recording... tap to stop'
            : transcribing
            ? isTa ? 'குரலை உரையாக மாற்றுகிறது...' : 'Converting speech to text...'
            : isTa ? 'பேச மைக்ரோஃபோனை அழுத்தவும்' : 'Tap microphone to speak'}
        </p>

        <form onSubmit={handleSubmit} className="mt-5 text-left">
          <label className="mb-1 block text-xs font-medium text-slate-600">
            {isTa
              ? 'அனுப்பும் முன் உரையைச் சரிபார்க்கவும் / தட்டச்சு செய்யவும்'
              : 'Review recognized text or type your question'}
          </label>
          <div className="flex gap-2">
            <textarea
              rows={2}
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder={
                isTa
                  ? 'எ.கா. தக்காளிக்கு இப்போது என்ன விலை?'
                  : 'e.g. What is the current tomato price?'
              }
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !queryText.trim()}
              className="flex items-center justify-center rounded-xl bg-emerald-700 px-4 text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              <Send className="h-5 w-5" />
            </button>
          </div>
        </form>

        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {examples.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => handleSubmit(undefined, ex)}
              className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
            >
              {ex}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          {error}
        </div>
      )}

      {sending && (
        <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
          {isTa ? 'AI முகவர்கள் தகவலைத் தேடுகிறார்கள்...' : 'AI agents are fetching live data...'}
        </div>
      )}

      {result && (
        <section className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase text-emerald-800">
              <Bot className="h-4 w-4" />
              <span>{result.selected_agent.replace('_', ' ')} Agent</span>
            </div>
            <div className="flex items-center gap-1.5">
              {(isPlaying || isPaused) && (
                <button
                  type="button"
                  onClick={restartPlayback}
                  disabled={speaking}
                  title={isTa ? 'முதலில் இருந்து' : 'Start from beginning'}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-60"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">
                    {isTa ? 'மீண்டும்' : 'Restart'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => playTTS(result.response_text)}
                disabled={speaking}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold text-white disabled:opacity-60 ${
                  isPlaying
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                {isPlaying ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : isPaused ? (
                  <Play className="h-3.5 w-3.5" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
                <span>
                  {speaking
                    ? isTa ? 'ஏற்றுகிறது...' : 'Loading...'
                    : isPlaying
                    ? isTa ? 'நிறுத்து' : 'Pause'
                    : isPaused
                    ? isTa ? 'தொடர்' : 'Resume'
                    : isTa ? 'கேட்கவும்' : 'Listen'}
                </span>
              </button>
            </div>
          </div>
          <p className="text-base leading-relaxed text-slate-900">
            {result.response_text}
          </p>
          {audioUrl && (
            <audio controls src={audioUrl} className="mt-3 w-full" />
          )}
        </section>
      )}
    </main>
  );
}
