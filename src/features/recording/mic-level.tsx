import { useEffect, useRef, useState } from "react";

// Observe the already granted stream. Never play microphone input to the speakers.
export function MicLevel({ stream }: { stream: MediaStream }) {
  const meter = useRef<HTMLMeterElement>(null);
  const [message, setMessage] = useState("Speak to check your microphone");
  useEffect(() => {
    let context: AudioContext | undefined;
    let timer: number | undefined;
    try {
      context = new AudioContext();
      const analyser = context.createAnalyser();
      context.createMediaStreamSource(stream).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      let lastSignal = performance.now();
      timer = window.setInterval(() => {
        if (context?.state !== "running") {
          setMessage("Level check paused. Listen back before saving.");
          return;
        }
        analyser.getFloatTimeDomainData(samples);
        let peak = 0;
        for (const n of samples) peak = Math.max(peak, Math.abs(n));
        if (meter.current)
          meter.current.value = Math.min(1, Math.sqrt(peak * 3));
        if (peak > 0.00001) {
          lastSignal = performance.now();
          setMessage("Microphone input");
        } else if (performance.now() - lastSignal > 4000)
          setMessage("No sound? Check the selected microphone.");
      }, 150);
    } catch {
      queueMicrotask(() => setMessage("Listen back to check your microphone."));
    }
    const resume = () => {
      if (context?.state === "suspended")
        void context.resume().catch(() => undefined);
    };
    window.addEventListener("click", resume);
    return () => {
      window.removeEventListener("click", resume);
      window.clearInterval(timer);
      void context?.close().catch(() => undefined);
    };
  }, [stream]);
  return (
    <div className="mic-level">
      <meter aria-label="Microphone level" ref={meter} min={0} max={1} />
      <span aria-live="polite">{message}</span>
    </div>
  );
}
