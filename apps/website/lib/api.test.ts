import { describe, expect, it } from "vitest";
import { readJson } from "@/lib/api";

function streamOf(text: string): ReadableStream<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  return new ReadableStream({
    start(controller) {
      // Several chunks, like a real upload.
      for (let offset = 0; offset < bytes.length; offset += 1000) controller.enqueue(bytes.slice(offset, offset + 1000));
      controller.close();
    },
  });
}

/** A POST whose body arrives as a stream with no Content-Length. */
function streamedRequest(text: string): Request {
  // Node needs duplex for a streamed body; the DOM RequestInit type lacks it.
  const init: RequestInit & { readonly duplex: "half" } = { method: "POST", body: streamOf(text), duplex: "half" };
  return new Request("http://localhost/api", init);
}

describe("readJson", () => {
  it("parses a body within the limit", async () => {
    const request = new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ name: "kensai" }) });
    expect(await readJson(request)).toEqual({ ok: true, body: { name: "kensai" } });
  });

  it("refuses invalid JSON", async () => {
    const request = new Request("http://localhost/api", { method: "POST", body: "{nope" });
    expect(await readJson(request)).toEqual({ ok: false });
  });

  it("refuses a body whose Content-Length is over the limit without reading it", async () => {
    const request = new Request("http://localhost/api", {
      method: "POST",
      headers: { "content-length": "5000" },
      body: "{}",
    });
    expect(await readJson(request, 1000)).toEqual({ ok: false });
  });

  it("stops reading a streamed body once it passes the limit", async () => {
    const big = JSON.stringify({ padding: "x".repeat(5000) });
    const request = streamedRequest(big);
    expect(await readJson(request, 1000)).toEqual({ ok: false });
  });

  it("accepts a streamed body under a raised limit", async () => {
    const big = JSON.stringify({ padding: "x".repeat(5000) });
    const request = streamedRequest(big);
    expect(await readJson(request, 10_000)).toEqual({ ok: true, body: { padding: "x".repeat(5000) } });
  });
});
