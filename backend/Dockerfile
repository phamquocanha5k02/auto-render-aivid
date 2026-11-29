FROM python:3.12-slim
WORKDIR /code
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
COPY . ./
RUN pip install --no-cache-dir '.[test]'
RUN ffmpeg -v error -f lavfi -i color=c=black:s=320x180:r=24 -t 2 -c:v libx264 -pix_fmt yuv420p -movflags +faststart /code/app/providers/mock.mp4
ENV PYTHONPATH=/code
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
