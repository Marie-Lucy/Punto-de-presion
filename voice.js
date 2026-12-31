// Offline voice prompts: uses precached MP3s for English and on-device Web Speech API for Spanish.
let sound = null;
let activeUrl = "";
let wanted = "";

export async function say(name, { lang = "en", text = "" } = {}) {
  hush();
  if (!name) return;
  wanted = name;

  // Spanish: use local browser speech synthesis (100% offline, zero network calls)
  if (lang === "es" && text && "speechSynthesis" in window) {
    try {
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "es-ES";
      utter.rate = 0.96;
      window.speechSynthesis.speak(utter);
      return;
    } catch { /* silent fallback */ }
  }

  // English (or fallback): play precached local MP3 via blob URL
  try {
    const res = await fetch(`audio/${name}.mp3`);
    if (!res.ok) return;
    const file = await res.blob();
    if (wanted !== name) return;
    const url = URL.createObjectURL(file);
    activeUrl = url;
    sound = new Audio(url);
    sound.onended = () => {
      if (activeUrl === url) activeUrl = "";
      URL.revokeObjectURL(url);
    };
    await sound.play();
  } catch {
    if (activeUrl) {
      URL.revokeObjectURL(activeUrl);
      activeUrl = "";
    }
    sound = null;
  }
}

export function hush() {
  wanted = "";
  if ("speechSynthesis" in window) {
    try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
  }
  if (sound) {
    sound.onended = null;
    sound.pause();
    sound = null;
  }
  if (activeUrl) {
    URL.revokeObjectURL(activeUrl);
    activeUrl = "";
  }
}
