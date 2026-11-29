# Renders TikTok narrator samples with Kokoro-82M (open-source, Apache-2.0), a far more natural TTS than Piper.
import sys, subprocess, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
k = Kokoro("models/kokoro-v1.0.onnx", "models/voices-v1.0.bin")
TEXT = ("In this town, everyone has a dog that follows them everywhere. Except me. I have a pigeon. "
        "His name is Gary. Gary does not follow me. I follow Gary. He has places to be.")
voices = sys.argv[1:] or ["am_michael", "am_adam", "am_echo", "am_eric", "am_liam", "am_onyx", "am_puck", "am_fenrir", "bm_george", "bm_lewis", "bm_daniel", "bm_fable"]
for i, v in enumerate(voices, 1):
    for speed in (1.0,):
        audio, sr = k.create(TEXT, voice=v, speed=speed, lang="en-us" if v.startswith("a") else "en-gb")
        sf.write("tmp.wav", audio, sr)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", "tmp.wav", "-af", "loudnorm=I=-16", "-b:a", "160k", f"samples/kokoro-{i:02d}-{v}.mp3"], check=True)
        print("ok", v)
