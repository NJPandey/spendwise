# Deployment

## 1. GitHub Pages (Docker-built Static Demo)
GitHub Pages serves static HTML/CSS/JS only (it cannot run a live server container). To keep builds reproducible:
- CI runs `docker buildx build --target pages-artifact --output type=local,dest=pages-out .`
- The resulting static bundle is deployed via `actions/deploy-pages@v5` to https://njpandey.github.io/spendwise/

## 2. Full-Stack Production Container (GHCR)
On every push to `main`, CI builds the `runtime` target of `Dockerfile` and pushes:
- `ghcr.io/njpandey/spendwise:latest`
- `ghcr.io/njpandey/spendwise:<git-sha>`

Run it anywhere with persistent storage:
```bash
docker run -d -p 4000:4000 -v $(pwd)/data:/app/data ghcr.io/njpandey/spendwise:latest
```
