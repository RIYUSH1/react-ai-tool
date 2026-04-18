import { useEffect, useState, useRef } from 'react';

function Answer({ ans, index, totalResult }) {
  const [displayedText, setDisplayedText] = useState('');
  const [isTypingDone, setIsTypingDone] = useState(false);
  const [showCursor, setShowCursor] = useState(true);
  const [muted, setMuted] = useState(false);
  const [stopped, setStopped] = useState(false);

  const audioRef = useRef(null);
  const synthRef = useRef(window.speechSynthesis);
  const utteranceRef = useRef(null);
  const intervalRef = useRef(null);

  useEffect(() => {
    let i = 0;
    const speed = 20;

    intervalRef.current = setInterval(() => {
      if (stopped) {
        clearInterval(intervalRef.current);
        return;
      }

      setDisplayedText(ans.slice(0, i + 1));

      if (!muted && audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(() => {});
      }

      i++;
      if (i >= ans.length) {
        clearInterval(intervalRef.current);
        setIsTypingDone(true);
      }
    }, speed);

    return () => clearInterval(intervalRef.current);
  }, [ans, muted, stopped]);

  useEffect(() => {
    if (!isTypingDone) {
      const blink = setInterval(() => {
        setShowCursor((prev) => !prev);
      }, 500);
      return () => clearInterval(blink);
    }
  }, [isTypingDone]);

  const handleMuteToggle = () => {
    setMuted(!muted);
  };

  const handleStopTyping = () => {
    setStopped(true);
    setDisplayedText(ans); // Show full response instantly
    setIsTypingDone(true);
  };

  const speakText = () => {
    if (synthRef.current.speaking) return;

    const utterance = new SpeechSynthesisUtterance(ans);
    utterance.voice = speechSynthesis.getVoices().find(voice => voice.lang === 'en-US');
    utterance.rate = 1;
    synthRef.current.speak(utterance);
    utteranceRef.current = utterance;
  };

  const stopSpeech = () => {
    if (synthRef.current.speaking) {
      synthRef.current.cancel();
    }
  };

  return (
    <div className="text-sm whitespace-pre-wrap">
      {displayedText}
      {!isTypingDone && showCursor && <span className="text-white">|</span>}

      <div className="mt-2 flex gap-2">
        <button onClick={handleMuteToggle} className="text-xs text-blue-400 hover:underline">
          {muted ? 'Unmute' : 'Mute'}
        </button>

        {!isTypingDone && (
          <button onClick={handleStopTyping} className="text-xs text-red-400 hover:underline">
            Stop Typing
          </button>
        )}

        {isTypingDone && (
          <button onClick={speakText} className="text-xs text-green-400 hover:underline">
            🔈 Speak
          </button>
        )}
        {synthRef.current.speaking && (
          <button onClick={stopSpeech} className="text-xs text-yellow-400 hover:underline">
            🔇 Stop Speak
          </button>
        )}
      </div>

      <audio
        ref={audioRef}
        src="/typing.mp3"
        preload="auto"
        volume={0.1}
        style={{ display: 'none' }}
      />
    </div>
  );
}

export default Answer;
