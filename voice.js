// Recorded voice prompts. They are saved with the app, so they work without internet.
let sound, wanted = "";
export async function say(name) {
  hush();
  wanted = name;
  try {
    // A blob plays offline in every browser; some ask the server for parts of an audio file.
    const file = await (await fetch(`audio/${name}.mp3`)).blob();
    if (wanted !== name) return;
    const url = URL.createObjectURL(file);
    sound = new Audio(url);
    sound.onended = () => URL.revokeObjectURL(url);
    await sound.play();
  } catch { /* no sound: the text on screen says the same */ }
}
export function hush() { wanted = ""; sound?.pause(); sound = null; }
