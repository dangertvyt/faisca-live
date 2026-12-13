FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv espeak-ng libsndfile1 ca-certificates libgomp1 && rm -rf /var/lib/apt/lists/*
ENV HF_HOME=/opt/kokoro-cache KOKORO_PYTHON=/opt/kokoro-venv/bin/python KOKORO_THREADS=2
COPY requirements-tts.txt prefetch_kokoro.py ./
RUN python3 -m venv /opt/kokoro-venv && \
    /opt/kokoro-venv/bin/pip install --no-cache-dir --upgrade pip && \
    /opt/kokoro-venv/bin/pip install --no-cache-dir torch==2.7.1 --index-url https://download.pytorch.org/whl/cpu && \
    /opt/kokoro-venv/bin/pip install --no-cache-dir -r requirements-tts.txt && \
    /opt/kokoro-venv/bin/python prefetch_kokoro.py
ENV HF_HUB_OFFLINE=1
COPY kokoro_worker.py ./
# Validação real da voz no build, antes de publicar o site.
RUN /opt/kokoro-venv/bin/python kokoro_worker.py --smoke
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
ENV NODE_ENV=production PORT=3000 DATA_DIR=/data
EXPOSE 3000
CMD ["node", "server.js"]
