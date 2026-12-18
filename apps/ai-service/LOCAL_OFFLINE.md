# Local AI development (synthetic data only)

The AI service defaults to `AI_PROVIDER=local`. It does not silently fall back to a remote provider. Local mode accepts only an HTTP `127.0.0.1` OpenAI-compatible base URL, disables HTTP proxies and redirects, and never sends an OpenRouter key. This only constrains the destination; it cannot guarantee that the program listening there runs inference locally. Use a trusted local model server. Explicitly setting `AI_PROVIDER=openrouter` restores the existing remote-provider behavior; do not do that with sensitive data without authorization.

The model server and the AI service must run in the same network namespace for the loopback URL to work. In particular, running the AI service in Docker requires a local model server inside that same container/network namespace, not the host's 127.0.0.1. This setup does not change the existing local stack or gateway. On this machine, a synthetic direct-service query was verified with the existing 8.4 GiB `qwen3-14b-heretic-Q4_K_M.gguf` in the Hugging Face cache and `llama-server` with GPU offload (`-ngl 99`); CPU-only timed out after 120 seconds. This model is not medically validated and its safety behavior was not assessed: it is suitable only for synthetic connectivity testing, not medical guidance.

Example with a pre-existing GGUF and llama.cpp; no automatic model download:

```sh
llama-server --offline -m /absolute/path/to/model.gguf --host 127.0.0.1 --port 18089 --alias local-model -c 2048 -np 1 --reasoning off
```

In another terminal, from `apps/ai-service`, install project dependencies using the repository's normal approved installation process, then:

```sh
npm run build
HOST=127.0.0.1 PORT=18090 AI_PROVIDER=local \
  AI_LOCAL_BASE_URL=http://127.0.0.1:18089/v1 AI_MODEL_PRIMARY=local-model \
  AI_MODEL_FALLBACKS= REDIS_URL=redis://127.0.0.1:18082 \
  node dist/main.js
curl http://127.0.0.1:18090/ai/health
curl -H 'Content-Type: application/json' -d '{"question":"This is a synthetic test. Say hello."}' http://127.0.0.1:18090/ai/query
```

`REDIS_URL` above assumes the separately running local-stack Redis. Set it to another trusted local Redis if different. Leave `DATABASE_URL` unset to disable persistent memory; otherwise startup creates AI tables in that database, and authenticated conversations can persist health-related data in PostgreSQL and Redis. Other local processes can access these services. Health means the HTTP app is up, not that a model is ready. No configured/working model returns the existing generic unavailable answer, not an AI result. `AI_MODEL_PRIMARY` must match the server's model/alias. The local timeout is 120 seconds per request/model; slow hardware may exceed it. No real patient data: basic email/phone redaction is incomplete, and the model, prompts, safety checks and memory have not been clinically validated. This is not a medical device.
