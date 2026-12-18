# Google Maps API Key Rotation Instructions

## ⚠️ Critical: Historical Exposure

**A Google Maps API key was embedded in Git history** (commit `370eff9`, file `docker-compose.yml`). The key appeared as a default value:
```
GOOGLE_MAPS_API_KEY: ${GOOGLE_MAPS_API_KEY:-<ACTUAL_KEY_HERE>}
```

This key is **permanently visible in the repository's public Git history**. Even though the current `docker-compose.yml` now uses an empty default (`${GOOGLE_MAPS_API_KEY:-}`), **the exposed key must be treated as compromised**.

---

## Immediate Actions Required (Owner Only)

### 1. Revoke the Exposed Key
1. Go to [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials)
2. Locate the API key that was exposed (prefix `AIzaSy...`)
3. Click **Delete** or **Regenerate** (regenerate creates a new key, delete removes it entirely)
4. **Recommendation: Delete and create a brand new key** — regeneration keeps the same key ID in some audit logs.

### 2. Create a New Key with Restrictions
1. In Credentials, click **+ Create Credentials → API Key**
2. Immediately click **Restrict Key** and apply **all** of:
   - **Application restrictions**: HTTP referrers (if browser) OR IP addresses (if server-only)
   - **API restrictions**: Select only **Maps JavaScript API**, **Places API**, **Geocoding API**, **Directions API**, **Distance Matrix API** (whichever your `pharmacies-service` actually uses)
   - **Quota limits**: Set daily request caps per API to limit blast radius

### 3. Deploy the New Key Securely
**Do NOT commit the new key to any file.** Use one of:
- **Local development**: Add to `apps/pharmacies-service/.env` (already gitignored)
  ```bash
  GOOGLE_MAPS_API_KEY=your_new_key_here
  ```
- **Production/CI**: Inject via your deployment platform's secret manager (GitHub Actions secrets, AWS Secrets Manager, GCP Secret Manager, Vercel env vars, etc.)
- **Docker Compose**: The current `docker-compose.yml` reads `${GOOGLE_MAPS_API_KEY:-}` — pass it at runtime:
  ```bash
  GOOGLE_MAPS_API_KEY=your_new_key_here docker compose up -d pharmacies-service
  ```

### 4. Verify the Old Key Is Dead
- After revocation, any request using the old key should return `REQUEST_DENIED` with `API_KEY_INVALID` or `API_KEY_SERVICE_BLOCKED`
- Check Cloud Console → APIs & Services → Metrics for the old key: traffic should drop to zero

---

## Current Configuration Status

| File | Status |
|------|--------|
| `docker-compose.yml` (current) | ✅ Fixed — uses `${GOOGLE_MAPS_API_KEY:-}` (empty default) |
| `docker-compose.yml` (Git history) | ❌ **Contains exposed key in commit `370eff9`** |
| `apps/pharmacies-service/.env` | 🔒 Local only (gitignored) — safe if never committed |
| GitHub/GitLab remote history | ❌ **Publicly exposes the key** — cannot be removed without history rewrite |

---

## Why History Rewrite Is Not Included Here

Rewriting public Git history (`git filter-branch`, `git filter-repo`, BFG) **requires force-push** and **breaks all clones/forks**. This task explicitly prohibits pushes. The owner must decide separately whether to:
- Accept the exposure (key already revoked, blast radius limited by API restrictions)
- Perform a history rewrite + force-push + notify all collaborators to re-clone
- Use GitHub's "Remove sensitive data" process (requires support ticket)

---

## Checklist for Owner

- [ ] Revoked exposed key in Google Cloud Console
- [ ] Created new restricted key
- [ ] Added new key to local `.env` / deployment secrets
- [ ] Verified `pharmacies-service` works with new key
- [ ] Confirmed old key returns errors (no traffic in Cloud Console)
- [ ] Documented key ID and rotation date in your secrets inventory
- [ ] Set calendar reminder to rotate again in 90 days (best practice)

---

## Reference: Current `docker-compose.yml` Snippet (pharmacies-service)

```yaml
pharmacies-service:
  environment:
    GOOGLE_MAPS_API_KEY: ${GOOGLE_MAPS_API_KEY:-}
    MAPS_DEFAULT_COUNTRY: ${MAPS_DEFAULT_COUNTRY:-}
    SYNC_CONCURRENCY: ${SYNC_CONCURRENCY:-3}
  env_file:
    - ./apps/pharmacies-service/.env
```

The `env_file` loads `.env` first, then `environment:` overrides — so `.env` can set the key for local dev, while production injects via shell env var.