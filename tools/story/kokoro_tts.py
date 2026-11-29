# Kokoro-82M (open-source TTS) for the story narrator.
#   python kokoro_tts.py <voice> <speed> <out.wav>   (text on stdin)
# <voice> can blend voices: "am_adam:0.7+am_puck:0.3" (Adam's sound, Puck's livelier intonation).
import os, sys, soundfile as sf
from kokoro_onnx import Kokoro
spec, speed, out = sys.argv[1], float(sys.argv[2]), sys.argv[3]
k = Kokoro(*os.environ['KOKORO_MODEL'].split(','))
if '+' in spec or ':' in spec:
    style = None
    for part in spec.split('+'):
        name, w = (part.split(':') + ['1'])[:2]
        s = k.get_voice_style(name) * float(w)
        style = s if style is None else style + s
    voice, lang = style, 'en-us'
else:
    voice, lang = spec, ('en-gb' if spec.startswith('b') else 'en-us')
audio, sr = k.create(sys.stdin.read().strip(), voice=voice, speed=speed, lang=lang)
sf.write(out, audio, sr)
