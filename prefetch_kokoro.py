"""Download dos pesos oficiais durante a imagem Docker; verifique os hashes publicados."""
import hashlib
from huggingface_hub import hf_hub_download
repo = "hexgrad/Kokoro-82M"
files = {
    "config.json": None,
    "kokoro-v1_0.pth": "496dba118d1a58f5f3db2efc88dbdc216e0483fc89fe6e47ee1f2c53f18ad1e4",
    "voices/pf_dora.pt": "07e4ff987c5d5a8c3995efd15cc4f0db7c4c15e881b198d8ab7f67ecf51f5eb7",
}
for filename, expected in files.items():
    path = hf_hub_download(repo_id=repo, filename=filename)
    if expected:
        with open(path,"rb") as f:
            actual = hashlib.file_digest(f, "sha256").hexdigest()
        if actual != expected:
            raise RuntimeError(f"Hash inesperado: {filename}")
