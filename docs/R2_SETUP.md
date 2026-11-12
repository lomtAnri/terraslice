# Cloudflare R2 for project files

Imported files (DXF, GeoJSON, KML, shapefiles, plan images) are gzip-compressed in the browser and
uploaded **straight to an R2 bucket** through short-lived presigned URLs. The app server only signs
the URLs, checks what arrived (size, gzip header, every part) and records the file's metadata
(`project_files`: name, sizes, SHA-256, object key). Downloads are short-lived links (5 minutes)
fetched by the browser and checked against the SHA-256.

Without R2 settings everything keeps working as before: files are stored in the database.

## 1. Create the bucket (Cloudflare dashboard, by the account owner)

1. R2 → **Create bucket** → name e.g. `terraslice-files`, location *Automatic*. Keep it **private**
   (no public access, no custom domain needed).
2. R2 → **Manage R2 API tokens** → **Create API token**
   - Permissions: **Object Read & Write**
   - Specify bucket: only `terraslice-files`
   - Copy the *Access Key ID* and *Secret Access Key* (shown once) and the *Account ID*.
3. Bucket → Settings → **CORS policy** → add (replace the origins with the real site addresses):

```json
[
  {
    "AllowedOrigins": ["https://terraslice.vercel.app", "http://localhost:3000"],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["content-type", "x-amz-meta-sha256"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

   Every header the upload signs must be allowed here (the browser asks for them in the CORS
   preflight): without `x-amz-meta-sha256` single-file uploads are blocked.

   (Or run `npx tsx scripts/r2-setup.ts` with a token that may edit bucket settings: it checks
   access and writes the same rules for `NEXT_PUBLIC_SITE_URL` + `R2_CORS_ORIGINS`.)

4. Optional, recommended: bucket → Settings → **Object lifecycle rules** → *Abort incomplete
   multipart uploads* after 1 day (the app also cleans up unfinished uploads itself).

## 2. Configure the app

Vercel → Project → Settings → Environment Variables (Production and Preview), or `.env.local`:

```
R2_ACCOUNT_ID=…
R2_BUCKET=terraslice-files
R2_ACCESS_KEY_ID=…
R2_SECRET_ACCESS_KEY=…
```

Redeploy. `GET /api/health` then reports `"storage": { "driver": "r2", "status": "ok" }`.
Check access from a computer with the same variables: `npx tsx scripts/r2-setup.ts --check`.

## 3. Move existing files (copy and verify; nothing is deleted)

```
npx tsx scripts/files-to-r2.ts            # plan: counts and sizes, changes nothing
npx tsx scripts/files-to-r2.ts --copy     # copy each database file, read it back, compare SHA-256, then point the row at R2
npx tsx scripts/files-to-r2.ts --verify   # download every R2 file: count, size, SHA-256, decompresses, equals the database copy
npx tsx scripts/files-to-r2.ts --rollback # (if ever needed) read from the database copies again
```

Each run writes a JSON report to `.data/`. The database copies (`project_files.data`) are **kept**:
the app falls back to them if the bucket cannot be reached. Removing them is a separate decision
and is not automated.

## Limits and behaviour

| | |
|---|---|
| One file (compressed) | 60 MB (`MAX_STORED_FILE_BYTES`) |
| Per project | 50 files, 200 MB compressed |
| Single PUT | up to 16 MB compressed |
| Larger files | multipart, 8 MB parts, 3 in parallel, each retried; a retried save resumes the parts already sent |
| Upload URLs | valid 1 hour, pinned to the exact size (signed `content-length`) and type |
| Download links | valid 5 minutes |
| Unfinished uploads | cleaned up after 6 hours |
| Replaced/removed files, deleted projects and accounts | their objects are deleted from the bucket |
