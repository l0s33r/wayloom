FROM node:24-bookworm-slim AS build
WORKDIR /src
COPY package.json package-lock.json vite.config.js ./
RUN npm ci --no-audit --no-fund
COPY web ./web
RUN npm run build

FROM python:3.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 WAYLOOM_DATA=/data
WORKDIR /app
COPY requirements.txt requirements-engine.txt requirements-import.txt ./
RUN pip install --no-cache-dir -r requirements.txt -r requirements-engine.txt -r requirements-import.txt && useradd --uid 10001 --system --no-create-home --shell /usr/sbin/nologin wayloom
COPY app ./app
COPY scripts ./scripts
COPY --from=build /src/dist ./dist
USER 10001:10001
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=4s --start-period=20s CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health',timeout=2)" || exit 1
CMD ["uvicorn","app.main:app","--host","0.0.0.0","--port","8000","--no-access-log","--proxy-headers","--forwarded-allow-ips","*"]
