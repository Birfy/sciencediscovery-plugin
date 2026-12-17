// The extension serves this page in a capability-scoped resource directory.
// Part scripts contribute only Base64 text, never executable file contents.
(async () => {
  const status = document.getElementById("sd-load");
  const parts = document.getElementById("sd-parts");
  const {sha, bytes, reader, mol} = parts.dataset;
  const load = src => new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.onload = resolve;
    script.onerror = reject;
    script.src = src;
    document.body.appendChild(script);
  });
  try {
    const binary = atob(parts.textContent);
    parts.remove();
    if (binary.length !== Number(bytes)) throw new Error("size");
    const buffer = new Uint8Array(binary.length);
    for (let i = 0; i < buffer.length; ++i) buffer[i] = binary.charCodeAt(i);
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", buffer));
    if (Array.from(hash, b => b.toString(16).padStart(2, "0")).join("") !== sha)
      throw new Error("digest");
    const blob = new Blob([buffer], {type: "application/gzip"});
    if (reader) {
      const stream = blob.stream().pipeThrough(new DecompressionStream("gzip"));
      const text = await new Response(stream).text();
      JSON.parse(text);
      document.getElementById("data").textContent = text;
      await load(mol);
      await load(reader);
      status.remove();
    } else {
      const a = document.createElement("a");
      a.download = "ScienceDiscovery.sdresearch";
      a.textContent = "下载 .sdresearch";
      a.href = URL.createObjectURL(blob);
      window.addEventListener("pagehide", () => URL.revokeObjectURL(a.href), {once: true});
      status.replaceWith(a);
    }
  } catch {
    status.textContent = "文件未能完整加载或校验失败。请重新打开，仍失败时检查宿主连接。";
  }
})();
