# Kokoro-82M (open-source TTS) for the story narrator: python kokoro_tts.py <voice> <speed> <out.wav>  (text on stdin)
import sys, soundfile as sf
from kokoro_onnx import Kokoro
voice, speed, out = sys.argv[1], float(sys.argv[2]), sys.argv[3]
k = Kokoro(*__import__('os').environ['KOKORO_MODEL'].split(','))
audio, sr = k.create(sys.stdin.read().strip(), voice=voice, speed=speed, lang='en-gb' if voice.startswith('b') else 'en-us')
sf.write(out, audio, sr)
