"""Kokoro-82M local exclusivamente pf_dora (pt-BR). Protocolo JSON por linha."""
import base64
import contextlib
import io
import json
import os
import sys
import wave

protocol = sys.stdout

def respond(data):
    protocol.write(json.dumps(data, ensure_ascii=False) + "\n")
    protocol.flush()

def init():
    with contextlib.redirect_stdout(sys.stderr):
        import numpy as np
        import torch
        from kokoro import KPipeline
        n = max(1, min(4, int(os.environ.get("KOKORO_THREADS", "2"))))
        torch.set_num_threads(n)
        torch.set_num_interop_threads(1)
        pipeline = KPipeline(lang_code="p", repo_id="hexgrad/Kokoro-82M", device="cpu")
    return np, torch, pipeline

def make_wav(text, rate, engine):
    np, torch, pipeline = engine
    chunks = []
    with contextlib.redirect_stdout(sys.stderr), torch.inference_mode():
        for _, _, audio in pipeline(text, voice="pf_dora", speed=rate, split_pattern=r"\n+"):
            if audio is None:
                continue
            a = audio.detach().cpu().numpy() if hasattr(audio, "detach") else np.asarray(audio)
            if a.size and np.isfinite(a).all():
                chunks.append(np.asarray(a, dtype=np.float32).reshape(-1))
    if not chunks:
        raise RuntimeError("Kokoro não retornou áudio válido")
    audio = np.concatenate(chunks)
    if audio.size > 24000 * 90 or not np.any(np.abs(audio) > 1e-5):
        raise RuntimeError("Áudio inválido ou longo demais")
    pcm = (np.clip(audio, -1.0, 1.0) * 32767).astype("<i2")
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(24000)
        wav.writeframes(pcm.tobytes())
    return buf.getvalue()

def main():
    engine = init()
    if "--smoke" in sys.argv:
        data = make_wav("Olá, bem-vindos à live!", 1.0, engine)
        assert data[:4] == b"RIFF" and len(data) > 1000
        print("Kokoro Dora: síntese de voz feminina pt-BR validada.", file=sys.stderr)
        return
    for line in sys.stdin:
        try:
            request = json.loads(line)
            text = request.get("text")
            if not isinstance(text, str) or not text.strip() or len(text) > 600:
                raise ValueError("Texto inválido")
            rate = max(.8, min(1.25, float(request.get("rate", 1))))
            wav = make_wav(text, rate, engine)
            respond({"ok": True, "audio": base64.b64encode(wav).decode("ascii")})
        except Exception as exc:
            print("Kokoro:", type(exc).__name__, file=sys.stderr, flush=True)
            respond({"ok": False})

if __name__ == "__main__":
    main()
