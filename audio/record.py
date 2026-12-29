# Records the voice prompts in lines.json. Usage: python record.py <folder of the vits-piper-en_US-ljspeech-high voice>
# Add line names to record only those.
# Needs: pip install sherpa-onnx==1.12.40 soundfile, and ffmpeg.
import json, pathlib, subprocess, sys
import sherpa_onnx, soundfile

here, voice = pathlib.Path(__file__).parent, pathlib.Path(sys.argv[1])
model = sherpa_onnx.OfflineTtsVitsModelConfig(model=str(next(voice.glob("*.onnx"))), tokens=str(voice / "tokens.txt"), data_dir=str(voice / "espeak-ng-data"))
tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(vits=model, num_threads=2)))
for name, text in json.loads((here / "lines.json").read_text()).items():
    if sys.argv[2:] and name not in sys.argv[2:]: continue
    sound = tts.generate(text, speed=0.92)
    soundfile.write("/tmp/line.wav", sound.samples, sound.sample_rate)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", "/tmp/line.wav", "-af", "loudnorm=I=-16:TP=-1.5,adelay=180,apad=pad_dur=0.15", "-ar", "24000", "-ac", "1", "-b:a", "48k", "-map_metadata", "-1", str(here / f"{name}.mp3")], check=True)
