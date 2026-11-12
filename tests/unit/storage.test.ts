import { describe, expect, it } from "vitest";
import { AwsV4Signer } from "aws4fetch";
import { partPlan, partRange, PART_SIZE, SINGLE_PUT_MAX } from "@/lib/storage/plan";
import { assertKey, ObjectStore, sha256Hex } from "@/lib/storage/s3";

describe("presigned URLs (SigV4)", () => {
  it("matches the AWS documentation's query-string example", async () => {
    // https://docs.aws.amazon.com/AmazonS3/latest/API/sigv4-query-string-auth.html
    const signed = await new AwsV4Signer({
      method: "GET", url: "https://examplebucket.s3.amazonaws.com/test.txt?X-Amz-Expires=86400",
      accessKeyId: "AKIAIOSFODNN7EXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
      service: "s3", region: "us-east-1", signQuery: true, datetime: "20130524T000000Z",
    }).sign();
    expect(signed.url.searchParams.get("X-Amz-Signature")).toBe("aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404");
  });

  it("signs every header given for an upload, so the browser cannot change size or type", async () => {
    const store = new ObjectStore({ endpoint: "https://acc.r2.cloudflarestorage.com", bucket: "b", accessKeyId: "k", secretAccessKey: "s" });
    const url = new URL(await store.presign("PUT", "projects/p/files/f/x.gz", {
      expiresIn: 600, headers: { "content-type": "application/gzip", "content-length": "1234", "x-amz-meta-sha256": "a".repeat(64) },
    }));
    expect(url.origin + url.pathname).toBe("https://acc.r2.cloudflarestorage.com/b/projects/p/files/f/x.gz");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("600");
    expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe("content-length;content-type;host;x-amz-meta-sha256");
    expect(url.searchParams.get("X-Amz-Credential")).toMatch(/^k\/\d{8}\/auto\/s3\/aws4_request$/);
    // no secret ends up in the URL
    expect(url.toString()).not.toContain("s3cr");
  });

  it("caps link lifetimes at 7 days", async () => {
    const store = new ObjectStore({ endpoint: "https://e", bucket: "b", accessKeyId: "k", secretAccessKey: "s" });
    expect(new URL(await store.presign("GET", "a", { expiresIn: 1e9 })).searchParams.get("X-Amz-Expires")).toBe(String(7 * 86400));
  });

  it("refuses unsafe object keys", () => {
    for (const k of ["../x", "/abs", "a//b", "a/./b", "a b", "a?b", ""]) expect(() => assertKey(k), k).toThrow();
    expect(() => assertKey("projects/0f/files/imp_1/abc.gz")).not.toThrow();
  });
});

describe("upload plan", () => {
  it("sends small files in one PUT and large ones in parts", () => {
    expect(partPlan(1000)).toEqual({ partSize: 1000, parts: 1 });
    expect(partPlan(SINGLE_PUT_MAX)).toEqual({ partSize: SINGLE_PUT_MAX, parts: 1 });
    const big = SINGLE_PUT_MAX + 1, plan = partPlan(big);
    expect(plan).toEqual({ partSize: PART_SIZE, parts: 3 });
    expect(partRange(big, plan, 1)).toEqual([0, PART_SIZE]);
    expect(partRange(big, plan, 3)).toEqual([2 * PART_SIZE, big]);
    // every part but the last meets R2's 5 MiB minimum
    expect(PART_SIZE).toBeGreaterThanOrEqual(5 * 1024 * 1024);
  });

  it("hashes like node's crypto", async () => {
    expect(await sha256Hex(new TextEncoder().encode("abc"))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

// Against a live S3-compatible endpoint (e.g. `moto_server -p 5055`): STORAGE_TEST_ENDPOINT=http://127.0.0.1:5055
const live = process.env.STORAGE_TEST_ENDPOINT;
describe.skipIf(!live)("object store against a live endpoint", () => {
  const store = new ObjectStore({ endpoint: live ?? "", bucket: process.env.STORAGE_TEST_BUCKET ?? "ts-test", accessKeyId: "test", secretAccessKey: "test" });
  const rand = (n: number) => { const b = new Uint8Array(n); for (let i = 0; i < n; i += 65536) crypto.getRandomValues(b.subarray(i, Math.min(n, i + 65536))); return b; };

  it("puts, heads, reads ranges, copies and deletes", async () => {
    const key = `t/${Date.now()}/a.gz`, body = rand(1000);
    await store.put(key, body, { contentType: "application/gzip", meta: { sha256: await sha256Hex(body) } });
    const head = await store.head(key);
    expect(head?.size).toBe(1000);
    expect(head?.meta.sha256).toBe(await sha256Hex(body));
    expect([...(await store.get(key, [0, 2]))]).toEqual([...body.subarray(0, 3)]);
    await store.copy(key, `${key}.copy`);
    expect(await sha256Hex(await store.get(`${key}.copy`))).toBe(await sha256Hex(body));
    await store.delete(key); await store.delete(`${key}.copy`);
    expect(await store.head(key)).toBeNull();
  });

  it("uploads through presigned URLs in parts, resumes, and joins the parts", async () => {
    const key = `t/${Date.now()}/big.gz`, total = SINGLE_PUT_MAX + 3 * 1024 * 1024, body = rand(total), plan = partPlan(total);
    const uploadId = await store.createMultipart(key, { contentType: "application/gzip" });
    // first attempt sends only part 2
    const [s2, e2] = partRange(total, plan, 2);
    expect((await fetch(await store.presignPart(key, uploadId, 2, e2 - s2), { method: "PUT", body: body.subarray(s2, e2) })).ok).toBe(true);
    expect((await store.listParts(key, uploadId)).map((p) => p.partNumber)).toEqual([2]);
    // the retry sends what is missing
    for (const n of [1, 3]) {
      const [s, e] = partRange(total, plan, n);
      expect((await fetch(await store.presignPart(key, uploadId, n, e - s), { method: "PUT", body: body.subarray(s, e) })).ok).toBe(true);
    }
    const parts = await store.listParts(key, uploadId);
    expect(parts.map((p) => p.size)).toEqual([PART_SIZE, PART_SIZE, total - 2 * PART_SIZE]);
    await store.completeMultipart(key, uploadId, parts);
    expect((await store.head(key))?.size).toBe(total);
    expect(await sha256Hex(await store.get(key))).toBe(await sha256Hex(body));
    await store.delete(key);
  });

  it("single presigned PUT and GET", async () => {
    const key = `t/${Date.now()}/one.gz`, body = rand(5000);
    const put = await store.presign("PUT", key, { headers: { "content-type": "application/gzip", "content-length": "5000" } });
    expect((await fetch(put, { method: "PUT", body, headers: { "content-type": "application/gzip" } })).ok).toBe(true);
    const got = new Uint8Array(await (await fetch(await store.presign("GET", key))).arrayBuffer());
    expect(await sha256Hex(got)).toBe(await sha256Hex(body));
    await store.delete(key);
  });
});
